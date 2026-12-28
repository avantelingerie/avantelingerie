import apiServerClient from '@/lib/apiServerClient.js';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtBRL = (cents) => brl.format((Number(cents) || 0) / 100);
export const toCents = (reais) => Math.round(Number(String(reais ?? '').replace(',', '.')) * 100) || 0;

async function call(token, method, path, body) {
  const res = await apiServerClient.fetch(path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // corpo vazio
  }
  if (!res.ok) {
    const err = new Error(data?.message || data?.error || `Erro ${res.status}`);
    err.status = res.status;
    err.details = data?.details;
    err.suggestions = data?.suggestions;
    throw err;
  }
  return data;
}

const qs = (o) => {
  const p = new URLSearchParams(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false),
  );
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const portal = {
  me: (t) => call(t, 'GET', '/drop/portal/me'),
  apply: (t, b) => call(t, 'POST', '/drop/portal/apply', b),
  showcase: (t) => call(t, 'GET', '/drop/portal/showcase'),
  saveShowcase: (t, b) => call(t, 'PUT', '/drop/portal/showcase', b),
  uploadMedia: (t, b) => call(t, 'PUT', '/drop/portal/showcase/media', b),
  submit: (t) => call(t, 'POST', '/drop/portal/showcase/submit', {}),
  catalog: (t) => call(t, 'GET', '/drop/portal/catalog'),
  setCatalog: (t, b) => call(t, 'PUT', '/drop/portal/catalog', b),
  pricing: (t) => call(t, 'GET', '/drop/portal/pricing'),
  createRule: (t, b) => call(t, 'POST', '/drop/portal/pricing', b),
  simulate: (t, b) => call(t, 'POST', '/drop/portal/pricing/simulate', b),
  wallet: (t) => call(t, 'GET', '/drop/portal/wallet'),
  savePixKey: (t, pixKey) => call(t, 'PUT', '/drop/portal/wallet/pix-key', { pix_key: pixKey }),
  payouts: (t) => call(t, 'GET', '/drop/portal/payouts'),
  requestPayout: (t, b) => call(t, 'POST', '/drop/portal/payouts', b),
  orders: (t, page = 1) => call(t, 'GET', `/drop/portal/orders${qs({ page })}`),
  domain: (t) => call(t, 'GET', '/drop/portal/domain'),
  requestDomain: (t, b) => call(t, 'POST', '/drop/portal/domain', b),
  checkDomainDns: (t) => call(t, 'POST', '/drop/portal/domain/check-dns', {}),
  checkDomainAvailability: (t, query) => call(t, 'POST', '/drop/portal/domain/check-availability', { query }),
  requestDomainPurchase: (t, b) => call(t, 'POST', '/drop/portal/domain/request-purchase', b),
  bannerPresets: (t, params = {}) => call(t, 'GET', `/drop/portal/banner-presets${qs(params)}`),
  applyBannerPreset: (t, b) => call(t, 'POST', '/drop/portal/showcase/apply-banner-preset', b),
  terms: (t) => call(t, 'GET', '/drop/portal/terms'),
  acceptTerms: (t, b) => call(t, 'POST', '/drop/portal/terms/accept', b),
};

export const admin = {
  resellers: (t, status, opts = {}) => {
    const params = typeof opts === 'number' ? { status, perPage: opts } : { status, perPage: 500, ...opts };
    return call(t, 'GET', `/admin/drop/resellers${qs(params)}`);
  },
  enqueueB2b: (t, b) => call(t, 'POST', '/admin/drop/resellers/enqueue-b2b', b),
  syncB2b: (t) => call(t, 'POST', '/admin/drop/resellers/sync-b2b', {}),
  decide: (t, id, b) => call(t, 'POST', `/admin/drop/resellers/${id}/decision`, b),
  unlockTerms: (t, id, b) => call(t, 'POST', `/admin/drop/resellers/${id}/unlock-terms`, b),
  showcases: (t, status) => call(t, 'GET', `/admin/drop/showcases${qs({ status })}`),
  moderate: (t, id, b) => call(t, 'POST', `/admin/drop/showcases/${id}/moderate`, b),
  ranking: (t, params = {}) => call(t, 'GET', `/admin/drop/ranking${qs(params)}`),
  rules: (t) => call(t, 'GET', '/admin/drop/price-rules?scope=platform'),
  createRule: (t, b) => call(t, 'POST', '/admin/drop/price-rules', b),
  ruleStatus: (t, versionId, b) => call(t, 'POST', `/admin/drop/price-rules/${versionId}/status`, b),
  setDropPrice: (t, variantId, reais) =>
    call(t, 'PATCH', `/admin/drop/variants/${variantId}/drop-price`, { preco_drop: reais }),
  settings: (t) => call(t, 'GET', '/admin/drop/settings'),
  saveSettings: (t, b) => call(t, 'PUT', '/admin/drop/settings', b),
  payouts: (t, status) => call(t, 'GET', `/admin/drop/payouts${qs({ status })}`),
  decidePayout: (t, id, b) => call(t, 'POST', `/admin/drop/payouts/${id}/decision`, b),
  revealPixKey: (t, id) => call(t, 'GET', `/admin/drop/payouts/${id}/pix-key`),
  orders: (t, params = {}) => call(t, 'GET', `/admin/drop/orders${qs(params)}`),
  shipOrder: (t, id, b) => call(t, 'POST', `/admin/drop/orders/${id}/ship`, b),
  deliverOrder: (t, id, b) => call(t, 'POST', `/admin/drop/orders/${id}/deliver`, b),
  syncTracking: (t) => call(t, 'POST', '/admin/drop/orders/sync-tracking', {}),
  audit: (t, page = 1, actor_type = '') => call(t, 'GET', `/admin/drop/audit${qs({ page, actor_type })}`),
  domains: (t, status) => call(t, 'GET', `/admin/drop/domains${qs({ status })}`),
  autoConfigureDomain: (t, id, b = {}) => call(t, 'POST', `/admin/drop/domains/${id}/auto-configure`, b),
  decideDomain: (t, id, b) => call(t, 'POST', `/admin/drop/domains/${id}/decision`, b),
  bannerPresets: (t, params = {}) => call(t, 'GET', `/admin/drop/banner-presets${qs(params)}`),
  createBannerPreset: (t, b) => call(t, 'POST', '/admin/drop/banner-presets', b),
  updateBannerPreset: (t, id, b) => call(t, 'PATCH', `/admin/drop/banner-presets/${id}`, b),
  deleteBannerPreset: (t, id) => call(t, 'DELETE', `/admin/drop/banner-presets/${id}`),
};

export const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = reject;
    r.readAsDataURL(file);
  });
