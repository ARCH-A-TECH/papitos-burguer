/* Acompanhamento do pedido: Pix na chave da loja, mensagem pronta no WhatsApp e (opcional) Mercado Pago */
(() => {
  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  const token = params.get('t');
  const root = document.getElementById('root');
  const q = `?t=${encodeURIComponent(token || '')}`;
  const SENT_KEY = `papitos_wa_sent_${id}`;

  let order = null;
  let payment = null;
  let manualPix = null;
  let store = { name: "Papito's Burguer", whatsapp: '' };
  let pollTimer = null;
  let brickMounted = false;
  let paying = false;

  const notFound = () => { root.innerHTML = '<p class="empty">Pedido não encontrado. <a href="/">Voltar ao cardápio</a></p>'; };
  if (!id || !token) return notFound();

  const storage = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* modo privado */ } },
  };

  async function refresh() {
    try {
      const r = await api(`/api/orders/${id}${q}`);
      const changed = !order || r.order.status !== order.status || r.order.paymentStatus !== order.paymentStatus
        || r.order.pix?.qr !== order.pix?.qr || (r.manualPix?.payload || '') !== (manualPix?.payload || '');
      order = r.order;
      payment = r.payment;
      manualPix = r.manualPix;
      store = r.store || store;
      if (changed) render();
    } catch (e) {
      if (e.status === 404) { notFound(); return; }
    }
    schedule();
  }

  function schedule() {
    clearTimeout(pollTimer);
    if (!order || ['concluido', 'cancelado'].includes(order.status)) return;
    pollTimer = setTimeout(refresh, order.paymentStatus === 'pendente' ? 5000 : 15000);
  }

  const isOnline = () => ['mp_pix', 'card'].includes(order.paymentMethod);
  const needsOnlinePayment = () => isOnline() && order.paymentStatus !== 'aprovado' && order.status !== 'cancelado';
  const needsManualPix = () => order.paymentMethod === 'pix' && order.paymentStatus !== 'aprovado' && order.status !== 'cancelado';

  const CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const WA_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.5-.3z"/></svg>';

  function render() {
    const o = order;
    const steps = o.type === 'delivery'
      ? ['recebido', 'em_preparo', 'saiu_entrega', 'concluido']
      : ['recebido', 'em_preparo', 'pronto_retirada', 'concluido'];
    const idx = steps.indexOf(o.status);
    const stepsHtml = o.status === 'cancelado' ? '' : `<ol class="steps">${steps.map((s, i) => `
      <li class="${idx > i || o.status === 'concluido' ? 'done' : idx === i ? 'current' : ''}">${STATUS_LABELS[s]}</li>`).join('')}</ol>`;
    const lead = o.status === 'aguardando_pagamento'
      ? '<p class="muted" style="margin:0">A cozinha começa assim que o pagamento for confirmado.</p>'
      : o.status === 'cancelado' ? '<p class="muted" style="margin:0">Se tiver dúvida, fale com a gente pelo WhatsApp.</p>'
        : `<p class="muted" style="margin:0">Tempo estimado: <b style="color:var(--ink)">${esc(o.estimate)}</b></p>`;

    root.innerHTML = `
      <div class="order-grid">
        <div>
          <section class="panel" aria-live="polite">
            <div class="order-no">Pedido nº ${o.id}</div>
            <h1 class="big-status ${o.status === 'cancelado' ? 'cancelled' : ''}">${STATUS_LABELS[o.status]}</h1>
            ${lead}
            ${stepsHtml}
          </section>
          ${needsManualPix() ? pixPanel() : ''}
          ${needsOnlinePayment() ? '<section class="panel" id="payPanel"></section>' : ''}
          ${o.paymentStatus === 'aprovado' ? `<section class="panel paid"><div class="ok-icon">${CHECK_SVG}</div><div><b>Pagamento confirmado</b><div class="muted">${esc(PAY_LABELS[o.paymentMethod] || '')}, ${money(o.totalCents)}</div></div></section>` : ''}
          ${o.status !== 'cancelado' || store.whatsapp ? whatsPanel() : ''}
        </div>
        <section class="panel">
          <h2>Resumo</h2>
          ${o.items.map((i) => `
            <div class="bag-line">
              <div>
                <div class="name">${i.qty}× ${esc(i.name)}</div>
                ${i.addons.length ? `<div class="extra">Com ${esc(i.addons.map((a) => a.name).join(', '))}</div>` : ''}
                ${i.notes ? `<div class="extra">Obs.: ${esc(i.notes)}</div>` : ''}
              </div>
              <div class="line-price">${money(i.total_cents)}</div>
            </div>`).join('')}
          <div class="totals">
            <div><span>Subtotal</span><span>${money(o.subtotalCents)}</span></div>
            <div><span>Taxa de entrega</span><span>${o.type === 'delivery' ? money(o.deliveryFeeCents) : 'Sem taxa'}</span></div>
            <div class="total"><span>Total</span><span>${money(o.totalCents)}</span></div>
          </div>
          <div class="order-meta">
            <div><b>Pagamento:</b> ${esc(paymentText())}</div>
            <div>${o.address ? `<b>Entrega em:</b> ${esc(addrText(o.address))}` : '<b>Retirada no balcão</b>'}</div>
            ${o.notes ? `<div><b>Observações:</b> ${esc(o.notes)}</div>` : ''}
          </div>
        </section>
      </div>`;

    bindCopy();
    bindWhats();
    brickMounted = false;
    if (needsOnlinePayment()) renderPayment();
  }

  const addrText = (a) => `${a.street}, ${a.number}${a.complement ? ` - ${a.complement}` : ''} - ${a.neighborhood}, ${a.city}/${a.state}${a.reference ? ` (Ref.: ${a.reference})` : ''}`;
  const cepText = (c) => String(c || '').replace(/^(\d{5})(\d{3})$/, '$1-$2');

  function paymentText() {
    const o = order;
    if (o.paymentMethod === 'cash') {
      return o.changeForCents ? `Dinheiro, troco para ${money(o.changeForCents)}` : 'Dinheiro, sem troco';
    }
    if (o.paymentMethod === 'pix') return o.paymentStatus === 'aprovado' ? 'Pix (pago)' : 'Pix';
    return PAY_LABELS[o.paymentMethod] || o.paymentMethod;
  }

  // ---------- Pix direto na chave da loja ----------
  function pixPanel() {
    if (!manualPix) {
      return `<section class="panel">
        <h2>Pagamento com Pix</h2>
        <p class="muted" style="margin:0">A chave Pix da loja vai por WhatsApp. Envie o pedido abaixo que a gente responde com ela.</p>
      </section>`;
    }
    const key = manualPix.keyType === 'telefone' ? formatPhone(manualPix.key) : manualPix.key;
    return `<section class="panel pix-panel">
      <h2>Pague com Pix</h2>
      <div class="pix-amount"><span>Valor</span><b>${money(order.totalCents)}</b></div>
      <div class="pix-qr" role="img" aria-label="QR Code Pix de ${money(order.totalCents)}">${manualPix.qrSvg}</div>
      <p class="pix-help">Abra o app do seu banco, escolha <b>Pix</b> e leia o QR Code. No celular, copie o código e use o <b>Pix Copia e Cola</b>. O valor já vem preenchido.</p>
      <div class="pix-code">
        <input type="text" readonly value="${esc(manualPix.payload)}" id="pixCode" aria-label="Código Pix copia e cola">
        <button class="btn" type="button" data-copy="pixCode">Copiar código</button>
      </div>
      <div class="pix-key">
        <div>
          <span class="muted">Chave ${esc(manualPix.keyTypeLabel)}</span>
          <b>${esc(key)}</b>
          <span class="muted">${esc(manualPix.name)}</span>
        </div>
        <button class="btn ghost small" type="button" data-copy-text="${esc(manualPix.key)}" data-copy-msg="Chave Pix copiada!">Copiar chave</button>
      </div>
    </section>`;
  }

  // ---------- WhatsApp ----------
  function whatsPanel() {
    const first = !storage.get(SENT_KEY) && order.status !== 'cancelado' && order.status !== 'concluido';
    const pendingPix = needsManualPix();
    const title = first ? 'Último passo: mande no WhatsApp' : 'Fale com a gente no WhatsApp';
    const text = pendingPix
      ? 'O pedido vai pronto na mensagem, com itens, endereço e pagamento. Pagou pelo QR Code? Envie e mande o comprovante na conversa. Prefere pagar por lá? Use o segundo botão.'
      : first
        ? 'Toque no botão: o WhatsApp abre com o pedido inteiro escrito. É só enviar para a gente confirmar.'
        : 'Mande o pedido de novo ou tire dúvidas por lá.';
    const buttons = pendingPix
      ? `<a class="btn whats block" data-wa="paid" target="_blank" rel="noopener">${WA_SVG}Já paguei: enviar pedido</a>
         <a class="btn ghost block" data-wa="later" target="_blank" rel="noopener">Vou pagar pelo WhatsApp</a>`
      : `<a class="btn whats block" data-wa="send" target="_blank" rel="noopener">${WA_SVG}Enviar pedido no WhatsApp</a>`;
    return `<section class="panel ${first ? 'wa-first' : ''}">
      <h2>${title}</h2>
      <p class="muted" style="margin-top:0">${text}</p>
      <div class="wa-actions">${buttons}</div>
    </section>`;
  }

  function whatsappMessage(variant) {
    const o = order;
    const L = [];
    L.push(`*Pedido nº ${o.id} — ${store.name}*`, '');
    L.push('*Itens*');
    for (const i of o.items) {
      L.push(`${i.qty}x ${i.name} — ${money(i.total_cents)}`);
      if (i.addons.length) L.push(`   + ${i.addons.map((a) => a.name).join(', ')}`);
      if (i.notes) L.push(`   Obs.: ${i.notes}`);
    }
    L.push('');
    L.push(`Subtotal: ${money(o.subtotalCents)}`);
    if (o.type === 'delivery') L.push(`Taxa de entrega: ${money(o.deliveryFeeCents)}`);
    L.push(`*Total: ${money(o.totalCents)}*`, '');
    if (o.address) {
      const a = o.address;
      L.push('*Entrega*');
      L.push(`${a.street}, ${a.number}${a.complement ? ` - ${a.complement}` : ''}`);
      L.push(`${a.neighborhood} - ${a.city}/${a.state}`);
      L.push(`CEP ${cepText(a.cep)}`);
      if (a.reference) L.push(`Referência: ${a.reference}`);
    } else {
      L.push('*Retirada no balcão*');
    }
    L.push('');
    let pay;
    if (o.paymentMethod === 'pix') {
      if (o.paymentStatus === 'aprovado') pay = 'Pix (já confirmado)';
      else if (variant === 'paid') pay = 'Pix: *já paguei pelo QR Code do site*. Vou mandar o comprovante aqui.';
      else if (variant === 'later') pay = 'Pix: vou pagar por aqui. Pode me mandar a chave?';
      else pay = 'Pix';
    } else if (o.paymentMethod === 'cash') {
      pay = o.changeForCents ? `Dinheiro, troco para ${money(o.changeForCents)}` : 'Dinheiro, não preciso de troco';
    } else if (o.paymentMethod === 'card_on_delivery') {
      pay = `Cartão na maquininha, ${o.type === 'delivery' ? 'na entrega' : 'na retirada'}`;
    } else {
      pay = `${PAY_LABELS[o.paymentMethod]} (${PAYMENT_STATUS_LABELS[o.paymentStatus] || o.paymentStatus})`;
    }
    L.push(`*Pagamento:* ${pay}`);
    L.push(`*Cliente:* ${o.customer.name}`);
    L.push(`*WhatsApp:* ${formatPhone(o.customer.phone)}`);
    if (o.notes) L.push(`*Observações:* ${o.notes}`);
    L.push('', `Acompanhar o pedido: ${location.origin}/pedido?id=${o.id}&t=${encodeURIComponent(token)}`);
    return L.join('\n');
  }

  function whatsappLink(variant) {
    const phone = String(store.whatsapp || '').replace(/\D/g, '');
    return `https://wa.me/${phone}?text=${encodeURIComponent(whatsappMessage(variant))}`;
  }

  function bindWhats() {
    root.querySelectorAll('[data-wa]').forEach((a) => {
      a.href = whatsappLink(a.dataset.wa);
      a.addEventListener('click', () => {
        storage.set(SENT_KEY, '1');
        // Atualiza o título depois que o WhatsApp abriu em outra aba
        setTimeout(() => { const s = a.closest('.wa-first'); if (s) { s.classList.remove('wa-first'); s.querySelector('h2').textContent = 'Fale com a gente no WhatsApp'; } }, 400);
      });
    });
  }

  // ---------- Copiar ----------
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* sem permissão: usa o fallback */ }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }

  function bindCopy() {
    root.querySelectorAll('[data-copy], [data-copy-text]').forEach((b) => {
      b.addEventListener('click', async () => {
        const text = b.dataset.copyText ?? document.getElementById(b.dataset.copy)?.value ?? '';
        const ok = await copyText(text);
        if (!ok && b.dataset.copy) document.getElementById(b.dataset.copy).select();
        toast(ok ? (b.dataset.copyMsg || 'Código Pix copiado!') : 'Selecione o texto e copie manualmente.');
        if (ok) {
          const old = b.textContent;
          b.textContent = 'Copiado';
          setTimeout(() => { b.textContent = old; }, 1600);
        }
      });
    });
  }

  // ---------- Mercado Pago (opcional) ----------
  function renderPayment() {
    const panel = document.getElementById('payPanel');
    const rejected = order.paymentStatus === 'recusado'
      ? `<div class="alert">Pagamento não aprovado${order.paymentDetail ? ` (${esc(order.paymentDetail)})` : ''}. Tente novamente ou use outra forma de pagamento.</div>` : '';

    if (order.paymentMethod === 'mp_pix') {
      if (!order.pix) {
        panel.innerHTML = '<h2>Pague com Pix</h2><p class="muted">Gerando seu QR Code…</p>';
        createPix();
        return;
      }
      panel.innerHTML = `
        <h2>Pague com Pix</h2>${rejected}
        <div class="pix-box">
          <p class="muted" style="margin:0">No app do seu banco, escolha pagar com Pix e leia o QR Code. Ou copie o código e use o Pix Copia e Cola.</p>
          <img src="data:image/png;base64,${esc(order.pix.qrBase64 || '')}" alt="QR Code Pix">
          <div class="pix-code">
            <input type="text" readonly value="${esc(order.pix.qr)}" id="mpPixCode" aria-label="Código Pix copia e cola">
            <button class="btn" type="button" data-copy="mpPixCode">Copiar</button>
          </div>
          <div class="countdown" id="countdown"></div>
          <p class="muted" style="font-size:var(--text-secondary)">Quando o pagamento cair, esta página atualiza sozinha.</p>
        </div>`;
      bindCopy();
      startCountdown();
    } else if (order.paymentStatus === 'pendente' && order.paymentDetail) {
      // Cartão em análise antifraude: não mostra o formulário de novo para evitar cobrança dupla
      panel.innerHTML = `<h2>Pagamento em análise</h2>
        <p style="color:var(--ink-2);margin:0">O Mercado Pago está analisando seu pagamento. Isso costuma levar poucos minutos e esta página atualiza sozinha.</p>`;
    } else {
      panel.innerHTML = `
        <h2>Pague com cartão</h2>${rejected}
        <p style="color:var(--ink-2);margin-top:0">Total: <b style="color:var(--ink)">${money(order.totalCents)}</b>. O pagamento é feito pelo Mercado Pago. Os dados do cartão não passam pelo nosso servidor.</p>
        <div id="cardPaymentBrick_container"></div>`;
      mountCardBrick();
    }
  }

  async function createPix() {
    if (paying) return;
    paying = true;
    try {
      const r = await api(`/api/orders/${id}/pix${q}`, { method: 'POST', body: {} });
      order = r.order;
      render();
    } catch (e) {
      const panel = document.getElementById('payPanel');
      if (panel) panel.innerHTML = `<h2>Pague com Pix</h2><div class="alert">${esc(e.message)}</div><button class="btn block" id="retryPix">Tentar novamente</button>`;
      const b = document.getElementById('retryPix');
      if (b) b.onclick = () => { order.pix = null; renderPayment(); };
    } finally { paying = false; }
  }

  let cdTimer = null;
  function startCountdown() {
    clearInterval(cdTimer);
    const el = document.getElementById('countdown');
    const exp = new Date(order.pix.expiresAt).getTime();
    const tick = () => {
      if (!document.body.contains(el)) return clearInterval(cdTimer);
      const left = Math.max(0, exp - Date.now());
      if (!left) {
        clearInterval(cdTimer);
        el.innerHTML = 'Código expirado. <button class="link-btn" style="color:var(--ink)" id="newPix">Gerar novo código</button>';
        document.getElementById('newPix').onclick = () => { order.pix = null; renderPayment(); };
        return;
      }
      const m = Math.floor(left / 60000);
      const s = Math.floor((left % 60000) / 1000);
      el.textContent = `O código expira em ${m}:${String(s).padStart(2, '0')}`;
    };
    tick();
    cdTimer = setInterval(tick, 1000);
  }

  // Card Payment Brick: os dados do cartão vão direto para o Mercado Pago (tokenização)
  function loadMpSdk() {
    if (window.MercadoPago) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://sdk.mercadopago.com/js/v2';
      s.onload = resolve;
      s.onerror = () => reject(new Error('Não foi possível carregar o pagamento. Verifique sua conexão.'));
      document.head.appendChild(s);
    });
  }

  async function mountCardBrick() {
    if (brickMounted) return;
    brickMounted = true;
    try {
      await loadMpSdk();
      const mp = new window.MercadoPago(payment.publicKey, { locale: 'pt-BR' });
      await mp.bricks().create('cardPayment', 'cardPaymentBrick_container', {
        initialization: { amount: order.totalCents / 100, payer: { email: order.customer.email || '' } },
        customization: {
          visual: { style: { theme: 'default', customVariables: { baseColor: '#2b211b' } } },
          paymentMethods: { maxInstallments: 3 },
        },
        callbacks: {
          onReady: () => {},
          onError: (err) => console.error(err),
          onSubmit: async (formData) => {
            const r = await api(`/api/orders/${id}/card${q}`, { method: 'POST', body: formData });
            order = r.order;
            render();
            schedule();
          },
        },
      });
    } catch (e) {
      const c = document.getElementById('cardPaymentBrick_container');
      if (c) c.innerHTML = `<div class="alert">${esc(e.message || 'Erro ao carregar o pagamento.')}</div>`;
    }
  }

  refresh();
})();
