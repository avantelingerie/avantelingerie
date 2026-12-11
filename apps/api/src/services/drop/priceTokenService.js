import { createHmac, timingSafeEqual } from 'node:crypto';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const getSecret = (s) => s || process.env.DROP_PRICE_SECRET || 'dev_local_drop_secret';
const sign = (data, secret) => createHmac('sha256', secret).update(data).digest();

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
