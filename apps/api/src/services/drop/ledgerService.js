import defaultPb from '../../utils/pocketbaseClient.js';
import { writeAuditLog } from './auditService.js';
import { getFinancialSettings } from './financialSettingsService.js';
import { withLock } from './locks.js';
import { HttpError } from './showcaseService.js';

const DAY_MS = 86_400_000;
export const GATEWAY_FEE_LABEL = 'Taxa do gateway (1% PIX / 5% Cartão sobre o total pago)';
const REVERSAL_TYPES = {
  refund: 'refund_reversal',
  chargeback: 'chargeback_reversal',
};

const toInt = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0);
const toMs = (v) => {
  if (!v) return null;
  const t = Date.parse(String(v).replace(' ', 'T'));
  return Number.isNaN(t) ? null : t;
};
const asIso = (ms) => new Date(ms).toISOString();

// Divisão inteira com arredondamento half-up (valores não negativos).
export function halfUpDiv(numerator, denominator) {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    throw new Error('halfUpDiv requer números válidos e denominador > 0');
  }
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

// D3-rev2: taxa única do gateway (1% PIX / 5% Cartão) sobre o total pago (produtos + frete).
export function computeOrderBreakdown({ grossProductsCents, factoryCostCents, shippingCents, method, settings }) {
  const gross = toInt(grossProductsCents);
  const factory = toInt(factoryCostCents);
  const shipping = Math.max(0, toInt(shippingCents));
  const paymentMethod = method === 'pix' ? 'pix' : 'card';
  const feeBps = paymentMethod === 'pix' ? settings.pix_fee_bps : settings.card_fee_bps;
  const totalPaid = gross + shipping;
  const gatewayFee = halfUpDiv(totalPaid * feeBps, 10_000);
  return {
    gross_products_cents: gross,
    factory_cost_cents: factory,
    shipping_cents: shipping,
    total_paid_cents: totalPaid,
    fee_bps: feeBps,
    gateway_fee_cents: gatewayFee,
    gateway_fee_label: GATEWAY_FEE_LABEL,
    net_result_cents: gross - factory - gatewayFee,
    payment_method: paymentMethod,
  };
}

// D4-rev2: PIX = delivered_at + 9d; Cartão = MAX(paid_at + 30d, delivered_at + 9d).
// Sem entrega confirmada => null (nunca libera).
export function computeAvailableAt({ method, paidAt, deliveredAt, settings }) {
  const delivered = toMs(deliveredAt);
  if (delivered == null) return null;
  if (method === 'pix') {
    return asIso(delivered + settings.pix_release_days_after_delivery * DAY_MS);
  }
  if (method === 'card') {
    const paid = toMs(paidAt);
    if (paid == null) return null;
    const byPaid = paid + settings.card_release_days_after_paid * DAY_MS;
    const byDelivery = delivered + settings.card_release_days_after_delivery * DAY_MS;
    return asIso(Math.max(byPaid, byDelivery));
  }
  return null;
}

// Puro: deriva saldos a partir das linhas imutáveis (append-only) + nowMs.
export function summarizeEntries(entries, nowMs = Date.now()) {
  let pending = 0;
  let available = 0;
  let blocked = 0;
  let reservedPayout = 0;

  for (const e of entries || []) {
    const amount = toInt(e.amount);
    const signed = e.direction === 'debit' ? -amount : amount;
    const availableAtMs = toMs(e.available_at);

    if (e.entry_type === 'payout') {
      available -= amount;
      reservedPayout += amount;
      continue;
    }
    if (e.entry_type === 'payout_release') {
      available += amount;
      reservedPayout = Math.max(0, reservedPayout - amount);
      continue;
    }
    if (e.status === 'blocked') {
      blocked += signed;
      continue;
    }
    if (availableAtMs != null && availableAtMs > nowMs) {
      pending += signed;
    } else {
      available += signed;
    }
  }

  const negativeBalance = available < 0 ? -available : 0;
  return {
    pending_cents: pending,
    available_cents: available,
    blocked_cents: blocked,
    reserved_payout_cents: reservedPayout,
    negative_balance_cents: negativeBalance,
  };
}

async function findEntryByIdempotency(pb, key) {
  return pb
    .collection('drop_ledger_entries')
    .getFirstListItem(pb.filter('idempotency_key = {:k}', { k: key }))
    .catch(() => null);
}

