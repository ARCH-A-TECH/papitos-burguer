// Pix direto na chave do dono (sem Mercado Pago)
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'papitos-test-'));
process.env.ADMIN_PASSWORD = 'senha-de-teste';
delete process.env.MP_ACCESS_TOKEN;
const { db, saveSettings, getSettings } = require('../src/db');
const orders = require('../src/orders');
const pix = require('../src/pix');

const xPapitos = db.prepare("SELECT id FROM products WHERE name = 'X-Papitos'").get().id;
const base = {
  type: 'pickup', paymentMethod: 'pix',
  customer: { name: 'Cliente Teste', phone: '63999991234' },
  items: [{ productId: xPapitos, qty: 1 }],
};

test('sem chave cadastrada, o Pix não aparece e não é aceito', () => {
  saveSettings({ pixKey: '', pixKeyType: '' });
  assert.ok(!orders.availableMethods(getSettings()).includes('pix'));
  assert.ok(!orders.availableMethods(getSettings()).includes('card'));
  assert.throws(() => orders.buildOrder(base), /não está disponível/);
});

test('com chave, o pedido Pix entra como recebido e pagamento pendente, sem e-mail', async () => {
  saveSettings({ pixKeyType: 'telefone', pixKey: '+5563999990000', pixName: "Papito's Burguer", pixCity: 'Palmas' });
  assert.ok(orders.availableMethods(getSettings()).includes('pix'));
  const o = orders.buildOrder(base);
  assert.equal(o.status, 'recebido');
  assert.equal(o.payment_status, 'pendente');

  const p = await pix.forOrder(o, getSettings());
  assert.match(p.payload, /^000201/);
  assert.ok(p.payload.includes('0014br.gov.bcb.pix0114+5563999990000'));
  assert.ok(p.payload.includes(`5405${(o.total_cents / 100).toFixed(2)}`));
  assert.ok(p.payload.includes(`PEDIDO${o.id}`));
  assert.equal(p.payload.slice(-4), pix.crc16(p.payload.slice(0, -4)));
  assert.match(p.qrSvg, /^<svg/);
});

test('applyPayment do gateway não mexe no Pix manual', () => {
  const o = orders.buildOrder(base);
  const r = orders.applyPayment(o.id, { status: 'aprovado', amountCents: o.total_cents });
  assert.equal(r.payment_status, 'pendente');
});
