import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMelhorEnvioRecipientDocument,
  classifyDocument,
  extractMelhorEnvioError,
  formatDocument,
  isValidCnpj,
  isValidCpf,
  isValidInscricaoEstadual,
  normalizeInscricaoEstadual,
  resolveBlingIePayload
} from '../apps/api/src/utils/documentUtils.js';
import { isPaidOrderStatus } from '../apps/web/src/lib/documentUtils.js';

test('CPF válido retorna apenas to.document (sem company_document)', () => {
  const res = buildMelhorEnvioRecipientDocument('010.656.487-07');
  assert.deepEqual(res, { document: '01065648707' });
  assert.equal('company_document' in res, false);
});

test('CNPJ válido retorna to.company_document + state_register (sem to.document)', () => {
  const res = buildMelhorEnvioRecipientDocument('54.615.037/0001-53');
  assert.deepEqual(res, {
    company_document: '54615037000153',
    state_register: 'ISENTO'
  });
  assert.equal('document' in res, false);
});

test('Rejeita placeholder 00000000000, vazio e dígitos inválidos', () => {
  assert.equal(buildMelhorEnvioRecipientDocument('00000000000'), null);
  assert.equal(buildMelhorEnvioRecipientDocument(''), null);
  assert.equal(buildMelhorEnvioRecipientDocument(null), null);
  assert.equal(buildMelhorEnvioRecipientDocument('12345678900'), null);
  assert.equal(buildMelhorEnvioRecipientDocument('54615037000199'), null);
  assert.equal(isValidCpf('00000000000'), false);
  assert.equal(isValidCnpj('00000000000000'), false);
});

test('Classificação e formatação de CPF e CNPJ', () => {
  assert.deepEqual(classifyDocument('54615037000153'), { type: 'CNPJ', digits: '54615037000153' });
  assert.deepEqual(classifyDocument('01065648707'), { type: 'CPF', digits: '01065648707' });
  assert.equal(formatDocument('54615037000153'), '54.615.037/0001-53');
  assert.equal(formatDocument('01065648707'), '010.656.487-07');
});

test('extractMelhorEnvioError extrai erros de campo em resposta 422', () => {
  const err = {
    response: {
      status: 422,
      data: {
        message: 'The given data was invalid.',
        errors: {
          'to.document': ['O campo to.document deve ter um CPF válido.']
        }
      }
    }
  };
  assert.deepEqual(extractMelhorEnvioError(err), {
    status: 422,
    message: 'O campo to.document deve ter um CPF válido.'
  });
});

test('Normalização, validação de IE e payload fiscal para Bling API v3', () => {
  assert.equal(normalizeInscricaoEstadual(' 14.568.603 '), '14568603');
  assert.equal(normalizeInscricaoEstadual('isenta'), 'ISENTO');
  assert.equal(isValidInscricaoEstadual('14568603'), true);
  assert.equal(isValidInscricaoEstadual('ISENTO'), true);
  assert.equal(isValidInscricaoEstadual('123'), false);

  assert.deepEqual(
    resolveBlingIePayload({ cpfCnpj: '54615037000153', inscricaoEstadual: '14.568.603' }),
    { tipo: 'J', contribuinte: 1, ie: '14568603' }
  );
  assert.deepEqual(
    resolveBlingIePayload({ cpfCnpj: '54615037000153', inscricaoEstadual: 'isento' }),
    { tipo: 'J', contribuinte: 2, ie: 'ISENTO' }
  );
  assert.deepEqual(
    resolveBlingIePayload({ cpfCnpj: '54615037000153', inscricaoEstadual: '' }),
    { tipo: 'J', contribuinte: 9 }
  );
  assert.deepEqual(
    resolveBlingIePayload({ cpfCnpj: '01065648707', inscricaoEstadual: '14568603' }),
    { tipo: 'F', contribuinte: 9 }
  );
});

test('isPaidOrderStatus reconhece apenas pedidos pagos/confirmados para liberar mídias', () => {
  assert.equal(isPaidOrderStatus('confirmado'), true);
  assert.equal(isPaidOrderStatus('pago'), true);
  assert.equal(isPaidOrderStatus('enviado'), true);
  assert.equal(isPaidOrderStatus('entregue'), true);
  assert.equal(isPaidOrderStatus('pendente'), false);
  assert.equal(isPaidOrderStatus('cancelado'), false);
  assert.equal(isPaidOrderStatus(''), false);
});