async function appendEntry(pb, data) {
  if (data.idempotency_key) {
    const existing = await findEntryByIdempotency(pb, data.idempotency_key);
    if (existing) return { entry: existing, created: false };
  }
  try {
    const entry = await pb.collection('drop_ledger_entries').create(data);
    return { entry, created: true };
  } catch (err) {
    if (data.idempotency_key) {
      const existing = await findEntryByIdempotency(pb, data.idempotency_key);
      if (existing) return { entry: existing, created: false };
    }
    throw err;
  }
}

export async function ensureWallet(pb = defaultPb, resellerId) {
  if (!resellerId) throw new HttpError(400, 'resellerId é obrigatório');
  return withLock(`wallet_init:${resellerId}`, async () => {
    const existing = await pb
      .collection('drop_wallets')
      .getFirstListItem(pb.filter('reseller = {:r}', { r: resellerId }))
      .catch(() => null);
    if (existing) return existing;
    return pb.collection('drop_wallets').create({
      reseller: resellerId,
      currency: 'BRL',
      status: 'active',
    });
  });
}

export async function getWalletSummary(pb = defaultPb, resellerId, nowMs = Date.now()) {
  const [wallet, settings, reseller] = await Promise.all([
    ensureWallet(pb, resellerId),
    getFinancialSettings(pb),
    pb.collection('drop_resellers').getOne(resellerId).catch(() => null),
  ]);

  const [entries, payouts, inTransitOrders] = await Promise.all([
    pb.collection('drop_ledger_entries').getFullList({
      filter: pb.filter('wallet = {:w}', { w: wallet.id }),
      sort: '-created',
      batch: 500,
      $autoCancel: false,
    }),
    pb.collection('drop_payout_requests').getFullList({
      filter: pb.filter('wallet = {:w}', { w: wallet.id }),
      fields: 'id,amount,status',
      batch: 500,
      $autoCancel: false,
    }),
    pb.collection('pedidos').getFullList({
      filter: pb.filter("drop_order = true && drop_reseller = {:r} && drop_payment_status = 'approved' && drop_delivered_at = ''", { r: resellerId }),
      fields: 'id,drop_shipping_cents,drop_payment_method',
      batch: 500,
      $autoCancel: false,
    }),
  ]);

  const buckets = summarizeEntries(entries, nowMs);
  const paidOutCents = payouts
    .filter((p) => p.status === 'paid')
    .reduce((acc, p) => acc + toInt(p.amount), 0);
  const pendingPayoutCents = payouts
    .filter((p) => p.status === 'requested' || p.status === 'approved')
    .reduce((acc, p) => acc + toInt(p.amount), 0);

  let projectedCents = 0;
  for (const ord of inTransitOrders) {
    const items = await pb.collection('drop_order_items').getFullList({
      filter: pb.filter('order = {:o}', { o: ord.id }),
      $autoCancel: false,
    });
    const gross = items.reduce((s, i) => s + toInt(i.sale_price) * toInt(i.quantity), 0);
    const factory = items.reduce((s, i) => s + toInt(i.base_price) * toInt(i.quantity), 0);
    const bd = computeOrderBreakdown({
      grossProductsCents: gross,
      factoryCostCents: factory,
      shippingCents: ord.drop_shipping_cents || 0,
      method: ord.drop_payment_method || 'pix',
      settings,
    });
    if (bd.net_result_cents > 0) projectedCents += bd.net_result_cents;
  }

  const canRequestPayout =
    wallet.status === 'active' &&
    buckets.negative_balance_cents === 0 &&
    buckets.available_cents > 0 &&
    buckets.available_cents >= settings.min_payout_cents;

  return {
    wallet: {
      id: wallet.id,
      status: wallet.status,
      currency: wallet.currency || 'BRL',
      has_pix_key: Boolean(reseller?.pix_key_enc),
    },
    summary: {
      ...buckets,
      reserved_payout_cents: pendingPayoutCents,
      projected_cents: projectedCents,
      paid_out_cents: paidOutCents,
      can_request_payout: canRequestPayout,
    },
    entries: entries.map((e) => ({
      id: e.id,
      order: e.order || null,
      entry_type: e.entry_type,
      direction: e.direction,
      amount_cents: toInt(e.amount),
      status: e.status,
      available_at: e.available_at || null,
      reversal_of: e.reversal_of || null,
      breakdown: e.breakdown_json || null,
      gateway_fee_label: GATEWAY_FEE_LABEL,
      created: e.created,
    })),
    settings,
  };
}

