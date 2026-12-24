import 'dotenv/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import express from 'express';
import Stripe from 'stripe';
import axios from 'axios';
import pb from '../utils/pocketbaseClient.js';
import logger from '../utils/logger.js';
import { blingService } from '../services/blingService.js';
import { notificationService } from '../services/notificationService.js';
import { getBlingToken } from '../utils/blingTokenManager.js';
import { mercadoPagoService } from '../services/mercadoPagoService.js';
import { normalizeGatewayEvent } from '../services/drop/gateways/index.js';
import { handleDropPaymentEvent } from '../services/drop/dropWebhookService.js';
import { withLock } from '../services/drop/locks.js';

const router = express.Router();

function safeTimingEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function verifyBlingWebhookRequest(req) {
  const secret = process.env.BLING_WEBHOOK_SECRET || '';
  const hmacHeader = String(req.headers['x-bling-signature-256'] || '').trim();
  const tokenHeader = String(req.headers['x-webhook-token'] || req.query?.token || '').trim();

  // 1) Se o Bling enviar assinatura HMAC-SHA256 e houver secret/client_secret configurado, valida estritamente
  const hmacSecret = secret || process.env.BLING_CLIENT_SECRET || '';
  if (hmacHeader && hmacSecret) {
    const raw = req.rawBody ? Buffer.from(req.rawBody) : Buffer.from(JSON.stringify(req.body || {}), 'utf8');
    const expectedHex = createHmac('sha256', hmacSecret).update(raw).digest('hex');
    const cleanHeader = hmacHeader.replace(/^sha256=/i, '');
    if (safeTimingEqual(cleanHeader, expectedHex)) return { ok: true };
    return { ok: false, reason: 'invalid_hmac' };
  }

  // 2) Se BLING_WEBHOOK_SECRET estiver configurado, exige token correspondente
  if (secret) {
    if (safeTimingEqual(tokenHeader, secret)) return { ok: true };
    return { ok: false, reason: 'missing_or_invalid_token' };
  }

  return { ok: true, unauthenticated: true };
}

