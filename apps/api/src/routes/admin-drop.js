import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import requireDropEnabled from '../middleware/requireDropEnabled.js';
import { requireDropAdmin } from '../middleware/requireDropAuth.js';
import pocketbaseClient from '../utils/pocketbaseClient.js';
import { decideReseller, HttpError } from '../services/drop/showcaseService.js';
import {
  moderateShowcase, listRulesWithVersions, upsertPriceRule, activateRuleVersion,
} from '../services/drop/catalogService.js';
import { writeAuditLog } from '../services/drop/auditService.js';

const router = Router();
const pb = (req) => req.pb || pocketbaseClient;
const rid = (req) => req.headers['x-request-id'] || randomUUID();

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch((err) => {
  if (err?.status && err.status < 500) {
    return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
  }
  return next(err);
});

// Todo o módulo Drop (admin) fica atrás da feature flag.
router.use(requireDropEnabled);

router.get('/health', (req, res) => {
  res.json({ ok: true, module: 'admin-drop', stage: 2 });
});

const RESELLER_STATUSES = ['pending', 'approved', 'suspended', 'rejected'];
const SHOWCASE_STATUSES = ['draft', 'in_review', 'published', 'paused', 'suspended'];

router.get('/resellers', requireDropAdmin, wrap(async (req, res) => {
  const client = pb(req);
  const status = String(req.query.status || '').trim();
  const options = { sort: '-created' };
  if (status && RESELLER_STATUSES.includes(status)) {
    options.filter = client.filter('status = {:s}', { s: status });
  }
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(100, Math.max(1, parseInt(req.query.perPage, 10) || 30));
  const result = await client.collection('drop_resellers').getList(page, perPage, options);
  res.json(result);
}));

router.post('/resellers/:id/decision', requireDropAdmin, wrap(async (req, res) => {
  const updated = await decideReseller(pb(req), req.adminUser, req.params.id, req.body, rid(req));
  res.json(updated);
}));

router.get('/showcases', requireDropAdmin, wrap(async (req, res) => {
  const client = pb(req);
  const status = String(req.query.status || '').trim();
  const options = { sort: '-created', expand: 'reseller' };
  if (status && SHOWCASE_STATUSES.includes(status)) {
    options.filter = client.filter('status = {:s}', { s: status });
  }
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(100, Math.max(1, parseInt(req.query.perPage, 10) || 30));
  const result = await client.collection('drop_showcases').getList(page, perPage, options);
  res.json(result);
}));

router.get('/audit', requireDropAdmin, wrap(async (req, res) => {
  const client = pb(req);
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(100, Math.max(1, parseInt(req.query.perPage, 10) || 50));
  const result = await client.collection('drop_audit_logs').getList(page, perPage, { sort: '-created' });
  res.json(result);
}));

router.post('/showcases/:id/moderate', requireDropAdmin, wrap(async (req, res) => {
  const updated = await moderateShowcase(pb(req), req.adminUser, req.params.id, req.body || {}, rid(req));
  res.json(updated);
}));

router.get('/price-rules', requireDropAdmin, wrap(async (req, res) => {
  const platformOnly = req.query.scope === 'platform';
  const rules = await listRulesWithVersions(pb(req), { platformOnly });
  res.json({ rules });
}));

router.post('/price-rules', requireDropAdmin, wrap(async (req, res) => {
  const created = await upsertPriceRule(
    pb(req),
    {
      ...(req.body || {}),
      actor: req.adminUser.id,
      actorType: 'admin',
    },
    rid(req),
  );
  res.status(201).json(created);
}));

router.post('/price-rules/:versionId/status', requireDropAdmin, wrap(async (req, res) => {
  const updated = await activateRuleVersion(
    pb(req),
    {
      actor: req.adminUser.id,
      actorType: 'admin',
      tenant: '',
      versionId: req.params.versionId,
      targetStatus: req.body?.status,
      reason: req.body?.reason || '',
    },
    rid(req),
  );
  res.json(updated);
}));

router.patch('/variants/:id/drop-price', requireDropAdmin, wrap(async (req, res) => {
  const client = pb(req);
  const precoDrop = Number(req.body?.preco_drop);
  if (!Number.isFinite(precoDrop) || precoDrop < 0) {
    throw new HttpError(422, 'preco_drop deve ser um número >= 0 (em reais)');
  }
  const before = await client.collection('variacoes').getOne(req.params.id).catch(() => null);
  if (!before) throw new HttpError(404, 'Variação não encontrada');
  const after = await client.collection('variacoes').update(req.params.id, { preco_drop: precoDrop });
  await writeAuditLog(client, {
    actor: req.adminUser.id,
    actorType: 'admin',
    tenant: '',
    action: 'variant.set_drop_price',
    entityType: 'variacoes',
    entityId: req.params.id,
    before: { preco_drop: before.preco_drop || 0 },
    after: { preco_drop: after.preco_drop || 0 },
    requestId: rid(req),
  });
  res.json(after);
}));

export default router;
