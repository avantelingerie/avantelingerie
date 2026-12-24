import { mercadoPagoService } from '../../mercadoPagoService.js';
import logger from '../../../utils/logger.js';

/**
 * Adapter de pagamento 100% Transparente do Drop da Avante sobre o mercadoPagoService existente.
 * Isola o checkout do Drop (Pilar 7) sem alterar rotas ou comportamento da loja principal.
 * A cliente NUNCA sai da vitrine da revendedora:
 * - PIX: PIX Transparente (QR Code base64 + Copia e Cola na própria vitrine)
 * - Cartão: Cartão Transparente PCI-DSS (tokenizado no navegador via SDK JS do Mercado Pago, até 6x)
 */
export function createDropMercadoPagoGateway({ mpService = mercadoPagoService } = {}) {
  return {
    async createPayment({ order, external_reference, amount, method, payer, description, shippingCents = 0, cardData }) {
      const creds = await mpService.getCredentials();
      if (!creds?.isConfigured || !creds?.isActive) {
        return { provider: 'pending_config', status: 'pending', method };
      }

      const orderPayload = {
        ...(order || {}),
        id: order?.id || external_reference,
        numero_pedido: order?.numero_pedido || description || external_reference,
        valor_total: Number(amount),
        valor_frete: Math.round(Number(shippingCents || 0)) / 100,
        cliente_nome: order?.cliente_nome || payer?.name || 'Cliente',
        cliente_email: order?.cliente_email || payer?.email || '',
        cliente_cpf: order?.cliente_cpf || payer?.cpf || '',
        cpf: order?.cliente_cpf || payer?.cpf || '',
        metodo_pagamento: method === 'card' ? 'credit_card' : 'pix',
      };

      if (method === 'pix') {
        const pix = await mpService.createPixPayment(orderPayload);
        return {
          provider: 'mercadopago',
          method: 'pix',
          payment_id: pix.id,
          status: pix.status || 'pending',
          status_detail: pix.status_detail || '',
          external_reference: String(orderPayload.id),
          amount: Number(amount),
          qr_code: pix.qr_code || '',
          pix_copy_paste: pix.qr_code || '',
          qr_code_base64: pix.qr_code_base64 || '',
          ticket_url: pix.ticket_url || '',
          date_of_expiration: pix.date_of_expiration || null,
        };
      }

      // Cartão 100% Transparente (PCI-DSS) dentro da vitrine Drop
      if (!cardData?.token) {
        return {
          provider: 'mercadopago',
          method: 'card',
          status: 'error',
          error: 'Dados do cartão não foram tokenizados. Preencha o cartão e tente novamente.',
        };
      }

      const maxParc = Math.min(6, Math.max(1, Number(creds.maxInstallments) || 6));
      const safeInstallments = Math.min(maxParc, Math.max(1, Math.trunc(Number(cardData.installments) || 1)));

      const cardRes = await mpService.createCardPayment(orderPayload, {
        token: String(cardData.token),
        installments: safeInstallments,
        payment_method_id: cardData.payment_method_id || undefined,
        issuer_id: cardData.issuer_id || undefined,
        payerIdentification: cardData.payerIdentification || undefined,
      });

      logger.info(`[DropMPGateway] Cartão Transparente processado para pedido Drop ${orderPayload.numero_pedido}: ID=${cardRes.id}, status=${cardRes.status}`);

      return {
        provider: 'mercadopago',
        method: 'card',
        payment_id: cardRes.id,
        status: cardRes.status || 'pending',
        status_detail: cardRes.status_detail || '',
        human_message: cardRes.human_message || '',
        installments: cardRes.installments || safeInstallments,
        payment_method_id: cardRes.payment_method_id || cardData.payment_method_id || '',
        card: cardRes.card || undefined,
        external_reference: String(orderPayload.id),
        amount: Number(amount),
      };
    },
  };
}

export default createDropMercadoPagoGateway;
