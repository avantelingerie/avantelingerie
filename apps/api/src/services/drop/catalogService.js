import defaultPb from '../../utils/pocketbaseClient.js';
import { writeAuditLog } from './auditService.js';
import { HttpError } from './showcaseService.js';
import { resolvePrice, toCents, isVersionActiveAt } from './pricingEngine.js';
import { signPriceToken } from './priceTokenService.js';

const SCOPES = ['platform', 'showcase', 'category', 'product', 'variant'];
const CALCS = ['markup', 'margin', 'fixed_price', 'campaign'];
const RESELLER_SCOPES = ['showcase', 'category', 'product', 'variant'];
const PUB_STATUSES = ['active', 'hidden'];

export const isEligibleForDrop = (p) => !!p && p.status !== false && !p.is_mimo && !p.is_digital;

const MEDIA_PASSTHROUGH = /^(https?:\/\/|\/|data:)/i;

export function resolveMediaUrl(collection, recordId, val) {
  if (typeof val !== 'string') return '';
  const v = val.trim();
  if (!v) return '';
  if (MEDIA_PASSTHROUGH.test(v)) return v;
  if (!recordId) return '';
  return `/hcgi/platform/api/files/${collection}/${recordId}/${encodeURIComponent(v)}`;
}

const toArray = (x) => (Array.isArray(x) ? x : x ? [x] : []);

