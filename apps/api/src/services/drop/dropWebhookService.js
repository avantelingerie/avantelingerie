import defaultPb from '../../utils/pocketbaseClient.js';
import { withLock, withVariantLocks } from './locks.js';
import { writeAuditLog } from './auditService.js';
import { accrueOrderResult, reverseOrderResult } from './ledgerService.js';

const AMOUNT_TOLERANCE_CENTS = 5;

async function findEvent(pb, provider, providerEventId) {
  return pb
    .collection('drop_payment_events')
    .getFirstListItem(pb.filter('provider = {:p} && provider_event_id = {:e}', { p: provider, e: providerEventId }))
    .catch(() => null);
}

async function restoreStock(pb, pedido, requestId) {
  if (pedido.drop_stock_restored === true) return;
  const items = await pb.collection('drop_order_items').getFullList({
    filter: pb.filter('order = {:o}', { o: pedido.id }),
    $autoCancel: false,
  });
  await withVariantLocks(items.map((i) => i.variant), async () => {
    for (const it of items) {
      const variant = await pb.collection('variacoes').getOne(it.variant).catch(() => null);
      if (!variant) continue;
      const prev = variant.estoque || 0;
      const next = prev + it.quantity;
      await pb.collection('variacoes').update(variant.id, { estoque: next });
      await pb.collection('movimentacoes_estoque').create({
        variacao_id: variant.id,
        produto_id: it.product,
        tipo: 'entrada',
        quantidade: it.quantity,
        estoque_anterior: prev,
        estoque_novo: next,
        motivo: `Cancelamento pedido Drop ${pedido.numero_pedido}`,
        pedido_id: pedido.id,
      }).catch(() => null);
    }
  });
  await pb.collection('pedidos').update(pedido.id, { drop_stock_restored: true });
  await writeAuditLog(pb, {
    actor: 'system', actorType: 'system', tenant: pedido.drop_reseller || '',
    action: 'drop_order.stock_restored', entityType: 'pedidos', entityId: pedido.id,
    before: null, after: { items: items.length }, requestId,
  }).catch(() => null);
}

/* ------------------------------------------------------------------ */
/* Pós-venda (Etapa 3): Bling + e-mails. Nunca lança, nunca bloqueia. */
/* ------------------------------------------------------------------ */

async function resolveResellerEmail(pb, resellerId) {
  if (!resellerId) return '';
  try {
    const reseller = await pb.collection('drop_resellers').getOne(resellerId, { $autoCancel: false });
    if (reseller?.email) return String(reseller.email);
    if (reseller?.user) {
      const user = await pb.collection('users').getOne(reseller.user, { $autoCancel: false });
      return user?.email ? String(user.email) : '';
    }
  } catch {
    /* sem e-mail resolvível → notificação ignorada */
  }
  return '';
}

async function resolveBling(pb, integrations) {
  if (integrations?.bling) return integrations.bling;
  if (pb !== defaultPb) return null; // PB injetado (testes) sem Bling → pula
  const mod = await import('../blingService.js');
  return mod.blingService || mod.default || null;
}

async function resolveNotifications(integrations) {
  if (integrations?.notifications) return integrations.notifications;
  return import('./dropNotificationService.js');
}

async function syncBling(pb, pedido, integrations, requestId) {
  const alreadySynced = /^\d+$/.test(String(pedido.bling_pedido_id ?? ''));
  if (alreadySynced) return;

  const audit = (action, after) => writeAuditLog(pb, {
    actor: 'system', actorType: 'system', tenant: pedido.drop_reseller || '',
    action, entityType: 'pedidos', entityId: pedido.id,
    before: null, after, requestId,
  }).catch(() => null);

  try {
    const bling = await resolveBling(pb, integrations);
    if (!bling || typeof bling.sincronizarPedido !== 'function') return;
    const result = await bling.sincronizarPedido(pedido);
    await audit('drop_order.bling_synced', { bling_pedido_id: result?.bling_pedido_id ?? result?.id ?? null });
  } catch (err) {
    await audit('drop_order.bling_failed', { error: String(err?.message || err).slice(0, 300) });
  }
}

