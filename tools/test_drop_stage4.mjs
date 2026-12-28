/**
 * Suíte da Etapa 4 do Drop da Avante (Financeiro D3-rev2/D4-rev2/D5, Webhooks, Entregas/LGPD e Saques).
 * Roda contra PocketBase 0.38.0 real efêmero + Express real (com hook Goja de imutabilidade ativo!).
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

const u = (rel) => pathToFileURL(path.join(root, rel)).href;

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

const VALID_THEME = {
  primary: '#8b1538',
  accent: '#d4af37',
  background: '#fffaf5',
  text: '#1a1a1a',
  layout: 'grid-3',
  font: 'serif-classic',
  radius: 'md',
};

describe('Etapa 4 — Financeiro (D3-rev2, D4-rev2, D5), Webhooks, Entregas e LGPD', () => {
  let pbProc;
  let pbDir;
  let pbUrl;
  let pbAdmin;
  let apiServer;
  let apiBase;
  let origPbUrl;
  let origDropEnabled;

  let adminToken;
  let anaToken;
  let anaResellerId;
  let anaShowcaseId;
  let varId;

  let ledgerSvc;
  let payoutSvc;
  let webhookSvc;
  let logisticsSvc;
  let gatewayIdx;
  let pixCrypto;
  let settingsSvc;

  before(async () => {
    origPbUrl = process.env.POCKETBASE_URL;
    origDropEnabled = process.env.DROP_ENABLED;

    const pbBin = path.join(root, 'apps/pocketbase', process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase');
    pbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avante-drop-s4-'));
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
    process.env.DROP_PRICE_SECRET = 'test-stage4-secret-key-2026';

    pbAdmin = new PocketBase(pbUrl);
    pbAdmin.autoCancellation(false);
    await pbAdmin.collection('_superusers').authWithPassword('superuser@avante.local', 'SuperPassword123!');

    const [
      { default: dropRouter },
      { default: adminDropRouter },
      lMod, pMod, wMod, logMod, gMod, pxMod, setMod,
    ] = await Promise.all([
      import(u('apps/api/src/routes/drop/index.js')),
      import(u('apps/api/src/routes/admin-drop.js')),
      import(u('apps/api/src/services/drop/ledgerService.js')),
      import(u('apps/api/src/services/drop/payoutService.js')),
      import(u('apps/api/src/services/drop/dropWebhookService.js')),
      import(u('apps/api/src/services/drop/dropLogisticsService.js')),
      import(u('apps/api/src/services/drop/gateways/index.js')),
      import(u('apps/api/src/services/drop/pixCryptoService.js')),
      import(u('apps/api/src/services/drop/financialSettingsService.js')),
    ]);
    ledgerSvc = lMod;
    payoutSvc = pMod;
    webhookSvc = wMod;
    logisticsSvc = logMod;
    gatewayIdx = gMod;
    pixCrypto = pxMod;
    settingsSvc = setMod;

    // Seed admin + revendedora + produto/variação + vitrine publicada
    await pbAdmin.collection('usuarios').create({
      email: 'gestor@test.local', password: 'Password123456', passwordConfirm: 'Password123456',
      nome: 'Gestor',
    });
    const pbAdmUser = new PocketBase(pbUrl);
    const admAuth = await pbAdmUser.collection('usuarios').authWithPassword('gestor@test.local', 'Password123456');
    adminToken = admAuth.token;

    await pbAdmin.collection('users').create({
      email: 'ana@drop.local', password: 'Password123456', passwordConfirm: 'Password123456', name: 'Ana Paula',
    });
    const pbAna = new PocketBase(pbUrl);
    const anaAuth = await pbAna.collection('users').authWithPassword('ana@drop.local', 'Password123456');
    anaToken = anaAuth.token;

    const app = express();
    app.use(express.json({ limit: '10mb' }));
    app.use((req, _res, next) => { req.pb = pbAdmin; next(); });
    app.use('/drop', dropRouter);
    app.use('/admin/drop', adminDropRouter);
    app.use((err, _req, res, _next) => {
      res.status(err.status || 500).json({ error: err.message || 'internal' });
    });

    const apiPort = await getFreePort();
    apiBase = `http://127.0.0.1:${apiPort}`;
    await new Promise((resolve) => { apiServer = app.listen(apiPort, '127.0.0.1', resolve); });

    // Candidatar + aprovar revendedora + criar vitrine + publicar
    const applyRes = await fetch(`${apiBase}/drop/portal/apply`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${anaToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ person_type: 'PF', full_name: 'Ana Paula', document: '12345678901' }),
    });
    const applied = await applyRes.json();
    anaResellerId = applied.id;

    await fetch(`${apiBase}/admin/drop/resellers/${anaResellerId}/decision`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approve', reason: 'Aprovada piloto', drop_enabled: true }),
    });
    await fetch(`${apiBase}/drop/portal/terms/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${anaToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: '2027-01-v1', scrolledToEnd: true }),
    });

    const scRes = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${anaToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'ana-drop-s4', display_name: 'Ana Boutique', theme_json: VALID_THEME }),
    });
    const scData = await scRes.json();
    anaShowcaseId = scData.showcase.id;

    const cat = await pbAdmin.collection('categorias').create({ nome: 'Conjuntos', slug: 'conjuntos', ativo: true });
    const prod = await pbAdmin.collection('products').create({
      nome: 'Conjunto Renda Luxo', name: 'Conjunto Renda Luxo', slug: 'conjunto-renda-luxo',
      preco_varejo: 120, price: 120, price_wholesale: 50, ativo: true, status: true, categoria_id: cat.id,
    });
    const vari = await pbAdmin.collection('variacoes').create({
      produto_id: prod.id, sku: 'AVL-S4-001', cor: 'Preto', tamanho: 'M', estoque: 20, preco: 120, preco_atacado: 50, preco_drop: 50, status: true,
    });
    varId = vari.id;

    await fetch(`${apiBase}/drop/portal/catalog`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${anaToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: prod.id, status: 'active' }),
    });

    // Regra fixa R$ 120,00 (lucro bruto R$ 70,00 por peça)
    await fetch(`${apiBase}/drop/portal/pricing`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${anaToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope_type: 'showcase', calculation_type: 'fixed_price', value: 12000, activateNow: true }),
    });

    await fetch(`${apiBase}/drop/portal/showcase/submit`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${anaToken}` },
    });
    await fetch(`${apiBase}/admin/drop/showcases/${anaShowcaseId}/moderate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'publish', reason: 'OK' }),
    });
  });

  after(async () => {
    if (origPbUrl === undefined) delete process.env.POCKETBASE_URL;
    else process.env.POCKETBASE_URL = origPbUrl;
    if (origDropEnabled === undefined) delete process.env.DROP_ENABLED;
    else process.env.DROP_ENABLED = origDropEnabled;
    if (apiServer) await new Promise((r) => apiServer.close(r));
    if (pbProc && !pbProc.killed) {
      pbProc.kill();
      await new Promise((r) => setTimeout(r, 400));
    }
    if (pbDir) {
      try { fs.rmSync(pbDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  });

  const api = async (method, p, token, body) => {
    const res = await fetch(`${apiBase}${p}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, headers: res.headers, data: await res.json().catch(() => null) };
  };

  async function placeOrder({ qty = 1, shippingCents = 2000, paymentMethod = 'pix' } = {}) {
    const rAttr = await fetch(`${apiBase}/drop/attribution`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'ana-drop-s4' }),
    });
    assert.equal(rAttr.status, 200);
    const cookieHeader = (rAttr.headers.get('set-cookie') || '').split(';')[0];

    const cat = await (await fetch(`${apiBase}/drop/catalog?slug=ana-drop-s4`)).json();
    const v = cat.items[0].variants[0];
    const res = await fetch(`${apiBase}/drop/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        items: [{ variant_id: v.id, quantity: qty, price_token: v.price_token }],
        customer: { nome: 'Carla Ferreira', email: 'carla.sigilo@teste.local', cpf: '98765432100' },
        address: { endereco: 'Rua Secreta 999', cidade: 'Nova Friburgo', estado: 'RJ', cep: '28600000' },
        shippingCents,
        paymentMethod,
        consentAccepted: true,
      }),
    });
    assert.equal(res.status, 201);
    return res.json();
  }

  test('1. Cálculo D3-rev2 (1% PIX / 5% Cartão sobre total pago) e D4-rev2 (exemplo exato do usuário)', () => {
    const s = settingsSvc.DEFAULT_SETTINGS;
    // R$ 100 produto + R$ 20 frete = R$ 120 total pago; custo fábrica R$ 50
    const pixBd = ledgerSvc.computeOrderBreakdown({
      grossProductsCents: 10000, factoryCostCents: 5000, shippingCents: 2000, method: 'pix', settings: s,
    });
    assert.equal(pixBd.total_paid_cents, 12000);
    assert.equal(pixBd.gateway_fee_cents, 120); // 1% de 12000
    assert.equal(pixBd.net_result_cents, 4880); // 10000 - 5000 - 120

    const cardBd = ledgerSvc.computeOrderBreakdown({
      grossProductsCents: 10000, factoryCostCents: 5000, shippingCents: 2000, method: 'card', settings: s,
    });
    assert.equal(cardBd.gateway_fee_cents, 600); // 5% de 12000
    assert.equal(cardBd.net_result_cents, 4400); // 10000 - 5000 - 600

    // Exemplo exato do usuário: venda 15/12/2026, entrega 22/12/2026
    const pixAvail = ledgerSvc.computeAvailableAt({
      method: 'pix', paidAt: '2026-12-15T12:00:00.000Z', deliveredAt: '2026-12-22T12:00:00.000Z', settings: s,
    });
    assert.equal(pixAvail.slice(0, 10), '2026-12-31'); // 22/12 + 9d

    const cardAvail = ledgerSvc.computeAvailableAt({
      method: 'card', paidAt: '2026-12-15T12:00:00.000Z', deliveredAt: '2026-12-22T12:00:00.000Z', settings: s,
    });
    assert.equal(cardAvail.slice(0, 10), '2027-01-14'); // MAX(15/12+30d=14/01, 22/12+9d=31/12)

    // Entrega atrasada em 10/01/2027 => Cartão só libera 19/01/2027
    const cardDelayed = ledgerSvc.computeAvailableAt({
      method: 'card', paidAt: '2026-12-15T12:00:00.000Z', deliveredAt: '2027-01-10T12:00:00.000Z', settings: s,
    });
    assert.equal(cardDelayed.slice(0, 10), '2027-01-19');

    // Sem entrega => NUNCA libera
    assert.equal(ledgerSvc.computeAvailableAt({ method: 'pix', paidAt: '2026-12-15T12:00:00.000Z', deliveredAt: null, settings: s }), null);
    assert.equal(ledgerSvc.computeAvailableAt({ method: 'card', paidAt: '2026-12-15T12:00:00.000Z', deliveredAt: '', settings: s }), null);

    // Pix AES-256-GCM roundtrip
    const enc = pixCrypto.encryptPixKey('ana.paula@pix.com.br');
    assert.notEqual(enc, 'ana.paula@pix.com.br');
    assert.equal(pixCrypto.decryptPixKey(enc), 'ana.paula@pix.com.br');
    assert.equal(pixCrypto.maskPixKeyLast4('ana.paula@pix.com.br'), 'm.br');
  });

  test('2. Settings seed default + GET/PUT Admin', async () => {
    const r1 = await api('GET', '/admin/drop/settings', adminToken);
    assert.equal(r1.status, 200);
    assert.equal(r1.data.pix_fee_bps, 100);
    assert.equal(r1.data.card_fee_bps, 500);
    assert.equal(r1.data.pix_release_days_after_delivery, 9);
    assert.equal(r1.data.card_release_days_after_paid, 30);
    assert.equal(r1.data.card_release_days_after_delivery, 9);
    assert.equal(r1.data.min_payout_cents, 0);

    const r2 = await api('PUT', '/admin/drop/settings', adminToken, { tracking_stale_days: 6 });
    assert.equal(r2.status, 200);
    assert.equal(r2.data.tracking_stale_days, 6);
  });

  test('3. Fluxo completo: Pedido -> Webhook Idempotente -> Envio -> Rastreio -> Ledger Append-Only -> LGPD', async () => {
    const stockBefore = (await pbAdmin.collection('variacoes').getOne(varId)).estoque;
    const { order } = await placeOrder({ qty: 2, shippingCents: 2000, paymentMethod: 'pix' });
    // 2 peças * R$ 120 = R$ 240 + R$ 20 frete = R$ 260; fábrica = R$ 100; taxa PIX 1% de 260 = R$ 2,60; lucro líquido = R$ 137,40 (13740c)
    const stockAfterOrder = (await pbAdmin.collection('variacoes').getOne(varId)).estoque;
    assert.equal(stockAfterOrder, stockBefore - 2);

    const mpEvent = gatewayIdx.normalizeGatewayEvent('mercadopago', {
      id: 'MP-PAY-1001',
      status: 'approved',
      payment_method_id: 'pix',
      external_reference: order.id,
      transaction_amount: 260,
      date_approved: '2026-12-01T10:00:00.000Z',
    });

    const w1 = await webhookSvc.handleDropPaymentEvent(pbAdmin, mpEvent, 'req-w1');
    assert.equal(w1.handled, true);
    assert.equal(w1.outcome, 'processed');

    // Reenvio duplicado => idempotente, NÃO baixa estoque novamente
    const w2 = await webhookSvc.handleDropPaymentEvent(pbAdmin, mpEvent, 'req-w2');
    assert.equal(w2.duplicate, true);
    assert.equal((await pbAdmin.collection('variacoes').getOne(varId)).estoque, stockAfterOrder);

    // Antes da entrega: lucro está em projeção (projected_cents), NÃO disponível
    const wBeforeDelivery = await api('GET', '/drop/portal/wallet', anaToken);
    assert.equal(wBeforeDelivery.data.summary.projected_cents, 13740);
    assert.equal(wBeforeDelivery.data.summary.available_cents, 0);
    assert.equal(wBeforeDelivery.data.summary.pending_cents, 0);

    // Admin registra envio
    const shipRes = await api('POST', `/admin/drop/orders/${order.id}/ship`, adminToken, {
      trackingCode: 'TXAQ670364439TX', carrier: 'Total Express',
    });
    assert.equal(shipRes.status, 200);
    assert.equal(shipRes.data.drop_logistics_status, 'shipped');

    // Job de rastreio confirma entrega em 02/12/2026
    const syncRes = await logisticsSvc.syncShippedDropOrdersTracking(pbAdmin, {
      fetchTrackingFn: async () => ({ delivered: true, deliveredAt: '2026-12-02T12:00:00.000Z' }),
      nowMs: Date.parse('2026-12-02T14:00:00.000Z'),
    }, 'req-sync');
    assert.equal(syncRes.delivered, 1);

    // Logo após entrega (02/12): pendente (libera só 11/12/2026 = 02/12 + 9d)
    const sumPending = await ledgerSvc.getWalletSummary(pbAdmin, anaResellerId, Date.parse('2026-12-05T12:00:00.000Z'));
    assert.equal(sumPending.summary.pending_cents, 13740);
    assert.equal(sumPending.summary.available_cents, 0);
    assert.equal(sumPending.entries[0].breakdown.gateway_fee_cents, 260);

    // Após 9 dias (12/12/2026): disponível automaticamente sem mutar o ledger!
    const sumAvail = await ledgerSvc.getWalletSummary(pbAdmin, anaResellerId, Date.parse('2026-12-12T12:00:00.000Z'));
    assert.equal(sumAvail.summary.pending_cents, 0);
    assert.equal(sumAvail.summary.available_cents, 13740);

    // LGPD em GET /drop/portal/orders: NUNCA expõe CPF, email ou endereço!
    const ordRes = await api('GET', '/drop/portal/orders', anaToken);
    assert.equal(ordRes.status, 200);
    const jsonStr = JSON.stringify(ordRes.data);
    assert.ok(!jsonStr.includes('98765432100'), 'CPF vazou no portal!');
    assert.ok(!jsonStr.includes('carla.sigilo@teste.local'), 'Email vazou no portal!');
    assert.ok(!jsonStr.includes('Rua Secreta 999'), 'Endereço vazou no portal!');
    assert.equal(ordRes.data.items[0].customer_first_name, 'Carla');
  });

  test('4. Saque D5: Chave Pix, corrida de duplo saque, revelação auditada, rejeição (payout_release) e pagamento', async () => {
    // Salvar chave Pix
    const pxRes = await api('PUT', '/drop/portal/wallet/pix-key', anaToken, { pix_key: 'ana.chave@email.com' });
    assert.equal(pxRes.status, 200);
    assert.equal(pxRes.data.pix_key_last4, '.com');

    // Agora já passou de 11/12/2026 (hoje é 15/12/2026), então 13740c estão disponíveis (D5-rev2: sem mínimo, rejeita <= 0)
    const tooLow = await api('POST', '/drop/portal/payouts', anaToken, { amountCents: 0, idempotencyKey: 'low-1' });
    assert.equal(tooLow.status, 422);

    // Corrida de dois saques simultâneos de R$ 100,00 cada (saldo é R$ 137,40 -> só 1 pode passar!)
    const [p1, p2] = await Promise.all([
      api('POST', '/drop/portal/payouts', anaToken, { amountCents: 10000, idempotencyKey: 'race-1' }),
      api('POST', '/drop/portal/payouts', anaToken, { amountCents: 10000, idempotencyKey: 'race-2' }),
    ]);
    const statuses = [p1.status, p2.status].sort();
    assert.deepEqual(statuses, [201, 422]);
    const winner = p1.status === 201 ? p1.data : p2.data;

    // Admin revela chave Pix (Cache-Control: no-store + audit log)
    const rev = await api('GET', `/admin/drop/payouts/${winner.id}/pix-key`, adminToken);
    assert.equal(rev.status, 200);
    assert.equal(rev.headers.get('cache-control'), 'no-store');
    assert.equal(rev.data.pix_key, 'ana.chave@email.com');

    // Admin rejeita => cria payout_release e restaura os 13740c
    const rej = await api('POST', `/admin/drop/payouts/${winner.id}/decision`, adminToken, {
      action: 'reject', reason: 'Dados divergentes',
    });
    assert.equal(rej.status, 200);
    assert.equal(rej.data.status, 'rejected');

    const wAfterRej = await api('GET', '/drop/portal/wallet', anaToken);
    assert.equal(wAfterRej.data.summary.available_cents, 13740);

    // Novo saque de R$ 100,00 -> approve -> mark_paid
    const p3 = await api('POST', '/drop/portal/payouts', anaToken, { amountCents: 10000, idempotencyKey: 'pay-ok-1' });
    assert.equal(p3.status, 201);
    const appr = await api('POST', `/admin/drop/payouts/${p3.data.id}/decision`, adminToken, { action: 'approve' });
    assert.equal(appr.status, 200);
    const paid = await api('POST', `/admin/drop/payouts/${p3.data.id}/decision`, adminToken, { action: 'mark_paid' });
    assert.equal(paid.status, 200);
    assert.equal(paid.data.status, 'paid');

    const wAfterPaid = await api('GET', '/drop/portal/wallet', anaToken);
    assert.equal(wAfterPaid.data.summary.available_cents, 3740);
    assert.equal(wAfterPaid.data.summary.paid_out_cents, 10000);
  });

  test('5. Chargeback pós-saque gera saldo negativo, bloqueia saques e Admin compensa', async () => {
    // Busca o pedido entregue do teste 3 e dispara chargeback
    const orders = await pbAdmin.collection('pedidos').getFullList({ filter: 'drop_order = true' });
    const deliveredOrder = orders.find((o) => o.drop_logistics_status === 'delivered');

    const cbEvent = gatewayIdx.normalizeGatewayEvent('mercadopago', {
      id: 'MP-PAY-1001',
      status: 'charged_back',
      payment_method_id: 'pix',
      external_reference: deliveredOrder.id,
      transaction_amount: 260,
    });
    const r = await webhookSvc.handleDropPaymentEvent(pbAdmin, cbEvent, 'req-cb');
    assert.equal(r.outcome, 'processed');

    // Tinha 3740c disponíveis - 13740c estornados = -10000c (saldo negativo R$ 100,00)
    const wNeg = await api('GET', '/drop/portal/wallet', anaToken);
    assert.equal(wNeg.data.summary.negative_balance_cents, 10000);
    assert.equal(wNeg.data.summary.can_request_payout, false);

    // Tentativa de saque bloqueada (409)
    const blocked = await api('POST', '/drop/portal/payouts', anaToken, { amountCents: 5000, idempotencyKey: 'blk-1' });
    assert.equal(blocked.status, 409);

    // Admin compensa o saldo negativo
    const comp = await api('POST', `/admin/drop/wallets/${anaResellerId}/compensate`, adminToken, {
      amountCents: 10000, reason: 'Acordo de compensação',
    });
    assert.equal(comp.status, 201);

    const wZero = await api('GET', '/drop/portal/wallet', anaToken);
    assert.equal(wZero.data.summary.negative_balance_cents, 0);
    assert.equal(wZero.data.summary.available_cents, 0);
  });

  test('6. Cancelamento antes do envio devolve estoque (idempotente) + Estorno enquanto pendente não gera saldo negativo falso', async () => {
    // 6A: Cancelamento devolve estoque
    const stockBefore = (await pbAdmin.collection('variacoes').getOne(varId)).estoque;
    const { order: ordCancel } = await placeOrder({ qty: 1, shippingCents: 1000, paymentMethod: 'pix' });
    assert.equal((await pbAdmin.collection('variacoes').getOne(varId)).estoque, stockBefore - 1);

    const rejEv = gatewayIdx.normalizeGatewayEvent('mercadopago', {
      id: 'MP-REJ-2001', status: 'rejected', payment_method_id: 'pix', external_reference: ordCancel.id, transaction_amount: 130,
    });
    await webhookSvc.handleDropPaymentEvent(pbAdmin, rejEv, 'req-rej1');
    assert.equal((await pbAdmin.collection('variacoes').getOne(varId)).estoque, stockBefore);

    // 6B: Pedido entregue hoje (ainda em período pending de 9 dias) + refund => anula em pending, zero saldo negativo!
    const { order: ordRef } = await placeOrder({ qty: 1, shippingCents: 0, paymentMethod: 'card' });
    const appEv = gatewayIdx.normalizeGatewayEvent('mercadopago', {
      id: 'MP-CARD-3001', status: 'approved', payment_method_id: 'visa', payment_type_id: 'credit_card',
      external_reference: ordRef.id, transaction_amount: 120, date_approved: new Date().toISOString(),
    });
    await webhookSvc.handleDropPaymentEvent(pbAdmin, appEv, 'req-card-app');
    await logisticsSvc.confirmDropOrderDelivery(pbAdmin, { id: 'admin' }, ordRef.id, { deliveredAt: new Date().toISOString() }, 'req-del');

    const wBeforeRef = await api('GET', '/drop/portal/wallet', anaToken);
    assert.ok(wBeforeRef.data.summary.pending_cents > 0);
    assert.equal(wBeforeRef.data.summary.negative_balance_cents, 0);

    const refEv = gatewayIdx.normalizeGatewayEvent('mercadopago', {
      id: 'MP-CARD-3001', status: 'refunded', payment_method_id: 'visa', payment_type_id: 'credit_card',
      external_reference: ordRef.id, transaction_amount: 120,
    });
    await webhookSvc.handleDropPaymentEvent(pbAdmin, refEv, 'req-card-ref');

    const wAfterRef = await api('GET', '/drop/portal/wallet', anaToken);
    assert.equal(wAfterRef.data.summary.pending_cents, 0);
    assert.equal(wAfterRef.data.summary.negative_balance_cents, 0);
  });

  test('7. Scheduler de rastreio (Etapa 5): respeita DROP_ENABLED em runtime e anti-sobreposição', async () => {
    const { runDropTrackingTick, dropTrackingScheduler } = await import(u('apps/api/src/services/drop/dropTrackingScheduler.js'));
    process.env.DROP_ENABLED = 'false';
    const rDisabled = await runDropTrackingTick(pbAdmin);
    assert.equal(rDisabled.skipped, true);
    assert.equal(rDisabled.reason, 'disabled');

    process.env.DROP_ENABLED = 'true';
    const rEnabled = await runDropTrackingTick(pbAdmin, {
      fetchTrackingFn: async () => ({ delivered: false, deliveredAt: null }),
    });
    assert.equal(rEnabled.skipped, false);
    assert.equal(dropTrackingScheduler.isRunning(), false);
  });
});
