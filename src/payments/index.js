// Mercado Pago é opcional. Sem MP_ACCESS_TOKEN, o site usa o Pix direto na chave do dono
// (src/pix.js) e o pagamento na entrega. Para trocar de gateway (Asaas, PagBank, Efí...),
// crie um arquivo com a mesma interface de mercadopago.js (createPix, createCard, getPayment, verifyWebhook).
const config = require('../config');

const disabled = { name: 'none', live: false, publicKey: () => '' };
const provider = config.MP_ACCESS_TOKEN ? require('./mercadopago') : disabled;

console.log(provider.live
  ? '[pagamentos] Mercado Pago ligado: Pix e cartão online com confirmação automática.'
  : '[pagamentos] Mercado Pago desligado: Pix direto na chave do dono + pagamento na entrega.');

module.exports = provider;
