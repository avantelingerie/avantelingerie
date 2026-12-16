import { createHash } from 'node:crypto';

const base = (event, obj) => ({
  provider: 'stripe',
  providerEventId: String(event?.id || ''),
  paymentMethod: 'card',
  rawHash: createHash('sha256').update(JSON.stringify(event || {})).digest('hex'),
  paidAt: null,
  amountCents: 0,
  externalReference: '',
  kind: 'ignored',
  ...obj,
});

export function normalizeStripeEvent(event) {
  const obj = event?.data?.object || {};
  switch (event?.type) {
    case 'checkout.session.completed':
      return base(event, {
        kind: obj.payment_status === 'paid' ? 'approved' : 'pending',
        externalReference: obj.metadata?.orderId || obj.client_reference_id || '',
        amountCents: Number(obj.amount_total) || 0,
        paidAt: obj.created ? new Date(obj.created * 1000).toISOString() : null,
      });
    case 'charge.refunded':
      return base(event, {
        kind: 'refunded',
        externalReference: obj.metadata?.orderId || '',
        amountCents: Number(obj.amount_refunded) || 0,
      });
    case 'charge.dispute.created':
      return base(event, {
        kind: 'charged_back',
        externalReference: obj.metadata?.orderId || '',
        amountCents: Number(obj.amount) || 0,
      });
    default:
      return base(event, {});
  }
}
