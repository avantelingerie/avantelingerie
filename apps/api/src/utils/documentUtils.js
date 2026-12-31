export const onlyDigits = (value) => String(value ?? '').replace(/\D/g, '');

const allSameDigits = (digits) => /^(\d)\1+$/.test(digits);

export function isValidCpf(value) {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || allSameDigits(cpf)) return false;

  const calcDigit = (slice, factor) => {
    let sum = 0;
    for (let i = 0; i < slice.length; i += 1) {
      sum += Number(slice[i]) * (factor - i);
    }
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };

  const d1 = calcDigit(cpf.slice(0, 9), 10);
  const d2 = calcDigit(cpf.slice(0, 10), 11);
  return d1 === Number(cpf[9]) && d2 === Number(cpf[10]);
}

export function isValidCnpj(value) {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14 || allSameDigits(cnpj)) return false;

  const calcDigit = (slice) => {
    const weights = slice.length === 12
      ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
      : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = slice.split('').reduce((acc, n, i) => acc + Number(n) * weights[i], 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };

  const d1 = calcDigit(cnpj.slice(0, 12));
  const d2 = calcDigit(cnpj.slice(0, 13));
  return d1 === Number(cnpj[12]) && d2 === Number(cnpj[13]);
}

export function classifyDocument(value) {
  const digits = onlyDigits(value);
  if (digits.length === 11 && isValidCpf(digits)) {
    return { type: 'CPF', digits };
  }
  if (digits.length === 14 && isValidCnpj(digits)) {
    return { type: 'CNPJ', digits };
  }
  return { type: null, digits };
}

export function formatDocument(value) {
  const digits = onlyDigits(value);
  if (digits.length === 11) {
    return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  }
  if (digits.length === 14) {
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
  return String(value ?? '').trim();
}

export function normalizeInscricaoEstadual(value) {
  const raw = String(value ?? '').trim().toUpperCase();
  if (!raw) return '';
  if (raw === 'ISENTO' || raw === 'ISENTA') return 'ISENTO';
  return raw.replace(/\D/g, '').slice(0, 14);
}

export function isValidInscricaoEstadual(value) {
  const norm = normalizeInscricaoEstadual(value);
  if (!norm) return false;
  if (norm === 'ISENTO') return true;
  return /^\d{8,14}$/.test(norm);
}

/**
 * Resolve os campos fiscais de IE para a API v3 de Contatos do Bling:
 * - PF (CPF 11 dígitos): tipo 'F', contribuinte 9 (Não Contribuinte)
 * - PJ (CNPJ 14 dígitos) com IE numérica: tipo 'J', contribuinte 1 (Contribuinte ICMS), ie: '<digitos>'
 * - PJ (CNPJ 14 dígitos) com 'ISENTO': tipo 'J', contribuinte 2 (Contribuinte Isento), ie: 'ISENTO'
 * - PJ sem IE informada: tipo 'J', contribuinte 9 (preserva compatibilidade com pedidos legados)
 */
export function resolveBlingIePayload({ cpfCnpj, inscricaoEstadual } = {}) {
  const docDigits = onlyDigits(cpfCnpj);
  const isPj = docDigits.length === 14;
  if (!isPj) {
    return { tipo: 'F', contribuinte: 9 };
  }

  const ieNorm = normalizeInscricaoEstadual(inscricaoEstadual);
  if (ieNorm === 'ISENTO') {
    return { tipo: 'J', contribuinte: 2, ie: 'ISENTO' };
  }
  if (/^\d{8,14}$/.test(ieNorm)) {
    return { tipo: 'J', contribuinte: 1, ie: ieNorm };
  }
  return { tipo: 'J', contribuinte: 9 };
}

/**
 * Monta os campos de documento do destinatário (`to`) conforme contrato oficial da API v2 do Melhor Envio:
 * - PF (11 dígitos válidos): envia apenas `document` (CPF)
 * - PJ (14 dígitos válidos): envia `company_document` (CNPJ) + `state_register`, omitindo `document`
 * - Inválido ou ausente: retorna null (nunca envia placeholder inválido como 00000000000)
 */
export function buildMelhorEnvioRecipientDocument(value, stateRegister = 'ISENTO') {
  const { type, digits } = classifyDocument(value);
  if (type === 'CPF') {
    return { document: digits };
  }
  if (type === 'CNPJ') {
    return {
      company_document: digits,
      state_register: String(stateRegister || 'ISENTO').trim() || 'ISENTO',
    };
  }
  return null;
}

export function extractMelhorEnvioError(apiErr) {
  const data = apiErr?.response?.data;
  const status = apiErr?.response?.status || null;
  const fieldErrors = [];

  if (data?.errors && typeof data.errors === 'object') {
    for (const [field, msgs] of Object.entries(data.errors)) {
      if (Array.isArray(msgs)) {
        fieldErrors.push(...msgs.filter(Boolean).map((m) => String(m).trim()));
      } else if (msgs) {
        fieldErrors.push(`${field}: ${String(msgs).trim()}`);
      }
    }
  }

  const baseMessage =
    fieldErrors.length > 0
      ? fieldErrors.join(' | ')
      : (data?.message || data?.error || apiErr?.message || 'Erro desconhecido na API do Melhor Envio');

  return { status, message: String(baseMessage).trim() };
}
