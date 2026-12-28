import defaultPb from '../../utils/pocketbaseClient.js';
import { writeAuditLog } from './auditService.js';
import { HttpError } from './showcaseService.js';

export const DEFAULT_SETTINGS = Object.freeze({
  pix_fee_bps: 100,
  card_fee_bps: 500,
  pix_release_days_after_delivery: 9,
  card_release_days_after_paid: 30,
  card_release_days_after_delivery: 9,
  min_payout_cents: 0,
  payout_cycle_days: 7,
  tracking_stale_days: 5,
  origin_cep: '28623620',
  origin_address: 'Rua Odenir Pinheiro, nº 20 - 3º Andar, Loteamento Nosso Sonho',
  origin_city: 'Nova Friburgo',
  origin_state: 'RJ',
  custom_domain_enabled: false,
  hostinger_affiliate_url: '',
  custom_domain_min_orders: 0,
  custom_domain_dns_target: '',
  custom_domain_support_whatsapp: '',
  domain_sale_enabled: false,
  domain_sale_price_cents: 12990,
  domain_sale_tlds: 'com.br,com',
  tax_reserve_bps: 0,
  pf_annual_cap_cents: 0,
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
  custom_domain_min_orders: [0, 10_000],
  domain_sale_price_cents: [0, 1_000_000],
  tax_reserve_bps: [0, 3000],
  pf_annual_cap_cents: [0, 100_000_000],
};

const STRING_KEYS = [
  'origin_cep',
  'origin_address',
  'origin_city',
  'origin_state',
  'hostinger_affiliate_url',
  'custom_domain_dns_target',
  'custom_domain_support_whatsapp',
  'domain_sale_tlds',
];

const ALLOW_EMPTY_STRING_KEYS = new Set([
  'hostinger_affiliate_url',
  'custom_domain_dns_target',
  'custom_domain_support_whatsapp',
]);

function normalize(record) {
  const out = { ...DEFAULT_SETTINGS };
  if (record) {
    for (const k of Object.keys(LIMITS)) {
      const v = record[k];
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    }
    for (const k of STRING_KEYS) {
      if (typeof record[k] === 'string') {
        const v = record[k].trim();
        if (v || ALLOW_EMPTY_STRING_KEYS.has(k)) out[k] = v;
      }
    }
    for (const k of ['custom_domain_enabled', 'domain_sale_enabled']) {
      if (typeof record[k] === 'boolean') out[k] = record[k];
    }
  }
  out.origin_cep = String(out.origin_cep).replace(/\D/g, '') || DEFAULT_SETTINGS.origin_cep;
  out.origin_state = String(out.origin_state).toUpperCase();
  if (!String(out.domain_sale_tlds || '').trim()) out.domain_sale_tlds = DEFAULT_SETTINGS.domain_sale_tlds;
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
  if (patch.custom_domain_enabled !== undefined) {
    if (typeof patch.custom_domain_enabled !== 'boolean') {
      throw new HttpError(422, 'custom_domain_enabled deve ser booleano');
    }
    clean.custom_domain_enabled = patch.custom_domain_enabled;
  }
  if (patch.hostinger_affiliate_url !== undefined) {
    const v = String(patch.hostinger_affiliate_url ?? '').trim();
    if (v) {
      let parsed = null;
      try { parsed = new URL(v); } catch { parsed = null; }
      if (!parsed || parsed.protocol !== 'https:') {
        throw new HttpError(422, 'hostinger_affiliate_url deve ser uma URL https:// válida');
      }
      if (v.length > 500) throw new HttpError(422, 'hostinger_affiliate_url deve ter no máximo 500 caracteres');
    }
    clean.hostinger_affiliate_url = v;
  }
  if (patch.custom_domain_dns_target !== undefined) {
    const v = String(patch.custom_domain_dns_target ?? '').trim().toLowerCase().replace(/\.$/, '');
    if (v && !/^(\d{1,3}(\.\d{1,3}){3}|([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})$/.test(v)) {
      throw new HttpError(422, 'custom_domain_dns_target deve ser um IPv4 ou hostname válido');
    }
    clean.custom_domain_dns_target = v;
  }
  if (patch.custom_domain_support_whatsapp !== undefined) {
    const v = String(patch.custom_domain_support_whatsapp ?? '').replace(/\D/g, '').slice(0, 15);
    clean.custom_domain_support_whatsapp = v;
  }
  if (patch.domain_sale_enabled !== undefined) {
    if (typeof patch.domain_sale_enabled !== 'boolean') {
      throw new HttpError(422, 'domain_sale_enabled deve ser booleano');
    }
    clean.domain_sale_enabled = patch.domain_sale_enabled;
  }
  if (patch.domain_sale_tlds !== undefined) {
    const list = String(patch.domain_sale_tlds ?? '')
      .split(',')
      .map((t) => t.trim().toLowerCase().replace(/^\./, ''))
      .filter(Boolean);
    if (list.length === 0 || list.length > 10) {
      throw new HttpError(422, 'domain_sale_tlds deve conter de 1 a 10 extensões separadas por vírgula');
    }
    for (const t of list) {
      if (!/^[a-z0-9]+(\.[a-z0-9]+)*$/.test(t) || t.length > 24) {
        throw new HttpError(422, `Extensão inválida: "${t}"`);
      }
    }
    clean.domain_sale_tlds = [...new Set(list)].join(',');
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
