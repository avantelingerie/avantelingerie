import { Router } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import requireDropEnabled from '../middleware/requireDropEnabled.js';
import { requireDropAdmin } from '../middleware/requireDropAuth.js';
import pocketbaseClient from '../utils/pocketbaseClient.js';
import { decideReseller, HttpError } from '../services/drop/showcaseService.js';
import {
  moderateShowcase, listRulesWithVersions, upsertPriceRule, activateRuleVersion,
} from '../services/drop/catalogService.js';
import { writeAuditLog } from '../services/drop/auditService.js';
import { getFinancialSettings, updateFinancialSettings } from '../services/drop/financialSettingsService.js';
import { listPayouts, decidePayout, revealPayoutPixKey } from '../services/drop/payoutService.js';
import { compensateNegativeBalance } from '../services/drop/ledgerService.js';
import {
  listDropOrdersForAdmin, markDropOrderShipped, confirmDropOrderDelivery, syncShippedDropOrdersTracking,
} from '../services/drop/dropLogisticsService.js';
import { getAdminDropRanking } from '../services/drop/rankingService.js';
import {
  listCustomDomainsAdmin, autoConfigureAndActivateDomain, decideCustomDomainAdmin,
} from '../services/drop/customDomainService.js';
import {
  listBannerPresets, createBannerPreset, updateBannerPreset, deleteBannerPreset,
} from '../services/drop/bannerLibraryService.js';
import { unlockResellerTerms } from '../services/drop/termsService.js';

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

const PAID_ORDER_STATUSES = new Set([
  'confirmado', 'enviado', 'despachado', 'entregue', 'concluido', 'concluído',
  'pago', 'aprovado', 'paid', 'approved',
]);
const isPaidStatus = (s) => PAID_ORDER_STATUSES.has(String(s || '').trim().toLowerCase());
const PAID_FILTER_CHUNK = 40;

const chunkArr = (arr, size) => {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
};

async function attachStoreHistory(client, items) {
  if (!items.length) return items;

  const userIds = new Set();
  const emails = new Set();
  for (const r of items) {
    if (r.user) userIds.add(r.user);
    const rawEmail = String(r.expand?.user?.email || '').trim();
    if (rawEmail) {
      emails.add(rawEmail.toLowerCase());
      emails.add(rawEmail);
      emails.add(rawEmail.toUpperCase());
    }
  }

  const byUser = new Map();
  const byEmail = new Map();
  const addOrder = (map, key, order) => {
    if (!key) return;
    let bucket = map.get(key);
    if (!bucket) {
      bucket = { ids: new Set(), last: null };
      map.set(key, bucket);
    }
    bucket.ids.add(order.id);
    if (order.created && (!bucket.last || order.created > bucket.last)) {
      bucket.last = order.created;
    }
  };

  try {
    const idChunks = chunkArr([...userIds], PAID_FILTER_CHUNK);
    const emailChunks = chunkArr([...emails], PAID_FILTER_CHUNK);
    const batches = Math.max(idChunks.length, emailChunks.length, 1);

    for (let i = 0; i < batches; i += 1) {
      const params = {};
      const parts = [];
      (idChunks[i] || []).forEach((id, idx) => {
        params[`u${idx}`] = id;
        parts.push(`cliente_id = {:u${idx}}`);
      });
      (emailChunks[i] || []).forEach((em, idx) => {
        params[`e${idx}`] = em;
        parts.push(`cliente_email = {:e${idx}}`);
      });
      if (!parts.length) continue;

      const filter = client.filter(parts.join(' || '), params);
      const orders = await client.collection('pedidos').getFullList({
        filter,
        fields: 'id,cliente_id,cliente_email,status,created',
        $autoCancel: false,
      });

      for (const o of orders) {
        if (!isPaidStatus(o.status)) continue;
        addOrder(byUser, o.cliente_id, o);
        addOrder(byEmail, String(o.cliente_email || '').trim().toLowerCase(), o);
      }
    }
  } catch (err) {
    console.error('[admin-drop] attachStoreHistory falhou:', err?.message);
    return items.map((r) => {
      const { expand: _e, ...clean } = r;
      return {
        ...clean,
        has_paid_order: null,
        paid_orders_count: 0,
        last_paid_at: null,
        store_history_available: false,
      };
    });
  }

  return items.map((r) => {
    const email = String(r.expand?.user?.email || '').trim().toLowerCase();
    const u = byUser.get(r.user);
    const e = byEmail.get(email);
    const mergedIds = new Set([...(u?.ids || []), ...(e?.ids || [])]);
    const last = [u?.last, e?.last].filter(Boolean).sort().pop() || null;
    const { expand: _e, ...clean } = r;
    return {
      ...clean,
      has_paid_order: mergedIds.size > 0,
      paid_orders_count: mergedIds.size,
      last_paid_at: last,
      store_history_available: true,
    };
  });
}

