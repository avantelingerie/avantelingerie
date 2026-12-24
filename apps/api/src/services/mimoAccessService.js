import { createHmac, timingSafeEqual } from 'node:crypto';

export const VALID_MIMO_SLUGS = Object.freeze([
  'espelho-secreto',
  'cintura-esculpida',
  'maquina-de-vendas',
]);

const b64u = (v) => Buffer.from(v).toString('base64url');

function getSecret() {
  const s = process.env.MIMO_ACCESS_SECRET || process.env.DROP_PRICE_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('MIMO_ACCESS_SECRET (ou DROP_PRICE_SECRET) é obrigatório em produção');
  }
  return 'avante_local_mimo_access_secret_v1';
}

function signData(data) {
  return createHmac('sha256', getSecret()).update(data).digest();
}

export function normalizeAppSlug(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('espelho')) return 'espelho-secreto';
  if (s.includes('cintura')) return 'cintura-esculpida';
  if (s.includes('maquina')) return 'maquina-de-vendas';
  return VALID_MIMO_SLUGS.includes(s) ? s : '';
}

export function isOrderPaidForMimos(order) {
  if (!order || typeof order !== 'object') return false;
  const st = String(order.status || '').toLowerCase();
  const dropPay = String(order.drop_payment_status || '').toLowerCase();
  return (
    st === 'confirmado' ||
    st === 'pago' ||
    st === 'enviado' ||
    st === 'entregue' ||
    dropPay === 'approved'
  );
}

/**
 * Determina quais slugs de Apps VIP pertencem a um pedido (Loja Principal ou Drop).
 * Regra comercial: todo pedido pago dá direito a pelo menos os mimos registrados no pedido;
 * se o pedido tiver combo (+R$ 9,90) ou 3 apps, libera os 3 slugs.
 */
export function resolveOrderMimoSlugs(order) {
  if (!order || typeof order !== 'object') return [];
  const found = new Set();

  // 1) Pedidos Drop
  if (order.drop_mimo_type === 'combo') {
    VALID_MIMO_SLUGS.forEach((s) => found.add(s));
    return [...found];
  }

  // 2) Itens do pedido (Loja Principal e Drop)
  let itens = order.itens;
  if (typeof itens === 'string') {
    try { itens = JSON.parse(itens); } catch { itens = []; }
  }
  if (Array.isArray(itens)) {
    for (const it of itens) {
      if (!it) continue;
      const isDigital = Boolean(it.is_mimo || it.is_digital || it.tipo === 'mimo');
      const text = `${it.id || ''} ${it.slug || ''} ${it.nome || ''} ${it.name || ''} ${it.appUrl || ''}`.toLowerCase();
      if (text.includes('combo') && (text.includes('app') || text.includes('vip') || text.includes('mimo'))) {
        VALID_MIMO_SLUGS.forEach((s) => found.add(s));
        continue;
      }
      if (isDigital || text.includes('espelho') || text.includes('cintura') || text.includes('maquina')) {
        const slug = normalizeAppSlug(text);
        if (slug) found.add(slug);
      }
    }
  }

  // 3) Fallback seguro para pedidos pagos com mimo_apps em observação/campo legado
  if (found.size === 0 && order.drop_mimo_type === 'single') {
    // Se single no Drop sem detalhe nos itens, libera os 3 para não travar cliente paga
    VALID_MIMO_SLUGS.forEach((s) => found.add(s));
  }

  return [...found];
}

export function signMimoAccessToken({ orderId, apps, ttlDays = 365 } = {}) {
  const cleanApps = (Array.isArray(apps) ? apps : [])
    .map(normalizeAppSlug)
    .filter(Boolean);
  if (!orderId || cleanApps.length === 0) {
    throw new Error('INVALID_MIMO_TOKEN_PAYLOAD');
  }
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + Math.max(1, ttlDays) * 86400;
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'MIMO' }));
  const body = b64u(JSON.stringify({ oid: String(orderId), apps: [...new Set(cleanApps)], iat, exp }));
  const data = `${head}.${body}`;
  return `${data}.${b64u(signData(data))}`;
}

export function verifyMimoAccessToken(token, requestedApp) {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 3) return { valid: false, reason: 'malformed' };
  const [h, p, s] = parts;
  let expected;
  try {
    expected = signData(`${h}.${p}`);
  } catch {
    return { valid: false, reason: 'server_secret_missing' };
  }
  const given = Buffer.from(s, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { valid: false, reason: 'invalid_signature' };
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, reason: 'invalid_payload' };
  }
  if (!payload?.exp || Math.floor(Date.now() / 1000) >= payload.exp) {
    return { valid: false, reason: 'expired' };
  }
  const apps = Array.isArray(payload.apps) ? payload.apps : [];
  if (requestedApp) {
    const norm = normalizeAppSlug(requestedApp);
    if (!norm || !apps.includes(norm)) {
      return { valid: false, reason: 'app_not_entitled' };
    }
  }
  return { valid: true, orderId: payload.oid, apps };
}
