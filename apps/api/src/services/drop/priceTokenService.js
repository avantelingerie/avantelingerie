import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const getSecret = (s) => {
  if (s) return s;
  if (process.env.DROP_PRICE_SECRET) return process.env.DROP_PRICE_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('DROP_PRICE_SECRET é obrigatório em produção');
  }
  return 'dev_local_drop_secret';
};
const sign = (data, secret) => createHmac('sha256', secret).update(data).digest();

export function computeShippingItemsHash(items) {
  const normalized = (Array.isArray(items) ? items : [])
    .map((it) => {
      const pid = String(it?.product_id || it?.id || '').trim();
      const qty = Math.max(1, parseInt(it?.quantity ?? it?.qty, 10) || 1);
      return `${pid}:${qty}`;
    })
    .filter((entry) => !entry.startsWith(':'))
    .sort()
    .join('|');
  return createHash('sha256').update(normalized).digest('base64url').slice(0, 24);
}

export function signPriceToken(payload, { ttlSeconds = 900, secret } = {}) {
  const iat = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat, exp: iat + ttlSeconds };
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const data = `${head}.${b64u(JSON.stringify(body))}`;
  return `${data}.${b64u(sign(data, getSecret(secret)))}`;
}

export function verifyPriceToken(token, { secret, nowMs = Date.now() } = {}) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('INVALID_PRICE_TOKEN');
  const [h, p, s] = parts;
  const expected = sign(`${h}.${p}`, getSecret(secret));
  const given = Buffer.from(s, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new Error('INVALID_PRICE_TOKEN');
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
  } catch {
    throw new Error('INVALID_PRICE_TOKEN');
  }
  if (!payload?.exp || Math.floor(nowMs / 1000) >= payload.exp) {
    throw new Error('EXPIRED_PRICE_TOKEN');
  }
  return payload;
}

export function signShippingToken(
  { cep, service_id, shipping_cents, carrier = '', items_hash = '' },
  { ttlSeconds = 1800, secret } = {},
) {
  return signPriceToken(
    {
      typ: 'drop_ship',
      cep: String(cep || '').replace(/\D/g, ''),
      service_id: String(service_id || ''),
      shipping_cents: Math.max(0, Math.round(Number(shipping_cents) || 0)),
      carrier: String(carrier || ''),
      items_hash: String(items_hash || ''),
    },
    { ttlSeconds, secret },
  );
}

export function verifyShippingToken(token, { secret, nowMs = Date.now() } = {}) {
  const payload = verifyPriceToken(token, { secret, nowMs });
  if (payload?.typ !== 'drop_ship' || !Number.isInteger(payload.shipping_cents) || payload.shipping_cents < 0) {
    throw new Error('INVALID_SHIPPING_TOKEN');
  }
  return payload;
}
