import dns from 'node:dns/promises';
import defaultPb from '../../utils/pocketbaseClient.js';
import { writeAuditLog } from './auditService.js';
import { HttpError } from './showcaseService.js';
import { getFinancialSettings } from './financialSettingsService.js';
import {
  configureHostingerDomainDns,
  checkHostingerDomainAvailability,
  isIPv4,
} from './hostingerDnsService.js';

const DOMAIN_COLLECTION = 'drop_custom_domains';
const OWN_DOMAIN = 'avantelingerie.com.br';
const PROVIDER_HINTS = ['hostinger', 'registro_br', 'outro'];
const MODES = ['assisted', 'self_service'];
const DOMAIN_STATUSES = ['requested', 'dns_pending', 'active', 'rejected', 'disabled'];
const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

// ---------- Validação e Normalização ----------
export function normalizeAndValidateDomain(raw) {
  const input = String(raw ?? '').trim().toLowerCase();
  if (!input) throw new HttpError(422, 'Informe o domínio.');
  if (/[/:?#@\s]/.test(input)) {
    throw new HttpError(
      422,
      'Informe apenas o domínio (ex: minhaloja.com.br), sem https://, barras, porta ou espaços.',
    );
  }
  const domain = input.replace(/^www\./, '');
  if (domain === 'localhost' || isIPv4(domain)) {
    throw new HttpError(422, 'Domínio inválido.');
  }
  if (!DOMAIN_RE.test(domain)) throw new HttpError(422, 'Domínio inválido.');
  if (domain === OWN_DOMAIN || domain.endsWith(`.${OWN_DOMAIN}`)) {
    throw new HttpError(422, 'Este domínio pertence à Avante e não pode ser usado.');
  }
  return domain;
}

export function normalizeHostLookup(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/\.$/, '')
    .replace(/^www\./, '');
}

// ---------- Verificação DNS ----------
export async function verifyDomainDns(domain, dnsTarget, { resolver = dns } = {}) {
  if (!dnsTarget) {
    return { ok: false, status: 'no_target', message: 'Alvo DNS da VPS não configurado pelo administrador.' };
  }
  const target = String(dnsTarget).trim().toLowerCase().replace(/\.$/, '');
  const withTimeout = (p) => Promise.race([
    p,
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
  ]);

  try {
    if (isIPv4(target)) {
      const addrs = await withTimeout(resolver.resolve4(domain));
      if (Array.isArray(addrs) && addrs.includes(target)) {
        return { ok: true, status: 'dns_ok', message: 'DNS apontando corretamente.' };
      }
      return {
        ok: false,
        status: 'dns_mismatch',
        message: `DNS aponta para ${(addrs || []).join(', ') || 'nenhum IP'} (esperado ${target}).`,
      };
    }
    const cnames = (await withTimeout(resolver.resolveCname(domain)) || [])
      .map((c) => String(c).toLowerCase().replace(/\.$/, ''));
    if (cnames.includes(target)) {
      return { ok: true, status: 'dns_ok', message: 'DNS apontando corretamente.' };
    }
    return {
      ok: false,
      status: 'dns_mismatch',
      message: `CNAME aponta para ${cnames.join(', ') || 'nenhum alvo'} (esperado ${target}).`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'dns_not_found',
      message: `DNS ainda não propagado (${err?.code || err?.message || 'erro'}).`,
    };
  }
}

// ---------- Helpers de dados ----------
async function findByDomain(pb, domain) {
  return pb.collection(DOMAIN_COLLECTION)
    .getFirstListItem(pb.filter('domain = {:d}', { d: domain }), { $autoCancel: false })
    .catch(() => null);
}

async function findByShowcase(pb, showcaseId) {
  return pb.collection(DOMAIN_COLLECTION)
    .getFirstListItem(pb.filter('showcase = {:s}', { s: showcaseId }), { sort: '-created', $autoCancel: false })
    .catch(() => null);
}

async function getShowcaseOf(pb, reseller) {
  return pb.collection('drop_showcases')
    .getFirstListItem(pb.filter('reseller = {:r}', { r: reseller.id }), { $autoCancel: false })
    .catch(() => null);
}