router.get('/resellers', requireDropAdmin, wrap(async (req, res) => {
  const client = pb(req);
  const status = String(req.query.status || '').trim();
  if (status && !RESELLER_STATUSES.includes(status)) {
    throw new HttpError(422, 'status inválido');
  }
  const buyer = String(req.query.buyer || '').trim();
  if (buyer && !['paid', 'unpaid'].includes(buyer)) {
    throw new HttpError(422, 'buyer inválido');
  }
  const q = String(req.query.q || '').trim().slice(0, 80);

  const filters = [];
  const params = {};
  if (status) {
    filters.push('status = {:s}');
    params.s = status;
  }
  if (q) {
    filters.push('(full_name ~ {:q} || legal_name ~ {:q} || document_last4 = {:q})');
    params.q = q;
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(500, Math.max(1, parseInt(req.query.perPage, 10) || 200));
  const options = { sort: '-created', expand: 'user', $autoCancel: false };
  if (filters.length) options.filter = client.filter(filters.join(' && '), params);

  const all = await client.collection('drop_resellers').getFullList(options);
  const enriched = await attachStoreHistory(client, all);

  const summary = {
    total: enriched.length,
    paid: enriched.filter((r) => r.has_paid_order === true).length,
    unpaid: enriched.filter((r) => r.has_paid_order === false).length,
    unavailable: enriched.filter((r) => r.has_paid_order === null).length,
  };

  const filtered = buyer
    ? enriched.filter((r) => (buyer === 'paid' ? r.has_paid_order === true : r.has_paid_order === false))
    : enriched;

  const start = (page - 1) * perPage;
  res.set('Cache-Control', 'no-store');
  res.json({
    page,
    perPage,
    totalItems: filtered.length,
    totalPages: Math.max(1, Math.ceil(filtered.length / perPage)),
    summary,
    items: filtered.slice(start, start + perPage),
  });
}));

async function ensurePendingResellerFromUser(client, adminUser, userRecord, extra = {}, requestId = '') {
  if (!userRecord?.id) return { created: false, skipped: true };
  const existing = await client
    .collection('drop_resellers')
    .getFirstListItem(client.filter('user = {:u}', { u: userRecord.id }))
    .catch(() => null);
  if (existing) return { created: false, reseller: existing };

  const rawDoc = String(extra.document || userRecord.cpf_cnpj || userRecord.cpf || userRecord.cnpj || '').replace(/\D/g, '');
  const personType = rawDoc.length === 14 ? 'PJ' : 'PF';
  const fullName = String(extra.fullName || userRecord.name || userRecord.nome || userRecord.email || 'Revendedora B2B')
    .replace(/<[^>]*>/g, '')
    .trim()
    .slice(0, 150);

  const created = await client.collection('drop_resellers').create({
    user: userRecord.id,
    person_type: personType,
    full_name: fullName,
    legal_name: personType === 'PJ' ? fullName : '',
    document_hash: rawDoc ? createHash('sha256').update(rawDoc).digest('hex') : '',
    document_last4: rawDoc ? rawDoc.slice(-4) : '',
    status: 'pending',
    drop_enabled: false,
  });

  await writeAuditLog(client, {
    actor: adminUser.id,
    actorType: 'admin',
    tenant: created.id,
    action: 'reseller.enqueued_from_b2b',
    entityType: 'drop_resellers',
    entityId: created.id,
    before: null,
    after: { status: 'pending', drop_enabled: false, source: 'b2b_wholesale' },
    requestId,
  });

  return { created: true, reseller: created };
}

router.post('/resellers/enqueue-b2b', requireDropAdmin, wrap(async (req, res) => {
  const client = pb(req);
  const { userId, fullName, document } = req.body || {};
  if (!userId) throw new HttpError(422, 'userId é obrigatório');
  const userRecord = await client.collection('users').getOne(String(userId)).catch(() => null);
  if (!userRecord) throw new HttpError(404, 'Usuário não encontrado');
  const out = await ensurePendingResellerFromUser(client, req.adminUser, userRecord, { fullName, document }, rid(req));
  res.status(out.created ? 201 : 200).json({ ok: true, ...out });
}));

router.post('/resellers/sync-b2b', requireDropAdmin, wrap(async (req, res) => {
  const client = pb(req);
  const wholesaleUsers = await client
    .collection('users')
    .getFullList({
      filter: client.filter('tipo_cliente = {:t} || commercial_profile = {:p}', { t: 'revendedor', p: 'reseller' }),
      $autoCancel: false,
    });

  const existing = await client
    .collection('drop_resellers')
    .getFullList({ fields: 'user', $autoCancel: false });
  const existingUsers = new Set(existing.map((r) => r.user));

  let created = 0;
  let alreadyExists = 0;
  const failed = [];
  for (const u of wholesaleUsers) {
    if (existingUsers.has(u.id)) {
      alreadyExists += 1;
      continue;
    }
    try {
      const out = await ensurePendingResellerFromUser(client, req.adminUser, u, {}, rid(req));
      if (out?.created) {
        created += 1;
        existingUsers.add(u.id);
      } else {
        alreadyExists += 1;
      }
    } catch (err) {
      failed.push({ userId: u.id, error: String(err?.message || err).slice(0, 120) });
    }
  }
  res.json({ ok: failed.length === 0, totalWholesale: wholesaleUsers.length, created, alreadyExists, failed });
}));

router.post('/resellers/:id/decision', requireDropAdmin, wrap(async (req, res) => {
  const updated = await decideReseller(pb(req), req.adminUser, req.params.id, req.body, rid(req));
  res.json(updated);
}));

router.post('/resellers/:id/unlock-terms', requireDropAdmin, wrap(async (req, res) => {
  const out = await unlockResellerTerms(pb(req), req.adminUser, req.params.id, req.body, rid(req));
  res.json(out);
}));

router.get('/showcases', requireDropAdmin, wrap(async (req, res) => {
  const client = pb(req);
  const status = String(req.query.status || '').trim();
  const options = { sort: '-created', expand: 'reseller', $autoCancel: false };
  if (status && SHOWCASE_STATUSES.includes(status)) {
    options.filter = client.filter('status = {:s}', { s: status });
  }
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(500, Math.max(1, parseInt(req.query.perPage, 10) || 200));
  const result = await client.collection('drop_showcases').getList(page, perPage, options);
  res.json(result);
}));

router.get('/ranking', requireDropAdmin, wrap(async (req, res) => {
  const period = String(req.query.period || 'all').trim();
  const sortBy = String(req.query.sortBy || 'revenue').trim();
  res.set('Cache-Control', 'no-store');
  res.json(await getAdminDropRanking(pb(req), { period, sortBy }));
}));

const AUDIT_ACTOR_TYPES = ['admin', 'reseller', 'customer', 'system'];

router.get('/audit', requireDropAdmin, wrap(async (req, res) => {
  const client = pb(req);
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(100, Math.max(1, parseInt(req.query.perPage, 10) || 50));
  const actorType = String(req.query.actor_type || '').trim();
  const options = { sort: '-created', $autoCancel: false };
  if (actorType && AUDIT_ACTOR_TYPES.includes(actorType)) {
    options.filter = client.filter('actor_type = {:t}', { t: actorType });
  }
  const result = await client.collection('drop_audit_logs').getList(page, perPage, options);

  // Enriquecimento somente leitura para exibir nomes reais (revendedora, admin, vitrine, pedido)
  const [adminsList, usersList, resellersList, showcasesList, settingsList] = await Promise.all([
    client.collection('usuarios').getFullList({ fields: 'id,nome,email', $autoCancel: false }).catch(() => []),
    client.collection('users').getFullList({ fields: 'id,name,email', $autoCancel: false }).catch(() => []),
    client.collection('drop_resellers').getFullList({ fields: 'id,user,full_name,legal_name', $autoCancel: false }).catch(() => []),
    client.collection('drop_showcases').getFullList({ fields: 'id,reseller,slug', $autoCancel: false }).catch(() => []),
    client.collection('drop_showcase_settings').getFullList({ fields: 'id,showcase,display_name', $autoCancel: false }).catch(() => []),
  ]);

  const adminById = new Map(adminsList.map((a) => [a.id, a.nome || a.email || a.id]));
  const userById = new Map(usersList.map((u) => [u.id, u.name || u.email || u.id]));
  const resellerById = new Map(resellersList.map((r) => [r.id, r]));
  const resellerByUser = new Map(resellersList.map((r) => [r.user, r]));
  const showcaseById = new Map(showcasesList.map((s) => [s.id, s]));
  const showcaseByReseller = new Map(showcasesList.map((s) => [s.reseller, s]));
  const settingsByShowcase = new Map(settingsList.map((st) => [st.showcase, st]));

  const resellerNameOf = (r) => r?.full_name?.trim() || r?.legal_name?.trim() || (r?.user ? userById.get(r.user) : '') || '';

  const orderIds = [...new Set(
    result.items.filter((i) => i.entity_type === 'pedidos' && i.entity_id).map((i) => i.entity_id),
  )];
  const orderById = new Map();
  if (orderIds.length > 0) {
    await Promise.all(
      orderIds.map(async (oid) => {
        const ord = await client.collection('pedidos').getOne(oid, {
          fields: 'id,numero_pedido,cliente_nome,drop_reseller',
          $autoCancel: false,
        }).catch(() => null);
        if (ord) orderById.set(oid, ord);
      }),
    );
  }

  const enrichedItems = result.items.map((l) => {
    let actorName = l.actor || '';
    if (l.actor_type === 'system') {
      actorName = 'Sistema automático';
    } else if (l.actor_type === 'admin') {
      actorName = adminById.get(l.actor) || l.actor || 'Admin';
    } else if (l.actor_type === 'reseller') {
      const r = resellerById.get(l.actor) || resellerByUser.get(l.actor) || resellerById.get(l.tenant);
      actorName = resellerNameOf(r) || userById.get(l.actor) || l.actor || 'Revendedora';
    } else if (l.actor_type === 'customer') {
      actorName = l.actor || 'Cliente';
    }

    const tenantReseller = resellerById.get(l.tenant) || resellerByUser.get(l.tenant)
      || (l.entity_type === 'drop_resellers' ? resellerById.get(l.entity_id) : null)
      || (l.entity_type === 'drop_showcases' ? resellerById.get(showcaseById.get(l.entity_id)?.reseller) : null)
      || (l.entity_type === 'pedidos' ? resellerById.get(orderById.get(l.entity_id)?.drop_reseller) : null);

    const resellerName = resellerNameOf(tenantReseller) || null;
    const sc = (l.entity_type === 'drop_showcases' ? showcaseById.get(l.entity_id) : null)
      || (tenantReseller ? showcaseByReseller.get(tenantReseller.id) : null);
    const scSettings = sc ? settingsByShowcase.get(sc.id) : null;
    const showcaseName = scSettings?.display_name?.trim() || null;
    const showcaseSlug = sc?.slug || null;

    let entityLabel = '';
    if (l.entity_type === 'drop_showcases') {
      entityLabel = showcaseName
        ? `Vitrine ${showcaseName}${showcaseSlug ? ` (/v/${showcaseSlug})` : ''}`
        : (showcaseSlug ? `Vitrine /v/${showcaseSlug}` : 'Vitrine');
    } else if (l.entity_type === 'drop_resellers') {
      entityLabel = resellerName ? `Cadastro de ${resellerName}` : 'Cadastro de revendedora';
    } else if (l.entity_type === 'pedidos') {
      const ord = orderById.get(l.entity_id);
      entityLabel = ord?.numero_pedido ? `Pedido ${ord.numero_pedido}` : 'Pedido Drop';
    } else if (l.entity_type === 'drop_payout_requests') {
      entityLabel = resellerName ? `Saque PIX — ${resellerName}` : 'Solicitação de saque PIX';
    } else if (l.entity_type === 'drop_catalog_publications') {
      entityLabel = showcaseName ? `Catálogo — ${showcaseName}` : 'Catálogo da vitrine';
    } else if (l.entity_type === 'drop_platform_settings') {
      entityLabel = 'Configurações da Plataforma';
    } else if (l.entity_type === 'drop_price_rules' || l.entity_type === 'drop_price_rule_versions') {
      entityLabel = resellerName ? `Regra de preço — ${resellerName}` : 'Regra de preço';
    } else {
      entityLabel = l.entity_type || 'Registro';
    }

    return {
      ...l,
      actor_name: actorName,
      reseller_name: resellerName,
      showcase_name: showcaseName,
      showcase_slug: showcaseSlug,
      entity_label: entityLabel,
    };
  });

  res.json({ ...result, items: enrichedItems });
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

router.get('/settings', requireDropAdmin, wrap(async (req, res) => {
  res.json(await getFinancialSettings(pb(req)));
}));

router.put('/settings', requireDropAdmin, wrap(async (req, res) => {
  res.json(await updateFinancialSettings(pb(req), req.adminUser, req.body || {}, rid(req)));
}));

router.get('/payouts', requireDropAdmin, wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(500, Math.max(1, parseInt(req.query.perPage, 10) || 200));
  const status = String(req.query.status || '').trim() || undefined;
  res.json(await listPayouts(pb(req), { status, page, perPage }));
}));

router.post('/payouts/:id/decision', requireDropAdmin, wrap(async (req, res) => {
  res.json(await decidePayout(pb(req), req.adminUser, req.params.id, req.body || {}, rid(req)));
}));

router.get('/payouts/:id/pix-key', requireDropAdmin, wrap(async (req, res) => {
  const data = await revealPayoutPixKey(pb(req), req.adminUser, req.params.id, rid(req));
  res.set('Cache-Control', 'no-store');
  res.json(data);
}));

router.post('/wallets/:resellerId/compensate', requireDropAdmin, wrap(async (req, res) => {
  const amountCents = req.body?.amountCents ?? req.body?.amount_cents;
  const reason = req.body?.reason || '';
  const entry = await compensateNegativeBalance(
    pb(req),
    req.adminUser,
    { resellerId: req.params.resellerId, amountCents, reason },
    rid(req),
  );
  res.status(201).json(entry);
}));

router.get('/orders', requireDropAdmin, wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(500, Math.max(1, parseInt(req.query.perPage, 10) || 200));
  const status = String(req.query.status || '').trim() || undefined;
  const staleOnly = req.query.staleOnly === 'true' || req.query.staleOnly === '1';
  res.json(await listDropOrdersForAdmin(pb(req), { status, staleOnly, page, perPage }));
}));

