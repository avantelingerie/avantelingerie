/**
 * Suíte da Etapa 3A do Drop da Avante (Atribuição HttpOnly + Checkout Isolado + Concorrência de Estoque).
 * Roda contra PocketBase 0.38.0 real efêmero + Express real.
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

const VALID_THEME = {
  primary: '#8b1538',
  accent: '#d4af37',
  background: '#fffaf5',
  text: '#1a1a1a',
  layout: 'grid-3',
  font: 'serif-classic',
  radius: 'md',
};

const BASE_CUSTOMER = { nome: 'Maria Cliente', email: 'maria@cliente.local', cpf: '12345678901' };
const BASE_ADDRESS = { endereco: 'Rua das Flores 10', cidade: 'Nova Friburgo', estado: 'RJ', cep: '28600000' };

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

describe('Etapa 3A — Atribuição HttpOnly, Checkout Isolado e Concorrência de Estoque', () => {
  let pbProc;
  let pbDir;
  let pbUrl;
  let pbAdmin;
  let apiServer;
  let apiBase;
  let originalPbUrl;
  let originalDropEnabled;

  let adminToken;
  let anaToken;
  let anaShowcaseId;
  let varId;
  let lastUnitVarId;
  let customerUserId;

  before(async () => {
    originalPbUrl = process.env.POCKETBASE_URL;
    originalDropEnabled = process.env.DROP_ENABLED;

    const pbBin = path.join(root, 'apps/pocketbase', process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase');
    pbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avante-drop-s3-'));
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

    // Admin, revendedora Ana e cliente final Maria (varejo)
    await pbAdmin.collection('usuarios').create({
      email: 'admin-s3@avante.local', password: 'AdminPassword123!', passwordConfirm: 'AdminPassword123!', nome: 'Admin S3',
    });
    const tmpAdmin = new PocketBase(pbUrl);
    await tmpAdmin.collection('usuarios').authWithPassword('admin-s3@avante.local', 'AdminPassword123!');
    adminToken = tmpAdmin.authStore.token;

    await pbAdmin.collection('users').create({
      email: 'ana-s3@revenda.local', password: 'UserPassword123!', passwordConfirm: 'UserPassword123!', name: 'Ana S3',
    });
    const tmpAna = new PocketBase(pbUrl);
    await tmpAna.collection('users').authWithPassword('ana-s3@revenda.local', 'UserPassword123!');
    anaToken = tmpAna.authStore.token;

    const clienteRec = await pbAdmin.collection('users').create({
      email: 'maria@cliente.local', password: 'UserPassword123!', passwordConfirm: 'UserPassword123!', name: 'Maria Cliente',
      tipo_cliente: 'varejo', commercial_profile: 'retail',
    });
    customerUserId = clienteRec.id;

    // Produto + 2 variações (uma com estoque 5 e outra com estoque 1 para testar corrida!)
    const cat = await pbAdmin.collection('categorias').create({ nome: 'Conjuntos S3', slug: 'conjuntos-s3', ativo: true });
    const prod = await pbAdmin.collection('products').create({
      name: 'Conjunto Renda S3', price: 120, price_wholesale: 50, categoria_id: cat.id, status: true,
    });
    const v1 = await pbAdmin.collection('variacoes').create({
      produto_id: prod.id, cor: 'Preto', tamanho: 'M', sku: 'S3-M', estoque: 5, status: true, preco: 120, preco_atacado: 50, preco_drop: 50,
    });
    varId = v1.id;
    const v2 = await pbAdmin.collection('variacoes').create({
      produto_id: prod.id, cor: 'Rubi', tamanho: 'G', sku: 'S3-G', estoque: 1, status: true, preco: 120, preco_atacado: 50, preco_drop: 50,
    });
    lastUnitVarId = v2.id;

    const { default: dropRouter } = await import(dropRouterUrl);
    const { default: adminDropRouter } = await import(adminDropRouterUrl);

    const app = express();
    app.use(express.json({ limit: '10mb' }));
    app.use((req, res, next) => {
      req.pb = pbAdmin;
      req.mpGateway = {
        createPayment: async ({ external_reference, amount, method }) => ({
          provider: 'mercadopago_sandbox',
          status: 'pending',
          method,
          external_reference,
          amount,
          qr_code: `PIX_MOCK_${external_reference}`,
        }),
      };
      next();
    });
    app.use('/drop', dropRouter);
    app.use('/admin/drop', adminDropRouter);
    app.use((err, req, res, next) => { void next; res.status(err.status || 500).json({ error: err.message }); });

    await new Promise((resolve) => { apiServer = app.listen(0, '127.0.0.1', resolve); });
    apiBase = `http://127.0.0.1:${apiServer.address().port}`;

    // Setup completo da vitrine publicada da Ana
    const rApply = await fetch(`${apiBase}/drop/portal/apply`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ person_type: 'PF', full_name: 'Ana S3', document: '12345678901' }),
    });
    const resellerId = (await rApply.json()).id;
    await fetch(`${apiBase}/admin/drop/resellers/${resellerId}/decision`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision: 'approve', reason: 'Piloto S3' }),
    });
    await fetch(`${apiBase}/drop/portal/terms/accept`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ version: '2027-01-v1', scrolledToEnd: true }),
    });
    const rSc = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ slug: 'ana-s3', display_name: 'Ana S3 Boutique', theme_json: VALID_THEME }),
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
    if (pbDir) fs.rmSync(pbDir, { recursive: true, force: true });
  });

  test('Atribuição HttpOnly, bloqueios (sem cookie / sem LGPD / preço adulterado) e pedido isolado sem promoção B2B', async () => {
    // 1. Atribuição gera cookie HttpOnly
    const rAttr = await fetch(`${apiBase}/drop/attribution`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'ana-s3', utm: { utm_source: 'instagram' } }),
    });
    assert.equal(rAttr.status, 200);
    const setCookie = rAttr.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('drop_attr=') && setCookie.includes('HttpOnly'));
    const cookieHeader = setCookie.split(';')[0];

    // 2. Carrega catálogo e obtém price_token oficial
    const cat = await (await fetch(`${apiBase}/drop/catalog?slug=ana-s3`)).json();
    const vToken = cat.items[0].variants.find((v) => v.id === varId).price_token;

    // 3. Sem cookie → 400
    const rNoCookie = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        showcase_id: anaShowcaseId, // deve ser ignorado!
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS, consentAccepted: true,
      }),
    });
    assert.equal(rNoCookie.status, 400);

    // 4. Sem consentimento LGPD → 422
    const rNoLgpd = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS, consentAccepted: false,
      }),
    });
    assert.equal(rNoLgpd.status, 422);

    // 5. Token adulterado → 409
    const rTampered = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: `${vToken.slice(0, -3)}xxx` }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS, consentAccepted: true,
      }),
    });
    assert.equal(rTampered.status, 409);

    // 6. Checkout válido (tentando injetar showcase_id forjado e preço falso no body — ignorados!)
    const rOk = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        showcase_id: 'forged_showcase',
        reseller_id: 'forged_reseller',
        items: [{ variant_id: varId, quantity: 2, price_token: vToken, price: 1 }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS, shippingCents: 1500, paymentMethod: 'pix', consentAccepted: true,
      }),
    });
    assert.equal(rOk.status, 201);
    const body = await rOk.json();
    assert.equal(body.order.drop_order, true);
    assert.equal(body.order.drop_showcase, anaShowcaseId);
    assert.equal(body.totals.subtotal_cents, 20000); // 2 x R$100,00 (preço server-side!)
    assert.equal(body.totals.total_cents, 21500);
    assert.equal(body.items.length, 1);
    assert.ok(body.items[0].price_snapshot);
    assert.equal(body.payment.external_reference, body.order.id);

    // 7. Estoque foi debitado (5 -> 3)
    const vAfter = await pbAdmin.collection('variacoes').getOne(varId);
    assert.equal(vAfter.estoque, 3);

    // 8. BLINDAGEM CRÍTICA: cliente final NÃO foi promovida para revendedor B2B!
    const maria = await pbAdmin.collection('users').getOne(customerUserId);
    assert.equal(maria.tipo_cliente, 'varejo');
    assert.equal(maria.commercial_profile, 'retail');
  });

  test('Concorrência pela última unidade de estoque: exatamente 1 vence e 1 recebe 409 (sem estoque negativo)', async () => {
    const rAttr = await fetch(`${apiBase}/drop/attribution`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'ana-s3' }),
    });
    const cookieHeader = (rAttr.headers.get('set-cookie') || '').split(';')[0];
    const cat = await (await fetch(`${apiBase}/drop/catalog?slug=ana-s3`)).json();
    const lastToken = cat.items[0].variants.find((v) => v.id === lastUnitVarId).price_token;

    const payload = JSON.stringify({
      items: [{ variant_id: lastUnitVarId, quantity: 1, price_token: lastToken }],
      customer: BASE_CUSTOMER, address: BASE_ADDRESS, paymentMethod: 'card', consentAccepted: true,
    });

    const [r1, r2] = await Promise.all([
      fetch(`${apiBase}/drop/checkout`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieHeader }, body: payload }),
      fetch(`${apiBase}/drop/checkout`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieHeader }, body: payload }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const vFinal = await pbAdmin.collection('variacoes').getOne(lastUnitVarId);
    assert.equal(vFinal.estoque, 0);
  });

  test('Apps VIP na sacola Drop: 1 App Grátis (R$ 0), Combo 3 Apps (+R$ 9,90 100% Avante fora de drop_order_items) e bloqueio anti-fraude 422', async () => {
    const rAttr = await fetch(`${apiBase}/drop/attribution`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'ana-s3' }),
    });
    const cookieHeader = (rAttr.headers.get('set-cookie') || '').split(';')[0];
    const cat = await (await fetch(`${apiBase}/drop/catalog?slug=ana-s3`)).json();
    const vToken = cat.items[0].variants.find((v) => v.id === varId).price_token;

    // 1. Tentativa de injetar preço falso no mimoChoice -> 422
    const rFraud = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS, shippingCents: 1000, paymentMethod: 'pix', consentAccepted: true,
        mimoChoice: { type: 'combo', priceCents: 0 },
      }),
    });
    assert.equal(rFraud.status, 422);

    // 2. 1 App VIP Grátis -> +R$ 0,00
    const rFree = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS, shippingCents: 1000, paymentMethod: 'pix', consentAccepted: true,
        mimoChoice: { type: 'free', appId: 'espelho-secreto' },
      }),
    });
    const freeBody = await rFree.json();
    assert.equal(rFree.status, 201, `rFree failed (${rFree.status}): ${JSON.stringify(freeBody)}`);
    assert.equal(freeBody.order.drop_mimo_type, 'free');
    assert.equal(freeBody.order.drop_mimo_cents, 0);
    assert.equal(freeBody.totals.mimo_cents, 0);
    assert.equal(freeBody.totals.total_cents, 11000); // R$ 100 + R$ 10 frete
    assert.equal(freeBody.mimo_apps.length, 1);
    assert.equal(freeBody.mimo_apps[0].id, 'espelho-secreto');
    assert.equal(freeBody.items.length, 1); // só peça física em drop_order_items

    // 3. Combo 3 Apps VIP -> +R$ 9,90 (990 cents), 100% Avante (fora de drop_order_items)
    const rCombo = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        items: [{ variant_id: varId, quantity: 1, price_token: vToken }],
        customer: BASE_CUSTOMER, address: BASE_ADDRESS, shippingCents: 1000, paymentMethod: 'pix', consentAccepted: true,
        mimoChoice: { type: 'combo' },
      }),
    });
    assert.equal(rCombo.status, 201);
    const comboBody = await rCombo.json();
    assert.equal(comboBody.order.drop_mimo_type, 'combo');
    assert.equal(comboBody.order.drop_mimo_cents, 990);
    assert.equal(comboBody.totals.mimo_cents, 990);
    assert.equal(comboBody.totals.total_cents, 11990); // R$ 100 + R$ 10 frete + R$ 9,90 combo
    assert.equal(Number(comboBody.order.valor_total), 119.9);
    assert.equal(comboBody.mimo_apps.length, 3);
    assert.equal(comboBody.items.length, 1); // drop_order_items mantém SOMENTE peça física (comissão da revendedora intocada!)
    assert.equal(comboBody.items[0].sale_price, 10000);
  });
});
