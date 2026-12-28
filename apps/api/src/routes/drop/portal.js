import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import rateLimit from 'express-rate-limit';
import pocketbaseClient from '../../utils/pocketbaseClient.js';
import { requireDropUser, requireApprovedReseller, requireTermsAccepted } from '../../middleware/requireDropAuth.js';
import { getTermsStatus, acceptPartnerTerms, hasAcceptedCurrentTerms, TERMS_VERSION } from '../../services/drop/termsService.js';
import {
  applyAsReseller, getMyShowcase, upsertMyShowcase, updateShowcaseMedia, HttpError,
} from '../../services/drop/showcaseService.js';
import {
  listMyCatalog, upsertCatalogPublication, listRulesWithVersions,
  upsertPriceRule, activateRuleVersion, simulatePricing, submitShowcaseForReview,
} from '../../services/drop/catalogService.js';
import { getWalletSummary } from '../../services/drop/ledgerService.js';
import { saveResellerPixKey, requestPayout, listPayouts } from '../../services/drop/payoutService.js';
import { listResellerOrdersLGPD } from '../../services/drop/dropLogisticsService.js';
import { getShippingOrigin } from '../../services/drop/financialSettingsService.js';
import {
  getMyDomainStatus, requestCustomDomain, checkMyDomainDns,
  checkDomainAvailabilityForPortal, requestDomainPurchase,
} from '../../services/drop/customDomainService.js';
import {
  listBannerPresets, applyBannerPresetToShowcase,
} from '../../services/drop/bannerLibraryService.js';

const router = Router();
const pb = (req) => req.pb || pocketbaseClient;
const rid = (req) => req.headers['x-request-id'] || randomUUID();

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch((err) => {
  if (err?.status && err.status < 500) {
    return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
  }
  return next(err);
});

router.post('/apply', requireDropUser, wrap(async (req, res) => {
  const record = await applyAsReseller(pb(req), req.authUser, req.body, rid(req));
  res.status(201).json({
    id: record.id,
    status: record.status,
    auto_approved: record.status === 'approved',
  });
}));

router.get('/me', requireDropUser, wrap(async (req, res) => {
  const client = pb(req);
  const reseller = await client
    .collection('drop_resellers')
    .getFirstListItem(client.filter('user = {:u}', { u: req.authUser.id }))
    .catch(() => null);
  if (!reseller) {
    return res.json({ applied: false, reseller: null });
  }
  return res.json({
    applied: true,
    reseller: {
      id: reseller.id,
      person_type: reseller.person_type,
      full_name: reseller.full_name,
      legal_name: reseller.legal_name,
      document_last4: reseller.document_last4,
      status: reseller.status,
      drop_enabled: reseller.drop_enabled,
      rejection_reason: reseller.rejection_reason || '',
      terms_accepted: hasAcceptedCurrentTerms(reseller),
      terms_locked: Boolean(reseller.terms_locked),
      terms_accepted_version: reseller.terms_accepted_version || '',
      terms_accepted_at: reseller.terms_accepted_at || null,
      current_terms_version: TERMS_VERSION,
    },
  });
}));

router.get('/terms', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  res.json(getTermsStatus(req.dropReseller));
}));

router.post('/terms/accept', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  const status = await acceptPartnerTerms(
    pb(req),
    req.dropReseller,
    {
      version: req.body?.version,
      scrolledToEnd: req.body?.scrolledToEnd === true,
    },
    {
      ip: req.ip || req.headers['x-forwarded-for'] || '',
      userAgent: req.headers['user-agent'] || '',
      requestId: rid(req),
    },
  );
  res.status(201).json(status);
}));

router.get('/showcase', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  const client = pb(req);
  const [result, shipping_origin] = await Promise.all([
    getMyShowcase(client, req.dropReseller),
    getShippingOrigin(client),
  ]);
  res.json({ ...result, shipping_origin });
}));

router.put('/showcase', requireDropUser, requireApprovedReseller, requireTermsAccepted, wrap(async (req, res) => {
  const result = await upsertMyShowcase(pb(req), req.dropReseller, req.body, rid(req));
  res.json(result);
}));

router.put('/showcase/media', requireDropUser, requireApprovedReseller, requireTermsAccepted, wrap(async (req, res) => {
  const { field, mimeType, filename, dataBase64 } = req.body || {};
  if (typeof dataBase64 !== 'string' || !dataBase64.trim()) {
    throw new HttpError(422, 'dataBase64 é obrigatório');
  }
  const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',').pop() : dataBase64;
  if (cleanB64.length > 7 * 1024 * 1024) {
    throw new HttpError(413, 'Arquivo de mídia excede o limite máximo de 5 MB.');
  }
  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw new HttpError(413, 'Arquivo de mídia excede o limite máximo de 5 MB.');
  }
  const updated = await updateShowcaseMedia(
    pb(req),
    req.dropReseller,
    { field, buffer, filename, mimeType },
    rid(req),
  );
  res.json({ id: updated.id, [field]: updated[field] });
}));

router.post('/showcase/submit', requireDropUser, requireApprovedReseller, requireTermsAccepted, wrap(async (req, res) => {
  const updated = await submitShowcaseForReview(pb(req), req.dropReseller, rid(req));
  res.json(updated);
}));

router.get('/catalog', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  const result = await listMyCatalog(pb(req), req.dropReseller);
  res.json(result);
}));