async function countApprovedOrders(pb, resellerId) {
  const res = await pb.collection('pedidos').getList(1, 1, {
    filter: pb.filter('drop_order = true && drop_reseller = {:r} && drop_payment_status = "approved"', { r: resellerId }),
    fields: 'id',
    $autoCancel: false,
  }).catch(() => ({ totalItems: 0 }));
  return res.totalItems || 0;
}

function publicView(rec) {
  if (!rec) return null;
  return {
    id: rec.id,
    domain: rec.domain,
    status: rec.status,
    mode: rec.mode,
    provider_hint: rec.provider_hint || '',
    dns_verified_at: rec.dns_verified_at || null,
    hostinger_auto_configured: !!rec.hostinger_auto_configured,
    last_check_status: rec.last_check_status || '',
    last_check_message: rec.last_check_message || '',
    notes: rec.notes || '',
    activated_at: rec.activated_at || null,
    purchase_requested: !!rec.purchase_requested,
    quoted_price_cents: rec.quoted_price_cents || 0,
    payment_status: rec.payment_status || 'not_required',
  };
}

const parseTlds = (csv) =>
  String(csv || '').split(',').map((t) => t.trim().toLowerCase().replace(/^\./, '')).filter(Boolean);

const domainHasAllowedTld = (domain, tlds) => tlds.some((t) => domain.endsWith(`.${t}`));

function ensureSaleEnabled(settings) {
  if (!settings.custom_domain_enabled || !settings.domain_sale_enabled) {
    throw new HttpError(403, 'Registro de domínio pela Avante não está habilitado no momento.');
  }
}

