/**
 * Suíte da Etapa 5 do Drop da Avante:
 * 1) Gateway Mercado Pago Drop (PIX Transparente + Cartão Checkout Pro + fallback pending_config)
 * 2) Assinatura HMAC de Frete (token prevalece sobre body forjado, 409 adulterado/CEP/itens, 422 produção sem token)
 * 3) Pós-venda no Webhook Aprovado (Bling ERP + e-mails Resend LGPD/D8/D10, não-bloqueante em falha, idempotente)
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
const express = apiRequire('express');
const PocketBase = apiRequire('pocketbase').default || apiRequire('pocketbase');

const dropRouterUrl = pathToFileURL(path.join(root, 'apps/api/src/routes/drop/index.js')).href;
const adminDropRouterUrl = pathToFileURL(path.join(root, 'apps/api/src/routes/admin-drop.js')).href;
const mpGatewayUrl = pathToFileURL(path.join(root, 'apps/api/src/services/drop/gateways/dropMercadoPagoGateway.js')).href;
const priceTokenUrl = pathToFileURL(path.join(root, 'apps/api/src/services/drop/priceTokenService.js')).href;
const webhookSvcUrl = pathToFileURL(path.join(root, 'apps/api/src/services/drop/dropWebhookService.js')).href;
const notifSvcUrl = pathToFileURL(path.join(root, 'apps/api/src/services/drop/dropNotificationService.js')).href;

const VALID_THEME = {
  primary: '#8b1538',
  accent: '#d4af37',
  background: '#fffaf5',
  text: '#1a1a1a',
  layout: 'grid-3',
  font: 'serif-classic',
  radius: 'md',
};

const BASE_CUSTOMER = { nome: 'Juliana Silva', email: 'juliana@cliente.local', cpf: '12345678901' };
const BASE_ADDRESS = { endereco: 'Rua das Flores 123 - Centro', cidade: 'Nova Friburgo', estado: 'RJ', cep: '28600000' };

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitForPb(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`PocketBase não respondeu em ${url}`);
}

describe('Etapa 5 — Gateway MP Drop, Assinatura de Frete e Pós-Venda (Bling + Notificações)', () => {
  let pbProc;
  let pbDir;
  let pbUrl;
  let pbAdmin;
  let apiServer;
  let apiBase;
  let originalPbUrl;
  let originalDropEnabled;
  let originalNodeEnv;

  let adminToken;
  let anaToken;
  let anaShowcaseId;
  let prodId;
  let varId;

  let createDropMercadoPagoGateway;
  let signShippingToken;
  let computeShippingItemsHash;
  let handleDropPaymentEvent;
  let sendDropOrderApprovedCustomerEmail;
  let sendDropOrderApprovedResellerEmail;

  let activeGatewayMode = 'pix_card_mock';

  before(async () => {
    originalPbUrl = process.env.POCKETBASE_URL;
    originalDropEnabled = process.env.DROP_ENABLED;
    originalNodeEnv = process.env.NODE_ENV;

    const pbBin = path.join(root, 'apps/pocketbase', process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase');
    pbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avante-drop-s5-'));
    const pbPort = await getFreePort();
    pbUrl = `http://127.0.0.1:${pbPort}`;

    pbProc = spawn(pbBin, [
      'serve',
      `--http=127.0.0.1:${pbPort}`,
      `--dir=${pbDir}`,
      `--migrationsDir=${path.join(root, 'apps/pocketbase/pb_migrations')}`,
      `--hooksDir=${path.join(root, 'apps/pocketbase/pb_hooks')}`,
    ], {
      env: { ...process.env, PB_SUPERUSER_EMAIL: 'superuser@avante.local', PB_SUPERUSER_PASSWORD: 'SuperPassword123!' },
      stdio: 'pipe',
    });

    await waitForPb(pbUrl);
    process.env.POCKETBASE_URL = pbUrl;
    process.env.DROP_ENABLED = 'true';

    pbAdmin = new PocketBase(pbUrl);
    pbAdmin.autoCancellation(false);
    await pbAdmin.collection('_superusers').authWithPassword('superuser@avante.local', 'SuperPassword123!');

    await pbAdmin.collection('usuarios').create({
      email: 'admin-s5@avante.local', password: 'AdminPassword123!', passwordConfirm: 'AdminPassword123!', nome: 'Admin S5',
    });
    const tmpAdmin = new PocketBase(pbUrl);
    await tmpAdmin.collection('usuarios').authWithPassword('admin-s5@avante.local', 'AdminPassword123!');
    adminToken = tmpAdmin.authStore.token;

    await pbAdmin.collection('users').create({
      email: 'ana-s5@revenda.local', password: 'UserPassword123!', passwordConfirm: 'UserPassword123!', name: 'Ana S5',
    });
    const tmpAna = new PocketBase(pbUrl);
    await tmpAna.collection('users').authWithPassword('ana-s5@revenda.local', 'UserPassword123!');
    anaToken = tmpAna.authStore.token;

    const cat = await pbAdmin.collection('categorias').create({ nome: 'Conjuntos S5', slug: 'conjuntos-s5', ativo: true });
    const prod = await pbAdmin.collection('products').create({
      name: 'Conjunto Luxo S5', price: 120, price_wholesale: 50, categoria_id: cat.id, status: true,
    });
    prodId = prod.id;
    const v1 = await pbAdmin.collection('variacoes').create({
      produto_id: prod.id, cor: 'Preto', tamanho: 'M', sku: 'S5-M', estoque: 20, status: true, preco: 120, preco_atacado: 50, preco_drop: 50,
    });
    varId = v1.id;

    const { default: dropRouter } = await import(dropRouterUrl);
    const { default: adminDropRouter } = await import(adminDropRouterUrl);
    ({ createDropMercadoPagoGateway } = await import(mpGatewayUrl));
    ({ signShippingToken, computeShippingItemsHash } = await import(priceTokenUrl));
    ({ handleDropPaymentEvent } = await import(webhookSvcUrl));
    ({ sendDropOrderApprovedCustomerEmail, sendDropOrderApprovedResellerEmail } = await import(notifSvcUrl));

    const fakeMpService = {
      async getCredentials() {
        if (activeGatewayMode === 'unconfigured') return { isConfigured: false, isActive: false };
        return { isConfigured: true, isActive: true, accessToken: 'TEST-TOKEN' };
      },
      async createPixPayment(order) {
        return {
          id: '99887766',
          status: 'pending',
          status_detail: 'pending_waiting_transfer',
          qr_code: `000201PIX${order.id}`,
          qr_code_base64: 'iVBORw0KGgoAAAANSUhEUg==',
          ticket_url: 'https://mp.test/pix/99887766',
          date_of_expiration: new Date(Date.now() + 1800_000).toISOString(),
        };
      },
      async createCardPayment(order, cardData) {
        return {
          id: `card-${order.id}`,
          status: 'approved',
          status_detail: 'accredited',
          installments: Number(cardData?.installments || 1),
          payment_method_id: cardData?.payment_method_id || 'visa',
        };
      },
    };

    const app = express();
    app.use(express.json({ limit: '10mb' }));
    app.use((req, res, next) => {
      req.pb = pbAdmin;
      req.mpGateway = createDropMercadoPagoGateway({ origin: 'https://avantelingerie.com.br', mpService: fakeMpService });
      next();
    });
    app.use('/drop', dropRouter);
    app.use('/admin/drop', adminDropRouter);
    app.use((err, req, res, next) => { void next; res.status(err.status || 500).json({ error: err.message }); });

    await new Promise((resolve) => { apiServer = app.listen(0, '127.0.0.1', resolve); });
    apiBase = `http://127.0.0.1:${apiServer.address().port}`;

    // Setup da vitrine publicada
    const rApply = await fetch(`${apiBase}/drop/portal/apply`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ person_type: 'PF', full_name: 'Ana S5', document: '12345678901' }),
    });
    const resellerId = (await rApply.json()).id;
    await fetch(`${apiBase}/admin/drop/resellers/${resellerId}/decision`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision: 'approve', reason: 'Piloto S5' }),
    });
    await fetch(`${apiBase}/drop/portal/terms/accept`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ version: '2027-01-v1', scrolledToEnd: true }),
    });
    const rSc = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ slug: 'ana-s5', display_name: 'Ana S5 Boutique', theme_json: VALID_THEME }),
    });
    anaShowcaseId = (await rSc.json()).showcase.id;
    await fetch(`${apiBase}/drop/portal/pricing`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ scope_type: 'showcase', calculation_type: 'markup', value: 1.0, activateNow: true }),
    });
    await fetch(`${apiBase}/drop/portal/catalog`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ productId: prod.id, status: 'active' }),
    });
    await fetch(`${apiBase}/drop/portal/showcase/submit`, { method: 'POST', headers: { Authorization: `Bearer ${anaToken}` } });
    await fetch(`${apiBase}/admin/drop/showcases/${anaShowcaseId}/moderate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ action: 'publish', reason: 'OK' }),
    });
  });

  after(async () => {
    if (apiServer) await new Promise((resolve) => apiServer.close(resolve));
    if (pbProc && !pbProc.killed) {
      pbProc.kill();
      await new Promise((r) => setTimeout(r, 400));
    }
    if (originalPbUrl === undefined) delete process.env.POCKETBASE_URL;
    else process.env.POCKETBASE_URL = originalPbUrl;
    if (originalDropEnabled === undefined) delete process.env.DROP_ENABLED;
    else process.env.DROP_ENABLED = originalDropEnabled;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (pbDir) fs.rmSync(pbDir, { recursive: true, force: true });
  });

  async function getCookieAndToken() {
    const rAttr = await fetch(`${apiBase}/drop/attribution`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'ana-s5' }),
    });
    const cookie = (rAttr.headers.get('set-cookie') || '').split(';')[0];
    const cat = await (await fetch(`${apiBase}/drop/catalog?slug=ana-s5`)).json();
    const vToken = cat.items[0].variants.find((v) => v.id === varId).price_token;
    return { cookie, vToken };
  }

  test('Gateway MP Drop: PIX retorna QR Code e salva payment_id; Cartão retorna init_point; sem config retorna pending_config', async () => {
    const { cookie, vToken } = await getCookieAndToken();
    const itemsHash = computeShippingItemsHash([{ id: prodId, quantity: 1 }]);
    const shipToken = signShippingToken({
      cep: '28600000', service_id: '33', shipping_cents: 1850, carrier: 'J&T Express', items_hash: itemsHash,
    });

    // 1. PIX
    activeGatewayMode = 'pix_card_mock';
    const rPix = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS,
        shippingCents: 0, // tentativa de zerar frete no body — deve ser ignorada!
        shippingToken: shipToken,
        paymentMethod: 'pix', consentAccepted: true,
      }),
    });
    assert.equal(rPix.status, 201);
    const pixBody = await rPix.json();
    assert.equal(pixBody.totals.shipping_cents, 1850); // token prevaleceu sobre shippingCents=0!
    assert.equal(pixBody.totals.total_cents, 11850);
    assert.equal(pixBody.payment.provider, 'mercadopago');
    assert.equal(pixBody.payment.method, 'pix');
    assert.equal(pixBody.payment.payment_id, '99887766');
    assert.ok(pixBody.payment.qr_code.includes(pixBody.order.id));
    assert.ok(pixBody.payment.qr_code_base64);

    // 2. Cartão (Checkout Transparente PCI-DSS)
    const rCard = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS,
        shippingToken: shipToken,
        paymentMethod: 'card',
        cardData: { token: 'tok_test_123456', installments: 3, payment_method_id: 'visa' },
        consentAccepted: true,
      }),
    });
    assert.equal(rCard.status, 201);
    const cardBody = await rCard.json();
    assert.equal(cardBody.payment.provider, 'mercadopago');
    assert.equal(cardBody.payment.method, 'card');
    assert.equal(cardBody.payment.status, 'approved');
    assert.equal(cardBody.payment.payment_id, `card-${cardBody.order.id}`);

    // 3. Sem credenciais configuradas
    activeGatewayMode = 'unconfigured';
    const rUnconf = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS,
        shippingToken: shipToken,
        paymentMethod: 'pix', consentAccepted: true,
      }),
    });
    assert.equal(rUnconf.status, 201);
    const unconfBody = await rUnconf.json();
    assert.equal(unconfBody.payment.provider, 'pending_config');
    activeGatewayMode = 'pix_card_mock';
  });

  test('Assinatura de frete: bloqueia token adulterado (409), CEP trocado (409), itens alterados (409) e produção sem token (422)', async () => {
    const { cookie, vToken } = await getCookieAndToken();
    const itemsHash1 = computeShippingItemsHash([{ id: prodId, quantity: 1 }]);
    const validToken = signShippingToken({
      cep: '28600000', service_id: '1', shipping_cents: 2200, carrier: 'Correios PAC', items_hash: itemsHash1,
    });

    // 1. Token adulterado → 409
    const rTampered = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS,
        shippingToken: `${validToken.slice(0, -3)}ZZZ`,
        paymentMethod: 'pix', consentAccepted: true,
      }),
    });
    assert.equal(rTampered.status, 409);

    // 2. CEP divergente → 409
    const rWrongCep = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: { ...BASE_ADDRESS, cep: '20040020' },
        shippingToken: validToken,
        paymentMethod: 'pix', consentAccepted: true,
      }),
    });
    assert.equal(rWrongCep.status, 409);

    // 3. Quantidade diferente da cotação → 409
    const rWrongQty = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 2, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS,
        shippingToken: validToken,
        paymentMethod: 'pix', consentAccepted: true,
      }),
    });
    assert.equal(rWrongQty.status, 409);

    // 4. NODE_ENV=production sem shippingToken → 422
    process.env.NODE_ENV = 'production';
    try {
      const rProdNoToken = await fetch(`${apiBase}/drop/checkout`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
          customer: BASE_CUSTOMER, address: BASE_ADDRESS,
          shippingCents: 0,
          paymentMethod: 'pix', consentAccepted: true,
        }),
      });
      assert.equal(rProdNoToken.status, 422);
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    }
  });

  test('Pós-venda no webhook aprovado: Bling + e-mails LGPD/D8/D10, idempotência e resiliência a falhas externas', async () => {
    const { cookie, vToken } = await getCookieAndToken();
    const itemsHash = computeShippingItemsHash([{ id: prodId, quantity: 1 }]);
    const shipToken = signShippingToken({
      cep: '28600000', service_id: '33', shipping_cents: 1500, carrier: 'J&T Express', items_hash: itemsHash,
    });

    // Cria pedido 1 (caminho feliz de pós-venda)
    const r1 = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS,
        shippingToken: shipToken, paymentMethod: 'pix', consentAccepted: true,
      }),
    });
    const order1 = (await r1.json()).order;

    const sentEmails = [];
    const fakeResend = {
      emails: {
        async send(payload) {
          sentEmails.push(payload);
          return { data: { id: `email_${sentEmails.length}` }, error: null };
        },
      },
    };
    let blingCalls = 0;
    const fakeBling = {
      async sincronizarPedido(p) {
        blingCalls += 1;
        return { bling_pedido_id: `BLG-${p.numero_pedido}` };
      },
    };

    const integrations = {
      bling: fakeBling,
      notifications: {
        sendDropOrderApprovedCustomerEmail: (args) => sendDropOrderApprovedCustomerEmail({ ...args, resend: fakeResend }),
        sendDropOrderApprovedResellerEmail: (args) => sendDropOrderApprovedResellerEmail({ ...args, resend: fakeResend }),
      },
    };

    const ev1 = {
      provider: 'mercadopago',
      providerEventId: `mp-ok-${order1.id}:approved`,
      kind: 'approved',
      externalReference: order1.id,
      paymentMethod: 'pix',
      paidAt: new Date().toISOString(),
      amountCents: 11500,
      rawHash: 'hash-ok-1',
    };

    const res1 = await handleDropPaymentEvent(pbAdmin, ev1, 'req-s5-1', { integrations });
    assert.equal(res1.handled, true);
    assert.equal(res1.outcome, 'processed');
    assert.equal(blingCalls, 1);
    assert.equal(sentEmails.length, 2);

    const customerEmail = sentEmails.find((e) => e.to === 'juliana@cliente.local');
    const resellerEmail = sentEmails.find((e) => e.to === 'ana-s5@revenda.local');
    assert.ok(customerEmail, 'Cliente final deve receber e-mail de confirmação');
    assert.ok(resellerEmail, 'Revendedora deve receber aviso de nova venda');
    // D10: nunca mencionar Lia AI
    assert.ok(!customerEmail.html.includes('Lia'), 'E-mail Drop não pode citar Lia AI (D10)');
    // LGPD: e-mail da revendedora não pode vazar CPF, endereço completo nem e-mail da cliente
    assert.ok(!resellerEmail.html.includes('12345678901'), 'E-mail da revendedora não pode vazar CPF');
    assert.ok(!resellerEmail.html.includes('Rua das Flores'), 'E-mail da revendedora não pode vazar endereço');
    assert.ok(!resellerEmail.html.includes('juliana@cliente.local'), 'E-mail da revendedora não pode vazar e-mail da cliente');
    assert.ok(resellerEmail.html.includes('Ana S5 Boutique'), 'Deve exibir nome da vitrine (display_name)');

    // Evento duplicado não reenvia Bling nem e-mails
    const dup = await handleDropPaymentEvent(pbAdmin, ev1, 'req-s5-dup', { integrations });
    assert.equal(dup.duplicate, true);
    assert.equal(blingCalls, 1);
    assert.equal(sentEmails.length, 2);

    // Pedido 2: Bling e Resend falham — pedido AINDA confirma e auditoria registra falhas
    const r2 = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS,
        shippingToken: shipToken, paymentMethod: 'card', consentAccepted: true,
      }),
    });
    const order2 = (await r2.json()).order;

    const failingIntegrations = {
      bling: { async sincronizarPedido() { throw new Error('Bling 503 timeout'); } },
      notifications: {
        async sendDropOrderApprovedCustomerEmail() { throw new Error('Resend unavailable'); },
        async sendDropOrderApprovedResellerEmail() { throw new Error('Resend unavailable'); },
      },
    };
    const ev2 = {
      provider: 'mercadopago',
      providerEventId: `mp-fail-${order2.id}:approved`,
      kind: 'approved',
      externalReference: order2.id,
      paymentMethod: 'card',
      paidAt: new Date().toISOString(),
      amountCents: 11500,
      rawHash: 'hash-fail-2',
    };
    const res2 = await handleDropPaymentEvent(pbAdmin, ev2, 'req-s5-fail', { integrations: failingIntegrations });
    assert.equal(res2.handled, true);
    assert.equal(res2.outcome, 'processed');

    const freshOrder2 = await pbAdmin.collection('pedidos').getOne(order2.id);
    assert.equal(freshOrder2.status, 'confirmado');
    assert.equal(freshOrder2.drop_payment_status, 'approved');

    const logs = await pbAdmin.collection('drop_audit_logs').getFullList({
      filter: `entity_id = "${order2.id}"`,
    });
    const actions = logs.map((l) => l.action);
    assert.ok(actions.includes('drop_order.bling_failed'), 'Deve auditar falha não-bloqueante do Bling');
    assert.ok(actions.includes('drop_order.notify_failed'), 'Deve auditar falha não-bloqueante de notificação');
  });

  test('Ranking Admin Drop: exclui revendedoras sem venda aprovada, calcula barras/KPIs e valida filtros', async () => {
    // Cria uma 2ª revendedora aprovada SEM nenhuma venda aprovada (não pode aparecer no ranking!)
    await pbAdmin.collection('users').create({
      email: 'bia-zero@revenda.local', password: 'UserPassword123!', passwordConfirm: 'UserPassword123!', name: 'Bia Zero Vendas',
    });
    const tmpBia = new PocketBase(pbUrl);
    await tmpBia.collection('users').authWithPassword('bia-zero@revenda.local', 'UserPassword123!');
    const rBiaApply = await fetch(`${apiBase}/drop/portal/apply`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tmpBia.authStore.token}` },
      body: JSON.stringify({ person_type: 'PF', full_name: 'Bia Zero Vendas', document: '98765432100' }),
    });
    const biaId = (await rBiaApply.json()).id;
    await fetch(`${apiBase}/admin/drop/resellers/${biaId}/decision`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision: 'approve', reason: 'Teste ranking' }),
    });

    // Consulta ranking (Ana tem 2 vendas aprovadas dos testes anteriores; Bia tem 0)
    const rRank = await fetch(`${apiBase}/admin/drop/ranking?period=all&sortBy=revenue`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(rRank.status, 200);
    const rankBody = await rRank.json();
    assert.equal(rankBody.kpis.resellers_with_sales, 1);
    assert.equal(rankBody.kpis.total_orders, 2);
    assert.equal(rankBody.kpis.total_revenue_cents, 23000);
    assert.equal(rankBody.items.length, 1);
    assert.equal(rankBody.items[0].position, 1);
    assert.equal(rankBody.items[0].name, 'Ana S5');
    assert.equal(rankBody.items[0].showcase_name, 'Ana S5 Boutique');
    assert.equal(rankBody.items[0].showcase_slug, 'ana-s5');
    assert.equal(rankBody.scale.max, 100000); // régua R$ 1.000,00
    assert.equal(rankBody.items[0].bar_pct, 23); // R$ 230,00 de R$ 1.000,00 = 23% (não 100%!)
    assert.equal(rankBody.items[0].share_pct, 100);
    assert.ok(!rankBody.items.some((i) => i.name.includes('Bia')), 'Revendedora com 0 vendas não pode aparecer');

    // Simula Bia fazendo 1 venda DEPOIS da Ana, mas com valor MAIOR (R$ 450,00 > R$ 230,00) → Bia assume 1º lugar!
    await pbAdmin.collection('pedidos').create({
      numero_pedido: 'DRP-BIA-TOP-1',
      cliente_nome: 'Carla Top',
      cliente_email: 'carla@cliente.local',
      cliente_cpf: '11122233344',
      data_pedido: new Date().toISOString(),
      status: 'confirmado',
      valor_total: 450,
      endereco_entrega: 'Av Central 10',
      cidade: 'Nova Friburgo',
      estado: 'RJ',
      cep: '28600000',
      itens: [{ variacao_id: varId, nome: 'Conjunto Luxo S5', quantidade: 1, preco: 450 }],
      drop_order: true,
      drop_reseller: biaId,
      drop_payment_status: 'approved',
      drop_paid_at: new Date().toISOString(),
    });

    const rRank2 = await fetch(`${apiBase}/admin/drop/ranking?period=today&sortBy=revenue`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(rRank2.status, 200);
    const rank2 = await rRank2.json();
    assert.equal(rank2.items.length, 2);
    assert.equal(rank2.items[0].position, 1);
    assert.equal(rank2.items[0].name, 'Bia Zero Vendas'); // 1º lugar por faturamento (R$ 450 > R$ 230)
    assert.equal(rank2.items[0].bar_pct, 45);
    assert.equal(rank2.items[1].position, 2);
    assert.equal(rank2.items[1].name, 'Ana S5');
    assert.equal(rank2.items[1].bar_pct, 23);

    // Todos os novos períodos respondem 200
    for (const p of ['today', '7d', '15d', '30d', '60d', '90d', 'all']) {
      const rp = await fetch(`${apiBase}/admin/drop/ranking?period=${p}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(rp.status, 200, `Período ${p} deve responder 200`);
    }

    // Parâmetro inválido → 422
    const rInvalid = await fetch(`${apiBase}/admin/drop/ranking?period=invalido`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(rInvalid.status, 422);
  });
});
