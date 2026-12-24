import { HttpError } from './showcaseService.js';

export const RANKING_PERIODS = ['today', '7d', '15d', '30d', '60d', '90d', 'all'];
export const RANKING_SORTS = ['revenue', 'orders'];

const DAY_MS = 24 * 60 * 60 * 1000;
const BRT_OFFSET_MS = 3 * 60 * 60 * 1000; // America/Sao_Paulo (UTC-3)
const PAGE_SIZE = 200;
const MAX_PAGES = 50; // teto de segurança: 10.000 pedidos por consulta

// Degraus limpos da régua para que a barra acompanhe o valor real sem preencher 100% em valores baixos
const REVENUE_SCALE_STEPS_CENTS = [
  100_000, // R$ 1.000
  250_000, // R$ 2.500
  500_000, // R$ 5.000
  1_000_000, // R$ 10.000
  2_500_000, // R$ 25.000
  5_000_000, // R$ 50.000
  10_000_000, // R$ 100.000
  25_000_000, // R$ 250.000
  50_000_000, // R$ 500.000
];
const ORDERS_SCALE_STEPS = [20, 50, 100, 250, 500, 1000, 2500, 5000];

export function computeScaleMax(maxMetric, sortBy) {
  const steps = sortBy === 'orders' ? ORDERS_SCALE_STEPS : REVENUE_SCALE_STEPS_CENTS;
  const target = maxMetric / 0.85; // mantém folga visual para a barra continuar crescendo
  for (const step of steps) {
    if (step >= target) return step;
  }
  const base = steps[steps.length - 1];
  return Math.ceil(target / base) * base;
}

/** Retorna o instante inicial (ms, UTC) do período, ou null para "todos". */
export function periodStartMs(period, nowMs = Date.now()) {
  switch (period) {
    case 'today': {
      // Meia-noite no horário de Brasília (UTC-3)
      const brt = new Date(nowMs - BRT_OFFSET_MS);
      return Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate(), 3, 0, 0, 0);
    }
    case '7d':
      return nowMs - 7 * DAY_MS;
    case '15d':
      return nowMs - 15 * DAY_MS;
    case '30d':
      return nowMs - 30 * DAY_MS;
    case '60d':
      return nowMs - 60 * DAY_MS;
    case '90d':
      return nowMs - 90 * DAY_MS;
    default:
      return null;
  }
}

/** PocketBase usa "YYYY-MM-DD HH:mm:ss.SSSZ". */
const toPbDate = (ms) => new Date(ms).toISOString().replace('T', ' ');

