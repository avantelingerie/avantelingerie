import defaultPb from '../../utils/pocketbaseClient.js';
import { HttpError } from './showcaseService.js';
import { writeAuditLog } from './auditService.js';
import { withLock } from './locks.js';
import { getFinancialSettings } from './financialSettingsService.js';
import { accrueOrderResult, computeOrderBreakdown } from './ledgerService.js';

const DAY_MS = 86_400_000;
const TRACKING_RE = /^[A-Za-z0-9-]{6,40}$/;

const MELHOR_RASTREIO_URL = 'https://api.melhorrastreio.com.br/graphql';
const MR_QUERY = `
  query Search($trackingCode: String!) {
    result: search(trackingCode: $trackingCode) {
      trackers {
        trackingCode
        events { trackingCode status description createdAt }
      }
    }
  }
`;
const DELIVERED_RE = /entreg(ue|ue ao destinat[aá]rio|ue realizada)|delivered/i;
const NOT_DELIVERED_RE = /(n[aã]o|tentativa).{0,20}entreg/i;

export function getCarrierTrackingUrl(trackingCode, carrierName = '') {
  const code = encodeURIComponent(String(trackingCode || '').trim());
  if (!code) return '';
  const c = String(carrierName).toLowerCase();
  if (c.includes('correios') || c.includes('sedex') || c.includes('pac')) {
    return `https://rastreamento.correios.com.br/app/index.php?objetos=${code}`;
  }
  if (c.includes('jadlog')) return `https://www.jadlog.com.br/jadlog/tracking?cte=${code}`;
  if (c.includes('total')) return `https://tracking.totalexpress.com.br/poupup_track.php?reference=${code}`;
  if (c.includes('loggi')) return `https://www.loggi.com/rastreador/${code}`;
  return `https://melhorrastreio.com.br/rastreio/${code}`;
}

export async function fetchMelhorRastreioDeliveredAt(trackingCode) {
  const code = String(trackingCode || '').trim();
  if (!code || !TRACKING_RE.test(code)) return { delivered: false, deliveredAt: null };
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10_000);
    const resp = await fetch(MELHOR_RASTREIO_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: MR_QUERY, variables: { trackingCode: code } }),
      signal: ctrl.signal,
    }).finally(() => clearTimeout(timer));
    if (!resp.ok) return { delivered: false, deliveredAt: null };
    const json = await resp.json();
    const trackers = json?.data?.result?.trackers || [];
    const events = trackers.flatMap((t) => t?.events || []);
    const hit = events
      .filter((e) => {
        const text = `${e?.status || ''} ${e?.description || ''}`;
        return DELIVERED_RE.test(text) && !NOT_DELIVERED_RE.test(text);
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
    if (!hit) return { delivered: false, deliveredAt: null };
    const d = new Date(hit.createdAt);
    return { delivered: true, deliveredAt: Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString() };
  } catch {
    return { delivered: false, deliveredAt: null };
  }
}

export async function listDropOrdersForAdmin(
  pb = defaultPb,
  { status, staleOnly = false, page = 1, perPage = 30, nowMs = Date.now() } = {},
) {
  const settings = await getFinancialSettings(pb);
  const staleDays = Number(settings?.tracking_stale_days) || 5;

  const parts = ['drop_order = true'];
  const params = {};
  if (status) {
    parts.push('drop_logistics_status = {:s}');
    params.s = status;
  }
  if (staleOnly) parts.push("drop_logistics_status = 'shipped' && drop_delivered_at = ''");

  const result = await pb.collection('pedidos').getList(page, perPage, {
    sort: '-created',
    filter: pb.filter(parts.join(' && '), params),
    expand: 'drop_reseller',
  });

  const items = result.items.map((o) => {
    const ref = Date.parse(String(o.drop_tracking_checked_at || o.drop_shipped_at || '').replace(' ', 'T')) || 0;
    const isStale =
      o.drop_logistics_status === 'shipped' &&
      !o.drop_delivered_at &&
      ref > 0 &&
      nowMs - ref > staleDays * DAY_MS;
    return {
      id: o.id,
      numero_pedido: o.numero_pedido,
      status: o.status,
      customer_first_name: String(o.cliente_nome || '').trim().split(/\s+/)[0] || '',
      city: o.cidade || '',
      state: o.estado || '',
      drop_payment_status: o.drop_payment_status || 'pending',
      drop_payment_method: o.drop_payment_method || '',
      drop_logistics_status: o.drop_logistics_status || 'pending',
      drop_financial_status: o.drop_financial_status || 'pending',
      drop_reseller: o.drop_reseller,
      reseller_name: o.expand?.drop_reseller?.full_name || o.expand?.drop_reseller?.legal_name || '',
      tracking_code: o.drop_tracking_code || '',
      carrier: o.drop_carrier || '',
      carrier_url: getCarrierTrackingUrl(o.drop_tracking_code, o.drop_carrier),
      drop_paid_at: o.drop_paid_at || null,
      drop_shipped_at: o.drop_shipped_at || null,
      drop_delivered_at: o.drop_delivered_at || null,
      drop_tracking_checked_at: o.drop_tracking_checked_at || null,
      valor_total: o.valor_total,
      is_stale: isStale,
    };
  });

  return { ...result, items: staleOnly ? items.filter((i) => i.is_stale) : items };
}