export function resolveProductImages(product) {
  if (!product) return { imagem_principal: '', imagens: [] };
  const raw = [
    ...toArray(product.imagem_principal),
    ...toArray(product.image),
    ...toArray(product.imagens),
  ];
  const seen = new Set();
  const urls = [];
  for (const item of raw) {
    const url = resolveMediaUrl('products', product.id, item);
    if (url && !seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }
  return { imagem_principal: urls[0] || '', imagens: urls };
}

/**
 * Resolve a imagem de uma variação.
 * Na Avante, v.imagem_url armazena filename pertencente à coleção 'products' (products/{product.id}/{filename}).
 * v.imagem é o campo de arquivo próprio da coleção 'variacoes'.
 */
export function resolveVariantImage(product, variant) {
  if (!variant) return '';
  if (variant.imagem_url) {
    const fromProduct = resolveMediaUrl('products', product?.id, variant.imagem_url);
    if (fromProduct) return fromProduct;
  }
  if (variant.imagem && variant.id) {
    const fromVariant = resolveMediaUrl('variacoes', variant.id, variant.imagem);
    if (fromVariant) return fromVariant;
  }
  return '';
}

const one = (pb, col, filter, params) =>
  pb.collection(col).getFirstListItem(pb.filter(filter, params)).catch(() => null);

export async function loadActiveRulesForShowcase(pb = defaultPb, showcaseId) {
  const rules = await pb.collection('drop_price_rules').getFullList({
    filter: pb.filter("showcase = {:s} || scope_type = 'platform'", { s: showcaseId }),
  });
  if (!rules.length) return [];
  const versions = await pb.collection('drop_price_rule_versions').getFullList({
    filter: "status = 'active' || status = 'scheduled'",
  });
  const ids = new Set(rules.map((r) => r.id));
  const byRule = new Map();
  for (const v of versions) {
    if (!ids.has(v.rule)) continue;
    if (!byRule.has(v.rule)) byRule.set(v.rule, []);
    byRule.get(v.rule).push(v);
  }
  return rules.map((r) => ({ ...r, versions: byRule.get(r.id) || [] }));
}

export async function listRulesWithVersions(pb = defaultPb, { showcaseId = null, platformOnly = false } = {}) {
  const filter = platformOnly
    ? "scope_type = 'platform'"
    : showcaseId
      ? pb.filter('showcase = {:s}', { s: showcaseId })
      : '';
  const rules = await pb.collection('drop_price_rules').getFullList(filter ? { filter, sort: '-created' } : { sort: '-created' });
  if (!rules.length) return [];
  const versions = await pb.collection('drop_price_rule_versions').getFullList({ sort: '-version' });
  const ids = new Set(rules.map((r) => r.id));
  const byRule = new Map();
  for (const v of versions) {
    if (!ids.has(v.rule)) continue;
    if (!byRule.has(v.rule)) byRule.set(v.rule, []);
    byRule.get(v.rule).push(v);
  }
  return rules.map((r) => ({ ...r, versions: byRule.get(r.id) || [] }));
}

function validateRuleInput(i) {
  if (!SCOPES.includes(i.scope_type)) throw new HttpError(422, 'scope_type inválido');
  if (!CALCS.includes(i.calculation_type)) throw new HttpError(422, 'calculation_type inválido');
  const v = Number(i.value);
  if (!Number.isFinite(v) || v < 0) throw new HttpError(422, 'value inválido');
  if (i.calculation_type === 'margin' && v >= 0.95) throw new HttpError(422, 'margin deve ser < 0.95');
  if (['fixed_price', 'campaign'].includes(i.calculation_type) && !Number.isInteger(v)) {
    throw new HttpError(422, 'value deve ser inteiro em centavos');
  }
  const min = Number(i.min_price || 0);
  const max = Number(i.max_price || 0);
  if (min < 0 || max < 0 || (max > 0 && max < min)) throw new HttpError(422, 'min/max inválidos');
  if (i.scope_type !== 'platform' && i.scope_type !== 'showcase' && !i.scope_ref) {
    throw new HttpError(422, 'scope_ref é obrigatório');
  }
}

export async function upsertPriceRule(pb = defaultPb, input, requestId) {
  const {
    actor, actorType, showcaseId, scope_type, scope_ref, priority = 0, calculation_type,
    value, min_price = 0, max_price = 0, valid_from, valid_until, activateNow = false, reason = '',
  } = input;
  validateRuleInput(input);

  if (actorType === 'reseller') {
    if (!RESELLER_SCOPES.includes(scope_type) || calculation_type === 'campaign') {
      throw new HttpError(403, 'Revendedora não pode criar regras de plataforma/campanha');
    }
    if (!showcaseId) throw new HttpError(422, 'Crie a vitrine antes de definir preços');
  }

  const effShowcase = scope_type === 'platform' ? '' : showcaseId || '';
  const effRef = scope_type === 'showcase' ? showcaseId : scope_ref || '';

  let rule = await one(
    pb, 'drop_price_rules',
    'scope_type = {:t} && scope_ref = {:r} && showcase = {:s}',
    { t: scope_type, r: effRef, s: effShowcase },
  );
  if (!rule) {
    rule = await pb.collection('drop_price_rules').create({
      scope_type, scope_ref: effRef, showcase: effShowcase, priority: Number(priority) || 0,
    });
  } else if (Number(priority) !== rule.priority) {
    rule = await pb.collection('drop_price_rules').update(rule.id, { priority: Number(priority) || 0 });
  }

  const existing = await pb.collection('drop_price_rule_versions').getFullList({
    filter: pb.filter('rule = {:r}', { r: rule.id }), sort: '-version',
  });
  const nextVersion = (existing[0]?.version || 0) + 1;
  let status = 'draft';
  if (activateNow) status = valid_from && new Date(valid_from).getTime() > Date.now() ? 'scheduled' : 'active';

  if (status === 'active') {
    for (const old of existing.filter((x) => x.status === 'active')) {
      await pb.collection('drop_price_rule_versions').update(old.id, { status: 'expired' });
    }
  }
  const ver = await pb.collection('drop_price_rule_versions').create({
    rule: rule.id, version: nextVersion, calculation_type, value: Number(value),
    min_price: Number(min_price) || 0, max_price: Number(max_price) || 0,
    valid_from: valid_from || '', valid_until: valid_until || '', status,
    created_by: String(actor || ''), reason: String(reason || '').slice(0, 300),
  });

  await writeAuditLog(pb, {
    actor, actorType, tenant: showcaseId || '', action: 'price_rule.upsert',
    entityType: 'drop_price_rule_versions', entityId: ver.id, before: null,
    after: { rule: rule.id, scope_type, scope_ref: effRef, version: nextVersion, calculation_type, value: Number(value), status, reason },
    requestId,
  });
  return { rule, version: ver };
}

export async function activateRuleVersion(pb = defaultPb, { actor, actorType, tenant, versionId, targetStatus, reason = '' }, requestId) {
  if (!['active', 'scheduled', 'cancelled', 'expired'].includes(targetStatus)) {
    throw new HttpError(422, 'targetStatus inválido');
  }
  const before = await pb.collection('drop_price_rule_versions').getOne(versionId).catch(() => null);
  if (!before) throw new HttpError(404, 'Versão não encontrada');
  const rule = await pb.collection('drop_price_rules').getOne(before.rule);

  if (actorType === 'reseller') {
    if (rule.showcase !== tenant) throw new HttpError(403, 'Regra não pertence à sua vitrine');
    if (rule.scope_type === 'platform' || before.calculation_type === 'campaign') {
      throw new HttpError(403, 'Operação não permitida');
    }
  }
  if (['expired', 'cancelled'].includes(before.status)) throw new HttpError(409, 'Versão já finalizada');

  if (targetStatus === 'active') {
    const siblings = await pb.collection('drop_price_rule_versions').getFullList({
      filter: pb.filter("rule = {:r} && status = 'active' && id != {:i}", { r: rule.id, i: versionId }),
    });
    for (const s of siblings) await pb.collection('drop_price_rule_versions').update(s.id, { status: 'expired' });
  }
  const after = await pb.collection('drop_price_rule_versions').update(versionId, { status: targetStatus });
  await writeAuditLog(pb, {
    actor, actorType, tenant: rule.showcase || '', action: `price_rule.${targetStatus}`,
    entityType: 'drop_price_rule_versions', entityId: versionId,
    before: { status: before.status }, after: { status: after.status, reason }, requestId,
  });
  return after;
}

function extractPlatformGuardrails(rules, nowMs) {
  let platformFloorCents = 0;
  let platformCeilingCents = 0;
  for (const r of rules || []) {
    if (r.scope_type !== 'platform') continue;
    const activeVers = (r.versions || []).filter((v) => isVersionActiveAt(v, nowMs) && v.calculation_type !== 'campaign');
    for (const v of activeVers) {
      if (v.min_price > platformFloorCents) platformFloorCents = v.min_price;
      if (v.max_price > 0 && (platformCeilingCents === 0 || v.max_price < platformCeilingCents)) {
        platformCeilingCents = v.max_price;
      }
    }
  }
  return { platformFloorCents, platformCeilingCents };
}

async function loadPricingContext(pb, variantId) {
  const variant = await pb.collection('variacoes').getOne(variantId).catch(() => null);
  if (!variant) throw new HttpError(404, 'Variação não encontrada');
  const product = await pb.collection('products').getOne(variant.produto_id).catch(() => null);
  if (!product || !isEligibleForDrop(product) || variant.status === false) {
    throw new HttpError(422, 'Item não elegível para o Drop');
  }
  return { variant, product };
}

export function baseCostCents(variant, product = null) {
  const dropCents = toCents(variant?.preco_drop);
  if (dropCents > 0) return dropCents;
  const wholesaleVar = toCents(variant?.preco_atacado);
  if (wholesaleVar > 0) return wholesaleVar;
  const wholesaleProd = toCents(product?.price_wholesale);
  return wholesaleProd > 0 ? wholesaleProd : 0;
}

export function priceVariant({ variant, product, showcaseId, rules, now }) {
  const base = baseCostCents(variant, product);
  if (!(base > 0)) return null;
  const nowMs = typeof now === 'number' ? now : new Date(now).getTime();
  const { platformFloorCents, platformCeilingCents } = extractPlatformGuardrails(rules, nowMs);
  return resolvePrice({
    basePriceCents: base,
    productId: product.id,
    variantId: variant.id,
    categoryId: product.categoria_id,
    showcaseId,
    rules,
    recommendedPriceCents: toCents(variant.preco),
    platformFloorCents,
    platformCeilingCents,
    now: nowMs,
  });
}

export async function simulatePricing(pb = defaultPb, { showcaseId, variantId, overrideRule, now = Date.now() }) {
  const { variant, product } = await loadPricingContext(pb, variantId);
  let rules = await loadActiveRulesForShowcase(pb, showcaseId);
  if (overrideRule) {
    validateRuleInput(overrideRule);
    rules = [...rules, {
      id: '__sim__',
      scope_type: overrideRule.scope_type,
      scope_ref: overrideRule.scope_type === 'showcase' ? showcaseId : (overrideRule.scope_ref || variantId),
      showcase: showcaseId,
      priority: 9999,
      versions: [{
        id: '__simv__',
        version: 9999,
        status: 'active',
        calculation_type: overrideRule.calculation_type,
        value: Number(overrideRule.value),
        min_price: Number(overrideRule.min_price || 0),
        max_price: Number(overrideRule.max_price || 0),
      }],
    }];
  }
  const priced = priceVariant({ variant, product, showcaseId, rules, now });
  if (!priced) throw new HttpError(422, 'Variação sem preco_drop definido');
  return priced;
}

export async function listMyCatalog(pb = defaultPb, reseller) {
  const showcase = await one(pb, 'drop_showcases', 'reseller = {:r}', { r: reseller.id });
  if (!showcase) return { showcase: null, items: [], eligibleProducts: [] };
  const [pubs, products, variants, rules, categories] = await Promise.all([
    pb.collection('drop_catalog_publications').getFullList({
      filter: pb.filter('showcase = {:s}', { s: showcase.id }),
      sort: 'sort_order,-created',
    }),
    pb.collection('products').getFullList({ sort: '-created' }),
    pb.collection('variacoes').getFullList({ sort: 'sku' }),
    loadActiveRulesForShowcase(pb, showcase.id),
    pb.collection('categorias').getFullList().catch(() => []),
  ]);
  const eligible = products.filter(isEligibleForDrop);
  const pubMap = new Map(pubs.map((p) => [p.product, p]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.nome || c.name || '']));
  const variantsByProduct = new Map();
  for (const v of variants) {
    if (v.status === false) continue;
    if (!variantsByProduct.has(v.produto_id)) variantsByProduct.set(v.produto_id, []);
    variantsByProduct.get(v.produto_id).push(v);
  }
  const now = Date.now();
  const items = eligible.map((prod) => {
    const pub = pubMap.get(prod.id) || {
      product: prod.id,
      status: 'active',
      sort_order: 0,
      default_active: true,
    };
    const { imagem_principal, imagens } = resolveProductImages(prod);
    const prodVars = (variantsByProduct.get(prod.id) || []).map((v) => ({
      id: v.id,
      sku: v.sku,
      cor: v.cor,
      tamanho: v.tamanho,
      estoque: v.estoque || 0,
      preco_drop: Number(v.preco_drop) > 0 ? Number(v.preco_drop) : (Number(v.preco_atacado) > 0 ? Number(v.preco_atacado) : Number(prod.price_wholesale) || 0),
      imagem_url: resolveVariantImage(prod, v),
      pricing: priceVariant({ variant: v, product: prod, showcaseId: showcase.id, rules, now }),
    }));
    return {
      product: {
        id: prod.id,
        name: prod.name || prod.nome || '',
        categoria_id: prod.categoria_id || '',
        categoria_nome: categoryMap.get(prod.categoria_id) || '',
        imagem_principal,
        imagens,
      },
      publication: pub,
      variants: prodVars,
    };
  });
  return { showcase, items };
}