async function notifyParties(pb, pedido, integrations, requestId) {
  const audit = (action, after) => writeAuditLog(pb, {
    actor: 'system', actorType: 'system', tenant: pedido.drop_reseller || '',
    action, entityType: 'pedidos', entityId: pedido.id,
    before: null, after, requestId,
  }).catch(() => null);

  try {
    const notif = await resolveNotifications(integrations);
    let showcase = null;
    if (pedido.drop_showcase) {
      const [sc, scSettings] = await Promise.all([
        pb.collection('drop_showcases').getOne(pedido.drop_showcase, { $autoCancel: false }).catch(() => null),
        pb.collection('drop_showcase_settings').getFirstListItem(
          pb.filter('showcase = {:s}', { s: pedido.drop_showcase }),
          { $autoCancel: false },
        ).catch(() => null),
      ]);
      if (sc || scSettings) {
        showcase = { ...(sc || {}), display_name: scSettings?.display_name || sc?.slug || '' };
      }
    }
    const resellerEmail = await resolveResellerEmail(pb, pedido.drop_reseller);

    const [customer, reseller] = await Promise.allSettled([
      notif.sendDropOrderApprovedCustomerEmail({ order: pedido, showcase }),
      notif.sendDropOrderApprovedResellerEmail({ order: pedido, resellerEmail, showcase }),
    ]);

    const summarize = (r) => (r.status === 'fulfilled'
      ? (r.value?.skipped ? `skipped:${r.value.reason}` : 'sent')
      : `error:${String(r.reason?.message || r.reason).slice(0, 200)}`);

    const after = { customer: summarize(customer), reseller: summarize(reseller) };
    const failed = customer.status === 'rejected' || reseller.status === 'rejected';
    await audit(failed ? 'drop_order.notify_failed' : 'drop_order.notified', after);
  } catch (err) {
    await audit('drop_order.notify_failed', { error: String(err?.message || err).slice(0, 300) });
  }
}

async function runPostApproval(pb, pedido, integrations, requestId) {
  try {
    await syncBling(pb, pedido, integrations, requestId);
    await notifyParties(pb, pedido, integrations, requestId);
  } catch {
    /* garantia final: pós-venda jamais derruba a confirmação */
  }
}

async function onApproved(pb, pedido, event, requestId, integrations) {
  const expectedCents = Math.round((Number(pedido.valor_total) || 0) * 100);
  if (Math.abs(event.amountCents - expectedCents) > AMOUNT_TOLERANCE_CENTS) {
    await writeAuditLog(pb, {
      actor: 'system', actorType: 'system', tenant: pedido.drop_reseller || '',
      action: 'drop_payment.amount_mismatch', entityType: 'pedidos', entityId: pedido.id,
      before: { expected_cents: expectedCents },
      after: { received_cents: event.amountCents, provider: event.provider },
      requestId,
    }).catch(() => null);
    return 'amount_mismatch';
  }

  if (pedido.drop_payment_status === 'approved') return 'processed';

  const historico = Array.isArray(pedido.historico_status) ? [...pedido.historico_status] : [];
  historico.push({
    status: 'confirmado',
    timestamp: new Date().toISOString(),
    detalhes: `Pagamento Drop aprovado (${event.provider}/${event.paymentMethod})`,
  });

  const patch = {
    status: 'confirmado',
    drop_payment_status: 'approved',
    drop_paid_at: event.paidAt || new Date().toISOString(),
    drop_payment_method: event.paymentMethod,
    drop_gateway_provider: event.provider,
    historico_status: historico,
  };
  if (event.provider === 'mercadopago') patch.mercadopago_payment_id = event.providerEventId.split(':')[0];

  const updated = await pb.collection('pedidos').update(pedido.id, patch);

  await writeAuditLog(pb, {
    actor: 'system', actorType: 'system', tenant: pedido.drop_reseller || '',
    action: 'drop_payment.approved', entityType: 'pedidos', entityId: pedido.id,
    before: { drop_payment_status: pedido.drop_payment_status },
    after: { drop_payment_status: 'approved', provider: event.provider, method: event.paymentMethod },
    requestId,
  }).catch(() => null);

  // Ledger primeiro: falha externa nunca pode impedir o accrual.
  if (updated.drop_delivered_at) {
    await accrueOrderResult(pb, { orderId: pedido.id }, requestId);
  }

  // Pós-venda não-bloqueante (Bling + e-mails).
  await runPostApproval(pb, updated, integrations, requestId);
  return 'processed';
}

