# Papito's Burguer — Cardápio online

Cardápio digital com carrinho, entrega com busca por CEP, Pix direto na chave da loja (QR Code com o valor do pedido), pedido pronto para enviar no WhatsApp e painel para o dono gerenciar produtos, preços e pedidos. O Mercado Pago é opcional.

## O que tem

**Para o cliente** (`/`)
- Cardápio por categorias (Lanches Especiais, Burguer Bovino, Calabresa) com fotos.
- Adicionais por lanche (bacon, cheddar, ovo…) e campo de observação ("sem tomate").
- Carrinho salvo no navegador.
- Entrega ou retirada. Na entrega, o endereço é preenchido pelo CEP (ViaCEP, com a BrasilAPI de reserva). Se as duas estiverem fora do ar, o cliente digita o endereço à mão.
- Pagamento:
  - **Pix**: logo depois de fechar o pedido aparecem o QR Code (com o valor exato), o "copia e cola" e a chave Pix da loja. O dinheiro cai direto na conta do dono, sem taxa. O cliente escolhe pagar ali mesmo ou pelo WhatsApp.
  - Dinheiro (com troco) ou maquininha na entrega/retirada.
  - Opcional, com Mercado Pago: Pix com confirmação automática e cartão de crédito pelo site.
- **Mensagem pronta no WhatsApp**: um toque abre o WhatsApp da loja com o pedido inteiro escrito (itens, adicionais, total, endereço com CEP, forma de pagamento, troco e link de acompanhamento). O cliente só aperta enviar.
- Página de acompanhamento do pedido, que se atualiza sozinha.

**Para o dono** (`/admin`)
- Login com usuário e senha.
- **Pedidos** em tempo real (atualiza a cada 10 s, com som de alerta), troca de status, botão **Confirmar Pix recebido** e total faturado no dia.
- **Produtos**: criar, editar, excluir, trocar foto, mudar o preço direto na lista e pausar um item quando acaba o ingrediente.
- **Adicionais** e **Categorias**.
- **Configurações**: abrir/fechar a loja, taxa de entrega, pedido mínimo, cidades atendidas, tempos de entrega, formas de pagamento, **chave Pix** (tipo, chave, nome e cidade), WhatsApp/Instagram e troca de senha.

## Rodar no computador

Requer Node.js 22.13 ou mais recente.

```bash
npm install
cp .env.example .env     # edite ADMIN_PASSWORD
npm start
```

- Site: http://localhost:3000
- Painel: http://localhost:3000/admin (usuário `admin` e a senha do `.env`)

## Configurar o Pix

No painel, em **Configurações > Sua chave Pix**, escolha o tipo (celular, CPF, CNPJ, e-mail ou aleatória), digite a chave, o nome de quem recebe e a cidade da conta. Sem chave cadastrada, o Pix não aparece para o cliente.

O QR Code segue o padrão do Banco Central (BR Code) e já leva o valor e o número do pedido. Como o banco não avisa o site, o dono confere o extrato ou o comprovante no WhatsApp e toca em **Confirmar Pix recebido** no pedido.

> Sobre o WhatsApp: o site abre a conversa com a mensagem pronta e o cliente toca em enviar. Mandar sozinho, sem o toque do cliente, exige a API oficial do WhatsApp Business (paga).

## Ligar o Mercado Pago (opcional)

Sem as chaves, o site funciona normalmente com Pix na chave da loja, dinheiro e maquininha. Com elas, o Pix passa a ser confirmado sozinho e o cartão de crédito pelo site aparece.

