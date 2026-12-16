import defaultPb from '../../utils/pocketbaseClient.js';
import { writeAuditLog } from './auditService.js';
import { HttpError } from './showcaseService.js';

export const DEFAULT_SETTINGS = Object.freeze({
  pix_fee_bps: 100,
  card_fee_bps: 500,
  pix_release_days_after_delivery: 9,
  card_release_days_after_paid: 30,
  card_release_days_after_delivery: 9,
  min_payout_cents: 5000,
  payout_cycle_days: 7,
  tracking_stale_days: 5,
  origin_cep: '28623620',
  origin_address: 'Rua Odenir Pinheiro, nº 20 - 3º Andar, Loteamento Nosso Sonho',
  origin_city: 'Nova Friburgo',
  origin_state: 'RJ',
});

// Limites razoáveis: [min, max] inclusivos.
const LIMITS = {
  pix_fee_bps: [0, 3000],
  card_fee_bps: [0, 3000],
  pix_release_days_after_delivery: [0, 90],
  card_release_days_after_paid: [0, 180],
  card_release_days_after_delivery: [0, 90],
  min_payout_cents: [0, 10_000_000],
  payout_cycle_days: [1, 90],
  tracking_stale_days: [1, 60],
};

const STRING_KEYS = ['origin_cep', 'origin_address', 'origin_city', 'origin_state'];

function normalize(record) {
  const out = { ...DEFAULT_SETTINGS };
  if (record) {
    for (const k of Object.keys(LIMITS)) {
      const v = record[k];
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    }
    for (const k of STRING_KEYS) {
      const v = typeof record[k] === 'string' ? record[k].trim() : '';
      if (v) out[k] = v;
    }
  }
  out.origin_cep = String(out.origin_cep).replace(/\D/g, '') || DEFAULT_SETTINGS.origin_cep;
  out.origin_state = String(out.origin_state).toUpperCase();
  return out;
}

async function findSettingsRecord(pb) {
  return pb
    .collection('drop_platform_settings')
    .getFirstListItem(pb.filter('key = {:k}', { k: 'default' }))
    .catch(() => null);
}

export async function getFinancialSettings(pb = defaultPb) {
  return normalize(await findSettingsRecord(pb));
}

export async function getShippingOrigin(pb = defaultPb) {
  const s = await getFinancialSettings(pb);
  return {
    origin_cep: s.origin_cep,
    origin_address: s.origin_address,
    origin_city: s.origin_city,
    origin_state: s.origin_state,
  };
}

export async function updateFinancialSettings(pb = defaultPb, adminUser, patch = {}, requestId) {
  const clean = {};
  for (const [key, [min, max]] of Object.entries(LIMITS)) {
    if (patch[key] === undefined) continue;
    const n = Number(patch[key]);
    if (!Number.isInteger(n) || n < min || n > max) {
      throw new HttpError(422, `${key} deve ser inteiro entre ${min} e ${max}`);
    }
    clean[key] = n;
  }
  if (patch.origin_cep !== undefined) {
    const cep = String(patch.origin_cep ?? '').replace(/\D/g, '');
    if (cep.length !== 8) throw new HttpError(422, 'origin_cep deve conter 8 dígitos');
    clean.origin_cep = cep;
  }
  if (patch.origin_address !== undefined) {
    const v = String(patch.origin_address ?? '').trim();
    if (v.length > 240) throw new HttpError(422, 'origin_address deve ter no máximo 240 caracteres');
    clean.origin_address = v;
  }
  if (patch.origin_city !== undefined) {
    const v = String(patch.origin_city ?? '').trim();
    if (v.length > 100) throw new HttpError(422, 'origin_city deve ter no máximo 100 caracteres');
    clean.origin_city = v;
  }
  if (patch.origin_state !== undefined) {
    const v = String(patch.origin_state ?? '').trim().toUpperCase();
    if (v && !/^[A-Z]{2}$/.test(v)) throw new HttpError(422, 'origin_state deve ter 2 letras (UF)');
    clean.origin_state = v;
  }
  if (Object.keys(clean).length === 0) throw new HttpError(422, 'Nenhum campo válido para atualizar');

  const current = await findSettingsRecord(pb);
  const before = normalize(current);
  const saved = current
    ? await pb.collection('drop_platform_settings').update(current.id, clean)
    : await pb.collection('drop_platform_settings').create({ key: 'default', ...before, ...clean });
  const after = normalize(saved);

  await writeAuditLog(pb, {
    actor: adminUser?.id, actorType: 'admin', tenant: '',
    action: 'platform_settings.update', entityType: 'drop_platform_settings', entityId: saved.id,
    before, after, requestId,
  });
  return after;
}