const toCents = (v) => {
  const n = Math.round(Number(v || 0) * 100);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * Função pura: agrega pedidos aprovados por revendedora e monta o ranking.
 * Revendedoras sem nenhuma venda aprovada NÃO entram.
 */
export function buildResellersRanking({
  orders = [],
  resellers = [],
  showcases = [],
  showcaseSettings = [],
  period = 'all',
  sortBy = 'revenue',
  nowMs = Date.now(),
} = {}) {
  const startMs = periodStartMs(period, nowMs);

  const resellerById = new Map(resellers.map((r) => [r.id, r]));
  const showcaseByReseller = new Map(showcases.map((s) => [s.reseller, s]));
  const settingsByShowcase = new Map(showcaseSettings.map((s) => [s.showcase, s]));

  // 1) Agregação em centavos inteiros (apenas vendas Drop aprovadas)
  const agg = new Map();
  for (const o of orders) {
    if (o.drop_order !== true || o.drop_payment_status !== 'approved') continue;
    if (o.status === 'cancelado') continue;
    const rid = o.drop_reseller || '';
    if (!rid) continue;
    if (startMs !== null) {
      const rawDate = o.drop_paid_at || o.data_pedido || o.created || '';
      const ts = Date.parse(String(rawDate).replace(' ', 'T'));
      if (!Number.isFinite(ts) || ts < startMs) continue;
    }
    const cur = agg.get(rid) || { revenue_cents: 0, orders_count: 0 };
    const grossCents = toCents(o.valor_total);
    const shippingCents = Number.isInteger(o.drop_shipping_cents)
      ? Math.max(0, o.drop_shipping_cents)
      : toCents(o.valor_frete);
    const mimoCents = Number.isInteger(o.drop_mimo_cents) ? Math.max(0, o.drop_mimo_cents) : 0;
    const productCents = Math.max(0, grossCents - shippingCents - mimoCents);
    cur.revenue_cents += productCents > 0 ? productCents : grossCents;
    cur.orders_count += 1;
    agg.set(rid, cur);
  }

  // 2) Enriquecimento (somente quem tem >= 1 venda aprovada)
  const rows = [];
  for (const [resellerId, a] of agg) {
    if (a.orders_count < 1) continue;
    const reseller = resellerById.get(resellerId);
    const showcase = showcaseByReseller.get(resellerId);
    const settings = showcase ? settingsByShowcase.get(showcase.id) : null;
    const resellerName =
      reseller?.full_name?.trim() ||
      reseller?.legal_name?.trim() ||
      settings?.display_name?.trim() ||
      'Revendedora sem nome';
    const showcaseName = settings?.display_name?.trim() || null;
    rows.push({
      reseller_id: resellerId,
      name: resellerName,
      showcase_name: showcaseName && showcaseName !== resellerName ? showcaseName : null,
      showcase_slug: showcase?.slug || null,
      revenue_cents: a.revenue_cents,
      orders_count: a.orders_count,
    });
  }

  // 3) Ordenação determinística (receita ↓, pedidos ↓, nome ↑)
  const byRevenue = (x, y) =>
    y.revenue_cents - x.revenue_cents ||
    y.orders_count - x.orders_count ||
    x.name.localeCompare(y.name, 'pt-BR');
  const byOrders = (x, y) =>
    y.orders_count - x.orders_count ||
    y.revenue_cents - x.revenue_cents ||
    x.name.localeCompare(y.name, 'pt-BR');
  rows.sort(sortBy === 'orders' ? byOrders : byRevenue);

  // 4) Totais, participação e barra proporcional à régua real (nunca 100% cheia em valores baixos)
  const totalRevenue = rows.reduce((s, r) => s + r.revenue_cents, 0);
  const totalOrders = rows.reduce((s, r) => s + r.orders_count, 0);
  const leaderMetric = rows.length
    ? (sortBy === 'orders' ? rows[0].orders_count : rows[0].revenue_cents)
    : 0;
  const scaleMax = computeScaleMax(leaderMetric, sortBy);

  const items = rows.map((r, i) => {
    const metric = sortBy === 'orders' ? r.orders_count : r.revenue_cents;
    const share = totalRevenue > 0 ? (r.revenue_cents / totalRevenue) * 100 : 0;
    const bar = scaleMax > 0 ? Math.min(100, (metric / scaleMax) * 100) : 0;
    return {
      position: i + 1,
      ...r,
      share_pct: Math.round(share * 10) / 10,
      bar_pct: Math.round(bar * 10) / 10,
    };
  });

  return {
    period,
    sortBy,
    scale: {
      max: scaleMax,
      unit: sortBy === 'orders' ? 'orders' : 'cents',
    },
    kpis: {
      resellers_with_sales: items.length,
      total_orders: totalOrders,
      total_revenue_cents: totalRevenue,
    },
    items,
  };
}

async function fetchAll(client, collection, options = {}) {
  const all = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    // eslint-disable-next-line no-await-in-loop
    const res = await client.collection(collection).getList(page, PAGE_SIZE, {
      ...options,
      $autoCancel: false,
    });
    all.push(...res.items);
    if (page >= res.totalPages) return { items: all, truncated: false };
  }
  return { items: all, truncated: true };
}

export async function getAdminDropRanking(pb, { period = 'all', sortBy = 'revenue', nowMs = Date.now() } = {}) {
  if (!RANKING_PERIODS.includes(period)) throw new HttpError(422, 'period inválido');
  if (!RANKING_SORTS.includes(sortBy)) throw new HttpError(422, 'sortBy inválido');

  const startMs = periodStartMs(period, nowMs);
  const params = { approved: 'approved' };
  let filter = 'drop_order = true && drop_payment_status = {:approved}';
  if (startMs !== null) {
    filter += ' && created >= {:since}';
    params.since = toPbDate(startMs);
  }

  const orders = await fetchAll(pb, 'pedidos', {
    filter: pb.filter(filter, params),
    sort: '-created',
    fields: 'id,created,data_pedido,drop_paid_at,valor_total,drop_order,drop_payment_status,drop_reseller',
  });

  const [resellers, showcases, showcaseSettings] = await Promise.all([
    fetchAll(pb, 'drop_resellers', { fields: 'id,full_name,legal_name' }),
    fetchAll(pb, 'drop_showcases', { fields: 'id,reseller,slug' }),
    fetchAll(pb, 'drop_showcase_settings', { fields: 'id,showcase,display_name' }),
  ]);

  const result = buildResellersRanking({
    orders: orders.items,
    resellers: resellers.items,
    showcases: showcases.items,
    showcaseSettings: showcaseSettings.items,
    period,
    sortBy,
    nowMs,
  });
  return { ...result, truncated: orders.truncated };
}