export async function upsertCatalogPublication(
  pb = defaultPb,
  reseller,
  { productId, status = 'active', sort_order = 0, title_override = '', description_override = '' },
  requestId,
) {
  if (!PUB_STATUSES.includes(status)) throw new HttpError(422, 'status deve ser active ou hidden');
  const product = await pb.collection('products').getOne(productId).catch(() => null);
  if (!product) throw new HttpError(404, 'Produto não encontrado');
  if (!isEligibleForDrop(product)) throw new HttpError(422, 'Produto não elegível para o Drop');
  const showcase = await one(pb, 'drop_showcases', 'reseller = {:r}', { r: reseller.id });
  if (!showcase) throw new HttpError(404, 'Crie a vitrine antes de publicar produtos');

  const data = {
    showcase: showcase.id,
    product: productId,
    status,
    sort_order: Number(sort_order) || 0,
    title_override: String(title_override || '').slice(0, 150),
    description_override: String(description_override || '').slice(0, 500),
  };
  const current = await one(pb, 'drop_catalog_publications', 'showcase = {:s} && product = {:p}', { s: showcase.id, p: productId });
  const rec = current
    ? await pb.collection('drop_catalog_publications').update(current.id, data)
    : await pb.collection('drop_catalog_publications').create(data);

  await writeAuditLog(pb, {
    actor: reseller.user,
    actorType: 'reseller',
    tenant: reseller.id,
    action: current ? 'catalog.update' : 'catalog.create',
    entityType: 'drop_catalog_publications',
    entityId: rec.id,
    before: current ? { status: current.status, sort_order: current.sort_order } : null,
    after: { product: productId, status: rec.status, sort_order: rec.sort_order },
    requestId,
  });
  return rec;
}