1. Crie uma aplicação em https://www.mercadopago.com.br/developers/panel/app e escolha *Checkout Transparente / Pagamentos online*.
2. Copie o **Access Token** e a **Public Key** para `MP_ACCESS_TOKEN` e `MP_PUBLIC_KEY`. Comece pelas credenciais de **teste**.
3. Em *Webhooks*, cadastre a URL `https://SEU-DOMINIO/api/webhooks/mercadopago` com o evento **Pagamentos**. Copie a *assinatura secreta* para `MP_WEBHOOK_SECRET`.
4. No Render, o endereço público já é detectado. Em outra hospedagem, preencha `BASE_URL` com o endereço do site (HTTPS).
5. Antes de publicar, teste com os [cartões de teste](https://www.mercadopago.com.br/developers/pt/docs/checkout-api/integration-test/test-cards). Depois troque pelas credenciais de produção.

> Pix: a conta Mercado Pago precisa ter uma **chave Pix cadastrada** para gerar QR Codes.

O site também consulta o status do pagamento enquanto o cliente está na página do pedido. Se um webhook atrasar, o pedido é confirmado do mesmo jeito.

## Publicar no Render

O repositório já tem um `render.yaml` com tudo configurado: servidor Node, verificação de saúde em `/healthz` e disco persistente de 1 GB montado em `/var/data` para o banco e as fotos.

1. Crie uma conta em https://render.com e conecte o GitHub.
2. Clique em **New > Blueprint** e escolha o repositório `papitos-burguer` (e a branch com o código).
3. Na tela de criação, o Render pede os valores marcados como secretos:
   - `ADMIN_PASSWORD`: a senha do painel `/admin` (mínimo 8 caracteres).
   - `MP_ACCESS_TOKEN`, `MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`: podem ficar **em branco** por enquanto. Sem eles o site funciona em modo de teste.
4. Confirme. O primeiro deploy leva alguns minutos. O site fica em `https://papitos-burguer.onrender.com` (ou o nome que o Render der).
5. Entre em `/admin` com o usuário `admin` e a senha do passo 3, e revise taxa de entrega, horário e cidades atendidas.

Observações:
- **O disco exige plano pago** (Starter). No plano gratuito os arquivos somem a cada deploy, ou seja, pedidos, produtos e fotos seriam perdidos.
- Com disco, o serviço roda em uma única instância, e cada deploy deixa o site fora do ar por alguns segundos.
- O endereço público é detectado sozinho (`RENDER_EXTERNAL_URL`). Ao usar domínio próprio, defina `BASE_URL` (ex.: `https://papitosburguer.com.br`) nas variáveis do serviço.
- Backup: confira na aba **Disks** do serviço se há cópias (snapshots) automáticas e, de tempos em tempos, baixe uma cópia da pasta `/var/data`.

### Outras hospedagens
Qualquer servidor com Node 22.13+ e disco persistente serve. Há um `Dockerfile` pronto: `docker run -d -p 3000:3000 -v papitos-data:/app/data --env-file .env papitos`.

## Estrutura

```
server.js                 servidor Express
src/db.js                 banco SQLite, configurações e cardápio inicial
src/orders.js             montagem do pedido (preços sempre recalculados no servidor)
src/routes/public.js      API do cardápio, pedidos, pagamento e webhook
src/routes/admin.js       API do painel
src/payments/             Mercado Pago (opcional; fácil trocar de gateway)
src/pix.js                Pix BR Code (QR Code com a chave da loja)
public/                   site do cliente (index.html, pedido.html) e painel (admin/)
test/                     testes (npm test)
```

### Trocar de gateway de pagamento
Crie `src/payments/<gateway>.js` com as funções `createPix`, `createCard`, `getPayment` e `verifyWebhook` (veja `mercadopago.js`) e selecione o arquivo em `src/payments/index.js`.

## Segurança
- O preço de cada item é recalculado no servidor. O valor enviado pelo navegador é ignorado.
- Um pagamento só é aceito se o valor pago for igual ou maior que o total do pedido.
- O webhook é validado pela assinatura e sempre confirmado consultando a API do Mercado Pago.
- A senha do painel é guardada com hash scrypt. A sessão usa cookie `HttpOnly`/`SameSite` e o login tem limite de tentativas.