// POST /webhooks/bling - Handle Bling webhook events
router.post('/bling', async (req, res) => {
  try {
    const authCheck = verifyBlingWebhookRequest(req);
    if (!authCheck.ok) {
      logger.warn(`[Webhook Bling] Requisição rejeitada (${authCheck.reason}).`);
      return res.status(401).json({ sucesso: false, error: 'Assinatura/token Bling inválido.' });
    }
    const payload = req.body;
    logger.info(`[Webhook Bling] Recebido: ${JSON.stringify(payload)}`);

    // === BLOCO DE DIAGNÓSTICO TEMPORÁRIO (CLAUDE & LIA) ===
    try {
      await pb.collection('webhook_logs').create({
        origem: 'bling',
        payload: JSON.stringify(payload),
        headers: JSON.stringify(req.headers || {}),
      }, { $autoCancel: false });
    } catch (logErr) {
      logger.error(`[Webhook Bling] Falha ao salvar log de diagnóstico: ${logErr.message}`);
    }
    // === FIM DO BLOCO DE DIAGNÓSTICO ===

    // 1. Verifica se é um Webhook de Atualização de Status de Pedido / DANFE (Formato Antigo/Customizado)
    const { numero_pedido, danfe_url, codigo_rastreio } = payload;
    if (numero_pedido) {
      const pedidos = await pb.collection('pedidos').getFullList({
        filter: pb.filter('numero_pedido = {:n}', { n: String(numero_pedido) }),
        $autoCancel: false,
      });
      if (pedidos.length > 0) {
        const pedido = pedidos[0];
        const updateData = {};
        if (danfe_url) updateData.danfe_url = danfe_url;
        if (codigo_rastreio) {
          updateData.codigo_rastreio = codigo_rastreio;
          updateData.status = 'enviado';
          const novoHistorico = pedido.historico_status || [];
          novoHistorico.push({ status: 'enviado', timestamp: new Date().toISOString() });
          updateData.historico_status = novoHistorico;
        }
        await pb.collection('pedidos').update(pedido.id, updateData);
        if (codigo_rastreio) {
          notificationService.sendOrderStatusNotification(pedido, 'despachado', codigo_rastreio).catch(err => logger.error('Erro envio de notificacao:', err));
        }
        logger.info(`Webhook Bling (Pedido) processado: numero_pedido=${numero_pedido}`);
        return res.json({ sucesso: true, mensagem: 'Webhook Bling de Pedido processado' });
      }
    }

    // 1.5 Verifica se é um Webhook de Situação de Pedido Alterada (Bling V3 - Cancelamento)
    const pData = payload?.data || payload;
    let situacaoData = pData;
    if (typeof situacaoData === 'string') {
      try { situacaoData = JSON.parse(situacaoData); } catch (e) { /* ignore */ }
    }
    if (situacaoData && !Array.isArray(situacaoData) && situacaoData.situacao?.id && situacaoData.id) {
      const blingOrderId = String(situacaoData.id);
      const numeroLoja = situacaoData.numeroLoja || situacaoData.numero;
      
      // Chama a API do Bling para descobrir o status real do pedido (fallback duplo)
      let isCancelado = false;
      const sId = String(situacaoData.situacao.id);
      
      // O raio-x do webhook nos provou que o Cancelado vem com ID 12 e Valor 2.
      if (sId === '12' || sId === '15' || sId === '24') {
        isCancelado = true;
      } else {
        try {
          const token = await getBlingToken();
          const orderRes = await axios.get(`https://api.bling.com.br/Api/v3/pedidos/vendas/${blingOrderId}`, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
          });
          
          const situacaoObj = orderRes.data?.data?.situacao || {};
          const nomeSituacao = String(situacaoObj.valor || situacaoObj.nome || situacaoObj.descricao || '').toLowerCase();
          
          if (nomeSituacao.includes('cancelad') || nomeSituacao.includes('devolvid') || nomeSituacao.includes('estornad')) {
            isCancelado = true;
          } else {
            return res.json({ sucesso: true, mensagem: `Status ignorado: ${nomeSituacao} (ID: ${sId})` });
          }
        } catch (err) {
          logger.error(`[Webhook Bling Cancelamento] Erro API: ${err.message}`);
          return res.json({ sucesso: true, mensagem: `Ignorado: ID ${sId} não é de cancelamento padrão e API falhou` });
        }
      }

      if (isCancelado) {
        
        let records = [];
        try {
          // 1. Tenta buscar a compra pela nova coluna oficial que a Horizons criou
          records = await pb.collection('pedidos').getFullList({
            filter: pb.filter('bling_pedido_id = {:bid}', { bid: String(blingOrderId) }),
            $autoCancel: false,
          });
          
          // 2. Fallback de segurança: se não achar, busca pelo numero original da loja
          if (records.length === 0 && numeroLoja) {
             records = await pb.collection('pedidos').getFullList({
               filter: pb.filter('numero_pedido = {:n}', { n: String(numeroLoja) }),
               $autoCancel: false,
             });
          }
        } catch (e) {
          logger.error(`[Webhook Bling Cancelamento] Erro ao buscar pedido: ${e.message}`);
        }

        if (records.length > 0) {
          const pedidoLocal = records[0];
          
          if (pedidoLocal.status !== 'cancelado') {
            await pb.collection('pedidos').update(pedidoLocal.id, { status: 'cancelado' }, { $autoCancel: false });
            
            let itens = pedidoLocal.itens;
            if (typeof itens === 'string') {
               try { itens = JSON.parse(itens); } catch (e) {}
            }
            if (itens && Array.isArray(itens)) {
              for (const item of itens) {
                let variacao;
                try {
                  if (item.variacao_id) {
                    variacao = await pb.collection('variacoes').getOne(item.variacao_id, { $autoCancel: false });
                  } else if (item.sku) {
                    const varRecords = await pb.collection('variacoes').getFullList({
                      filter: pb.filter('sku = {:s}', { s: String(item.sku) }),
                      $autoCancel: false,
                    });
                    if (varRecords.length > 0) variacao = varRecords[0];
                  }
                } catch (e) {}
                
                if (variacao) {
                  const novoEstoque = (parseInt(variacao.estoque) || 0) + (parseInt(item.quantidade) || 1);
                  await pb.collection('variacoes').update(variacao.id, { estoque: novoEstoque }, { $autoCancel: false });
                  
                  await pb.collection('movimentacoes_estoque').create({
                    variacao_id: variacao.id,
                    sku: variacao.sku,
                    tipo: 'entrada',
                    quantidade: (parseInt(item.quantidade) || 1),
                    motivo: 'Sincronização automática via Webhook do Bling (Cancelamento)',
                    origem: 'bling'
                  }, { $autoCancel: false });
                  
                  logger.info(`[Webhook Bling Cancelamento] Estoque devolvido para variação ${variacao.sku}: ${variacao.estoque} -> ${novoEstoque}`);
                }
              }
            }
            logger.info(`Webhook Bling (Cancelamento) processado para o pedido Bling #${blingOrderId} (Local: ${pedidoLocal.id})`);
          }
          return res.json({ sucesso: true, mensagem: 'Webhook Bling de Cancelamento processado' });
        } else {
          logger.warn(`[Webhook Bling Cancelamento] Pedido Bling #${blingOrderId} (Loja #${numeroLoja}) não encontrado no banco local. Ignorando.`);
          return res.json({ sucesso: true, mensagem: 'Ignorado: Pedido não encontrado no banco local' });
        }
      }
    }

    // 2. Verifica se é um Webhook de Estoque (Bling V3)
    let estoques = [];
    if (payload?.data) {
      let parsedData = payload.data;
      if (typeof payload.data === 'string') {
        try { parsedData = JSON.parse(payload.data); } catch(e) { logger.debug(`[Webhook Bling] Erro parse: ${e.message}`); }
      }
      if (Array.isArray(parsedData)) estoques = parsedData;
      else if (parsedData?.retorno?.estoques) estoques = parsedData.retorno.estoques;
      else if (parsedData?.codigo && parsedData?.saldoFisico !== undefined) estoques = [parsedData];
    } else if (payload?.retorno?.estoques) {
      estoques = payload.retorno.estoques;
    } else if (Array.isArray(payload)) {
      estoques = payload;
    } else if (payload?.codigo && payload?.saldoFisico !== undefined) {
      estoques = [payload];
    }
    if (estoques.length > 0) {
      for (const est of estoques) {
        const item = est.estoque || est;
        const blingProductId = item.produto?.id || item.idProduto;
        const sku = item.codigo || item.sku;
        const saldo = item.saldoFisico !== undefined ? item.saldoFisico : (item.saldo !== undefined ? item.saldo : item.estoqueAtual);
        logger.info(`[Webhook Bling Estoque] ProdutoID=${blingProductId}, SKU=${sku}, Saldo=${saldo}.`);
        
        if (sku && saldo !== undefined) {
          try {
            const records = await pb.collection('variacoes').getFullList({
              filter: pb.filter('sku = {:s}', { s: String(sku) }),
              $autoCancel: false,
            });
            if (records.length > 0) {
              const variacao = records[0];
              const qtd_anterior = variacao.estoque || 0;
              const novoSaldo = parseInt(saldo);
              
              if (qtd_anterior !== novoSaldo) {
                await pb.collection('variacoes').update(variacao.id, { estoque: novoSaldo }, { $autoCancel: false });
                
                // Registrar histórico da movimentação
                const tipoMov = novoSaldo > qtd_anterior ? 'entrada' : 'saida';
                const diff = Math.abs(novoSaldo - qtd_anterior);
                await pb.collection('movimentacoes_estoque').create({
                  variacao_id: variacao.id,
                  sku: sku,
                  tipo: tipoMov,
                  quantidade: diff,
                  motivo: 'Sincronização automática via Webhook do Bling (Espelho ERP)',
                  origem: 'bling'
                }, { $autoCancel: false });
                
                logger.info(`[Webhook Bling Estoque] Variação ${sku} espelhada com sucesso: ${qtd_anterior} -> ${novoSaldo}`);
              }
            } else {
              logger.warn(`[Webhook Bling Estoque] SKU ${sku} não encontrado na base local para espelhamento.`);
            }
          } catch (err) {
            logger.error(`[Webhook Bling Estoque] Erro ao espelhar estoque do SKU ${sku}: ${err.message}`);
          }
        }
      }
      return res.status(200).send('OK');
    }

    // 3. Verifica se é um Webhook de Produto (Bling V3)
    let produtos = payload?.data?.retorno?.produtos || payload?.retorno?.produtos || [];
    if (typeof payload?.data === 'string') {
      try {
        const parsed = JSON.parse(payload.data);
        produtos = parsed?.retorno?.produtos || [];
      } catch (parseErr) {
        logger.debug(`[Webhook Bling] Erro ao fazer parse de payload.data como JSON: ${parseErr.message}`);
      }
    }
    if (produtos.length > 0) {
      logger.info(`[Webhook Bling Produto] Detectado cadastro/atualização de produto.`);
      return res.status(200).send('OK');
    }

    // Retorno padrão caso não seja nenhum dos formatos conhecidos
    return res.status(200).send('OK');
  } catch (error) {
    logger.error(`[Webhook Bling] Erro ao processar: ${error.message}`);
    return res.status(500).send('Erro interno');
  }
});

