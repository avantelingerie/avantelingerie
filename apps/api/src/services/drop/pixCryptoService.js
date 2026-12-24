import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGO = 'aes-256-gcm';
const VERSION = 'v1';

function getKey() {
  if (process.env.NODE_ENV === 'production' && !process.env.DROP_PIX_SECRET) {
    throw new Error('DROP_PIX_SECRET é obrigatório em produção');
  }
  const secret =
    process.env.DROP_PIX_SECRET || process.env.DROP_PRICE_SECRET || 'dev-only-drop-pix-secret';
  return createHash('sha256').update(secret).digest(); // 32 bytes
}

// Formato: v1:<iv_b64>:<tag_b64>:<cipher_b64>
export function encryptPixKey(plain) {
  const value = String(plain ?? '').trim();
  if (!value) throw new Error('Chave Pix vazia');
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, getKey(), iv);
  const enc = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join(':');
}

export function decryptPixKey(enc) {
  const parts = String(enc ?? '').split(':');
  if (parts.length !== 4 || parts[0] !== VERSION) throw new Error('Formato de chave Pix inválido');
  const [, ivB64, tagB64, dataB64] = parts;
  const decipher = createDecipheriv(ALGO, getKey(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const dec = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
  return dec.toString('utf8');
}

export function maskPixKeyLast4(plain) {
  const value = String(plain ?? '').trim();
  return value.slice(-4);
}