export async function submitShowcaseForReview(pb = defaultPb, reseller, requestId) {
  const showcase = await one(pb, 'drop_showcases', 'reseller = {:r}', { r: reseller.id });
  if (!showcase) throw new HttpError(404, 'Crie a vitrine antes de enviar para revisão');
  if (!['draft', 'paused'].includes(showcase.status)) {
    throw new HttpError(409, `Vitrine em status "${showcase.status}" não pode ser enviada para revisão`);
  }
  const settings = await one(pb, 'drop_showcase_settings', 'showcase = {:s}', { s: showcase.id });
  if (!settings || !settings.display_name) {
    throw new HttpError(422, 'Configure o nome e tema da vitrine antes de enviar para revisão');
  }
  const updated = await pb.collection('drop_showcases').update(showcase.id, { status: 'in_review' });
  await writeAuditLog(pb, {
    actor: reseller.user,
    actorType: 'reseller',
    tenant: reseller.id,
    action: 'showcase.submit_review',
    entityType: 'drop_showcases',
    entityId: showcase.id,
    before: { status: showcase.status },
    after: { status: 'in_review' },
    requestId,
  });
  return updated;
}

export async function moderateShowcase(pb = defaultPb, adminUser, showcaseId, { action, reason = '' }, requestId) {
  const map = { publish: 'published', pause: 'paused', suspend: 'suspended' };
  const target = map[action];
  if (!target) throw new HttpError(422, 'action deve ser publish, pause ou suspend');
  const cleanReason = String(reason || '').trim().slice(0, 500);
  if (!cleanReason) throw new HttpError(422, 'reason é obrigatório');

  const before = await pb.collection('drop_showcases').getOne(showcaseId).catch(() => null);
  if (!before) throw new HttpError(404, 'Vitrine não encontrada');

  const patch = { status: target, paused_reason: target === 'published' ? '' : cleanReason };
  if (target === 'published') patch.published_at = new Date().toISOString();

  const after = await pb.collection('drop_showcases').update(showcaseId, patch);
  await writeAuditLog(pb, {
    actor: adminUser.id,
    actorType: 'admin',
    tenant: before.reseller,
    action: `showcase.${action}`,
    entityType: 'drop_showcases',
    entityId: showcaseId,
    before: { status: before.status },
    after: { status: after.status, reason: cleanReason },
    requestId,
  });
  return after;
}

