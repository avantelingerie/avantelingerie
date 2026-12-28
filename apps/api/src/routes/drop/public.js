import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import axios from 'axios';
import pocketbaseClient from '../../utils/pocketbaseClient.js';
import { HttpError } from '../../services/drop/showcaseService.js';
import { getFinancialSettings } from '../../services/drop/financialSettingsService.js';
import { resolvePublicShowcase, getPublicCatalog } from '../../services/drop/catalogService.js';
import { createAttribution, ATTR_COOKIE_NAME, ATTR_TTL_DAYS } from '../../services/drop/attributionService.js';
import { computeShippingItemsHash, signShippingToken } from '../../services/drop/priceTokenService.js';
import { isDomainAllowedForCaddy, resolveShowcaseSlugByHost } from '../../services/drop/customDomainService.js';
import { mercadoPagoService } from '../../services/mercadoPagoService.js';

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
  const client = pb(req);
  let slug = String(req.query.slug || '').trim();
  if (!slug && req.query.host) {
    slug = await resolveShowcaseSlugByHost(client, req.query.host);
    if (!slug) throw new HttpError(404, 'Vitrine não encontrada para este domínio.');
  }
  res.json(await resolvePublicShowcase(client, slug));
}));

// Endpoint interno para Caddy On-Demand TLS (200 = emite certificado; 403 = bloqueia).
router.get('/caddy/allow-domain', async (req, res) => {
  const allowed = await isDomainAllowedForCaddy(pb(req), req.query.domain).catch(() => false);
  res.status(allowed ? 200 : 403).end();
});

// Chave pública do Mercado Pago para tokenização PCI-DSS de Cartão Transparente na vitrine Drop (nunca expõe accessToken).
router.get('/payment/public-key', wrap(async (_req, res) => {
  const creds = await mercadoPagoService.getCredentials().catch(() => null);
  res.json({
    publicKey: creds?.publicKey || '',
    isConfigured: Boolean(creds?.isConfigured && creds?.isActive && creds?.publicKey),
    maxInstallments: Math.min(6, Math.max(1, Number(creds?.maxInstallments) || 6)),
    minInstallmentAmount: Number(creds?.minInstallmentAmount) || 9.9,
  });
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

const leadsLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde um instante e tente novamente.' },
});

router.post('/leads', leadsLimiter, wrap(async (req, res) => {
  const { nome, whatsapp, experiencia, utm, consentAccepted, consentVersion, hp } = req.body || {};
  // Honeypot antispam silencioso
  if (String(hp || '').trim()) {
    return res.status(201).json({ ok: true, id: 'ok' });
  }
  const cleanName = String(nome || '').replace(/<[^>]*>/g, '').trim().slice(0, 150);
  const digits = String(whatsapp || '').replace(/\D/g, '');
  if (cleanName.length < 3) throw new HttpError(422, 'Informe seu nome completo.');
  if (digits.length < 10 || digits.length > 13) throw new HttpError(422, 'Informe um WhatsApp válido com DDD.');
  if (consentAccepted !== true) throw new HttpError(422, 'Confirme o consentimento de privacidade (LGPD) para continuar.');

  const exp = ['ja_revendo', 'comecar_zero'].includes(experiencia) ? experiencia : 'comecar_zero';
  const rec = await pb(req).collection('drop_leads').create({
    nome: cleanName,
    whatsapp: digits,
    experiencia: exp,
    utm_json: utm && typeof utm === 'object' ? utm : {},
    consent_version: String(consentVersion || 'privacidade-2027-01').slice(0, 40),
    consent_at: new Date().toISOString(),
    source: 'lp_drop_avante_2027',
  }, { $autoCancel: false });

  return res.status(201).json({ ok: true, id: rec.id });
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

const shippingLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas consultas de frete. Aguarde um momento.' },
});

router.post('/shipping/calculate', shippingLimiter, wrap(async (req, res) => {
  const { toCep, items } = req.body || {};
  const cleanToCep = String(toCep ?? '').replace(/\D/g, '');
  if (cleanToCep.length !== 8) throw new HttpError(422, 'CEP de destino inválido (8 dígitos).');
  if (!Array.isArray(items) || items.length === 0 || items.length > 30) {
    throw new HttpError(422, 'Itens obrigatórios para calcular frete (1 a 30 itens).');
  }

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

  const itemsHash = computeShippingItemsHash(items);

  const valid = (Array.isArray(data) ? data : [])
    .filter((o) => o && !o.error && ALLOWED_DROP_ME_SERVICES.has(Number(o.id)) && Number(o.custom_price || o.price) > 0)
    .map((o) => {
      const price = parseFloat(o.custom_price || o.price);
      const shippingCents = Math.round(price * 100);
      const carrierLabel = `${o.company?.name || ''} ${o.name || ''}`.trim();
      return {
        id: o.id,
        name: o.name,
        company: o.company?.name || '',
        price,
        originalPrice: price,
        delivery_time: o.delivery_time,
        isFree: false,
        shipping_token: signShippingToken({
          cep: cleanToCep,
          service_id: String(o.id),
          shipping_cents: shippingCents,
          carrier: carrierLabel,
          items_hash: itemsHash,
        }),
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

  // Retirada no Local: liberada exclusivamente para a faixa oficial de CEP de Nova Friburgo (28600-000 a 28636-999)
  const toCepNum = parseInt(cleanToCep, 10);
  const isFriburgoRange = toCepNum >= 28600000 && toCepNum <= 28636999;

  if (isFriburgoRange) {
    filtered.unshift({
      id: 'retirada_local',
      name: 'Retirada no Local',
      company: '',
      price: 0,
      originalPrice: 0,
      delivery_time: 'Disponível em até 1 dia útil',
      isFree: true,
      isLocalPickup: true,
      pickup_info: {
        horario: 'Segunda a quinta das 8h até as 17h e sexta das 8h até as 13h.',
        requisito: 'É imprescindível apresentar o número do pedido acompanhado por um documento com foto.',
      },
      shipping_token: signShippingToken({
        cep: cleanToCep,
        service_id: 'retirada_local',
        shipping_cents: 0,
        carrier: 'Retirada no Local',
        items_hash: itemsHash,
      }),
    });
  }

  res.json({ sucesso: true, origin_cep: fromCep, options: filtered });
}));

export default router;