router.put('/catalog', requireDropUser, requireApprovedReseller, requireTermsAccepted, wrap(async (req, res) => {
  const rec = await upsertCatalogPublication(pb(req), req.dropReseller, req.body || {}, rid(req));
  res.json(rec);
}));

router.get('/pricing', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  const { showcase } = await getMyShowcase(pb(req), req.dropReseller);
  if (!showcase) return res.json({ rules: [] });
  const rules = await listRulesWithVersions(pb(req), { showcaseId: showcase.id });
  return res.json({ rules });
}));

router.post('/pricing', requireDropUser, requireApprovedReseller, requireTermsAccepted, wrap(async (req, res) => {
  const { showcase } = await getMyShowcase(pb(req), req.dropReseller);
  if (!showcase) throw new HttpError(404, 'Crie a vitrine antes de configurar preços');
  const created = await upsertPriceRule(
    pb(req),
    {
      ...(req.body || {}),
      actor: req.authUser.id,
      actorType: 'reseller',
      showcaseId: showcase.id,
    },
    rid(req),
  );
  res.status(201).json(created);
}));

router.post('/pricing/:versionId/status', requireDropUser, requireApprovedReseller, requireTermsAccepted, wrap(async (req, res) => {
  const { showcase } = await getMyShowcase(pb(req), req.dropReseller);
  if (!showcase) throw new HttpError(404, 'Vitrine não encontrada');
  const updated = await activateRuleVersion(
    pb(req),
    {
      actor: req.authUser.id,
      actorType: 'reseller',
      tenant: showcase.id,
      versionId: req.params.versionId,
      targetStatus: req.body?.status,
      reason: req.body?.reason || '',
    },
    rid(req),
  );
  res.json(updated);
}));

router.post('/pricing/simulate', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  const { showcase } = await getMyShowcase(pb(req), req.dropReseller);
  if (!showcase) throw new HttpError(404, 'Crie a vitrine antes de simular preços');
  const result = await simulatePricing(pb(req), {
    showcaseId: showcase.id,
    variantId: req.body?.variantId,
    overrideRule: req.body?.overrideRule || null,
  });
  res.json(result);
}));

router.get('/wallet', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  res.json(await getWalletSummary(pb(req), req.dropReseller.id));
}));

router.put('/wallet/pix-key', requireDropUser, requireApprovedReseller, requireTermsAccepted, wrap(async (req, res) => {
  const pixKey = req.body?.pix_key ?? req.body?.pixKey;
  res.json(await saveResellerPixKey(pb(req), req.dropReseller, { pixKey }, rid(req)));
}));

router.get('/payouts', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(100, Math.max(1, parseInt(req.query.perPage, 10) || 30));
  res.json(await listPayouts(pb(req), { resellerId: req.dropReseller.id, page, perPage }));
}));

router.post('/payouts', requireDropUser, requireApprovedReseller, requireTermsAccepted, wrap(async (req, res) => {
  const amountCents = req.body?.amountCents ?? req.body?.amount_cents;
  const idempotencyKey = req.headers['idempotency-key'] || req.body?.idempotencyKey || req.body?.idempotency_key || '';
  const payout = await requestPayout(pb(req), req.dropReseller, { amountCents, idempotencyKey }, rid(req));
  res.status(201).json(payout);
}));

router.get('/orders', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(100, Math.max(1, parseInt(req.query.perPage, 10) || 30));
  res.json(await listResellerOrdersLGPD(pb(req), req.dropReseller.id, { page, perPage }));
}));

router.get('/domain', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  res.json(await getMyDomainStatus(pb(req), req.dropReseller));
}));

router.post('/domain', requireDropUser, requireApprovedReseller, requireTermsAccepted, wrap(async (req, res) => {
  res.status(201).json(await requestCustomDomain(pb(req), req.dropReseller, req.body || {}, rid(req)));
}));

const domainCheckLimiter = rateLimit({
  windowMs: 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas consultas de domínio. Aguarde um instante.' },
});

router.post('/domain/check-dns', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  res.json(await checkMyDomainDns(pb(req), req.dropReseller, rid(req)));
}));

router.post('/domain/check-availability', requireDropUser, requireApprovedReseller, domainCheckLimiter, wrap(async (req, res) => {
  res.json(await checkDomainAvailabilityForPortal(pb(req), req.dropReseller, { query: req.body?.query }));
}));

router.post('/domain/request-purchase', requireDropUser, requireApprovedReseller, requireTermsAccepted, domainCheckLimiter, wrap(async (req, res) => {
  res.status(201).json(await requestDomainPurchase(
    pb(req),
    req.dropReseller,
    { domain: req.body?.domain, notes: req.body?.notes },
    rid(req),
  ));
}));

router.get('/banner-presets', requireDropUser, requireApprovedReseller, wrap(async (req, res) => {
  const slotType = String(req.query.slot_type || '').trim();
  const campaign = String(req.query.campaign || '').trim();
  const items = await listBannerPresets(pb(req), { slotType, campaign, activeOnly: true });
  res.json({ items });
}));

router.post('/showcase/apply-banner-preset', requireDropUser, requireApprovedReseller, requireTermsAccepted, wrap(async (req, res) => {
  const { presetId, field } = req.body || {};
  const result = await applyBannerPresetToShowcase(pb(req), req.dropReseller, { presetId, field }, rid(req));
  res.json(result);
}));

export default router;