export async function resolvePublicShowcase(pb = defaultPb, slug) {
  const normalized = String(slug || '').trim().toLowerCase();
  if (!normalized) throw new HttpError(404, 'Vitrine não encontrada');
  const showcase = await one(pb, 'drop_showcases', "slug = {:s} && status = 'published'", { s: normalized });
  if (!showcase) throw new HttpError(404, 'Vitrine não encontrada');
  const settings = await one(pb, 'drop_showcase_settings', 'showcase = {:s}', { s: showcase.id });
  return {
    showcase: { id: showcase.id, slug: showcase.slug, published_at: showcase.published_at },
    settings: settings
      ? {
          id: settings.id,
          display_name: settings.display_name,
          description: settings.description || '',
          logo: settings.logo || '',
          banner: settings.banner || '',
          banner_2: settings.banner_2 || '',
          banner_3: settings.banner_3 || '',
          theme_json: settings.theme_json || null,
          contact_json: settings.contact_json || {},
          legal_display_json: settings.legal_display_json || {},
        }
      : null,
  };
}

function sanitizeWhiteLabelText(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  return s
    .replace(/\b(?:da|na|pela|com a)\s+avante\s+lingerie\b/gi, '')
    .replace(/\bavante\s+lingerie\b/gi, 'nossa loja')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,;!?])/g, '$1')
    .trim();
}

