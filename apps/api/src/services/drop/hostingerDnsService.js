import axios from 'axios';

const HOSTINGER_DNS_BASE = 'https://developers.hostinger.com/api/dns/v1/zones';
const MULTI_LABEL_SUFFIXES = new Set([
  'com.br', 'net.br', 'org.br', 'edu.br', 'gov.br', 'app.br', 'art.br', 'blog.br', 'eco.br', 'emp.br',
  'eng.br', 'far.br', 'flog.br', 'ind.br', 'inf.br', 'jus.br', 'log.br', 'loja.br', 'mus.br',
  'nom.br', 'ong.br', 'tec.br', 'tur.br', 'vet.br', 'co.uk', 'com.au',
]);

export function splitDomain(domain) {
  const labels = String(domain || '').toLowerCase().split('.').filter(Boolean);
  const lastTwo = labels.slice(-2).join('.');
  const rootLen = MULTI_LABEL_SUFFIXES.has(lastTwo) ? 3 : 2;
  const root = labels.slice(-rootLen).join('.');
  const sub = labels.slice(0, Math.max(0, labels.length - rootLen)).join('.');
  return { rootDomain: root, subdomain: sub };
}

export const isIPv4 = (s) => /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(String(s || ''));

function buildRecords({ domain, dnsTarget }) {
  const { subdomain } = splitDomain(domain);
  const useA = isIPv4(dnsTarget);
  const type = useA ? 'A' : 'CNAME';
  const content = useA ? dnsTarget : (String(dnsTarget).endsWith('.') ? dnsTarget : `${dnsTarget}.`);
  const names = subdomain ? [subdomain] : ['@', 'www'];
  return names.map((name) => ({ name, type, ttl: 300, records: [{ content }] }));
}

/**
 * Configura automaticamente o DNS do domínio via API oficial da Hostinger
 * (para domínios na conta do gestor ou compartilhados via "Compartilhar acesso").
 * Nunca lança exceção nem loga o token: retorna { configured, reason?, message }.
 */
export async function configureHostingerDomainDns({ domain, dnsTarget, httpClient = axios } = {}) {
  const token = process.env.HOSTINGER_API_TOKEN;
  if (!token) {
    return {
      configured: false,
      reason: 'missing_token',
      message: 'HOSTINGER_API_TOKEN não configurado no servidor.',
    };
  }
  if (!dnsTarget) {
    return {
      configured: false,
      reason: 'missing_dns_target',
      message: 'Alvo DNS da VPS não configurado nas Configurações do Drop.',
    };
  }

  const { rootDomain } = splitDomain(domain);
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  const url = `${HOSTINGER_DNS_BASE}/${encodeURIComponent(rootDomain)}`;

  try {
    await httpClient.get(url, { headers, timeout: 15000 });
  } catch (err) {
    const status = err?.response?.status;
    if (status === 404 || status === 403 || status === 422) {
      return {
        configured: false,
        reason: 'domain_not_in_hostinger',
        message: 'Domínio não encontrado na conta Hostinger (ou sem acesso compartilhado).',
      };
    }
    return {
      configured: false,
      reason: 'hostinger_error',
      message: `Falha ao consultar Hostinger (HTTP ${status || 'rede'}).`,
    };
  }

  try {
    await httpClient.put(
      url,
      { overwrite: false, zone: buildRecords({ domain, dnsTarget }) },
      { headers, timeout: 20000 },
    );
    return { configured: true, message: 'DNS configurado automaticamente na Hostinger.' };
  } catch (err) {
    const status = err?.response?.status;
    return {
      configured: false,
      reason: 'hostinger_error',
      message: `Falha ao gravar DNS na Hostinger (HTTP ${status || 'rede'}).`,
    };
  }
}

const HOSTINGER_AVAILABILITY_URL = 'https://developers.hostinger.com/api/domains/v1/availability';

/**
 * Extrai o label-base de um texto livre ("https://www.Minha Loja.com.br" -> "minhaloja").
 * Retorna null se o label for inválido (2..63 chars [a-z0-9-], sem '-' nas pontas).
 */
export function extractBaseLabel(raw) {
  const cleaned = String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, '')
    .split(/[/?#]/)[0]
    .replace(/^www\./, '')
    .replace(/\s+/g, '');
  const label = cleaned.split('.')[0];
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])$/.test(label)) return null;
  return label;
}

/**
 * Consulta disponibilidade e flag premium na API oficial da Hostinger.
 * Nunca lança exceção nem loga o token: retorna { ok, results } ou { ok: false, reason, message }.
 */
export async function checkHostingerDomainAvailability({
  query,
  tlds,
  withAlternatives = true,
  httpClient = axios,
} = {}) {
  const token = process.env.HOSTINGER_API_TOKEN;
  if (!token) {
    return { ok: false, reason: 'missing_token', message: 'HOSTINGER_API_TOKEN não configurado no servidor.' };
  }
  const label = extractBaseLabel(query);
  if (!label) {
    return { ok: false, reason: 'invalid_query', message: 'Digite um nome válido (letras, números e hífen; 2 a 63 caracteres).' };
  }
  const allowed = (Array.isArray(tlds) ? tlds : [])
    .map((t) => String(t).trim().toLowerCase().replace(/^\./, ''))
    .filter(Boolean);
  if (allowed.length === 0) {
    return { ok: false, reason: 'no_tlds', message: 'Nenhuma extensão de domínio habilitada.' };
  }

  // A API da Hostinger só aceita with_alternatives=true quando há 1 única TLD (erro [Domains:2038] com múltiplas TLDs).
  const useAlternatives = !!withAlternatives && allowed.length === 1;

  try {
    const { data } = await httpClient.post(
      HOSTINGER_AVAILABILITY_URL,
      { domain: label, tlds: allowed, with_alternatives: useAlternatives },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      },
    );
    const list = Array.isArray(data) ? data : [];
    const results = list
      .filter((it) => it && typeof it.domain === 'string')
      .map((it) => {
        const is_available = !!it.is_available;
        const is_premium = !!it.is_premium;
        return {
          domain: it.domain.toLowerCase(),
          is_available,
          is_premium,
          is_alternative: !!it.is_alternative,
          sellable: is_available && !is_premium,
          blocked_reason: !is_available ? 'unavailable' : (is_premium ? 'premium_not_supported' : null),
        };
      });
    return { ok: true, results };
  } catch (err) {
    const status = err?.response?.status;
    return {
      ok: false,
      reason: 'hostinger_error',
      message: `Falha ao consultar disponibilidade na Hostinger (HTTP ${status || 'rede'}).`,
    };
  }
}