router.post('/orders/sync-tracking', requireDropAdmin, wrap(async (req, res) => {
  res.json(await syncShippedDropOrdersTracking(pb(req), {}, rid(req)));
}));

router.post('/orders/:id/ship', requireDropAdmin, wrap(async (req, res) => {
  res.json(await markDropOrderShipped(pb(req), req.adminUser, req.params.id, req.body || {}, rid(req)));
}));

router.post('/orders/:id/deliver', requireDropAdmin, wrap(async (req, res) => {
  res.json(await confirmDropOrderDelivery(pb(req), req.adminUser, req.params.id, req.body || {}, rid(req)));
}));

router.get('/domains', requireDropAdmin, wrap(async (req, res) => {
  const status = String(req.query.status || '').trim() || undefined;
  res.json({ items: await listCustomDomainsAdmin(pb(req), { status }) });
}));

router.post('/domains/:id/auto-configure', requireDropAdmin, wrap(async (req, res) => {
  res.json(await autoConfigureAndActivateDomain(
    pb(req),
    req.adminUser,
    req.params.id,
    { forceActivate: !!req.body?.forceActivate },
    rid(req),
  ));
}));

router.post('/domains/:id/decision', requireDropAdmin, wrap(async (req, res) => {
  res.json(await decideCustomDomainAdmin(
    pb(req),
    req.adminUser,
    req.params.id,
    { action: req.body?.action, reason: req.body?.reason },
    rid(req),
  ));
}));