// (Rotas antigas removidas pois foram unificadas na rota /bling principal acima)

// POST /webhooks/stripe - Handle Stripe webhook events
router.post('/stripe', async (req, res) => {
  let endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!endpointSecret) {
    try {
      const configs = await pb.collection('integracoes_config').getFullList({
        filter: 'servico = "stripe" && (chave_nome = "webhook_secret" || chave_nome = "stripe_webhook_secret")',
        $autoCancel: false
      });
      if (configs.length > 0 && configs[0].chave_valor) {
        endpointSecret = configs[0].chave_valor;
      }
    } catch (err) {
      logger.error('[StripeWebhook] Erro ao buscar webhook_secret no PocketBase:', err.message);
    }
  }

  let event = req.body;

  if (endpointSecret) {
    const sig = req.headers['stripe-signature'];
    try {
      let stripeSecretKey = process.env.STRIPE_SECRET_KEY;
      if (!stripeSecretKey) {
        const configs = await pb.collection('integracoes_config').getFullList({
          filter: 'servico = "stripe" && (chave_nome = "sk_live" || chave_nome = "stripe_sk_live")',
          $autoCancel: false
        });
        if (configs.length > 0 && configs[0].chave_valor) {
          stripeSecretKey = configs[0].chave_valor;
        }
      }
      if (stripeSecretKey) {
        const stripe = new Stripe(stripeSecretKey);
        event = stripe.webhooks.constructEvent(req.rawBody, sig, endpointSecret);
      }
    } catch (err) {
      logger.error(`⚠️  Webhook signature verification failed.`, err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }
  } else {
    logger.warn('Stripe webhook received but webhook_secret is not configured. Signature verification bypassed.');
  }

  // Handle Stripe events
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object;
    const orderId = session.metadata?.orderId || session.client_reference_id;

    if (orderId) {
      logger.info(`[StripeWebhook] Processando pagamento aprovado para pedidoId=${orderId}`);

      let pedido = null;
      let collectionName = 'pedidos';

      try {
        pedido = await pb.collection('pedidos').getOne(orderId, { $autoCancel: false });
      } catch (err1) {
        try {
          pedido = await pb.collection('orders').getOne(orderId, { $autoCancel: false });
          collectionName = 'orders';
        } catch (err2) {
          logger.error(`[StripeWebhook] Pedido ${orderId} não encontrado em pedidos ou orders.`);
        }
      }

      if (pedido) {
        await withLock(`order:${pedido.id}`, async () => {
          const freshPedido = await pb.collection(collectionName).getOne(pedido.id, { $autoCancel: false }).catch(() => pedido);
          if (freshPedido.status === 'confirmado') {
            logger.info(`[StripeWebhook] Pedido #${pedido.id} já confirmado. Idempotência garantida.`);
            return;
          }

          const updateData = {
            status: 'confirmado',
          };

          const novoHistorico = freshPedido.historico_status || [];
          if (!novoHistorico.some(h => h.status === 'confirmado')) {
            novoHistorico.push({
              status: 'confirmado',
              timestamp: new Date().toISOString(),
              detalhes: 'Pagamento aprovado via Stripe (Checkout)',
            });
            updateData.historico_status = novoHistorico;
          }

          await pb.collection(collectionName).update(pedido.id, updateData, { $autoCancel: false });
          notificationService.sendOrderStatusNotification(freshPedido, 'pago').catch(err => logger.error('Erro notificacao pago:', err));
          
          logger.info(`[StripeWebhook] Status do pedido #${pedido.id} atualizado para 'confirmado' com sucesso.`);

          // Baixar estoque das variações no PocketBase (protegido pelo lock de idempotência)
          try {
            let itens = freshPedido.itens;
            if (typeof itens === 'string') {
              itens = JSON.parse(itens);
            }
            if (itens && Array.isArray(itens)) {
              for (const item of itens) {
                let variacao;
                try {
                  if (item.variacao_id) {
                    variacao = await pb.collection('variacoes').getOne(item.variacao_id, { $autoCancel: false });
                  } else if (item.sku) {
                    const records = await pb.collection('variacoes').getFullList({
                      filter: pb.filter('sku = {:s}', { s: String(item.sku) }),
                      $autoCancel: false,
                    });
                    if (records.length > 0) variacao = records[0];
                  }
                } catch (e) {
                  // Ignora erro e cai na validação abaixo
                }
                if (!variacao) {
                  logger.warn(`[StripeWebhook] Variação ${item.variacao_id || item.sku || 'Desconhecida'} não encontrada. Ignorando baixa.`);
                  continue;
                }
                const novoEstoque = Math.max(0, (parseInt(variacao.estoque) || 0) - (parseInt(item.quantidade) || 1));
                await pb.collection('variacoes').update(variacao.id, { estoque: novoEstoque }, { $autoCancel: false });
                logger.info(`[StripeWebhook] Estoque baixado para variação ${variacao.id}: ${variacao.estoque} -> ${novoEstoque}`);
              }
            }
          } catch (errEstoque) {
            logger.error(`[StripeWebhook] Erro geral ao processar baixa de estoque no Stripe: ${errEstoque.message}`);
          }

          // Envia automaticamente para o Bling
          try {
            await blingService.sendPedidoToBling(freshPedido);
            logger.info(`[StripeWebhook] Pedido #${pedido.id} enviado para o Bling com sucesso automaticamente.`);
          } catch (blingErr) {
            logger.error(`[StripeWebhook] Erro ao enviar pedido #${pedido.id} para o Bling: ${blingErr.message}`);
          }
        });
      }
    } else {
      logger.warn('[StripeWebhook] Nenhuma orderId encontrada nos metadados do session.');
    }
  } else if (event.type === 'checkout.session.expired') {
    const session = event.data.object;
    const orderId = session.metadata?.orderId || session.client_reference_id;

    if (orderId) {
      logger.info(`[StripeWebhook] Processando expiração da sessão de checkout para pedidoId=${orderId}`);

      let pedido = null;
      let collectionName = 'pedidos';

      try {
        pedido = await pb.collection('pedidos').getOne(orderId, { $autoCancel: false });
      } catch (err1) {
        try {
          pedido = await pb.collection('orders').getOne(orderId, { $autoCancel: false });
          collectionName = 'orders';
        } catch (err2) {
          logger.error(`[StripeWebhook] Pedido ${orderId} não encontrado em pedidos ou orders.`);
        }
      }

      if (pedido) {
        await withLock(`order:${pedido.id}`, async () => {
          const freshPedido = await pb.collection(collectionName).getOne(pedido.id, { $autoCancel: false }).catch(() => pedido);
          if (freshPedido.status === 'cancelado' || freshPedido.status === 'confirmado') {
            logger.info(`[StripeWebhook] Expiração ignorada para pedido #${pedido.id} (status atual: ${freshPedido.status}).`);
            return;
          }

          const updateData = {
            status: 'cancelado',
          };

          const novoHistorico = freshPedido.historico_status || [];
          if (!novoHistorico.some(h => h.status === 'cancelado')) {
            novoHistorico.push({
              status: 'cancelado',
              timestamp: new Date().toISOString(),
              detalhes: 'Pedido cancelado por expiração da sessão de pagamento na Stripe.',
            });
            updateData.historico_status = novoHistorico;
          }

          await pb.collection(collectionName).update(pedido.id, updateData, { $autoCancel: false });
          logger.info(`[StripeWebhook] Status do pedido #${pedido.id} atualizado para 'cancelado' por expiração com sucesso.`);

          // Devolver estoque das variações (uma única vez, protegido pelo lock)
          try {
            let itens = freshPedido.itens;
            if (typeof itens === 'string') {
              try { itens = JSON.parse(itens); } catch (e) { itens = []; }
            }
            if (itens && Array.isArray(itens)) {
              for (const item of itens) {
                if (!item.variacao_id) continue;
                try {
                  const variacao = await pb.collection('variacoes').getOne(item.variacao_id, { $autoCancel: false });
                  const novoEstoque = (parseInt(variacao.estoque) || 0) + (parseInt(item.quantidade) || 1);
                  await pb.collection('variacoes').update(item.variacao_id, { estoque: novoEstoque }, { $autoCancel: false });
                  logger.info(`[StripeWebhook] Estoque devolvido para variação ${item.variacao_id}: ${variacao.estoque} -> ${novoEstoque}`);
                } catch (errVar) {
                  logger.warn(`[StripeWebhook] Erro ao devolver estoque da variação ${item.variacao_id}: ${errVar.message}`);
                }
              }
            }
          } catch (errEstoque) {
            logger.error(`[StripeWebhook] Erro geral ao processar retorno de estoque: ${errEstoque.message}`);
          }
        });
      }
    } else {
      logger.warn('[StripeWebhook] Nenhuma orderId encontrada nos metadados do session de expiração.');
    }
  }

  res.json({
    message: 'Stripe webhook processed',
  });
});