// Cria lançamento imutável do resultado do pedido após pagamento + entrega confirmada.
export async function accrueOrderResult(pb = defaultPb, { orderId, nowMs = Date.now() }, requestId) {
  const order = await pb.collection('pedidos').getOne(orderId).catch(() => null);
  if (!order || !order.drop_order || !order.drop_reseller) {
    throw new HttpError(404, 'Pedido Drop não encontrado');
  }
  if (order.drop_payment_status !== 'approved') {
    return { skipped: true, reason: 'payment_not_approved' };
  }
  if (!order.drop_delivered_at) {
    return { skipped: true, reason: 'not_delivered' };
  }
  if (['reversed', 'disputed'].includes(order.drop_financial_status)) {
    return { skipped: true, reason: `financial_status_${order.drop_financial_status}` };
  }

  const settings = await getFinancialSettings(pb);
  const method = order.drop_payment_method === 'pix' ? 'pix' : 'card';
  const availableAt = computeAvailableAt({
    method,
    paidAt: order.drop_paid_at,
    deliveredAt: order.drop_delivered_at,
    settings,
  });
  if (!availableAt) {
    return { skipped: true, reason: 'missing_release_dates' };
  }

  const items = await pb.collection('drop_order_items').getFullList({
    filter: pb.filter('order = {:o}', { o: order.id }),
    $autoCancel: false,
  });
  const gross = items.reduce((s, i) => s + toInt(i.sale_price) * toInt(i.quantity), 0);
  const factory = items.reduce((s, i) => s + toInt(i.base_price) * toInt(i.quantity), 0);
  const breakdown = computeOrderBreakdown({
    grossProductsCents: gross,
    factoryCostCents: factory,
    shippingCents: order.drop_shipping_cents || 0,
    method,
    settings,
  });

  const wallet = await ensureWallet(pb, order.drop_reseller);
  const idemKey = `sale:${order.id}`;

  return withLock(`wallet:${wallet.id}`, async () => {
    const existing = await findEntryByIdempotency(pb, idemKey);
    if (existing) return { entry: existing, created: false, breakdown };

    let entry = null;
    let finStatus = 'accrued';

    if (breakdown.net_result_cents > 0) {
      const res = await appendEntry(pb, {
        wallet: wallet.id,
        showcase: order.drop_showcase || '',
        order: order.id,
        entry_type: 'sale_result',
        direction: 'credit',
        amount: breakdown.net_result_cents,
        status: 'pending',
        reference_type: 'order',
        reference_id: order.numero_pedido || order.id,
        available_at: availableAt,
        idempotency_key: idemKey,
        created_by: 'system',
        breakdown_json: breakdown,
      });
      entry = res.entry;
    } else if (breakdown.net_result_cents === 0) {
      finStatus = 'settled_zero';
    } else {
      const res = await appendEntry(pb, {
        wallet: wallet.id,
        showcase: order.drop_showcase || '',
        order: order.id,
        entry_type: 'adjustment',
        direction: 'debit',
        amount: Math.abs(breakdown.net_result_cents),
        status: 'available',
        reference_type: 'order_negative_net',
        reference_id: order.numero_pedido || order.id,
        available_at: asIso(nowMs),
        idempotency_key: idemKey,
        created_by: 'system',
        breakdown_json: breakdown,
      });
      entry = res.entry;
    }

    await pb.collection('pedidos').update(order.id, {
      drop_financial_status: finStatus,
      drop_gateway_fee_cents: breakdown.gateway_fee_cents,
      drop_net_result_cents: breakdown.net_result_cents,
    });

    await writeAuditLog(pb, {
      actor: 'system',
      actorType: 'system',
      tenant: order.drop_reseller,
      action: 'drop_ledger.accrue',
      entityType: 'pedidos',
      entityId: order.id,
      before: { drop_financial_status: order.drop_financial_status },
      after: { drop_financial_status: finStatus, ledger_entry_id: entry?.id || null, available_at: availableAt, breakdown },
      requestId,
    }).catch(() => null);

    return { entry, created: Boolean(entry), breakdown, financial_status: finStatus };
  });
}