async function onReversal(pb, pedido, event, requestId, nowMs) {
  const historico = Array.isArray(pedido.historico_status) ? [...pedido.historico_status] : [];
  historico.push({
    status: 'cancelado',
    timestamp: new Date().toISOString(),
    detalhes: `Pagamento Drop ${event.kind} (${event.provider})`,
  });
  await pb.collection('pedidos').update(pedido.id, {
    status: 'cancelado',
    drop_payment_status: event.kind,
    historico_status: historico,
  });
  await reverseOrderResult(
    pb,
    {
      orderId: pedido.id,
      kind: event.kind === 'charged_back' ? 'chargeback' : 'refund',
      eventId: event.providerEventId,
      nowMs,
    },
    requestId,
  );
  await writeAuditLog(pb, {
    actor: 'system', actorType: 'system', tenant: pedido.drop_reseller || '',
    action: `drop_payment.${event.kind}`, entityType: 'pedidos', entityId: pedido.id,
    before: { drop_payment_status: pedido.drop_payment_status },
    after: { drop_payment_status: event.kind }, requestId,
  }).catch(() => null);
  return 'processed';
}

async function onCancelled(pb, pedido, event, requestId) {
  const paid = pedido.drop_payment_status === 'approved';
  const shipped = ['shipped', 'delivered'].includes(pedido.drop_logistics_status);
  if (pedido.status !== 'pendente' || paid || shipped) return 'processed';

  const historico = Array.isArray(pedido.historico_status) ? [...pedido.historico_status] : [];
  historico.push({
    status: 'cancelado',
    timestamp: new Date().toISOString(),
    detalhes: `Pagamento Drop ${event.kind} (${event.provider})`,
  });
  await pb.collection('pedidos').update(pedido.id, {
    status: 'cancelado',
    drop_payment_status: event.kind,
    historico_status: historico,
  });
  await restoreStock(pb, pedido, requestId);
  await writeAuditLog(pb, {
    actor: 'system', actorType: 'system', tenant: pedido.drop_reseller || '',
    action: `drop_payment.${event.kind}`, entityType: 'pedidos', entityId: pedido.id,
    before: { status: 'pendente' }, after: { status: 'cancelado' }, requestId,
  }).catch(() => null);
  return 'processed';
}

export async function handleDropPaymentEvent(pb = defaultPb, event, requestId, { nowMs = Date.now(), integrations } = {}) {
  if (process.env.DROP_ENABLED !== 'true') return { handled: false };
  if (!event?.externalReference) return { handled: false };

  const pedido = await pb.collection('pedidos').getOne(event.externalReference).catch(() => null);
  if (!pedido || !pedido.drop_order) return { handled: false };

  return withLock(`order:${pedido.id}`, async () => {
    const existing = await findEvent(pb, event.provider, event.providerEventId);
    if (existing?.status === 'processed') return { handled: true, duplicate: true };

    let record = existing;
    if (!record) {
      try {
        record = await pb.collection('drop_payment_events').create({
          provider: event.provider,
          provider_event_id: event.providerEventId,
          kind: event.kind,
          order: pedido.id,
          status: 'received',
          payload_hash: event.rawHash,
          raw_hash: event.rawHash,
        });
      } catch (createErr) {
        record = await findEvent(pb, event.provider, event.providerEventId);
        if (!record) throw createErr;
        if (record.status === 'processed') return { handled: true, duplicate: true };
      }
    }

    try {
      const fresh = await pb.collection('pedidos').getOne(pedido.id);
      let outcome = 'processed';

      if (event.kind === 'approved') outcome = await onApproved(pb, fresh, event, requestId, integrations);
      else if (event.kind === 'refunded' || event.kind === 'charged_back') outcome = await onReversal(pb, fresh, event, requestId, nowMs);
      else if (event.kind === 'cancelled' || event.kind === 'rejected') outcome = await onCancelled(pb, fresh, event, requestId);

      await pb.collection('drop_payment_events').update(record.id, {
        status: outcome,
        processed_at: new Date().toISOString(),
        error: '',
      });
      return { handled: true, outcome, orderId: pedido.id };
    } catch (err) {
      await pb.collection('drop_payment_events').update(record.id, {
        status: 'failed',
        error: String(err.message || err).slice(0, 500),
      }).catch(() => null);
      throw err;
    }
  });
}
