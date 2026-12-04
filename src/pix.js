// Pix "copia e cola" (BR Code) com a chave do dono e o valor exato do pedido.
// Segue o padrão EMV do Banco Central (Manual de Padrões para Iniciação do Pix).
// Não passa por nenhum intermediário: o dinheiro cai direto na conta da chave.
const QRCode = require('qrcode');

const KEY_TYPES = {
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Celular',
  email: 'E-mail',
  aleatoria: 'Chave aleatória',
};

/** Normaliza a chave conforme o tipo. Retorna { key } ou { error }. */
function normalizeKey(type, raw) {
  const v = String(raw || '').trim();
  const d = v.replace(/\D/g, '');
  switch (type) {
    case 'cpf':
      return d.length === 11 ? { key: d } : { error: 'CPF precisa ter 11 números.' };
    case 'cnpj':
      return d.length === 14 ? { key: d } : { error: 'CNPJ precisa ter 14 números.' };
    case 'telefone':
      if (d.length === 10 || d.length === 11) return { key: `+55${d}` };
      if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return { key: `+${d}` };
      return { error: 'Digite o celular com DDD, como (63) 99999-9999.' };
    case 'email':
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 77 ? { key: v.toLowerCase() } : { error: 'E-mail da chave Pix inválido.' };
    case 'aleatoria':
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? { key: v.toLowerCase() } : { error: 'A chave aleatória tem 32 letras e números separados por traços.' };
    default:
      return { error: 'Escolha o tipo da chave Pix.' };
  }
}

// Texto só com letras sem acento, números e espaço (exigência do padrão)
const ascii = (s, max) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();

const field = (id, value) => {
  const v = String(value);
  if (v.length > 99) throw new Error(`Campo Pix ${id} muito longo`);
  return id + String(v.length).padStart(2, '0') + v;
};

// CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF)
function crc16(str) {
  let crc = 0xffff;
  for (const byte of Buffer.from(str, 'utf8')) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Monta o código Pix copia e cola. */
function buildPayload({ key, name, city, amountCents, txid }) {
  const account = field('00', 'br.gov.bcb.pix') + field('01', key);
  let payload = field('00', '01')
    + field('26', account)
    + field('52', '0000')
    + field('53', '986')
    + (amountCents ? field('54', (amountCents / 100).toFixed(2)) : '')
    + field('58', 'BR')
    + field('59', ascii(name, 25) || 'RECEBEDOR')
    + field('60', ascii(city, 15) || 'BRASIL')
    + field('62', field('05', (String(txid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25)) || '***'))
    + '6304';
  payload += crc16(payload);
  return payload;
}

/** Dados do Pix de um pedido (código, QR Code em SVG e chave para exibir). */
async function forOrder(order, settings) {
  if (!settings.pixKey) return null;
  const payload = buildPayload({
    key: settings.pixKey,
    name: settings.pixName || settings.storeName,
    city: settings.pixCity,
    amountCents: order.total_cents,
    txid: `PEDIDO${order.id}`,
  });
  const qrSvg = await QRCode.toString(payload, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#2b211b', light: '#ffffff' } });
  return {
    payload,
    qrSvg,
    key: settings.pixKey,
    keyType: settings.pixKeyType,
    keyTypeLabel: KEY_TYPES[settings.pixKeyType] || 'Chave',
    name: settings.pixName || settings.storeName,
  };
}

module.exports = { normalizeKey, buildPayload, forOrder, crc16, KEY_TYPES };