// Reverte sale_result existente (refund ou chargeback). Herda available_at se ainda pendente.
export async function reverseOrderResult(pb = defaultPb, { orderId, kind = 'refund', eventId, nowMs = Date.now() }, requestId) {
  const order = await pb.collection('pedidos').getOne(orderId).catch(() => null);
  if (!order || !order.drop_order) return { reversed: false, reason: 'order_not_found' };

  const entryType = REVERSAL_TYPES[kind] || 'refund_reversal';
  const original = await findEntryByIdempotency(pb, `sale:${order.id}`);

  if (!original || original.direction !== 'credit') {
    await pb.collection('pedidos').update(order.id, { drop_financial_status: 'reversed' });
    return { reversed: false, reason: 'no_credit_to_reverse' };
  }

  return withLock(`wallet:${original.wallet}`, async () => {
    const origAvailMs = toMs(original.available_at);
    const isStillPending = origAvailMs != null && origAvailMs > nowMs;
    const revAvailableAt = isStillPending ? original.available_at : asIso(nowMs);
    const idemKey = `${kind}:${order.id}:${eventId || 'default'}`;

    const { entry, created } = await appendEntry(pb, {
      wallet: original.wallet,
      showcase: original.showcase || '',
      order: order.id,
      entry_type: entryType,
      direction: 'debit',
      amount: toInt(original.amount),
      status: isStillPending ? 'pending' : 'available',
      reference_type: kind,
      reference_id: String(eventId || order.id),
      available_at: revAvailableAt,
      reversal_of: original.id,
      idempotency_key: idemKey,
      created_by: 'system',
      breakdown_json: original.breakdown_json || null,
    });

    await pb.collection('pedidos').update(order.id, { drop_financial_status: 'reversed' });

    if (created) {
      await writeAuditLog(pb, {
        actor: 'system',
        actorType: 'system',
        tenant: order.drop_reseller || '',
        action: `drop_ledger.${entryType}`,
        entityType: 'drop_ledger_entries',
        entityId: entry.id,
        before: { reversal_of: original.id },
        after: { order: order.id, amount_cents: toInt(entry.amount), pending_bucket: isStillPending },
        requestId,
      }).catch(() => null);
    }

    return { reversed: true, entry, created, pending_bucket: isStillPending };
  });
}

// Compensação manual pelo Admin para abater saldo negativo.
export async function compensateNegativeBalance(pb = defaultPb, adminUser, { resellerId, amountCents, reason, nowMs = Date.now() }, requestId) {
  const amount = toInt(amountCents);
  const cleanReason = String(reason || '').trim().slice(0, 500);
  if (amount < 1) throw new HttpError(422, 'amountCents deve ser >= 1');
  if (!cleanReason) throw new HttpError(422, 'Motivo é obrigatório');

  const wallet = await ensureWallet(pb, resellerId);
  return withLock(`wallet:${wallet.id}`, async () => {
    const summaryData = await getWalletSummary(pb, resellerId, nowMs);
    const neg = summaryData.summary.negative_balance_cents;
    if (neg <= 0) throw new HttpError(409, 'Carteira não possui saldo negativo');
    if (amount > neg) throw new HttpError(422, `Valor excede o saldo negativo atual (${neg} centavos)`);

    const idemKey = `compensation:${wallet.id}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    const { entry } = await appendEntry(pb, {
      wallet: wallet.id,
      entry_type: 'compensation',
      direction: 'credit',
      amount,
      status: 'available',
      reference_type: 'admin_compensation',
      reference_id: cleanReason.slice(0, 120),
      available_at: asIso(nowMs),
      idempotency_key: idemKey,
      created_by: adminUser?.id || 'admin',
    });

    await writeAuditLog(pb, {
      actor: adminUser?.id || 'admin',
      actorType: 'admin',
      tenant: resellerId,
      action: 'drop_ledger.compensation',
      entityType: 'drop_ledger_entries',
      entityId: entry.id,
      before: { negative_balance_cents: neg },
      after: { amount_cents: amount, reason: cleanReason },
      requestId,
    }).catch(() => null);

    return entry;
  });
}