// POST /webhooks/melhorenvio - Handle Melhor Envio webhook events
router.post('/melhorenvio', async (req, res) => {
  // Placeholder for Melhor Envio webhook implementation
  logger.info('Webhook Melhor Envio recebido');

  res.json({
    message: 'Melhor Envio webhook received',
  });
});

// POST /webhooks/mercadopago - Handle Mercado Pago webhook & IPN events
router.post('/mercadopago', async (req, res) => {
  const correlationId = `MP-${Date.now()}`;
  try {
    const payload = req.body || {};
    const query = req.query || {};

    const dataId = String(payload.data?.id || payload.id || query['data.id'] || query.id || '');
    const eventType = String(payload.type || payload.action || query.topic || query.type || '');

    logger.info(`[MercadoPagoWebhook][${correlationId}] Evento recebido: type=${eventType}, id=${dataId}`);

    // === DIAGNÓSTICO EM BANCO (LOGS) ===
    try {
      await pb.collection('webhook_logs').create({
        origem: 'mercadopago',
        payload: JSON.stringify({ body: payload, query }),
        headers: JSON.stringify(req.headers || {}),
      }, { $autoCancel: false });
    } catch {
      // Ignora erro de gravação de log
    }

    if (!dataId) {
      logger.warn(`[MercadoPagoWebhook][${correlationId}] Notificação recebida sem identificador (id/data.id).`);
      return res.status(200).json({ status: 'ignored', reason: 'no_id' });
    }

    // 1. Validação estrita de Assinatura HMAC SHA-256 (bloqueia assinatura inválida; IPN legado sem x-signature só via query.topic=payment)
    let isSignatureValid = false;
    const creds = await mercadoPagoService.getCredentials();
    if (creds.webhookSecret) {
      const hasSignatureHeader = Boolean(req.headers['x-signature']);
      const isLegacyIpn = !hasSignatureHeader && query.topic === 'payment';
      if (!isLegacyIpn) {
        isSignatureValid = mercadoPagoService.verifyWebhookSignature(req.headers, dataId, creds.webhookSecret);
        if (!isSignatureValid) {
          logger.warn(`[MercadoPagoWebhook][${correlationId}] Assinatura HMAC inválida rejeitada para id=${dataId}.`);
          return res.status(401).json({ status: 'invalid_signature' });
        }
        logger.info(`[MercadoPagoWebhook][${correlationId}] Assinatura HMAC verificada com sucesso.`);
      } else {
        logger.info(`[MercadoPagoWebhook][${correlationId}] IPN legado (topic=payment) sem x-signature — validando estritamente via API Oficial.`);
      }
    }

    // 2. Processa apenas eventos de pagamento (payment / payment.updated / payment.created)
    const isPaymentEvent = eventType.includes('payment') || query.topic === 'payment' || !eventType;
    if (!isPaymentEvent) {
      logger.info(`[MercadoPagoWebhook][${correlationId}] Evento ${eventType} ignorado (não é pagamento).`);
      return res.status(200).json({ status: 'ignored', eventType });
    }

    // 3. Consulta detalhes oficiais do pagamento na API do Mercado Pago (503 em falha transitória para retry do MP)
    let payment = null;
    try {
      payment = await mercadoPagoService.getPayment(dataId);
    } catch (errPayment) {
      logger.error(`[MercadoPagoWebhook][${correlationId}] Erro ao consultar pagamento ${dataId}: ${errPayment.message}`);
      return res.status(503).json({ status: 'payment_lookup_failed' });
    }

    if (!payment) {
      return res.status(200).json({ status: 'payment_not_found' });
    }

    const orderId = payment.external_reference || payment.metadata?.order_id;
    if (!orderId) {
      logger.warn(`[MercadoPagoWebhook][${correlationId}] Pagamento ${dataId} não possui external_reference ou metadata.order_id.`);
      return res.status(200).json({ status: 'no_order_reference' });
    }

    // 4. Localiza o pedido correspondente no PocketBase
    let pedido = null;
    let collectionName = 'pedidos';
    try {
      pedido = await pb.collection('pedidos').getOne(orderId, { $autoCancel: false });
    } catch {
      try {
        pedido = await pb.collection('orders').getOne(orderId, { $autoCancel: false });
        collectionName = 'orders';
      } catch {
        logger.error(`[MercadoPagoWebhook][${correlationId}] Pedido ${orderId} não encontrado.`);
        return res.status(200).json({ status: 'order_not_found' });
      }
    }

    logger.info(`[MercadoPagoWebhook][${correlationId}] Pedido ${pedido.numero_pedido || orderId} localizado. Status MP: ${payment.status}, Status Loja: ${pedido.status}`);

    // Isolamento Drop da Avante (Pilar 7): pedidos Drop NUNCA caem no fluxo da loja principal, mesmo se DROP_ENABLED estiver desligado.
    if (pedido.drop_order === true) {
      if (process.env.DROP_ENABLED !== 'true') {
        logger.warn(`[MercadoPagoWebhook][${correlationId}] Pedido Drop ${orderId} ignorado pois DROP_ENABLED != true.`);
        return res.status(200).json({ status: 'drop_disabled_ignored' });
      }
      const dropEvent = normalizeGatewayEvent('mercadopago', payment, { body: payload, query });
      const dropResult = await handleDropPaymentEvent(pb, dropEvent, correlationId);
      return res.status(200).json({ status: 'drop_processed', ...dropResult });
    }

    // 5. Conciliação Financeira e de Moeda (Nemotron P0)
    if (payment.currency_id && payment.currency_id !== 'BRL') {
      logger.error(`[MercadoPagoWebhook][${correlationId}] Moeda divergente detectada: ${payment.currency_id} !== BRL.`);
      await pb.collection(collectionName).update(orderId, {
        observacoes: `ALERTA AUDITORIA: Moeda divergente no Mercado Pago (${payment.currency_id})`,
      }, { $autoCancel: false });
      return res.status(200).json({ status: 'currency_mismatch' });
    }

    const paymentAmount = Number(payment.transaction_amount) || 0;
    const orderTotal = Number(pedido.valor_total) || 0;
    if (Math.abs(paymentAmount - orderTotal) > 0.05) {
      logger.warn(`[MercadoPagoWebhook][${correlationId}] Divergência de valor: Pago R$ ${paymentAmount} vs Pedido R$ ${orderTotal}.`);
      await pb.collection(collectionName).update(orderId, {
        observacoes: `ALERTA AUDITORIA: Valor pago (R$ ${paymentAmount}) diverge do total do pedido (R$ ${orderTotal})`,
      }, { $autoCancel: false });
      if (paymentAmount < orderTotal) {
        return res.status(200).json({ status: 'amount_underpaid' });
      }
    }

    // 6. Idempotência Atômica Blindada com Lock por Pedido (impede baixa dupla em webhooks simultâneos)
    return await withLock(`order:${orderId}`, async () => {
      const freshPedido = await pb.collection(collectionName).getOne(orderId, { $autoCancel: false }).catch(() => pedido);
      if (freshPedido.status === 'confirmado' && freshPedido.mercadopago_payment_id === String(payment.id)) {
        logger.info(`[MercadoPagoWebhook][${correlationId}] Pedido ${orderId} já confirmado para o pagamento ${payment.id}. Idempotência garantida.`);
        return res.status(200).json({ status: 'already_confirmed' });
      }
      pedido = freshPedido;

      // 7. Processamento de Status Aprovado
      if (payment.status === 'approved') {
        if (pedido.status === 'confirmado') {
          logger.info(`[MercadoPagoWebhook][${correlationId}] Pedido ${orderId} já estava confirmado. Ignorando reprocessamento.`);
          return res.status(200).json({ status: 'already_confirmed' });
        }
        const historico = pedido.historico_status || [];
      if (!historico.some(h => h.status === 'confirmado')) {
        historico.push({
          status: 'confirmado',
          timestamp: new Date().toISOString(),
          detalhes: `Pagamento aprovado via Mercado Pago (${payment.payment_method_id || 'cartão/pix'}) - ID ${payment.id}`,
        });
      }

      await pb.collection(collectionName).update(orderId, {
        status: 'confirmado',
        mercadopago_payment_id: String(payment.id),
        historico_status: historico,
      }, { $autoCancel: false });

      logger.info(`[MercadoPagoWebhook][${correlationId}] Pedido ${pedido.numero_pedido || orderId} atualizado para 'confirmado' com sucesso.`);

      // 8. Desacoplamento de Efeitos Colaterais (Estoque, Bling, Lia)
      (async () => {
        // Baixa de estoque
        try {
          if (pedido.itens && pedido.itens.length > 0) {
            for (const item of pedido.itens) {
              const varId = item.variacao_id || item.id;
              if (varId) {
                try {
                  const variacao = await pb.collection('variacoes').getOne(varId, { $autoCancel: false });
                  const novoEstoque = Math.max(0, (parseInt(variacao.estoque, 10) || 0) - (parseInt(item.quantidade, 10) || 1));
                  await pb.collection('variacoes').update(varId, { estoque: novoEstoque }, { $autoCancel: false });
                  logger.info(`[MercadoPagoWebhook][${correlationId}] Estoque da variação ${varId} baixado: ${variacao.estoque} -> ${novoEstoque}`);
                } catch (errVar) {
                  logger.warn(`[MercadoPagoWebhook][${correlationId}] Falha ao baixar variação ${varId}: ${errVar.message}`);
                }
              }
            }
          }
        } catch (errEstoque) {
          logger.error(`[MercadoPagoWebhook][${correlationId}] Erro geral ao baixar estoque: ${errEstoque.message}`);
        }

        // Notificação de confirmação (Lia / WhatsApp)
        try {
          await notificationService.sendOrderStatusNotification(pedido, 'confirmado');
        } catch (errNotif) {
          logger.warn(`[MercadoPagoWebhook][${correlationId}] Erro ao enviar notificação: ${errNotif.message}`);
        }

        // Envio para o Bling ERP
        try {
          await blingService.sincronizarPedido(pedido);
          logger.info(`[MercadoPagoWebhook][${correlationId}] Pedido sincronizado com Bling ERP com sucesso.`);
        } catch (errBling) {
          logger.warn(`[MercadoPagoWebhook][${correlationId}] Falha não-bloqueante no Bling ERP: ${errBling.message}`);
        }

        // Promoção automática B2B (Revendedora VIP - Tag Laranja) se for pedido de atacado ou >= R$ 69,90
        try {
          const isAtacadoOrder = (pedido.observacoes && pedido.observacoes.includes('ATACADO')) ||
            (pedido.itens && pedido.itens.some(i => i.is_atacado || (Number(i.preco_atacado) > 0 && Number(pedido.valor_total) >= 69.90)));
          
          if (isAtacadoOrder && pedido.cliente_id) {
            await pb.collection('users').update(pedido.cliente_id, {
              tipo_cliente: 'revendedor',
              commercial_profile: 'reseller',
              account_level: 'verified'
            }, { $autoCancel: false });
            logger.info(`[MercadoPagoWebhook][${correlationId}] Cliente ${pedido.cliente_id} promovido automaticamente a Revendedora VIP (Tag Laranja Aprovado B2B).`);

            // Se houver solicitacao de revenda pendente, marca como aprovado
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
            } catch (errSol) {
              logger.warn(`[MercadoPagoWebhook][${correlationId}] Erro ao atualizar solicitacoes_revendedor: ${errSol.message}`);
            }

            // Dispara notificação VIP de boas-vindas com dados da revendedora
            try {
              await notificationService.sendResellerWelcomeNotification({
                name: pedido.cliente_nome,
                email: pedido.cliente_email,
                phone: pedido.cliente_telefone
              });
              logger.info(`[MercadoPagoWebhook][${correlationId}] Notificação VIP de Revendedora despachada para ${pedido.cliente_email}.`);
            } catch (errNotifVip) {
              logger.warn(`[MercadoPagoWebhook][${correlationId}] Erro ao enviar notificação VIP de boas-vindas: ${errNotifVip.message}`);
            }
          }
        } catch (errPromo) {
          logger.warn(`[MercadoPagoWebhook][${correlationId}] Erro ao promover revendedora VIP: ${errPromo.message}`);
        }
      })().catch(errSide => logger.error(`[MercadoPagoWebhook][${correlationId}] Erro em side-effects: ${errSide.message}`));

      return res.status(200).json({ status: 'approved_processed', orderId });
    }

    // 9. Pagamento Rejeitado / Cancelado
    if (payment.status === 'rejected' || payment.status === 'cancelled') {
      const historico = pedido.historico_status || [];
      historico.push({
        status: 'cancelado',
        timestamp: new Date().toISOString(),
        detalhes: `Pagamento ${payment.status} no Mercado Pago (Motivo: ${payment.status_detail || 'não especificado'})`,
      });

      await pb.collection(collectionName).update(orderId, {
        status: 'cancelado',
        historico_status: historico,
      }, { $autoCancel: false });

      logger.info(`[MercadoPagoWebhook][${correlationId}] Pedido ${pedido.numero_pedido || orderId} cancelado devido ao status ${payment.status}.`);
      return res.status(200).json({ status: 'cancellation_processed' });
    }

      return res.status(200).json({ status: 'unhandled_status', mpStatus: payment.status });
    });
  } catch (errGeneral) {
    logger.error(`[MercadoPagoWebhook][${correlationId}] Erro crítico no webhook: ${errGeneral.message}`);
    return res.status(503).json({ status: 'error_retry', message: errGeneral.message });
  }
});

