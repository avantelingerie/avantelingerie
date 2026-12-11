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
  const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v));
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
};

export const admin = {
  resellers: (t, status) => call(t, 'GET', `/admin/drop/resellers${qs({ status })}`),
  decide: (t, id, b) => call(t, 'POST', `/admin/drop/resellers/${id}/decision`, b),
  showcases: (t, status) => call(t, 'GET', `/admin/drop/showcases${qs({ status })}`),
  moderate: (t, id, b) => call(t, 'POST', `/admin/drop/showcases/${id}/moderate`, b),
  rules: (t) => call(t, 'GET', '/admin/drop/price-rules?scope=platform'),
  createRule: (t, b) => call(t, 'POST', '/admin/drop/price-rules', b),
  ruleStatus: (t, versionId, b) => call(t, 'POST', `/admin/drop/price-rules/${versionId}/status`, b),
  setDropPrice: (t, variantId, reais) =>
    call(t, 'PATCH', `/admin/drop/variants/${variantId}/drop-price`, { preco_drop: reais }),
};

export const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = reject;
    r.readAsDataURL(file);
  });
