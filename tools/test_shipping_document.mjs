import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMelhorEnvioRecipientDocument,
  classifyDocument,
  extractMelhorEnvioError,
  formatDocument,
  isValidCnpj,
  isValidCpf
} from '../apps/api/src/utils/documentUtils.js';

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
