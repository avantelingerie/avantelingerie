import pb from '../utils/pocketbaseClient.js';
import logger from '../utils/logger.js';
import { blingService } from './blingService.js';
import { notificationService } from './notificationService.js';
import { withLock } from './drop/locks.js';

function parseItens(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function findOrder(orderId) {
  try {
    const pedido = await pb.collection('pedidos').getOne(orderId, { $autoCancel: false });
    return { pedido, collectionName: 'pedidos' };
  } catch {
    try {
      const pedido = await pb.collection('orders').getOne(orderId, { $autoCancel: false });
      return { pedido, collectionName: 'orders' };
    } catch {
      return null;
    }
  }
}

async function decrementStock(pedido, tag) {
  const itens = parseItens(pedido.itens);
  for (const item of itens) {
    const varId = item.variacao_id || item.id;
    if (!varId) continue;
    try {
      const variacao = await pb.collection('variacoes').getOne(varId, { $autoCancel: false });
      const novoEstoque = Math.max(0, (parseInt(variacao.estoque, 10) || 0) - (parseInt(item.quantidade, 10) || 1));
      await pb.collection('variacoes').update(varId, { estoque: novoEstoque }, { $autoCancel: false });
      logger.info(`${tag} Estoque da variação ${varId} baixado: ${variacao.estoque} -> ${novoEstoque}`);
    } catch (err) {
      logger.warn(`${tag} Falha ao baixar variação ${varId}: ${err.message}`);
    }
  }
}

async function promoteReseller(pedido, tag) {
  const itens = parseItens(pedido.itens);
  const isAtacadoOrder =
    (pedido.observacoes && pedido.observacoes.includes('ATACADO')) ||
    itens.some((i) => i.is_atacado || (Number(i.preco_atacado) > 0 && Number(pedido.valor_total) >= 69.9));

  if (!isAtacadoOrder || !pedido.cliente_id) return;

  await pb.collection('users').update(pedido.cliente_id, {
    tipo_cliente: 'revendedor',
    commercial_profile: 'reseller',
    account_level: 'verified',
  }, { $autoCancel: false });
  logger.info(`${tag} Cliente ${pedido.cliente_id} promovido automaticamente a Revendedora VIP.`);

  try {
    const sols = await pb.collection('solicitacoes_revendedor').getFullList({
      filter: pb.filter('user_id = {:uid} || cpf_cnpj = {:cpf}', {
        uid: String(pedido.cliente_id || ''),
        cpf: String(pedido.cpf || ''),
      }),
      $autoCancel: false,
    });
    for (const s of sols) {
      if (s.status !== 'aprovado') {
        await pb.collection('solicitacoes_revendedor').update(s.id, { status: 'aprovado' }, { $autoCancel: false });
      }
    }
  } catch (err) {
    logger.warn(`${tag} Erro ao atualizar solicitacoes_revendedor: ${err.message}`);
  }

  try {
    await notificationService.sendResellerWelcomeNotification({
      name: pedido.cliente_nome,
      email: pedido.cliente_email,
      phone: pedido.cliente_telefone,
    });
  } catch (err) {
    logger.warn(`${tag} Erro ao enviar notificação VIP: ${err.message}`);
  }
}

/**
 * Sincroniza o pedido com o Bling ERP de forma idempotente.
 * Relê o pedido dentro do lock e só envia se bling_pedido_id estiver vazio.
 */
export async function ensureBlingSync(orderId, tag = '[BlingSync]') {
  return withLock(`bling:${orderId}`, async () => {
    const found = await findOrder(orderId);
    if (!found) return { status: 'order_not_found' };
    const { pedido } = found;

    if (pedido.drop_order === true) return { status: 'drop_skipped' };
    if (pedido.bling_pedido_id) return { status: 'already_synced', blingPedidoId: pedido.bling_pedido_id };

    try {
      await blingService.sincronizarPedido(pedido);
      logger.info(`${tag} Pedido ${pedido.numero_pedido || orderId} sincronizado com Bling ERP com sucesso.`);
      return { status: 'synced' };
    } catch (err) {
      logger.warn(`${tag} Falha não-bloqueante no Bling ERP para pedido ${orderId}: ${err.message}`);
      return { status: 'bling_failed', error: err.message };
    }
  });
}

/**
 * Confirma um pedido da loja principal a partir de um pagamento APPROVED do Mercado Pago.
 * Idempotente: webhook e reconciliador podem chamar concorrentemente sem baixar estoque ou duplicar Bling.
 */
export async function confirmOrderFromMercadoPago(orderId, payment, correlationId = 'MP') {
  const tag = `[OrderConfirm][${correlationId}]`;

  const confirmation = await withLock(`order:${orderId}`, async () => {
    const found = await findOrder(orderId);
    if (!found) {
      logger.error(`${tag} Pedido ${orderId} não encontrado.`);
      return { status: 'order_not_found' };
    }
    const { pedido, collectionName } = found;

    // Isolamento Pilar 7: pedidos Drop NUNCA passam pelo fluxo da loja principal
    if (pedido.drop_order === true) {
      logger.warn(`${tag} Pedido ${orderId} é Drop. Ignorado no fluxo da loja principal.`);
      return { status: 'drop_skipped' };
    }

    if (pedido.status === 'confirmado') {
      return { status: 'already_confirmed', pedido };
    }

    const historico = Array.isArray(pedido.historico_status) ? [...pedido.historico_status] : [];
    if (!historico.some((h) => h.status === 'confirmado')) {
      historico.push({
        status: 'confirmado',
        timestamp: new Date().toISOString(),
        detalhes: `Pagamento aprovado via Mercado Pago (${payment.payment_method_id || 'cartão/pix'}) - ID ${payment.id}`,
      });
    }

    // Grava 'confirmado' ANTES dos efeitos: guard atômico contra baixa dupla de estoque
    await pb.collection(collectionName).update(orderId, {
      status: 'confirmado',
      mercadopago_payment_id: String(payment.id),
      historico_status: historico,
    }, { $autoCancel: false });

    logger.info(`${tag} Pedido ${pedido.numero_pedido || orderId} atualizado para 'confirmado'.`);

    try {
      await decrementStock(pedido, tag);
    } catch (err) {
      logger.error(`${tag} Erro geral ao baixar estoque: ${err.message}`);
    }

    return { status: 'confirmed', pedido };
  });

  if (confirmation.status === 'order_not_found' || confirmation.status === 'drop_skipped') {
    return { status: confirmation.status, orderId };
  }

  if (confirmation.status === 'confirmed') {
    const { pedido } = confirmation;
    try {
      await notificationService.sendOrderStatusNotification(pedido, 'confirmado');
    } catch (err) {
      logger.warn(`${tag} Erro ao enviar notificação: ${err.message}`);
    }

    try {
      await promoteReseller(pedido, tag);
    } catch (err) {
      logger.warn(`${tag} Erro ao promover revendedora VIP: ${err.message}`);
    }
  }

  // Bling roda tanto para 'confirmed' quanto 'already_confirmed' (cura envios que falharam antes)
  try {
    await ensureBlingSync(orderId, tag);
  } catch (err) {
    logger.warn(`${tag} Erro no ensureBlingSync: ${err.message}`);
  }

  return { status: confirmation.status, orderId };
}

export default { confirmOrderFromMercadoPago, ensureBlingSync };
