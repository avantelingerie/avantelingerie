import { createHash } from 'node:crypto';
import defaultPb from '../../utils/pocketbaseClient.js';
import { writeAuditLog } from './auditService.js';
import { validateSlug, validateTheme, validateImageUpload } from './themeValidator.js';

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const MEDIA_LIMITS = {
  logo: 2 * 1024 * 1024,
  banner: 5 * 1024 * 1024,
  banner_2: 5 * 1024 * 1024,
  banner_3: 5 * 1024 * 1024,
};

// Aprovação automática para clientes que já fizeram compra paga na Avante (início: 03/01/2027 00:01 BRT)
export const DROP_AUTO_APPROVE_FROM_DEFAULT = '2027-01-03T00:01:00-03:00';
const PAID_ORDER_KEYWORDS = [
  'pago', 'aprovado', 'confirmado', 'enviado', 'despachado',
  'entregue', 'concluido', 'concluído', 'paid', 'approved',
];

export function isAutoApproveWindowOpen(nowMs = Date.now()) {
  const raw = process.env.DROP_AUTO_APPROVE_FROM || DROP_AUTO_APPROVE_FROM_DEFAULT;
  const targetMs = Date.parse(raw);
  if (Number.isNaN(targetMs)) return false;
  return nowMs >= targetMs;
}

export async function userHasPaidOrderInStore(pb = defaultPb, user) {
  if (!user) return false;
  const uid = String(user.id || '').trim();
  const email = String(user.email || '').trim().toLowerCase();
  const clauses = [];
  const params = {};
  if (uid) {
    clauses.push('user_id = {:uid}');
    params.uid = uid;
  }
  if (email) {
    clauses.push('cliente_email = {:email}');
    params.email = email;
  }
  if (clauses.length === 0) return false;

  const orders = await pb
    .collection('pedidos')
    .getFullList({
      filter: pb.filter(clauses.join(' || '), params),
      fields: 'id,status',
      $autoCancel: false,
    })
    .catch(() => []);

  return orders.some((o) => {
    const st = String(o.status || '').toLowerCase();
    return PAID_ORDER_KEYWORDS.some((kw) => st.includes(kw));
  });
}

async function ensureActiveWallet(pb, resellerId) {
  const wallet = await pb
    .collection('drop_wallets')
    .getFirstListItem(pb.filter('reseller = {:r}', { r: resellerId }))
    .catch(() => null);
  if (!wallet) {
    try {
      await pb.collection('drop_wallets').create({ reseller: resellerId, currency: 'BRL', status: 'active' });
    } catch (err) {
      const existingWallet = await pb
        .collection('drop_wallets')
        .getFirstListItem(pb.filter('reseller = {:r}', { r: resellerId }))
        .catch(() => null);
      if (!existingWallet) throw err;
    }
  }
}

const stripTags = (v, max = 500) =>
  String(v ?? '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '').trim().slice(0, max);

function sanitizeFlat(obj, allowed) {
  const out = {};
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const k of allowed) if (obj[k] != null) out[k] = stripTags(obj[k], 200);
  }
  return out;
}