// ==========================================
// WEBHOOK META (INSTAGRAM DIRECT & FACEBOOK MESSENGER - LIA AI)
// ==========================================

// Cache em memória para evitar duplicações de mensagens reenviadas pela Meta
const processedMetaMessageIds = new Set();
function isMetaMessageDuplicated(mid) {
  if (!mid) return false;
  if (processedMetaMessageIds.has(mid)) return true;
  processedMetaMessageIds.add(mid);
  if (processedMetaMessageIds.size > 2000) {
    const it = processedMetaMessageIds.values();
    for (let i = 0; i < 500; i++) {
      processedMetaMessageIds.delete(it.next().value);
    }
  }
  return false;
}

// Helper para buscar o token de acesso da Meta (PocketBase com fallback para process.env)
async function getMetaAccessToken(channel = 'instagram') {
  try {
    if (channel === 'messenger' || channel === 'facebook') {
      const fbConfigs = await pb.collection('integracoes_config').getFullList({
        filter: '(servico = "facebook" || servico = "messenger") && chave_nome = "access_token" && ativo = true',
        $autoCancel: false,
      });
      if (fbConfigs.length > 0 && fbConfigs[0].chave_valor) {
        return fbConfigs[0].chave_valor;
      }
      if (process.env.FACEBOOK_PAGE_ACCESS_TOKEN) {
        return process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
      }
    }

    const configs = await pb.collection('integracoes_config').getFullList({
      filter: 'servico = "instagram" && chave_nome = "access_token" && ativo = true',
      $autoCancel: false,
    });
    if (configs.length > 0 && configs[0].chave_valor) {
      return configs[0].chave_valor;
    }
  } catch (err) {
    // fallback silencioso
  }
  return process.env.INSTAGRAM_PAGE_ACCESS_TOKEN || process.env.META_ACCESS_TOKEN || null;
}

