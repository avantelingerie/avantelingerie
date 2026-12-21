import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import axios from 'axios';
import pocketbaseClient from '../../utils/pocketbaseClient.js';
import { HttpError } from '../../services/drop/showcaseService.js';
import { getFinancialSettings } from '../../services/drop/financialSettingsService.js';
import { resolvePublicShowcase, getPublicCatalog } from '../../services/drop/catalogService.js';
import { createAttribution, ATTR_COOKIE_NAME, ATTR_TTL_DAYS } from '../../services/drop/attributionService.js';

const router = Router();
const pb = (req) => req.pb || pocketbaseClient;

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch((err) => {
  if (err?.status && err.status < 500) {
    return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
  }
  return next(err);
});

const attrLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas requisições. Aguarde um instante.' },
});

router.get('/showcases/resolve', wrap(async (req, res) => {
  res.json(await resolvePublicShowcase(pb(req), req.query.slug));
}));

router.get('/catalog', wrap(async (req, res) => {
  res.json(await getPublicCatalog(pb(req), req.query.slug));
}));

router.post('/attribution', attrLimiter, wrap(async (req, res) => {
  const { slug, utm } = req.body || {};
  const { token, showcase, expiresAt } = await createAttribution(pb(req), { slug, utm });
  const parts = [
    `${ATTR_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${ATTR_TTL_DAYS * 86400}`,
  ];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
  res.json({ ok: true, showcase_id: showcase.id, slug: showcase.slug, expires_at: expiresAt });
}));

const FALLBACK_ORIGIN_CEP = '28623620';

async function getMelhorEnvioToken(client) {
  try {
    const records = await client.collection('integracoes_config').getFullList({
      filter: 'servico = "melhor_envio" && chave_nome = "token" && ativo = true',
      $autoCancel: false,
    });
    if (records.length > 0 && records[0].chave_valor) return String(records[0].chave_valor);
  } catch {
    /* fallback env */
  }
  return process.env.MELHOR_ENVIO_TOKEN || null;
}

router.post('/shipping/calculate', wrap(async (req, res) => {
  const { toCep, items } = req.body || {};
  const cleanToCep = String(toCep ?? '').replace(/\D/g, '');
  if (cleanToCep.length !== 8) throw new HttpError(422, 'CEP de destino inválido (8 dígitos).');
  if (!Array.isArray(items) || items.length === 0) throw new HttpError(422, 'Itens obrigatórios para calcular frete.');

  const client = pb(req);
  const settings = await getFinancialSettings(client);
  const fromCep = String(settings.origin_cep || FALLBACK_ORIGIN_CEP).replace(/\D/g, '') || FALLBACK_ORIGIN_CEP;

  const token = await getMelhorEnvioToken(client);
  if (!token) throw new HttpError(503, 'Frete indisponível: integração Melhor Envio não configurada.');

  const meProducts = [];
  for (const item of items) {
    const qty = Math.max(1, parseInt(item?.quantity, 10) || 1);
    let prod = null;
    try {
      prod = await client.collection('products').getOne(String(item?.id), { $autoCancel: false });
    } catch {
      prod = null;
    }
    const pesoG = Number(prod?.peso_g) > 0 ? Number(prod.peso_g) : 100;
    const price = parseFloat(prod?.price || prod?.price_wholesale || 50);
    meProducts.push({
      id: String(prod?.id || item?.id || 'item'),
      width: parseFloat(prod?.largura_cm) || 10,
      height: parseFloat(prod?.altura_cm) || 5,
      length: parseFloat(prod?.comprimento_cm) || 20,
      weight: pesoG / 1000,
      insurance_value: price,
      quantity: qty,
    });
  }

  let data;
  try {
    const resp = await axios.post(
      'https://api.melhorenvio.com/v2/me/shipment/calculate',
      { from: { postal_code: fromCep }, to: { postal_code: cleanToCep }, products: meProducts },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'Avante Drop Storefront (contato@avantelingerie.com.br)',
        },
        timeout: 15000,
      },
    );
    data = resp.data;
  } catch {
    throw new HttpError(502, 'Não foi possível calcular o frete para este CEP. Tente novamente.');
  }

  // Whitelist oficial da fábrica (Olaria / Nova Friburgo):
  // 1 = Correios PAC, 2 = Correios SEDEX, 22 = Buslog, 31 = Loggi Express, 33 = J&T Express, 34 = Loggi Ponto, 36 = iMile
  const ALLOWED_DROP_ME_SERVICES = new Set([1, 2, 22, 31, 33, 34, 36]);

  const valid = (Array.isArray(data) ? data : [])
    .filter((o) => o && !o.error && ALLOWED_DROP_ME_SERVICES.has(Number(o.id)) && Number(o.custom_price || o.price) > 0)
    .map((o) => {
      const price = parseFloat(o.custom_price || o.price);
      return {
        id: o.id,
        name: o.name,
        company: o.company?.name || '',
        price,
        originalPrice: price,
        delivery_time: o.delivery_time,
        isFree: false,
      };
    });

  const pac = valid.find((o) => (o.company.toLowerCase().includes('correios') && o.name.toLowerCase().includes('pac')) || o.id === 1 || o.id === '1');
  const sedex = valid.find((o) => (o.company.toLowerCase().includes('correios') && o.name.toLowerCase().includes('sedex')) || o.id === 2 || o.id === '2');
  const filtered = [];
  if (pac) filtered.push(pac);
  if (sedex) filtered.push(sedex);
  const others = valid.filter((o) => o.id !== pac?.id && o.id !== sedex?.id).sort((a, b) => a.price - b.price);
  filtered.push(...others.slice(0, 2));
  filtered.sort((a, b) => a.price - b.price);

  res.json({ sucesso: true, origin_cep: fromCep, options: filtered });
}));

export default router;
