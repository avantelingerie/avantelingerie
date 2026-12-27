import pb from '../utils/pocketbaseClient.js';
import logger from '../utils/logger.js';
import { mercadoPagoService } from './mercadoPagoService.js';
import { confirmOrderFromMercadoPago, ensureBlingSync } from './orderPaymentConfirmationService.js';

const TICK_INTERVAL_MS = 3 * 60 * 1000;
const FIRST_TICK_DELAY_MS = 45 * 1000;
const PENDING_WINDOW_HOURS = 48;
const BLING_WINDOW_HOURS = 72;
const MAX_PER_TICK = 25;
const ITEM_PAUSE_MS = 400;
const BLING_COOLDOWN_MS = 10 * 60 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function pbDate(hoursAgo) {
  return new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString().replace('T', ' ');
}

class MpReconciliationService {
  constructor() {
    this.timer = null;
    this.firstTimer = null;
    this.running = false;
    this.blingCooldown = new Map();
  }

  start() {
    if (this.timer) return;
    logger.info('[MpReconciliation] Scheduler iniciado (intervalo 3 min, primeira varredura em 45s).');
    this.firstTimer = setTimeout(() => this.tick(), FIRST_TICK_DELAY_MS);
    this.timer = setInterval(() => this.tick(), TICK_INTERVAL_MS);
  }

  stop() {
    if (this.firstTimer) clearTimeout(this.firstTimer);
    if (this.timer) clearInterval(this.timer);
    this.firstTimer = null;
    this.timer = null;
    logger.info('[MpReconciliation] Scheduler encerrado.');
  }

  async tick() {
    if (this.running) {
      logger.info('[MpReconciliation] Tick anterior ainda em execução. Pulando.');
      return;
    }
    this.running = true;
    try {
      const creds = await mercadoPagoService.getCredentials();
      if (creds.accessToken) {
        await this.reconcilePendingPayments();
      }
      await this.reconcileBlingSync();
      this.pruneCooldown();
    } catch (err) {
      logger.error(`[MpReconciliation] Erro no tick: ${err.message}`);
    } finally {
      this.running = false;
    }
  }

  /** Fase A: pedidos 'pendente' que já foram aprovados no Mercado Pago */
  async reconcilePendingPayments() {
    let pedidos = [];
    try {
      const res = await pb.collection('pedidos').getList(1, MAX_PER_TICK, {
        filter: pb.filter('status = "pendente" && drop_order != true && created >= {:since}', {
          since: pbDate(PENDING_WINDOW_HOURS),
        }),
        sort: 'created',
        $autoCancel: false,
      });
      pedidos = res.items || [];
    } catch (err) {
      logger.error(`[MpReconciliation][A] Erro ao listar pedidos pendentes: ${err.message}`);
      return;
    }

    for (const pedido of pedidos) {
      try {
        const results = await mercadoPagoService.searchPaymentsByExternalReference(pedido.id);
        const approved = results.find((p) => p.status === 'approved');
        if (approved) {
          if (approved.currency_id && approved.currency_id !== 'BRL') continue;
          const paid = Number(approved.transaction_amount) || 0;
          const total = Number(pedido.valor_total) || 0;
          if (paid < total - 0.05) {
            logger.warn(`[MpReconciliation][A] Pedido ${pedido.numero_pedido || pedido.id} pago com valor inferior (R$ ${paid} < R$ ${total}). Ignorando.`);
            continue;
          }
          logger.warn(`[MpReconciliation][A] Pedido ${pedido.numero_pedido || pedido.id} pago no MP (payment ${approved.id}) mas ainda pendente. Reconciliando.`);
          await confirmOrderFromMercadoPago(pedido.id, approved, `RECON-${pedido.numero_pedido || pedido.id}`);
        }
      } catch (err) {
        logger.warn(`[MpReconciliation][A] Falha ao consultar MP para pedido ${pedido.id}: ${err.message}`);
      }
      await sleep(ITEM_PAUSE_MS);
    }
  }

  /** Fase B: pedidos 'confirmado' que ainda ficaram sem bling_pedido_id */
  async reconcileBlingSync() {
    let pedidos = [];
    try {
      const res = await pb.collection('pedidos').getList(1, MAX_PER_TICK, {
        filter: pb.filter('status = "confirmado" && (bling_pedido_id = "" || bling_pedido_id = null) && drop_order != true && created >= {:since}', {
          since: pbDate(BLING_WINDOW_HOURS),
        }),
        sort: 'created',
        $autoCancel: false,
      });
      pedidos = res.items || [];
    } catch (err) {
      logger.error(`[MpReconciliation][B] Erro ao listar pedidos sem Bling: ${err.message}`);
      return;
    }

    const now = Date.now();
    for (const pedido of pedidos) {
      const lastTry = this.blingCooldown.get(pedido.id) || 0;
      if (now - lastTry < BLING_COOLDOWN_MS) continue;
      this.blingCooldown.set(pedido.id, now);

      try {
        logger.info(`[MpReconciliation][B] Reenviando pedido confirmado ${pedido.numero_pedido || pedido.id} ao Bling ERP.`);
        await ensureBlingSync(pedido.id, `[MpReconciliation][B][${pedido.numero_pedido || pedido.id}]`);
      } catch (err) {
        logger.warn(`[MpReconciliation][B] Falha ao sincronizar pedido ${pedido.id} com Bling: ${err.message}`);
      }
      await sleep(ITEM_PAUSE_MS);
    }
  }

  pruneCooldown() {
    const cutoff = Date.now() - BLING_COOLDOWN_MS * 3;
    for (const [id, ts] of this.blingCooldown.entries()) {
      if (ts < cutoff) this.blingCooldown.delete(id);
    }
  }
}

export const mpReconciliationService = new MpReconciliationService();
export default mpReconciliationService;