// Helper para buscar o verify_token configurado
async function getMetaExpectedVerifyToken() {
  try {
    const configs = await pb.collection('integracoes_config').getFullList({
      filter: 'servico = "instagram" && chave_nome = "verify_token" && ativo = true',
      $autoCancel: false,
    });
    if (configs.length > 0 && configs[0].chave_valor) {
      return configs[0].chave_valor;
    }
  } catch (err) {}
  return process.env.INSTAGRAM_VERIFY_TOKEN || 'avante_lia_instagram_webhook_2026';
}

// Formata links e URLs no texto da resposta para o formato ideal das redes sociais Meta
function formatResponseForMeta(text) {
  if (!text) return text;
  // 1. Substitui links markdown relativos [Texto](/rota) por URL completa
  let formatted = text.replace(/\[([^\]]+)\]\(\/([^\)]+)\)/g, '$1: https://avantelingerie.com.br/$2');
  // 2. Substitui links markdown absolutos [Texto](https://...) por Texto: URL
  formatted = formatted.replace(/\[([^\]]+)\]\((https?:\/\/[^\)]+)\)/g, '$1: $2');
  return formatted;
}

// Handshake unificado para Instagram e Messenger
const handleMetaHandshake = async (req, res, platformName) => {
  try {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const expectedToken = await getMetaExpectedVerifyToken();

    if (mode === 'subscribe' && token === expectedToken) {
      logger.info(`[${platformName} Webhook] Handshake da Meta verificado com sucesso!`);
      return res.status(200).send(challenge);
    }

    logger.warn(`[${platformName} Webhook] Falha de autenticação do handshake. Token recebido: "${token}"`);
    return res.status(403).send('Forbidden');
  } catch (err) {
    logger.error(`[${platformName} Webhook] Erro no handshake: ${err.message}`);
    return res.status(500).send('Internal Server Error');
  }
};

