import { normalizeMercadoPagoPayment } from './mercadopagoAdapter.js';
import { normalizeStripeEvent } from './stripeAdapter.js';

export function normalizeGatewayEvent(provider, payload, rawPayload) {
  switch (provider) {
    case 'mercadopago':
      return normalizeMercadoPagoPayment(payload, rawPayload);
    case 'stripe':
      return normalizeStripeEvent(payload);
    default:
      throw new Error(`Gateway desconhecido: ${provider}`);
  }
}
