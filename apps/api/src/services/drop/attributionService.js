import { randomBytes, createHash } from 'node:crypto';
import defaultPb from '../../utils/pocketbaseClient.js';
import { HttpError } from './showcaseService.js';

export const ATTR_COOKIE_NAME = 'drop_attr';
export const ATTR_TTL_DAYS = 7;

const sha256 = (s) => createHash('sha256').update(String(s)).digest('hex');

export function parseCookies(header) {
  const out = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k) continue;
    const raw = part.slice(i + 1).trim();
    try {
      out[k] = decodeURIComponent(raw);
    } catch {
      out[k] = raw;
    }
  }
  return out;
}

const cleanUtm = (utm) => {
  if (!utm || typeof utm !== 'object' || Array.isArray(utm)) return {};
  const allowed = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  const out = {};
  for (const k of allowed) if (utm[k]) out[k] = String(utm[k]).slice(0, 120);
  return out;
};

export async function createAttribution(pb = defaultPb, { slug, utm } = {}) {
  const normalized = String(slug || '').trim().toLowerCase();
  if (!normalized) throw new HttpError(404, 'Vitrine não encontrada');
  const showcase = await pb
    .collection('drop_showcases')
    .getFirstListItem(pb.filter("slug = {:s} && status = 'published'", { s: normalized }))
    .catch(() => null);
  if (!showcase) throw new HttpError(404, 'Vitrine não encontrada');

  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ATTR_TTL_DAYS * 86400000);
  await pb.collection('drop_attributions').create({
    token_hash: sha256(token),
    showcase: showcase.id,
    first_seen: now.toISOString(),
    expires_at: expiresAt.toISOString(),
    utm_json: cleanUtm(utm),
  });
  return { token, showcase, expiresAt: expiresAt.toISOString() };
}

export async function resolveAttributionFromToken(pb = defaultPb, rawToken) {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 20 || rawToken.length > 200) return null;
  const attribution = await pb
    .collection('drop_attributions')
    .getFirstListItem(pb.filter('token_hash = {:h}', { h: sha256(rawToken) }))
    .catch(() => null);
  if (!attribution) return null;
  if (!attribution.expires_at || new Date(attribution.expires_at).getTime() <= Date.now()) return null;
  const showcase = await pb.collection('drop_showcases').getOne(attribution.showcase).catch(() => null);
  if (!showcase || showcase.status !== 'published') return null;
  return { attribution, showcase };
}