// Biblioteca de Banners Prontos (Admin Drop)
router.get('/banner-presets', requireDropAdmin, wrap(async (req, res) => {
  const slotType = String(req.query.slot_type || '').trim();
  const campaign = String(req.query.campaign || '').trim();
  const items = await listBannerPresets(pb(req), { slotType, campaign, activeOnly: false });
  res.json({ items });
}));

router.post('/banner-presets', requireDropAdmin, wrap(async (req, res) => {
  const { title, slot_type, campaign, sort_order, active, mimeType, filename, dataBase64 } = req.body || {};
  if (typeof dataBase64 !== 'string' || !dataBase64.trim()) {
    throw new HttpError(422, 'Imagem (dataBase64) é obrigatória.');
  }
  const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',').pop() : dataBase64;
  if (cleanB64.length > 7 * 1024 * 1024) {
    throw new HttpError(413, 'Arquivo de banner excede o limite de 5 MB.');
  }
  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw new HttpError(413, 'Arquivo de banner excede o limite de 5 MB.');
  }
  const created = await createBannerPreset(
    pb(req),
    req.adminUser,
    { title, slot_type, campaign, sort_order, active, buffer, filename, mimeType },
    rid(req),
  );
  res.status(201).json(created);
}));

router.patch('/banner-presets/:id', requireDropAdmin, wrap(async (req, res) => {
  const updated = await updateBannerPreset(pb(req), req.adminUser, req.params.id, req.body || {}, rid(req));
  res.json(updated);
}));

router.delete('/banner-presets/:id', requireDropAdmin, wrap(async (req, res) => {
  const out = await deleteBannerPreset(pb(req), req.adminUser, req.params.id, rid(req));
  res.json(out);
}));

export default router;
