import defaultPb from '../../utils/pocketbaseClient.js';
import { validateImageUpload } from './themeValidator.js';
import { HttpError, updateShowcaseMedia } from './showcaseService.js';
import { writeAuditLog } from './auditService.js';

export const BANNER_SLOT_TYPES = Object.freeze([
  'unico',
  'duplo',
  'mosaico_principal',
  'mosaico_lateral',
]);

export const BANNER_CAMPAIGNS = Object.freeze([
  'ano_todo',
  'janeiro',
  'fevereiro',
  'marco',
  'maio',
  'junho',
  'novembro',
  'dezembro',
  'outros',
]);

const MAX_BANNER_BYTES = 5 * 1024 * 1024;

function cleanTitle(raw) {
  return String(raw ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

function serializePreset(rec) {
  if (!rec) return null;
  return {
    id: rec.id,
    title: rec.title,
    slot_type: rec.slot_type,
    campaign: rec.campaign,
    image: rec.image,
    image_url: rec.image
      ? `/hcgi/platform/api/files/drop_banner_presets/${rec.id}/${rec.image}`
      : null,
    active: rec.active !== false,
    sort_order: Number(rec.sort_order) || 0,
    created: rec.created,
    updated: rec.updated,
  };
}

export async function listBannerPresets(pb = defaultPb, { slotType, campaign, activeOnly = false } = {}) {
  const filters = [];
  const params = {};
  if (activeOnly) filters.push('active = true');
  if (slotType && BANNER_SLOT_TYPES.includes(slotType)) {
    filters.push('slot_type = {:st}');
    params.st = slotType;
  }
  if (campaign && BANNER_CAMPAIGNS.includes(campaign)) {
    filters.push('campaign = {:cp}');
    params.cp = campaign;
  }
  const filter = filters.length > 0 ? pb.filter(filters.join(' && '), params) : '';
  const items = await pb.collection('drop_banner_presets').getFullList({
    ...(filter ? { filter } : {}),
    sort: 'sort_order,-created',
    $autoCancel: false,
  });
  return items.map(serializePreset);
}

export async function createBannerPreset(
  pb = defaultPb,
  adminUser,
  { title, slot_type, campaign = 'ano_todo', sort_order = 0, active = true, buffer, filename, mimeType },
  requestId,
) {
  const safeTitle = cleanTitle(title);
  if (!safeTitle) throw new HttpError(422, 'Título do banner é obrigatório.');
  if (!BANNER_SLOT_TYPES.includes(slot_type)) {
    throw new HttpError(422, 'slot_type inválido. Use unico, duplo, mosaico_principal ou mosaico_lateral.');
  }
  const safeCampaign = BANNER_CAMPAIGNS.includes(campaign) ? campaign : 'outros';
  const check = validateImageUpload({
    mimeType,
    sizeBytes: buffer?.length ?? 0,
    maxBytes: MAX_BANNER_BYTES,
    fieldName: 'image',
  });
  if (!check.valid) throw new HttpError(422, check.error);

  const safeName = String(filename || 'banner.webp').replace(/[^\w.-]/g, '_').slice(0, 80);
  const form = new FormData();
  form.append('title', safeTitle);
  form.append('slot_type', slot_type);
  form.append('campaign', safeCampaign);
  form.append('active', active ? 'true' : 'false');
  form.append('sort_order', String(Math.max(0, parseInt(sort_order, 10) || 0)));
  form.append('image', new Blob([buffer], { type: mimeType }), safeName);

  const created = await pb.collection('drop_banner_presets').create(form);

  await writeAuditLog(pb, {
    actor: adminUser?.id || 'admin',
    actorType: 'admin',
    tenant: '',
    action: 'banner_preset.create',
    entityType: 'drop_banner_presets',
    entityId: created.id,
    before: null,
    after: { title: created.title, slot_type: created.slot_type, campaign: created.campaign },
    requestId,
  }).catch(() => null);

  return serializePreset(created);
}

export async function updateBannerPreset(pb = defaultPb, adminUser, id, patch = {}, requestId) {
  const before = await pb.collection('drop_banner_presets').getOne(id).catch(() => null);
  if (!before) throw new HttpError(404, 'Banner não encontrado na biblioteca.');

  const data = {};
  if (patch.title !== undefined) {
    const t = cleanTitle(patch.title);
    if (!t) throw new HttpError(422, 'Título inválido.');
    data.title = t;
  }
  if (patch.slot_type !== undefined) {
    if (!BANNER_SLOT_TYPES.includes(patch.slot_type)) throw new HttpError(422, 'slot_type inválido.');
    data.slot_type = patch.slot_type;
  }
  if (patch.campaign !== undefined) {
    if (!BANNER_CAMPAIGNS.includes(patch.campaign)) throw new HttpError(422, 'campaign inválida.');
    data.campaign = patch.campaign;
  }
  if (patch.active !== undefined) {
    data.active = Boolean(patch.active);
  }
  if (patch.sort_order !== undefined) {
    data.sort_order = Math.max(0, parseInt(patch.sort_order, 10) || 0);
  }

  const updated = await pb.collection('drop_banner_presets').update(id, data);

  await writeAuditLog(pb, {
    actor: adminUser?.id || 'admin',
    actorType: 'admin',
    tenant: '',
    action: 'banner_preset.update',
    entityType: 'drop_banner_presets',
    entityId: id,
    before: { title: before.title, active: before.active, slot_type: before.slot_type, campaign: before.campaign },
    after: { title: updated.title, active: updated.active, slot_type: updated.slot_type, campaign: updated.campaign },
    requestId,
  }).catch(() => null);

  return serializePreset(updated);
}

export async function deleteBannerPreset(pb = defaultPb, adminUser, id, requestId) {
  const before = await pb.collection('drop_banner_presets').getOne(id).catch(() => null);
  if (!before) throw new HttpError(404, 'Banner não encontrado na biblioteca.');

  await pb.collection('drop_banner_presets').delete(id);

  await writeAuditLog(pb, {
    actor: adminUser?.id || 'admin',
    actorType: 'admin',
    tenant: '',
    action: 'banner_preset.delete',
    entityType: 'drop_banner_presets',
    entityId: id,
    before: { title: before.title, slot_type: before.slot_type, campaign: before.campaign },
    after: null,
    requestId,
  }).catch(() => null);

  return { deleted: true, id };
}

/**
 * Aplica em 1 clique um banner da Biblioteca Pronta na vitrine da revendedora.
 * Copia o arquivo para `drop_showcase_settings` via `updateShowcaseMedia` para manter
 * isolamento completo (se o admin apagar/desativar um preset depois, a vitrine não quebra).
 */
export async function applyBannerPresetToShowcase(pb = defaultPb, reseller, { presetId, field }, requestId) {
  if (!['banner', 'banner_2', 'banner_3'].includes(field)) {
    throw new HttpError(422, 'field deve ser banner, banner_2 ou banner_3.');
  }
  if (!presetId) throw new HttpError(422, 'presetId é obrigatório.');

  const preset = await pb.collection('drop_banner_presets').getOne(presetId).catch(() => null);
  if (!preset || preset.active === false || !preset.image) {
    throw new HttpError(404, 'Banner da biblioteca não encontrado ou indisponível.');
  }

  const baseUrl = String(pb.baseURL || process.env.POCKETBASE_URL || 'http://127.0.0.1:8090').replace(/\/$/, '');
  const fileUrl = `${baseUrl}/api/files/drop_banner_presets/${preset.id}/${encodeURIComponent(preset.image)}`;
  const resp = await fetch(fileUrl);
  if (!resp.ok) {
    throw new HttpError(502, 'Não foi possível carregar o arquivo do banner na biblioteca.');
  }
  const arrayBuf = await resp.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  const ext = String(preset.image).split('.').pop()?.toLowerCase() || 'webp';
  const mimeType =
    ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/webp';

  const updated = await updateShowcaseMedia(
    pb,
    reseller,
    { field, buffer, filename: preset.image, mimeType },
    requestId,
  );
  return { id: updated.id, [field]: updated[field], preset_id: preset.id };
}
