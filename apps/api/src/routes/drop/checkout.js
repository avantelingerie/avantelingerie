import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import pocketbaseClient from '../../utils/pocketbaseClient.js';
import { parseCookies, resolveAttributionFromToken, ATTR_COOKIE_NAME } from '../../services/drop/attributionService.js';
import { createDropOrder } from '../../services/drop/dropCheckoutService.js';
import { createDropMercadoPagoGateway } from '../../services/drop/gateways/dropMercadoPagoGateway.js';

const router = Router();
const pb = (r) => r.pb || pocketbaseClient;

const limiter = rateLimit({
  windowMs: 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde um instante.' },
});

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch((err) => {
  if (err?.status && err.status < 500) {
    return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
  }
  return next(err);
});

router.post('/checkout', limiter, wrap(async (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const resolved = await resolveAttributionFromToken(pb(req), cookies[ATTR_COOKIE_NAME]);
  if (!resolved) {
    return res.status(400).json({ error: 'Atribuição ausente ou expirada. Acesse a vitrine novamente.' });
  }
  // showcase_id / reseller_id / price do body são deliberadamente ignorados.
  const { items, customer, address, shippingCents, shippingToken, paymentMethod, consentAccepted, mimoChoice, cardData } = req.body || {};
  const origin = req.headers.origin || (req.headers.host ? `${req.protocol}://${req.headers.host}` : undefined);
  const gateway = req.mpGateway || createDropMercadoPagoGateway({ origin });
  const result = await createDropOrder(
    pb(req),
    {
      showcase: resolved.showcase,
      items,
      customer,
      address,
      shippingCents: Number.isInteger(shippingCents) ? shippingCents : 0,
      shippingToken,
      paymentMethod: paymentMethod === 'card' ? 'card' : 'pix',
      consentAccepted,
      mimoChoice,
      cardData: paymentMethod === 'card' ? cardData : undefined,
      mpGateway: gateway,
    },
    req.id || req.headers['x-request-id'],
  );
  return res.status(201).json(result);
}));

export default router;