// LGPD: whitelist explícita. NUNCA expor CPF, e-mail, telefone ou endereço completo.
export async function listResellerOrdersLGPD(pb = defaultPb, resellerId, { page = 1, perPage = 30 } = {}) {
  const settings = await getFinancialSettings(pb);
  const result = await pb.collection('pedidos').getList(page, perPage, {
    sort: '-created',
    filter: pb.filter('drop_order = true && drop_reseller = {:r}', { r: resellerId }),
  });

  const items = [];
  for (const o of result.items) {
    const oi = await pb.collection('drop_order_items').getFullList({
      filter: pb.filter('order = {:o}', { o: o.id }),
      $autoCancel: false,
    });
    const grossCents = oi.reduce((s, i) => s + (Number(i.sale_price) || 0) * i.quantity, 0);
    const factoryCents = oi.reduce((s, i) => s + (Number(i.base_price) || 0) * i.quantity, 0);
    const breakdown = computeOrderBreakdown({
      grossProductsCents: grossCents,
      factoryCostCents: factoryCents,
      shippingCents: o.drop_shipping_cents || 0,
      method: o.drop_payment_method || 'pix',
      settings,
    });

    items.push({
      id: o.id,
      numero_pedido: o.numero_pedido,
      data_pedido: o.data_pedido || o.created,
      customer_first_name: String(o.cliente_nome || '').trim().split(/\s+/)[0] || '',
      city: o.cidade || '',
      state: o.estado || '',
      status: o.status,
      drop_payment_status: o.drop_payment_status || 'pending',
      drop_logistics_status: o.drop_logistics_status || 'pending',
      drop_financial_status: o.drop_financial_status || 'pending',
      drop_payment_method: o.drop_payment_method || '',
      drop_paid_at: o.drop_paid_at || null,
      drop_delivered_at: o.drop_delivered_at || null,
      items: oi.map((i) => ({
        product: i.product,
        variant: i.variant,
        quantity: i.quantity,
        sale_price_cents: i.sale_price,
      })),
      profit: {
        gross_products_cents: grossCents,
        factory_cost_cents: factoryCents,
        gateway_fee_cents: o.drop_gateway_fee_cents || breakdown.gateway_fee_cents,
        net_result_cents: o.drop_financial_status === 'accrued' ? o.drop_net_result_cents : breakdown.net_result_cents,
      },
    });
  }
  return { ...result, items };
}

async function loadDropOrder(pb, orderId) {
  const o = await pb.collection('pedidos').getOne(orderId).catch(() => null);
  if (!o || !o.drop_order) throw new HttpError(404, 'Pedido Drop não encontrado');
  return o;
}

function parsePastOrNowDate(value, label) {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) throw new HttpError(422, `${label} inválida`);
  if (d.getTime() > Date.now() + 5 * 60_000) throw new HttpError(422, `${label} não pode ser futura`);
  return d.toISOString();
}

