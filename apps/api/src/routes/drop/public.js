import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import pocketbaseClient from '../../utils/pocketbaseClient.js';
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

export default router;
