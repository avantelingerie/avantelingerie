// Caminho: apps/web/src/lib/documentUtils.js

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

/** Retorna 'PF' | 'PJ' | null (documento inválido) */
export function getDocumentType(value) {
  const d = onlyDigits(value);
  if (d.length === 11 && isValidCpf(d)) return 'PF';
  if (d.length === 14 && isValidCnpj(d)) return 'PJ';
  return null;
}

export const isValidDocument = (value) => getDocumentType(value) !== null;

/** Máscara progressiva: 000.000.000-00 até 11 dígitos; 00.000.000/0000-00 de 12 a 14 */
export function formatDocument(value) {
  const d = onlyDigits(value).slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2');
  }
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

/** Para exibição segura em tabelas: formata se for 11/14 dígitos, senão devolve o texto original ou '-' */
export function displayDocument(value) {
  const d = onlyDigits(value);
  if (d.length === 11 || d.length === 14) return formatDocument(d);
  const raw = String(value ?? '').trim();
  return raw || '-';
}