export async function markDropOrderShipped(pb = defaultPb, adminUser, orderId, { trackingCode, carrier = '', shippedAt } = {}, requestId) {
  const code = String(trackingCode || '').trim().toUpperCase();
  if (!TRACKING_RE.test(code)) {
    throw new HttpError(422, 'Código de rastreio inválido (6 a 40 caracteres alfanuméricos)');
  }
  const shippedIso = parsePastOrNowDate(shippedAt, 'Data de envio');

  return withLock(`order:${orderId}`, async () => {
    const order = await loadDropOrder(pb, orderId);
    if (order.drop_logistics_status === 'shipped' && order.drop_tracking_code === code) {
      return order;
    }
    if (order.drop_payment_status !== 'approved') {
      throw new HttpError(409, 'Pedido precisa estar com pagamento aprovado antes do envio');
    }
    if (order.drop_logistics_status === 'delivered') {
      throw new HttpError(409, 'Pedido já foi marcado como entregue');
    }

    const updated = await pb.collection('pedidos').update(order.id, {
      status: 'enviado',
      codigo_rastreio: code,
      drop_logistics_status: 'shipped',
      drop_tracking_code: code,
      drop_carrier: String(carrier || '').trim().slice(0, 60),
      drop_shipped_at: shippedIso,
    });

    await writeAuditLog(pb, {
      actor: adminUser?.id || 'admin',
      actorType: 'admin',
      tenant: order.drop_reseller || '',
      action: 'drop_order.shipped',
      entityType: 'pedidos',
      entityId: order.id,
      before: { drop_logistics_status: order.drop_logistics_status },
      after: { drop_logistics_status: 'shipped', drop_tracking_code: code, drop_shipped_at: shippedIso },
      requestId,
    }).catch(() => null);

    return updated;
  });
}

export async function confirmDropOrderDelivery(
  pb = defaultPb,
  actor,
  orderId,
  { deliveredAt, reason = '', source = 'manual_admin', nowMs = Date.now() } = {},
  requestId,
) {
  const deliveredIso = parsePastOrNowDate(deliveredAt, 'Data de entrega');

  return withLock(`order:${orderId}`, async () => {
    const order = await loadDropOrder(pb, orderId);
    if (order.drop_logistics_status === 'delivered' && order.drop_delivered_at) {
      if (order.drop_payment_status === 'approved') {
        await accrueOrderResult(pb, { orderId: order.id, nowMs }, requestId);
      }
      return order;
    }
    if (['cancelado'].includes(order.status)) {
      throw new HttpError(409, 'Pedido cancelado não pode ser confirmado como entregue');
    }

    const updated = await pb.collection('pedidos').update(order.id, {
      status: 'entregue',
      drop_logistics_status: 'delivered',
      drop_delivered_at: deliveredIso,
      drop_tracking_checked_at: new Date(nowMs).toISOString(),
    });

    await writeAuditLog(pb, {
      actor: actor?.id || String(actor || 'system'),
      actorType: source === 'auto_tracking' ? 'system' : 'admin',
      tenant: order.drop_reseller || '',
      action: 'drop_order.delivered',
      entityType: 'pedidos',
      entityId: order.id,
      before: { drop_logistics_status: order.drop_logistics_status, drop_delivered_at: order.drop_delivered_at || null },
      after: { drop_logistics_status: 'delivered', drop_delivered_at: deliveredIso, source, reason: String(reason || '').slice(0, 300) },
      requestId,
    }).catch(() => null);

    if (updated.drop_payment_status === 'approved') {
      await accrueOrderResult(pb, { orderId: order.id, nowMs }, requestId);
    }

    return updated;
  });
}

export async function syncShippedDropOrdersTracking(
  pb = defaultPb,
  { fetchTrackingFn = fetchMelhorRastreioDeliveredAt, nowMs = Date.now(), limit = 50 } = {},
  requestId,
) {
  const orders = await pb.collection('pedidos').getList(1, Math.min(200, limit), {
    filter: "drop_order = true && drop_logistics_status = 'shipped' && drop_delivered_at = '' && drop_tracking_code != ''",
    sort: 'drop_shipped_at',
  });

  const summary = { checked: 0, delivered: 0, errors: 0 };
  const checkedIso = new Date(nowMs).toISOString();

  for (const order of orders.items) {
    summary.checked += 1;
    try {
      const { delivered, deliveredAt } = await fetchTrackingFn(order.drop_tracking_code);
      if (delivered) {
        await confirmDropOrderDelivery(
          pb,
          'system',
          order.id,
          { deliveredAt: deliveredAt || checkedIso, source: 'auto_tracking', nowMs },
          requestId,
        );
        summary.delivered += 1;
      } else {
        await pb.collection('pedidos').update(order.id, { drop_tracking_checked_at: checkedIso });
      }
    } catch {
      summary.errors += 1;
    }
  }
  return summary;
}
