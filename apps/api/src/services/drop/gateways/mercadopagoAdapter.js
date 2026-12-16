import { createHash } from 'node:crypto';

const CARD_METHODS = new Set([
  'credit_card', 'debit_card', 'prepaid_card',
  'visa', 'master', 'mastercard', 'elo', 'amex', 'hipercard', 'diners', 'cabal',
]);

const STATUS_MAP = {
  approved: 'approved',
  refunded: 'refunded',
  charged_back: 'charged_back',
  cancelled: 'cancelled',
  rejected: 'rejected',
  pending: 'pending',
  in_process: 'pending',
  authorized: 'pending',
};

function resolveMethod(payment) {
  const id = String(payment?.payment_method_id || '').toLowerCase();
  const type = String(payment?.payment_type_id || '').toLowerCase();
  if (id === 'pix' || type === 'bank_transfer') return 'pix';
  if (CARD_METHODS.has(type) || CARD_METHODS.has(id)) return 'card';
  return 'card';
}

export function normalizeMercadoPagoPayment(payment, rawPayload) {
  const status = String(payment?.status || '').toLowerCase();
  const kind = STATUS_MAP[status] || 'ignored';
  const rawHash = createHash('sha256')
    .update(JSON.stringify(rawPayload ?? payment ?? {}))
    .digest('hex');

  return {
    provider: 'mercadopago',
    providerEventId: `${payment?.id}:${status}`,
    kind,
    externalReference: payment?.external_reference || payment?.metadata?.order_id || '',
    paymentMethod: resolveMethod(payment),
    paidAt: payment?.date_approved || null,
    amountCents: Math.round((Number(payment?.transaction_amount) || 0) * 100),
    rawHash,
  };
}
