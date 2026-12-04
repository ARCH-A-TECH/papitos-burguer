// BR Code do Pix: confere com o exemplo do manual do Banco Central
const test = require('node:test');
const assert = require('node:assert');
const pix = require('../src/pix');

test('CRC16-CCITT bate com o vetor padrão', () => {
  assert.equal(pix.crc16('123456789'), '29B1');
});

test('gera exatamente o exemplo do manual do Banco Central', () => {
  const payload = pix.buildPayload({
    key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA',
  });
  assert.equal(payload, '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D');
});

test('remove acentos e limita nome e cidade', () => {
  const payload = pix.buildPayload({ key: 'a@b.co', name: "Papito's Burguer Lanchonete Artesanal", city: 'São José do Rio Preto', amountCents: 3699, txid: 'PEDIDO12' });
  assert.ok(payload.includes('540536.99'));
  assert.ok(payload.includes('5925Papito s Burguer Lanchon'));
  assert.ok(payload.includes('6015Sao Jose do Rio'));
  assert.ok(payload.includes('0508PEDIDO12'));
});

test('normaliza as chaves por tipo', () => {
  assert.deepEqual(pix.normalizeKey('telefone', '(63) 99243-8018'), { key: '+5563992438018' });
  assert.deepEqual(pix.normalizeKey('telefone', '+55 63 99243-8018'), { key: '+5563992438018' });
  assert.deepEqual(pix.normalizeKey('cpf', '123.456.789-09'), { key: '12345678909' });
  assert.deepEqual(pix.normalizeKey('email', 'Dono@Papitos.com'), { key: 'dono@papitos.com' });
  assert.ok(pix.normalizeKey('cpf', '123').error);
  assert.ok(pix.normalizeKey('', 'x').error);
});
