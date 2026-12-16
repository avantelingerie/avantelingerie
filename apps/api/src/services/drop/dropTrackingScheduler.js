import { syncShippedDropOrdersTracking } from './dropLogisticsService.js';
import logger from '../../utils/logger.js';

const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6h
const MIN_INTERVAL_MS = 60_000;

let timer = null;
let running = false;

function resolveIntervalMs() {
	const fromEnv = Number(process.env.DROP_TRACKING_INTERVAL_MS);
	return Number.isFinite(fromEnv) && fromEnv >= MIN_INTERVAL_MS ? fromEnv : DEFAULT_INTERVAL_MS;
}

/**
 * Executa um ciclo de sincronização de rastreio.
 * DROP_ENABLED é lido A CADA TICK (nunca cacheado no boot) para permitir
 * desligar o módulo em runtime sem reiniciar o processo.
 */
export async function runDropTrackingTick(pb, opts = {}) {
	if (process.env.DROP_ENABLED !== 'true') {
		return { skipped: true, reason: 'disabled' };
	}
	if (running) {
		return { skipped: true, reason: 'already_running' };
	}

	running = true;
	try {
		const result = await syncShippedDropOrdersTracking(pb, opts);
		logger.info(`[drop-tracking] tick concluído: ${JSON.stringify(result)}`);
		return { skipped: false, result };
	} catch (error) {
		logger.error('[drop-tracking] tick falhou:', error?.message || error);
		return { skipped: false, error: error?.message || String(error) };
	} finally {
		running = false;
	}
}

function start(pb, opts = {}) {
	if (timer) return false;
	const intervalMs = resolveIntervalMs();

	timer = setInterval(() => {
		runDropTrackingTick(pb, opts).catch((e) => {
			logger.error('[drop-tracking] erro não tratado no tick:', e?.message || e);
		});
	}, intervalMs);

	if (typeof timer.unref === 'function') timer.unref();

	logger.info(`[drop-tracking] scheduler iniciado (intervalo: ${intervalMs}ms)`);
	return true;
}

function stop() {
	if (!timer) return false;
	clearInterval(timer);
	timer = null;
	logger.info('[drop-tracking] scheduler parado');
	return true;
}

function isRunning() {
	return running;
}

export const dropTrackingScheduler = { start, stop, isRunning };
