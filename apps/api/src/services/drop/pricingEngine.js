export const halfUp = (n) => Math.floor(Number(n) + 0.5);
export const toCents = (reais) => halfUp(Number(reais || 0) * 100);

const toMs = (d) => (d ? new Date(d).getTime() : null);

export function isVersionActiveAt(v, nowMs = Date.now()) {
  if (!v || !['active', 'scheduled'].includes(v.status)) return false;
  const from = toMs(v.valid_from);
  const until = toMs(v.valid_until);
  if (from != null && !Number.isNaN(from) && nowMs < from) return false;
  if (until != null && !Number.isNaN(until) && nowMs >= until) return false;
  if (v.status === 'scheduled' && (from == null || Number.isNaN(from))) return false;
  return true;
}

function currentVersion(rule, nowMs) {
  return (rule.versions || [])
    .filter((v) => isVersionActiveAt(v, nowMs))
    .sort((a, b) => (b.version || 0) - (a.version || 0))[0] || null;
}

function candidates(rules, nowMs, pred) {
  const out = [];
  for (const rule of rules || []) {
    if (!pred(rule)) continue;
    const version = currentVersion(rule, nowMs);
    if (version) out.push({ rule, version });
  }
  out.sort(
    (a, b) =>
      (b.rule.priority || 0) - (a.rule.priority || 0) ||
      (b.version.version || 0) - (a.version.version || 0),
  );
  return out[0] || null;
}

function selectRule({ rules, productId, variantId, categoryId, showcaseId, nowMs }) {
  const mine = (r) => r.showcase === showcaseId;
  const steps = [
    (r) => r.scope_type === 'platform' && r.versions?.some((v) => v.calculation_type === 'campaign'),
    (r) => mine(r) && r.scope_type === 'variant' && r.scope_ref === variantId,
    (r) => mine(r) && r.scope_type === 'product' && r.scope_ref === productId,
    (r) => mine(r) && r.scope_type === 'category' && r.scope_ref === categoryId,
    (r) => mine(r) && r.scope_type === 'showcase',
    (r) => r.scope_type === 'platform' && !r.versions?.some((v) => v.calculation_type === 'campaign'),
  ];
  for (let i = 0; i < steps.length; i++) {
    let hit = candidates(rules, nowMs, steps[i]);
    if (i === 0 && hit && hit.version.calculation_type !== 'campaign') hit = null;
    if (i === 5 && hit && hit.version.calculation_type === 'campaign') hit = null;
    if (hit) return hit;
  }
  return null;
}

export function resolvePrice({
  basePriceCents,
  productId,
  variantId,
  categoryId,
  showcaseId,
  rules = [],
  recommendedPriceCents = 0,
  protectedCostCents = 0,
  platformFloorCents = 0,
  platformCeilingCents = 0,
  now = Date.now(),
}) {
  const nowMs = typeof now === 'number' ? now : new Date(now).getTime();
  const base = halfUp(basePriceCents);
  if (!(base > 0)) throw new Error('INVALID_BASE_PRICE');

  const picked = selectRule({ rules, productId, variantId, categoryId, showcaseId, nowMs });
  const warnings = [];
  const ver = picked?.version || null;
  const type = ver?.calculation_type || null;
  const v = ver ? Number(ver.value) : 0;

  let raw;
  if (!ver) raw = base;
  else if (type === 'markup') raw = halfUp(base * (1 + Math.max(0, v)));
  else if (type === 'margin') raw = halfUp(base / (1 - Math.min(Math.max(0, v), 0.95)));
  else raw = halfUp(v); // fixed_price | campaign (centavos)

  const floor = Math.max(
    halfUp(platformFloorCents),
    halfUp(ver?.min_price || 0),
    base + halfUp(protectedCostCents),
    base,
  );
  const ceilings = [platformCeilingCents, ver?.max_price].map((x) => halfUp(x || 0)).filter((x) => x > 0);
  const ceiling = ceilings.length ? Math.min(...ceilings) : 0;

  let sale = Math.max(raw, floor);
  if (raw < floor) warnings.push('CLAMPED_TO_FLOOR');
  if (ceiling > 0 && ceiling >= floor && sale > ceiling) {
    sale = ceiling;
    warnings.push('CLAMPED_TO_CEILING');
  }
  if (recommendedPriceCents > 0 && sale > halfUp(recommendedPriceCents * 1.1)) {
    warnings.push('ABOVE_RECOMMENDED');
  }

  const result = {
    base_price: base,
    raw_price: raw,
    floor_price: floor,
    ceiling_price: ceiling,
    sale_price: sale,
    result_amount: sale - base,
    markup_pct: base > 0 ? (sale - base) / base : 0,
    margin_pct: sale > 0 ? (sale - base) / sale : 0,
    calculation_type: type,
    input_value: ver ? v : null,
    rule_id: picked?.rule.id || null,
    rule_version_id: ver?.id || null,
    scope_type: picked?.rule.scope_type || null,
    warnings,
  };
  result.snapshot_payload = {
    ...result,
    product_id: productId,
    variant_id: variantId,
    category_id: categoryId,
    showcase_id: showcaseId,
    computed_at: new Date(nowMs).toISOString(),
  };
  return result;
}