const CONTACT_KEYS = ['whatsapp', 'instagram', 'facebook', 'email', 'city', 'state'];
const LEGAL_KEYS = ['legal_name', 'trade_name', 'document_last4', 'person_type'];
const SAFE_URL = /^https?:\/\/[^\s<>"']+$/i;

function normalizeSocial(value, base) {
  const v = stripTags(value, 200).replace(/\s+/g, '');
  if (!v) return '';
  if (/^(javascript|data|vbscript):/i.test(v)) return '';
  if (SAFE_URL.test(v)) return v;
  const cleaned = v.replace(/^@+/, '').replace(/^\/+/, '');
  if (/^(www\.|m\.)?(instagram|facebook|fb)\.com\//i.test(cleaned)) return `https://${cleaned}`;
  const handle = cleaned.replace(/[^A-Za-z0-9._-]/g, '');
  return handle ? `${base}${handle}` : '';
}

function sanitizeContact(obj) {
  const out = sanitizeFlat(obj, CONTACT_KEYS);
  if (out.whatsapp) out.whatsapp = out.whatsapp.replace(/\D/g, '').slice(0, 15);
  if (out.instagram) out.instagram = normalizeSocial(out.instagram, 'https://instagram.com/');
  if (out.facebook) out.facebook = normalizeSocial(out.facebook, 'https://facebook.com/');
  if (out.state) out.state = out.state.toUpperCase().slice(0, 2);
  return out;
}

export async function applyAsReseller(pb = defaultPb, user, payload = {}, requestId) {
  const personType = payload.person_type;
  if (!['PF', 'PJ'].includes(personType)) throw new HttpError(422, 'person_type deve ser PF ou PJ');
  const digits = String(payload.document ?? '').replace(/\D/g, '');
  const expected = personType === 'PF' ? 11 : 14;
  if (digits.length !== expected) {
    throw new HttpError(422, personType === 'PF' ? 'CPF inválido (11 dígitos)' : 'CNPJ inválido (14 dígitos)');
  }
  const fullName = stripTags(payload.full_name, 150);
  if (!fullName) throw new HttpError(422, 'full_name é obrigatório');

  const existing = await pb
    .collection('drop_resellers')
    .getFirstListItem(pb.filter('user = {:u}', { u: user.id }))
    .catch(() => null);
  if (existing) throw new HttpError(409, 'Candidatura já existente', { status: existing.status });

  // Aprovação 100% manual no /admin/drop (com selo visual de quem já comprou na Avante)
  const record = await pb.collection('drop_resellers').create({
    user: user.id,
    person_type: personType,
    full_name: fullName,
    legal_name: stripTags(payload.legal_name, 150),
    document_hash: createHash('sha256').update(digits).digest('hex'),
    document_last4: digits.slice(-4),
    status: 'pending',
    drop_enabled: false,
  });

  await writeAuditLog(pb, {
    actor: user.id,
    actorType: 'reseller',
    tenant: record.id,
    action: 'reseller.apply',
    entityType: 'drop_resellers',
    entityId: record.id,
    before: null,
    after: { status: 'pending', person_type: personType },
    requestId,
  });
  return record;
}

export async function promotePendingPaidBuyers(pb = defaultPb, { nowMs = Date.now(), requestId = 'auto-approve-03jan2027' } = {}) {
  if (!isAutoApproveWindowOpen(nowMs)) {
    return { skipped: true, reason: 'before_launch_window', approved: 0 };
  }

  const pending = await pb
    .collection('drop_resellers')
    .getFullList({
      filter: 'status = "pending"',
      expand: 'user',
      $autoCancel: false,
    })
    .catch(() => []);

  let approved = 0;
  for (const r of pending) {
    const userObj = r.expand?.user || (r.user ? await pb.collection('users').getOne(r.user).catch(() => ({ id: r.user })) : null);
    if (!userObj) continue;
    const hasPaid = await userHasPaidOrderInStore(pb, userObj);
    if (!hasPaid) continue;

    await pb.collection('drop_resellers').update(r.id, {
      status: 'approved',
      drop_enabled: true,
      approved_by: 'auto_buyer_2027',
      approved_at: new Date(nowMs).toISOString(),
      rejection_reason: '',
    });
    await ensureActiveWallet(pb, r.id);
    await writeAuditLog(pb, {
      actor: 'auto_buyer_2027',
      actorType: 'system',
      tenant: r.id,
      action: 'reseller.auto_approved_buyer',
      entityType: 'drop_resellers',
      entityId: r.id,
      before: { status: 'pending', drop_enabled: false },
      after: { status: 'approved', drop_enabled: true, reason: 'Compra paga verificada (Lançamento 03/01/2027 00:01)' },
      requestId,
    });
    approved += 1;
  }

  return { skipped: false, checked: pending.length, approved };
}

export async function decideReseller(pb = defaultPb, adminUser, resellerId, body = {}, requestId) {
  const { decision, reason, drop_enabled } = body;
  const map = { approve: 'approved', reject: 'rejected', suspend: 'suspended' };
  const status = map[decision];
  if (!status) throw new HttpError(422, 'decision deve ser approve, reject ou suspend');
  const cleanReason = stripTags(reason, 500);
  if (!cleanReason) throw new HttpError(422, 'reason é obrigatório');

  const before = await pb.collection('drop_resellers').getOne(resellerId).catch(() => null);
  if (!before) throw new HttpError(404, 'Revendedora não encontrada');

  const patch = {
    status,
    drop_enabled: status === 'approved' ? drop_enabled !== false : false,
    rejection_reason: status === 'approved' ? '' : cleanReason,
  };
  if (status === 'approved') {
    patch.approved_by = adminUser.id;
    patch.approved_at = new Date().toISOString();
  }
  const after = await pb.collection('drop_resellers').update(resellerId, patch);

  if (status === 'approved') {
    const wallet = await pb
      .collection('drop_wallets')
      .getFirstListItem(pb.filter('reseller = {:r}', { r: resellerId }))
      .catch(() => null);
    if (!wallet) {
      try {
        await pb.collection('drop_wallets').create({ reseller: resellerId, currency: 'BRL', status: 'active' });
      } catch (err) {
        const existingWallet = await pb
          .collection('drop_wallets')
          .getFirstListItem(pb.filter('reseller = {:r}', { r: resellerId }))
          .catch(() => null);
        if (!existingWallet) throw err;
      }
    }
  }

  await writeAuditLog(pb, {
    actor: adminUser.id, actorType: 'admin', tenant: resellerId,
    action: `reseller.${decision}`, entityType: 'drop_resellers', entityId: resellerId,
    before: { status: before.status, drop_enabled: before.drop_enabled },
    after: { status: after.status, drop_enabled: after.drop_enabled, reason: cleanReason },
    requestId,
  });
  return after;
}

async function findShowcase(pb, resellerId) {
  return pb
    .collection('drop_showcases')
    .getFirstListItem(pb.filter('reseller = {:r}', { r: resellerId }))
    .catch(() => null);
}

async function findSettings(pb, showcaseId) {
  return pb
    .collection('drop_showcase_settings')
    .getFirstListItem(pb.filter('showcase = {:s}', { s: showcaseId }))
    .catch(() => null);
}

export async function getMyShowcase(pb = defaultPb, reseller) {
  const showcase = await findShowcase(pb, reseller.id);
  if (!showcase) return { showcase: null, settings: null };
  return { showcase, settings: await findSettings(pb, showcase.id) };
}

export async function upsertMyShowcase(pb = defaultPb, reseller, payload = {}, requestId) {
  // reseller/showcase ids do body são ignorados (anti-IDOR): identidade vem de `reseller`.
  const displayName = stripTags(payload.display_name, 80);
  if (!displayName) throw new HttpError(422, 'display_name é obrigatório');

  const themeCheck = validateTheme(payload.theme_json);
  if (!themeCheck.valid) {
    throw new HttpError(422, 'Tema inválido', { details: themeCheck.errors, suggestions: themeCheck.suggestions });
  }

  let showcase = await findShowcase(pb, reseller.id);
  const beforeShowcase = showcase ? { slug: showcase.slug, status: showcase.status } : null;

  const slugCheck = payload.slug !== undefined ? validateSlug(payload.slug) : null;
  if (slugCheck && !slugCheck.valid) throw new HttpError(422, slugCheck.error);

  if (!showcase) {
    if (!slugCheck) throw new HttpError(422, 'slug é obrigatório na criação da vitrine');
    const taken = await pb
      .collection('drop_showcases')
      .getFirstListItem(pb.filter('slug = {:s}', { s: slugCheck.normalized }))
      .catch(() => null);
    if (taken) throw new HttpError(409, 'Slug já em uso');
    showcase = await pb
      .collection('drop_showcases')
      .create({ reseller: reseller.id, slug: slugCheck.normalized, status: 'draft' });
  } else if (slugCheck && slugCheck.normalized !== showcase.slug) {
    if (showcase.status === 'published') throw new HttpError(409, 'Slug não pode ser alterado após publicação');
    const taken = await pb
      .collection('drop_showcases')
      .getFirstListItem(pb.filter('slug = {:s} && id != {:i}', { s: slugCheck.normalized, i: showcase.id }))
      .catch(() => null);
    if (taken) throw new HttpError(409, 'Slug já em uso');
    showcase = await pb.collection('drop_showcases').update(showcase.id, { slug: slugCheck.normalized });
  }

  const data = {
    showcase: showcase.id,
    display_name: displayName,
    description: stripTags(payload.description, 500),
    theme_json: themeCheck.theme,
    contact_json: sanitizeContact(payload.contact_json),
    legal_display_json: sanitizeFlat(payload.legal_display_json, LEGAL_KEYS),
  };
  const current = await findSettings(pb, showcase.id);
  const settings = current
    ? await pb.collection('drop_showcase_settings').update(current.id, data)
    : await pb.collection('drop_showcase_settings').create(data);

  await writeAuditLog(pb, {
    actor: reseller.user, actorType: 'reseller', tenant: reseller.id,
    action: current ? 'showcase.update' : 'showcase.create',
    entityType: 'drop_showcases', entityId: showcase.id,
    before: { showcase: beforeShowcase, settings: current ? { display_name: current.display_name, theme_json: current.theme_json } : null },
    after: { slug: showcase.slug, display_name: data.display_name, theme_json: data.theme_json },
    requestId,
  });
  return { showcase, settings };
}

export async function updateShowcaseMedia(pb = defaultPb, reseller, { field, buffer, filename, mimeType }, requestId) {
  if (!['logo', 'banner', 'banner_2', 'banner_3'].includes(field)) {
    throw new HttpError(422, 'field deve ser logo, banner, banner_2 ou banner_3');
  }
  const check = validateImageUpload({
    mimeType, sizeBytes: buffer?.length ?? 0, maxBytes: MEDIA_LIMITS[field], fieldName: field,
  });
  if (!check.valid) throw new HttpError(422, check.error);

  const showcase = await findShowcase(pb, reseller.id);
  if (!showcase) throw new HttpError(404, 'Crie a vitrine antes de enviar mídia');
  const settings = await findSettings(pb, showcase.id);
  if (!settings) throw new HttpError(404, 'Configure a vitrine antes de enviar mídia');

  const safeName = String(filename || field).replace(/[^\w.-]/g, '_').slice(0, 80);
  const form = new FormData();
  form.append(field, new Blob([buffer], { type: mimeType }), safeName);
  const updated = await pb.collection('drop_showcase_settings').update(settings.id, form);

  await writeAuditLog(pb, {
    actor: reseller.user, actorType: 'reseller', tenant: reseller.id,
    action: `showcase.media.${field}`, entityType: 'drop_showcase_settings', entityId: settings.id,
    before: { [field]: settings[field] || null }, after: { [field]: updated[field] || null }, requestId,
  });
  return updated;
}