function buildPurchaseWhatsapp(settings, domain, priceCents) {
  const phone = String(settings.custom_domain_support_whatsapp || '').replace(/\D/g, '');
  if (!phone) return { whatsapp_url: '', whatsapp_text: '' };
  const full = phone.length >= 10 && !phone.startsWith('55') ? `55${phone}` : phone;
  const price = (priceCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const whatsapp_text = `Olá! Solicitei o registro do domínio ${domain} pela Avante (${price}/ano). Quero confirmar o pagamento via PIX.`;
  return { whatsapp_url: `https://wa.me/${full}?text=${encodeURIComponent(whatsapp_text)}`, whatsapp_text };
}

function resolveContactPhone(rec) {
  const r = rec.expand?.reseller;
  const u = r?.expand?.user;
  return String(r?.whatsapp || r?.phone || r?.telefone || u?.whatsapp || u?.telefone || u?.phone || '').trim();
}

function serializeAdminDomain(rec) {
  return {
    ...publicView(rec),
    created: rec.created,
    updated: rec.updated,
    reseller_id: rec.reseller,
    reseller_name: rec.expand?.reseller?.full_name || rec.expand?.reseller?.legal_name || '',
    showcase_id: rec.showcase,
    showcase_slug: rec.expand?.showcase?.slug || '',
    showcase_status: rec.expand?.showcase?.status || '',
    contact_phone: resolveContactPhone(rec),
  };
}

function buildWhatsappText(domain, reason, dnsTarget) {
  const targetInfo = dnsTarget ? ` (${isIPv4(dnsTarget) ? 'Registro A' : 'CNAME'}: ${dnsTarget})` : '';
  const intro = `Olá! Aqui é da equipe Avante Lingerie. Sobre a conexão do seu domínio ${domain}:`;
  if (reason === 'missing_token') {
    return `${intro}\n\nPara conectarmos seu domínio à sua vitrine, podemos configurar juntos: você pode compartilhar o acesso do domínio na Hostinger conosco ou apontar o DNS manualmente${targetInfo}. Qual opção fica melhor para você?`;
  }
  return `${intro}\n\nNão encontramos esse domínio na nossa conta Hostinger, então não foi possível ativá-lo automaticamente. Você pode escolher:\n1) Compartilhar o acesso do domínio conosco na Hostinger (em "Compartilhar acesso") para configurarmos tudo para você; ou\n2) Apontar o DNS manualmente no seu provedor${targetInfo}.\n\nMe avise qual opção prefere que eu te ajudo agora!`;
}

const pbNow = () => new Date().toISOString().replace('T', ' ');

// ---------- Fluxo da Revendedora ----------
export async function getMyDomainStatus(pb = defaultPb, reseller) {
  const settings = await getFinancialSettings(pb);
  const showcase = await getShowcaseOf(pb, reseller);
  const approved = await countApprovedOrders(pb, reseller.id);
  const min = settings.custom_domain_min_orders || 0;
  const current = showcase ? await findByShowcase(pb, showcase.id) : null;
  return {
    enabled: !!settings.custom_domain_enabled,
    eligible: approved >= min,
    approved_orders_count: approved,
    min_orders: min,
    missing_orders: Math.max(0, min - approved),
    hostinger_affiliate_url: settings.hostinger_affiliate_url || '',
    dns_target: settings.custom_domain_dns_target || '',
    support_whatsapp: settings.custom_domain_support_whatsapp || '',
    domain_sale_enabled: !!settings.domain_sale_enabled,
    domain_sale_price_cents: settings.domain_sale_price_cents || 0,
    domain_sale_tlds: parseTlds(settings.domain_sale_tlds),
    has_showcase: !!showcase,
    domain: publicView(current),
  };
}

export async function requestCustomDomain(pb = defaultPb, reseller, payload = {}, requestId) {
  const settings = await getFinancialSettings(pb);
  if (!settings.custom_domain_enabled) {
    throw new HttpError(403, 'Domínio próprio não está habilitado no momento.');
  }

  const approved = await countApprovedOrders(pb, reseller.id);
  const minOrders = settings.custom_domain_min_orders || 0;
  if (approved < minOrders) {
    throw new HttpError(
      403,
      `Você precisa de ${minOrders} vendas aprovadas para liberar o domínio próprio (atual: ${approved}).`,
    );
  }

  const showcase = await getShowcaseOf(pb, reseller);
  if (!showcase) throw new HttpError(409, 'Crie sua vitrine antes de conectar um domínio.');

  const domain = normalizeAndValidateDomain(payload.domain);
  const mode = MODES.includes(payload.mode) ? payload.mode : 'assisted';
  const hint = PROVIDER_HINTS.includes(payload.provider_hint) ? payload.provider_hint : 'outro';
  const notes = String(payload.notes ?? '').trim().slice(0, 1000);

  const owner = await findByDomain(pb, domain);
  if (owner && owner.showcase !== showcase.id) {
    throw new HttpError(409, 'Este domínio já está em uso por outra vitrine.');
  }

  const current = owner || (await findByShowcase(pb, showcase.id));
  if (current?.status === 'active' && current.domain === domain) {
    throw new HttpError(409, 'Este domínio já está ativo na sua vitrine.');
  }

  const data = {
    showcase: showcase.id,
    reseller: reseller.id,
    domain,
    mode,
    provider_hint: hint,
    notes,
    status: mode === 'assisted' ? 'requested' : 'dns_pending',
    purchase_requested: false,
    quoted_price_cents: 0,
    payment_status: 'not_required',
    last_check_status: '',
    last_check_message: '',
  };

  const saved = current
    ? await pb.collection(DOMAIN_COLLECTION).update(current.id, data)
    : await pb.collection(DOMAIN_COLLECTION).create(data);

  await writeAuditLog(pb, {
    actor: reseller.user,
    actorType: 'reseller',
    tenant: showcase.id,
    action: 'custom_domain.request',
    entityType: DOMAIN_COLLECTION,
    entityId: saved.id,
    before: current ? { domain: current.domain, status: current.status } : null,
    after: { domain, status: saved.status, mode, provider_hint: hint },
    requestId,
  });

  return publicView(saved);
}

export async function checkMyDomainDns(pb = defaultPb, reseller, requestId, opts = {}) {
  const showcase = await getShowcaseOf(pb, reseller);
  const current = showcase ? await findByShowcase(pb, showcase.id) : null;
  if (!current) throw new HttpError(404, 'Nenhum domínio solicitado.');
  if (['rejected', 'disabled'].includes(current.status)) {
    throw new HttpError(409, 'Esta solicitação foi encerrada.');
  }

  const settings = await getFinancialSettings(pb);
  const result = await verifyDomainDns(current.domain, settings.custom_domain_dns_target, opts);

  const patch = {
    last_check_status: result.status,
    last_check_message: result.message.slice(0, 500),
  };
  if (result.ok) {
    patch.dns_verified_at = pbNow();
    if (settings.custom_domain_enabled && current.mode === 'self_service' && current.status === 'dns_pending') {
      patch.status = 'active';
      patch.activated_at = pbNow();
    }
  }
  const saved = await pb.collection(DOMAIN_COLLECTION).update(current.id, patch);

  await writeAuditLog(pb, {
    actor: reseller.user,
    actorType: 'reseller',
    tenant: showcase.id,
    action: 'custom_domain.check_dns',
    entityType: DOMAIN_COLLECTION,
    entityId: saved.id,
    before: { status: current.status, last_check_status: current.last_check_status || '' },
    after: { status: saved.status, dns_ok: result.ok, last_check_status: result.status },
    requestId,
  });

  return { ok: result.ok, dns: result, domain: publicView(saved) };
}

export async function checkDomainAvailabilityForPortal(pb = defaultPb, reseller, { query, httpClient } = {}) {
  const settings = await getFinancialSettings(pb);
  ensureSaleEnabled(settings);

  const approved = await countApprovedOrders(pb, reseller.id);
  if (approved < (settings.custom_domain_min_orders || 0)) {
    throw new HttpError(403, 'Você ainda não atingiu a meta de vendas para liberar o domínio próprio.');
  }

  const tlds = parseTlds(settings.domain_sale_tlds);
  const res = await checkHostingerDomainAvailability({ query, tlds, withAlternatives: true, httpClient });
  if (!res.ok) {
    return {
      ok: false,
      reason: res.reason,
      message: res.message,
      price_cents: settings.domain_sale_price_cents,
      tlds,
      results: [],
    };
  }

  const filtered = res.results.filter((r) => domainHasAllowedTld(r.domain, tlds));
  const results = [];
  for (const r of filtered) {
    const reserved = await findByDomain(pb, r.domain);
    if (reserved && ['requested', 'dns_pending', 'active'].includes(reserved.status)) {
      results.push({ ...r, is_available: false, sellable: false, blocked_reason: 'reserved_in_platform' });
    } else {
      results.push(r);
    }
  }

  return { ok: true, price_cents: settings.domain_sale_price_cents, tlds, results };
}

export async function requestDomainPurchase(
  pb = defaultPb,
  reseller,
  { domain: rawDomain, notes, httpClient } = {},
  requestId,
) {
  const settings = await getFinancialSettings(pb);
  ensureSaleEnabled(settings);

  const approved = await countApprovedOrders(pb, reseller.id);
  const minOrders = settings.custom_domain_min_orders || 0;
  if (approved < minOrders) {
    throw new HttpError(
      403,
      `Você precisa de ${minOrders} vendas aprovadas para liberar o domínio próprio (atual: ${approved}).`,
    );
  }

  const showcase = await getShowcaseOf(pb, reseller);
  if (!showcase) throw new HttpError(409, 'Crie sua vitrine antes de solicitar um domínio.');

  const domain = normalizeAndValidateDomain(rawDomain);
  const tlds = parseTlds(settings.domain_sale_tlds);
  if (!domainHasAllowedTld(domain, tlds)) {
    throw new HttpError(422, `Extensão não disponível. Use: ${tlds.map((t) => `.${t}`).join(', ')}.`);
  }

  // Revalidação server-side obrigatória na Hostinger (anti-ocupado e anti-premium)
  const tldOfDomain = domain.slice(domain.indexOf('.') + 1);
  const check = await checkHostingerDomainAvailability({
    query: domain,
    tlds: [tldOfDomain],
    withAlternatives: false,
    httpClient,
  });
  if (!check.ok) {
    throw new HttpError(502, check.message || 'Não foi possível confirmar a disponibilidade agora. Tente novamente.');
  }
  const hit = check.results.find((r) => r.domain === domain);
  if (!hit || !hit.is_available) throw new HttpError(409, 'Este domínio não está mais disponível.');
  if (hit.is_premium) throw new HttpError(422, 'Domínios premium não são suportados na venda direta.');

  const owner = await findByDomain(pb, domain);
  if (owner && owner.showcase !== showcase.id) {
    throw new HttpError(409, 'Este domínio já foi reservado por outra vitrine.');
  }
  const current = owner || (await findByShowcase(pb, showcase.id));
  if (current?.status === 'active' && current.domain === domain) {
    throw new HttpError(409, 'Este domínio já está ativo na sua vitrine.');
  }

  const quoted = settings.domain_sale_price_cents || 0;
  const data = {
    showcase: showcase.id,
    reseller: reseller.id,
    domain,
    mode: 'assisted',
    provider_hint: 'hostinger',
    notes: String(notes ?? '').trim().slice(0, 1000),
    status: 'requested',
    purchase_requested: true,
    quoted_price_cents: quoted,
    payment_status: quoted > 0 ? 'pending' : 'paid',
    last_check_status: '',
    last_check_message: '',
  };

  const saved = current
    ? await pb.collection(DOMAIN_COLLECTION).update(current.id, data)
    : await pb.collection(DOMAIN_COLLECTION).create(data);

  await writeAuditLog(pb, {
    actor: reseller.user,
    actorType: 'reseller',
    tenant: showcase.id,
    action: 'custom_domain.purchase_request',
    entityType: DOMAIN_COLLECTION,
    entityId: saved.id,
    before: current ? { domain: current.domain, status: current.status } : null,
    after: { domain, status: saved.status, quoted_price_cents: quoted, payment_status: saved.payment_status },
    requestId,
  });

  return { domain: publicView(saved), ...buildPurchaseWhatsapp(settings, domain, quoted) };
}

// ---------- Fluxo do Admin Drop ----------
export async function listCustomDomainsAdmin(pb = defaultPb, { status } = {}) {
  const options = {
    sort: '-created',
    expand: 'reseller,reseller.user,showcase',
    $autoCancel: false,
  };
  if (status && DOMAIN_STATUSES.includes(status)) {
    options.filter = pb.filter('status = {:s}', { s: status });
  }
  const rows = await pb.collection(DOMAIN_COLLECTION).getFullList(options);
  return rows.map(serializeAdminDomain);
}

async function getDomainOrThrow(pb, id) {
  try {
    return await pb.collection(DOMAIN_COLLECTION).getOne(id, {
      expand: 'reseller,reseller.user,showcase',
      $autoCancel: false,
    });
  } catch {
    throw new HttpError(404, 'Domínio não encontrado.');
  }
}

export async function autoConfigureAndActivateDomain(
  pb = defaultPb,
  adminUser,
  id,
  { forceActivate = false, resolver, httpClient } = {},
  requestId,
) {
  const rec = await getDomainOrThrow(pb, id);
  if (['rejected', 'disabled'].includes(rec.status) && !forceActivate) {
    throw new HttpError(409, 'Domínio rejeitado ou desativado. Use "Ativar manual" para reativar.');
  }

  const settings = await getFinancialSettings(pb);
  const dnsTarget = settings.custom_domain_dns_target || '';

  const cfg = await configureHostingerDomainDns({
    domain: rec.domain,
    dnsTarget,
    httpClient,
  });

  if (!cfg.configured && ['domain_not_in_hostinger', 'missing_token', 'missing_dns_target'].includes(cfg.reason) && !forceActivate) {
    await writeAuditLog(pb, {
      actor: adminUser?.id,
      actorType: 'admin',
      tenant: rec.showcase,
      action: 'custom_domain.auto_configure_failed',
      entityType: DOMAIN_COLLECTION,
      entityId: rec.id,
      before: { status: rec.status },
      after: { reason: cfg.reason, message: cfg.message },
      requestId,
    });
    return {
      ok: false,
      reason: cfg.reason,
      message: cfg.message,
      whatsapp_text: buildWhatsappText(rec.domain, cfg.reason, dnsTarget),
      domain: serializeAdminDomain(rec),
    };
  }

  const dnsResult = await verifyDomainDns(rec.domain, dnsTarget, { resolver });

  if (!cfg.configured && !dnsResult.ok && !forceActivate) {
    const updated = await pb.collection(DOMAIN_COLLECTION).update(
      rec.id,
      {
        status: 'dns_pending',
        last_check_status: dnsResult.status,
        last_check_message: dnsResult.message.slice(0, 500),
      },
      { expand: 'reseller,reseller.user,showcase' },
    );
    await writeAuditLog(pb, {
      actor: adminUser?.id,
      actorType: 'admin',
      tenant: rec.showcase,
      action: 'custom_domain.dns_pending',
      entityType: DOMAIN_COLLECTION,
      entityId: rec.id,
      before: { status: rec.status },
      after: { status: 'dns_pending', dns_status: dnsResult.status, hostinger_reason: cfg.reason || '' },
      requestId,
    });
    return {
      ok: false,
      reason: 'dns_pending',
      message: 'DNS ainda não propagou. Tente verificar novamente em alguns minutos.',
      whatsapp_text: buildWhatsappText(rec.domain, 'domain_not_in_hostinger', dnsTarget),
      domain: serializeAdminDomain(updated),
    };
  }

  const now = pbNow();
  const patch = {
    status: 'active',
    activated_at: now,
    hostinger_auto_configured: !!cfg.configured,
    last_check_status: cfg.configured && !dnsResult.ok ? 'hostinger_configured' : dnsResult.status,
    last_check_message: (cfg.configured ? cfg.message : dnsResult.message).slice(0, 500),
  };
  if (dnsResult.ok) patch.dns_verified_at = now;

  const updated = await pb.collection(DOMAIN_COLLECTION).update(rec.id, patch, {
    expand: 'reseller,reseller.user,showcase',
  });

  await writeAuditLog(pb, {
    actor: adminUser?.id,
    actorType: 'admin',
    tenant: rec.showcase,
    action: 'custom_domain.activate',
    entityType: DOMAIN_COLLECTION,
    entityId: rec.id,
    before: { status: rec.status },
    after: {
      status: 'active',
      hostinger_auto_configured: !!cfg.configured,
      dns_ok: !!dnsResult.ok,
      forced: !!forceActivate,
    },
    requestId,
  });

  return { ok: true, hostinger: cfg, dns: dnsResult, domain: serializeAdminDomain(updated) };
}

export async function decideCustomDomainAdmin(
  pb = defaultPb,
  adminUser,
  id,
  { action, reason, resolver } = {},
  requestId,
) {
  const rec = await getDomainOrThrow(pb, id);
  const expand = { expand: 'reseller,reseller.user,showcase' };
  const settings = await getFinancialSettings(pb);
  const cleanReason = String(reason ?? '').trim().slice(0, 500);

  switch (action) {
    case 'verify_dns': {
      const dnsResult = await verifyDomainDns(rec.domain, settings.custom_domain_dns_target, { resolver });
      const patch = {
        last_check_status: dnsResult.status,
        last_check_message: dnsResult.message.slice(0, 500),
      };
      if (dnsResult.ok) patch.dns_verified_at = pbNow();
      if (!dnsResult.ok && rec.status === 'requested') patch.status = 'dns_pending';
      const updated = await pb.collection(DOMAIN_COLLECTION).update(rec.id, patch, expand);
      await writeAuditLog(pb, {
        actor: adminUser?.id,
        actorType: 'admin',
        tenant: rec.showcase,
        action: 'custom_domain.verify_dns',
        entityType: DOMAIN_COLLECTION,
        entityId: rec.id,
        before: { status: rec.status },
        after: { status: updated.status, dns_ok: dnsResult.ok, last_check_status: dnsResult.status },
        requestId,
      });
      return { ok: true, dns: dnsResult, domain: serializeAdminDomain(updated) };
    }
    case 'activate': {
      if (!cleanReason) throw new HttpError(422, 'Motivo obrigatório para ativação manual.');
      const updated = await pb.collection(DOMAIN_COLLECTION).update(rec.id, {
        status: 'active',
        activated_at: pbNow(),
        notes: cleanReason,
      }, expand);
      await writeAuditLog(pb, {
        actor: adminUser?.id,
        actorType: 'admin',
        tenant: rec.showcase,
        action: 'custom_domain.activate',
        entityType: DOMAIN_COLLECTION,
        entityId: rec.id,
        before: { status: rec.status },
        after: { status: 'active', manual: true, reason: cleanReason },
        requestId,
      });
      return { ok: true, domain: serializeAdminDomain(updated) };
    }
    case 'reject': {
      if (!cleanReason) throw new HttpError(422, 'Motivo obrigatório para rejeitar.');
      const updated = await pb.collection(DOMAIN_COLLECTION).update(rec.id, {
        status: 'rejected',
        notes: cleanReason,
      }, expand);
      await writeAuditLog(pb, {
        actor: adminUser?.id,
        actorType: 'admin',
        tenant: rec.showcase,
        action: 'custom_domain.reject',
        entityType: DOMAIN_COLLECTION,
        entityId: rec.id,
        before: { status: rec.status },
        after: { status: 'rejected', reason: cleanReason },
        requestId,
      });
      return { ok: true, domain: serializeAdminDomain(updated) };
    }
    case 'disable': {
      if (!cleanReason) throw new HttpError(422, 'Motivo obrigatório para desativar.');
      const updated = await pb.collection(DOMAIN_COLLECTION).update(rec.id, {
        status: 'disabled',
        notes: cleanReason,
      }, expand);
      await writeAuditLog(pb, {
        actor: adminUser?.id,
        actorType: 'admin',
        tenant: rec.showcase,
        action: 'custom_domain.disable',
        entityType: DOMAIN_COLLECTION,
        entityId: rec.id,
        before: { status: rec.status },
        after: { status: 'disabled', reason: cleanReason },
        requestId,
      });
      return { ok: true, domain: serializeAdminDomain(updated) };
    }
    case 'mark_paid': {
      if (!rec.purchase_requested) throw new HttpError(409, 'Este domínio não é uma compra pela Avante.');
      if (rec.payment_status === 'paid') throw new HttpError(409, 'Pagamento já está marcado como pago.');
      const updated = await pb.collection(DOMAIN_COLLECTION).update(rec.id, {
        payment_status: 'paid',
      }, expand);
      await writeAuditLog(pb, {
        actor: adminUser?.id,
        actorType: 'admin',
        tenant: rec.showcase,
        action: 'custom_domain.payment_paid',
        entityType: DOMAIN_COLLECTION,
        entityId: rec.id,
        before: { payment_status: rec.payment_status || 'pending' },
        after: { payment_status: 'paid', quoted_price_cents: rec.quoted_price_cents || 0 },
        requestId,
      });
      return { ok: true, domain: serializeAdminDomain(updated) };
    }
    default:
      throw new HttpError(422, 'Ação inválida. Use: verify_dns, activate, reject, disable ou mark_paid.');
  }
}

// ---------- Caddy On-Demand TLS & Resolução Pública por Host ----------
async function findActiveDomainByHost(pb, rawHost) {
  const host = normalizeHostLookup(rawHost);
  if (!host || !host.includes('.') || host === OWN_DOMAIN || host.endsWith(`.${OWN_DOMAIN}`)) {
    return null;
  }
  return pb.collection(DOMAIN_COLLECTION)
    .getFirstListItem(pb.filter('status = "active" && domain = {:d}', { d: host }), {
      expand: 'showcase,reseller',
      $autoCancel: false,
    })
    .catch(() => null);
}

export async function isDomainAllowedForCaddy(pb = defaultPb, rawDomain) {
  const settings = await getFinancialSettings(pb).catch(() => null);
  if (!settings?.custom_domain_enabled) return false;
  const rec = await findActiveDomainByHost(pb, rawDomain);
  return !!rec && rec.expand?.showcase?.status === 'published';
}

export async function resolveShowcaseSlugByHost(pb = defaultPb, rawHost) {
  const settings = await getFinancialSettings(pb).catch(() => null);
  if (!settings?.custom_domain_enabled) return null;
  const rec = await findActiveDomainByHost(pb, rawHost);
  if (!rec || rec.expand?.showcase?.status !== 'published') return null;
  return rec.expand.showcase.slug || null;
}
