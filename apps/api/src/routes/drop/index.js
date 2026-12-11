import { Router } from 'express';
import requireDropEnabled from '../../middleware/requireDropEnabled.js';
import publicRouter from './public.js';
import checkoutRouter from './checkout.js';
import portalRouter from './portal.js';

const router = Router();

// Todo o módulo Drop (público, checkout e portal da revendedora) fica atrás da feature flag.
router.use(requireDropEnabled);

router.get('/health', (req, res) => {
  res.json({ ok: true, module: 'drop', stage: 3 });
});

router.use('/', publicRouter);
router.use('/', checkoutRouter);
router.use('/portal', portalRouter);

export default router;