// Processamento unificado de mensagens recebidas (Direct e Messenger)
const handleMetaIncomingMessages = async (req, res, defaultPlatform) => {
  // 1. A Meta exige resposta 200 imediata para não considerar o webhook instável
  res.status(200).send('EVENT_RECEIVED');

  try {
    const body = req.body;
    if (!body || (body.object !== 'instagram' && body.object !== 'page')) {
      return;
    }

    const isFacebookPage = body.object === 'page';
    const channelName = isFacebookPage ? 'messenger' : 'instagram';
    const sessionPrefix = isFacebookPage ? 'fb_' : 'ig_';
    const tagLog = isFacebookPage ? '[Facebook Messenger]' : '[Instagram Direct]';

    const entries = body.entry || [];
    logger.info(`${tagLog} Webhook acionado: object=${body.object}, total_entries=${entries.length}`);

    for (const entry of entries) {
      const ownId = entry.id;
      
      // Suporta formato clássico (entry.messaging) E formato do Instagram Graph API (entry.changes)
      let messagingEvents = [];
      if (Array.isArray(entry.messaging) && entry.messaging.length > 0) {
        messagingEvents = entry.messaging;
      } else if (Array.isArray(entry.changes) && entry.changes.length > 0) {
        for (const change of entry.changes) {
          if (change.value) {
            messagingEvents.push(change.value);
          }
        }
      }

      logger.info(`${tagLog} Processando entry ${ownId}: ${messagingEvents.length} evento(s) encontrado(s)`);

      for (const event of messagingEvents) {
        const senderId = event.sender?.id;
        const message = event.message;
        const postback = event.postback;

        // Ignorar se for mensagem de eco (enviada por nós mesmos)
        if (message && message.is_echo) {
          continue;
        }

        // Ignorar duplicações enviadas pela Meta
        const messageId = message?.mid || postback?.mid || event.mid;
        if (messageId && isMetaMessageDuplicated(messageId)) {
          logger.info(`${tagLog} Mensagem ${messageId} já processada anteriormente. Ignorando.`);
          continue;
        }

        // Extrai o texto da mensagem ou do postback (ex: botão Começar / Get Started)
        const userText = message?.text || message?.quick_reply?.payload || postback?.payload || postback?.title || event.text;
        if (!userText || !senderId) {
          continue;
        }

        // Ignorar loop se o remetente for a própria conta da Avante ou ID da página
        const instagramAccountId = process.env.INSTAGRAM_ACCOUNT_ID || '17841421480843011';
        if (senderId === ownId || senderId === instagramAccountId) {
          continue;
        }

        logger.info(`${tagLog} Mensagem recebida de ${senderId}: "${userText}"`);

        // Processar de forma assíncrona com o cérebro da Lia
        (async () => {
          try {
            const port = process.env.PORT || 3001;
            const liaResponse = await axios.post(`http://127.0.0.1:${port}/lia/chat`, {
              session_id: `${sessionPrefix}${senderId}`,
              mensagem: userText,
              canal: channelName,
              contexto: {
                canal: channelName,
                meta_user_id: senderId,
                plataforma: channelName
              }
            }, { timeout: 25000 });

            const rawRespostaLia = liaResponse.data?.resposta;
            if (!rawRespostaLia) {
              logger.warn(`${tagLog} Lia retornou resposta vazia ou atendimento pausado para ${senderId}`);
              return;
            }

            const respostaFormatada = formatResponseForMeta(rawRespostaLia);

            const token = await getMetaAccessToken(channelName);
            if (!token) {
              logger.error(`${tagLog} Token de acesso da Meta não encontrado no PB nem no .env`);
              return;
            }

            // O endpoint padrão da Meta Graph API para envio utiliza o ID da conta/página de origem
            const targetAccountId = ownId || (channelName === 'instagram' ? instagramAccountId : 'me');

            try {
              await axios.post(
                `https://graph.facebook.com/v21.0/${targetAccountId}/messages`,
                {
                  recipient: { id: senderId },
                  message: { text: respostaFormatada }
                },
                {
                  headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                  },
                  timeout: 15000
                }
              );
              logger.info(`${tagLog} Resposta enviada com sucesso para ${senderId}: "${respostaFormatada.substring(0, 60)}..."`);
            } catch (sendErr) {
              // Fallback para /me/messages caso o ID específico falhe em contas vinculadas
              if (targetAccountId !== 'me') {
                logger.warn(`${tagLog} Tentativa com ${targetAccountId} falhou (${sendErr.message}), tentando fallback para /me/messages...`);
                await axios.post(
                  'https://graph.facebook.com/v21.0/me/messages',
                  {
                    recipient: { id: senderId },
                    message: { text: respostaFormatada }
                  },
                  {
                    headers: {
                      'Authorization': `Bearer ${token}`,
                      'Content-Type': 'application/json'
                    },
                    timeout: 15000
                  }
                );
                logger.info(`${tagLog} Resposta enviada com sucesso via fallback /me/messages para ${senderId}`);
              } else {
                throw sendErr;
              }
            }
          } catch (liaErr) {
            logger.error(`${tagLog} Erro ao responder via Lia: ${liaErr.response?.data?.error?.message || liaErr.message}`);
          }
        })();
      }
    }
  } catch (err) {
    logger.error(`[Meta Webhook] Erro crítico no processamento: ${err.message}`);
  }
};

// Rotas do Instagram Direct
router.get('/instagram', (req, res) => handleMetaHandshake(req, res, 'Instagram'));
router.post('/instagram', (req, res) => handleMetaIncomingMessages(req, res, 'instagram'));

// Rotas do Facebook Messenger
router.get('/facebook', (req, res) => handleMetaHandshake(req, res, 'Facebook'));
router.post('/facebook', (req, res) => handleMetaIncomingMessages(req, res, 'messenger'));
router.get('/messenger', (req, res) => handleMetaHandshake(req, res, 'Messenger'));
router.post('/messenger', (req, res) => handleMetaIncomingMessages(req, res, 'messenger'));

export default router;