export async function getPublicCatalog(pb = defaultPb, slug, { now = Date.now() } = {}) {
  const resolved = await resolvePublicShowcase(pb, slug);
  const showcaseId = resolved.showcase.id;
  const [pubs, rules, products, variants, categories] = await Promise.all([
    pb.collection('drop_catalog_publications').getFullList({
      filter: pb.filter('showcase = {:s}', { s: showcaseId }),
      sort: 'sort_order,-created',
    }),
    loadActiveRulesForShowcase(pb, showcaseId),
    pb.collection('products').getFullList({ sort: '-created' }),
    pb.collection('variacoes').getFullList(),
    pb.collection('categorias').getFullList().catch(() => []),
  ]);

  const pubByProduct = new Map(pubs.map((p) => [p.product, p]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.nome || c.name || '']));
  const variantsByProduct = new Map();
  for (const v of variants) {
    if (v.status === false) continue;
    if (!variantsByProduct.has(v.produto_id)) variantsByProduct.set(v.produto_id, []);
    variantsByProduct.get(v.produto_id).push(v);
  }

  // Todos os produtos elegíveis entram ativos por padrão; revendedora apenas oculta ('hidden') o que não quiser.
  const eligibleProducts = products.filter((prod) => {
    if (!isEligibleForDrop(prod)) return false;
    const pub = pubByProduct.get(prod.id);
    return !pub || pub.status !== 'hidden';
  });

  eligibleProducts.sort((a, b) => {
    const sa = pubByProduct.get(a.id)?.sort_order || 0;
    const sb = pubByProduct.get(b.id)?.sort_order || 0;
    return sa - sb;
  });

  const items = [];
  for (const product of eligibleProducts) {
    const pub = pubByProduct.get(product.id) || {};
    const images = resolveProductImages(product);
    const pricedVariants = [];
    for (const v of variantsByProduct.get(product.id) || []) {
      const priced = priceVariant({ variant: v, product, showcaseId, rules, now });
      if (!priced) continue;
      const price_token = signPriceToken({
        sid: showcaseId,
        pid: product.id,
        vid: v.id,
        sale_price: priced.sale_price,
        base_price: priced.base_price,
        rid: priced.rule_id,
        rvid: priced.rule_version_id,
      });
      pricedVariants.push({
        id: v.id,
        sku: v.sku,
        cor: v.cor,
        tamanho: v.tamanho,
        estoque: v.estoque || 0,
        imagem_url: resolveVariantImage(product, v),
        sale_price: priced.sale_price,
        price_token,
      });
    }
    if (!pricedVariants.length) continue;
    const descGeral = sanitizeWhiteLabelText(pub.description_override || product.desc_geral || '');
    items.push({
      product_id: product.id,
      name: pub.title_override || product.name || product.nome || '',
      description: descGeral,
      desc_geral: descGeral,
      desc_tecido: sanitizeWhiteLabelText(product.desc_tecido || ''),
      desc_modelagem: sanitizeWhiteLabelText(product.desc_modelagem || ''),
      desc_cuidados: sanitizeWhiteLabelText(product.desc_cuidados || ''),
      desc_diferenciais: sanitizeWhiteLabelText(product.desc_diferenciais || ''),
      desc_compra_segura: sanitizeWhiteLabelText(product.desc_compra_segura || ''),
      categoria_id: product.categoria_id || '',
      categoria_nome: categoryMap.get(product.categoria_id) || '',
      imagem_principal: images.imagem_principal,
      imagens: images.imagens,
      badge_desconto: Number(product.badge_desconto || product.discount_percentage) || 0,
      preco_antigo_cents: Math.round((Number(product.preco_antigo || product.original_price) || 0) * 100),
      sort_order: pub.sort_order || 0,
      variants: pricedVariants,
    });
  }
  return { showcase: resolved.showcase, items };
}
