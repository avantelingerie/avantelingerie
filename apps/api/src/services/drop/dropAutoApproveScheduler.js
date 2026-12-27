import defaultPb from '../../utils/pocketbaseClient.js';
import logger from '../../utils/logger.js';
import {
  DROP_AUTO_APPROVE_FROM_DEFAULT,
  promotePendingPaidBuyers,
} from './showcaseService.js';

const POLL_INTERVAL_MS = 15 * 60 * 1000; // 15 min
let launchTimer = null;
let pollTimer = null;
let running = false;

export async function runDropAutoApproveTick(pb = defaultPb, { nowMs = Date.now() } = {}) {
  if (process.env.DROP_ENABLED !== 'true') {
    return { skipped: true, reason: 'drop_disabled' };
  }
  if (running) return { skipped: true, reason: 'already_running' };
  running = true;
  try {
    const res = await promotePendingPaidBuyers(pb, { nowMs });
    if (!res.skipped && res.approved > 0) {
      logger.info(`[DropAutoApprove] ${res.approved} revendedora(s) com compra paga aprovada(s) automaticamente.`);
    }
    return res;
  } catch (err) {
    logger.warn(`[DropAutoApprove] Aviso no tick: ${err.message}`);
    return { skipped: false, error: err.message };
  } finally {
    running = false;
  }
}

export const dropAutoApproveScheduler = {
  start() {
    if (launchTimer || pollTimer || process.env.NODE_ENV === 'test') return;
    const rawTarget = process.env.DROP_AUTO_APPROVE_FROM || DROP_AUTO_APPROVE_FROM_DEFAULT;
    const targetMs = Date.parse(rawTarget);
    const delayMs = Number.isNaN(targetMs) ? 0 : Math.max(0, targetMs - Date.now());

    // Agenda disparo exato para 00:01 de 03/01/2027 (se dentro do limite de 32-bit de setTimeout ~24.8d)
    if (delayMs > 0 && delayMs <= 2_147_000_000) {
      logger.info(`[DropAutoApprove] Aprovação automática de compradores agendada para ${rawTarget}.`);
      launchTimer = setTimeout(() => {
        runDropAutoApproveTick().catch(() => null);
      }, delayMs);
    }

    pollTimer = setInterval(() => {
      runDropAutoApproveTick().catch(() => null);
    }, POLL_INTERVAL_MS);
  },
  stop() {
    if (launchTimer) {
      clearTimeout(launchTimer);
      launchTimer = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  },
};
