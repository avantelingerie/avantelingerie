/**
 * Suíte da Etapa 2A do Drop da Avante (Motor de Preço, price_token JWT, Catálogo e Moderação).
 * Roda testes unitários puros + integração real contra PocketBase 0.38.0 efêmero + Express real.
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

const engineUrl = pathToFileURL(path.join(root, 'apps/api/src/services/drop/pricingEngine.js')).href;
const tokenUrl = pathToFileURL(path.join(root, 'apps/api/src/services/drop/priceTokenService.js')).href;
const dropRouterUrl = pathToFileURL(path.join(root, 'apps/api/src/routes/drop/index.js')).href;
const adminDropRouterUrl = pathToFileURL(path.join(root, 'apps/api/src/routes/admin-drop.js')).href;

const { resolvePrice, halfUp, toCents } = await import(engineUrl);
const { signPriceToken, verifyPriceToken } = await import(tokenUrl);

const VALID_THEME = {
  primary: '#8b1538',
  accent: '#d4af37',
  background: '#fffaf5',
  text: '#1a1a1a',
  layout: 'grid-3',
  font: 'serif-classic',
  radius: 'md',
};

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
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`PocketBase não respondeu em ${url}`);
}

// ------------------------------------------------------------
// 1. Testes unitários do pricingEngine.js (tabela de casos)
// ------------------------------------------------------------
describe('Etapa 2A — pricingEngine.js (unitário)', () => {
  test('halfUp e toCents convertem e arredondam corretamente', () => {
    assert.equal(halfUp(10.5), 11);
    assert.equal(halfUp(10.49), 10);
    assert.equal(toCents(49.9), 4990);
    assert.equal(toCents(19.99), 1999);
  });

  test('markup, margin, fixed_price e nunca resultado negativo', () => {
    const mk = resolvePrice({
      basePriceCents: 4000,
      showcaseId: 'sc1',
      rules: [{
        id: 'r1', scope_type: 'showcase', scope_ref: 'sc1', showcase: 'sc1', priority: 1,
        versions: [{ id: 'v1', version: 1, status: 'active', calculation_type: 'markup', value: 0.5 }],
      }],
    });
    assert.equal(mk.sale_price, 6000);
    assert.equal(mk.result_amount, 2000);
    assert.equal(mk.markup_pct, 0.5);
    assert.ok(Math.abs(mk.margin_pct - (2000 / 6000)) < 0.0001);

    const mg = resolvePrice({
      basePriceCents: 6000,
      showcaseId: 'sc1',
      rules: [{
        id: 'r2', scope_type: 'showcase', scope_ref: 'sc1', showcase: 'sc1', priority: 1,
        versions: [{ id: 'v2', version: 1, status: 'active', calculation_type: 'margin', value: 0.4 }],
      }],
    });
    assert.equal(mg.sale_price, 10000);
    assert.equal(mg.result_amount, 4000);
    assert.equal(mg.margin_pct, 0.4);

    // Preço fixo abaixo do custo-base é clampado no piso (>= base_price)
    const below = resolvePrice({
      basePriceCents: 5000,
      showcaseId: 'sc1',
      rules: [{
        id: 'r3', scope_type: 'showcase', scope_ref: 'sc1', showcase: 'sc1', priority: 1,
        versions: [{ id: 'v3', version: 1, status: 'active', calculation_type: 'fixed_price', value: 3000 }],
      }],
    });
    assert.equal(below.sale_price, 5000);
    assert.equal(below.result_amount, 0);
    assert.ok(below.warnings.includes('CLAMPED_TO_FLOOR'));
  });

  test('hierarquia de precedência: campaign > variant > product > category > showcase > platform', () => {
    const baseRules = [
      { id: 'plat', scope_type: 'platform', scope_ref: '', showcase: '', priority: 1, versions: [{ id: 'vp', version: 1, status: 'active', calculation_type: 'markup', value: 0.2 }] },
      { id: 'sc', scope_type: 'showcase', scope_ref: 'sc1', showcase: 'sc1', priority: 1, versions: [{ id: 'vs', version: 1, status: 'active', calculation_type: 'markup', value: 0.3 }] },
      { id: 'cat', scope_type: 'category', scope_ref: 'cat1', showcase: 'sc1', priority: 1, versions: [{ id: 'vc', version: 1, status: 'active', calculation_type: 'markup', value: 0.4 }] },
      { id: 'prod', scope_type: 'product', scope_ref: 'p1', showcase: 'sc1', priority: 1, versions: [{ id: 'vpr', version: 1, status: 'active', calculation_type: 'markup', value: 0.5 }] },
      { id: 'var', scope_type: 'variant', scope_ref: 'var1', showcase: 'sc1', priority: 1, versions: [{ id: 'vv', version: 1, status: 'active', calculation_type: 'markup', value: 0.6 }] },
    ];
    const rVar = resolvePrice({ basePriceCents: 10000, showcaseId: 'sc1', categoryId: 'cat1', productId: 'p1', variantId: 'var1', rules: baseRules });
    assert.equal(rVar.scope_type, 'variant');
    assert.equal(rVar.sale_price, 16000);

    const rProd = resolvePrice({ basePriceCents: 10000, showcaseId: 'sc1', categoryId: 'cat1', productId: 'p1', variantId: 'otherVar', rules: baseRules });
    assert.equal(rProd.scope_type, 'product');
    assert.equal(rProd.sale_price, 15000);

    const rCat = resolvePrice({ basePriceCents: 10000, showcaseId: 'sc1', categoryId: 'cat1', productId: 'otherP', variantId: 'otherVar', rules: baseRules });
    assert.equal(rCat.scope_type, 'category');
    assert.equal(rCat.sale_price, 14000);

    const rSc = resolvePrice({ basePriceCents: 10000, showcaseId: 'sc1', categoryId: 'otherCat', productId: 'otherP', variantId: 'otherVar', rules: baseRules });
    assert.equal(rSc.scope_type, 'showcase');
    assert.equal(rSc.sale_price, 13000);

    // Campanha global da Avante vence todas
    const withCampaign = [
      ...baseRules,
      { id: 'camp', scope_type: 'platform', scope_ref: '', showcase: '', priority: 1, versions: [{ id: 'vcamp', version: 1, status: 'active', calculation_type: 'campaign', value: 11990 }] },
    ];
    const rCamp = resolvePrice({ basePriceCents: 10000, showcaseId: 'sc1', categoryId: 'cat1', productId: 'p1', variantId: 'var1', rules: withCampaign });
    assert.equal(rCamp.calculation_type, 'campaign');
    assert.equal(rCamp.sale_price, 11990);
  });

  test('clamp piso/teto e alerta ABOVE_RECOMMENDED', () => {
    const res = resolvePrice({
      basePriceCents: 5000,
      showcaseId: 'sc1',
      platformFloorCents: 6500,
      platformCeilingCents: 12000,
      recommendedPriceCents: 9000,
      rules: [{
        id: 'r1', scope_type: 'showcase', scope_ref: 'sc1', showcase: 'sc1', priority: 1,
        versions: [{ id: 'v1', version: 1, status: 'active', calculation_type: 'fixed_price', value: 15000 }],
      }],
    });
    assert.equal(res.sale_price, 12000);
    assert.ok(res.warnings.includes('CLAMPED_TO_CEILING'));
    assert.ok(res.warnings.includes('ABOVE_RECOMMENDED'));
  });
});

// ------------------------------------------------------------
// 2. Testes unitários do priceTokenService.js
// ------------------------------------------------------------
describe('Etapa 2A — priceTokenService.js (HMAC-SHA256)', () => {
  test('assina, valida, rejeita adulterado e rejeita expirado', () => {
    const token = signPriceToken({ sid: 'sc1', vid: 'v1', sale_price: 8990 }, { ttlSeconds: 60, secret: 'sec1' });
    const decoded = verifyPriceToken(token, { secret: 'sec1' });
    assert.equal(decoded.sale_price, 8990);

    // Adulterado
    const tampered = `${token.slice(0, -2)}xx`;
    assert.throws(() => verifyPriceToken(tampered, { secret: 'sec1' }), /INVALID_PRICE_TOKEN/);

    // Expirado
    assert.throws(() => verifyPriceToken(token, { secret: 'sec1', nowMs: Date.now() + 120_000 }), /EXPIRED_PRICE_TOKEN/);
  });
});

// ------------------------------------------------------------
// 3. Integração real contra PocketBase 0.38.0 + Express
// ------------------------------------------------------------
describe('Etapa 2A — PocketBase real (catálogo, paridade simulador == catálogo, anti-Mimos, moderação)', () => {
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
  let catId;
  let prodEligibleId;
  let prodInactiveId;
  let varEligibleId;

  before(async () => {
    originalPbUrl = process.env.POCKETBASE_URL;
    originalDropEnabled = process.env.DROP_ENABLED;

    const pbBin = path.join(root, 'apps/pocketbase', process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase');
    pbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avante-drop-s2-'));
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

    // Cria admin + usuária Ana
    await pbAdmin.collection('usuarios').create({
      email: 'admin-s2@avante.local', password: 'AdminPassword123!', passwordConfirm: 'AdminPassword123!', nome: 'Admin S2',
    });
    const tmpAdmin = new PocketBase(pbUrl);
    await tmpAdmin.collection('usuarios').authWithPassword('admin-s2@avante.local', 'AdminPassword123!');
    adminToken = tmpAdmin.authStore.token;

    await pbAdmin.collection('users').create({
      email: 'ana-s2@revenda.local', password: 'UserPassword123!', passwordConfirm: 'UserPassword123!', name: 'Ana S2',
    });
    const tmpAna = new PocketBase(pbUrl);
    await tmpAna.collection('users').authWithPassword('ana-s2@revenda.local', 'UserPassword123!');
    anaToken = tmpAna.authStore.token;

    // Cria categoria, produto elegível + variação, e produto inativo
    const cat = await pbAdmin.collection('categorias').create({ nome: 'Conjuntos', slug: 'conjuntos-s2', ativo: true });
    catId = cat.id;

    const prodOk = await pbAdmin.collection('products').create({
      name: 'Conjunto Renda Luxo', price: 119.9, price_wholesale: 55.0, categoria_id: catId, status: true,
    });
    prodEligibleId = prodOk.id;

    const varOk = await pbAdmin.collection('variacoes').create({
      produto_id: prodEligibleId, cor: 'Preto', tamanho: 'M', sku: 'S2-CONJ-M', estoque: 15, status: true, preco: 119.9, preco_atacado: 55.0,
    });
    varEligibleId = varOk.id;

    const prodOff = await pbAdmin.collection('products').create({
      name: 'Produto Inativo Teste', price: 80, categoria_id: catId, status: false,
    });
    prodInactiveId = prodOff.id;

    const { default: dropRouter } = await import(dropRouterUrl);
    const { default: adminDropRouter } = await import(adminDropRouterUrl);

    const app = express();
    app.use(express.json({ limit: '10mb' }));
    app.use((req, res, next) => { req.pb = pbAdmin; next(); });
    app.use('/drop', dropRouter);
    app.use('/admin/drop', adminDropRouter);
    app.use((err, req, res, next) => { void next; res.status(err.status || 500).json({ error: err.message }); });

    await new Promise((resolve) => { apiServer = app.listen(0, '127.0.0.1', resolve); });
    apiBase = `http://127.0.0.1:${apiServer.address().port}`;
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

  test('Fluxo completo: preco_drop + piso plataforma + regra revendedora + simulador == catálogo + moderação', async () => {
    // 1. Ana se candidata, Admin aprova, Ana cria vitrine
    const rApply = await fetch(`${apiBase}/drop/portal/apply`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ person_type: 'PF', full_name: 'Ana S2', document: '12345678901' }),
    });
    const resellerId = (await rApply.json()).id;

    await fetch(`${apiBase}/admin/drop/resellers/${resellerId}/decision`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision: 'approve', reason: 'Ok' }),
    });
    await fetch(`${apiBase}/drop/portal/terms/accept`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ version: '2027-01-v1', scrolledToEnd: true }),
    });

    const rSc = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ slug: 'ana-s2', display_name: 'Ana S2 Boutique', theme_json: VALID_THEME }),
    });
    anaShowcaseId = (await rSc.json()).showcase.id;

    // 2. Antes de publicar, rota pública retorna 404 (não vaza vitrine em draft)
    assert.equal((await fetch(`${apiBase}/drop/showcases/resolve?slug=ana-s2`)).status, 404);
    assert.equal((await fetch(`${apiBase}/drop/catalog?slug=ana-s2`)).status, 404);

    // 3. Admin define preco_drop = R$ 50,00 (5000 centavos) na variação + regra plataforma com piso R$ 75,00 (7500)
    const rDp = await fetch(`${apiBase}/admin/drop/variants/${varEligibleId}/drop-price`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ preco_drop: 50.0 }),
    });
    assert.equal(rDp.status, 200);

    const rPlatRule = await fetch(`${apiBase}/admin/drop/price-rules`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        scope_type: 'platform', calculation_type: 'markup', value: 0.6,
        min_price: 7500, max_price: 15000, activateNow: true, reason: 'Piso/teto oficial',
      }),
    });
    assert.equal(rPlatRule.status, 201);

    // 4. Revendedora tenta criar regra de plataforma → 403
    const rForbid = await fetch(`${apiBase}/drop/portal/pricing`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ scope_type: 'platform', calculation_type: 'markup', value: 0.1, activateNow: true }),
    });
    assert.equal(rForbid.status, 403);

    // 5. Revendedora cria regra global da loja (markup +100% = R$ 100,00)
    const rMyRule = await fetch(`${apiBase}/drop/portal/pricing`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ scope_type: 'showcase', calculation_type: 'markup', value: 1.0, activateNow: true, reason: 'Minha margem padrão' }),
    });
    assert.equal(rMyRule.status, 201);

    // 6. Revendedora tenta publicar produto inativo → 422; publica elegível → 200
    const rInact = await fetch(`${apiBase}/drop/portal/catalog`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ productId: prodInactiveId, status: 'active' }),
    });
    assert.equal(rInact.status, 422);

    const rPub = await fetch(`${apiBase}/drop/portal/catalog`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ productId: prodEligibleId, status: 'active', sort_order: 1 }),
    });
    assert.equal(rPub.status, 200);

    // 7. Ana envia vitrine para revisão e Admin publica
    const rSub = await fetch(`${apiBase}/drop/portal/showcase/submit`, {
      method: 'POST', headers: { Authorization: `Bearer ${anaToken}` },
    });
    assert.equal(rSub.status, 200);
    assert.equal((await rSub.json()).status, 'in_review');

    const rMod = await fetch(`${apiBase}/admin/drop/showcases/${anaShowcaseId}/moderate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ action: 'publish', reason: 'Vitrine aprovada' }),
    });
    assert.equal(rMod.status, 200);
    assert.equal((await rMod.json()).status, 'published');

    // 8. Teste de PARIDADE: simulador == catálogo público + price_token válido!
    const rSim = await fetch(`${apiBase}/drop/portal/pricing/simulate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ variantId: varEligibleId }),
    });
    assert.equal(rSim.status, 200);
    const sim = await rSim.json();
    assert.equal(sim.sale_price, 10000);
    assert.equal(sim.result_amount, 5000);

    const rCat = await fetch(`${apiBase}/drop/catalog?slug=ana-s2`);
    assert.equal(rCat.status, 200);
    const cat = await rCat.json();
    assert.equal(cat.items.length, 1);
    const pubVar = cat.items[0].variants[0];
    assert.equal(pubVar.sale_price, sim.sale_price); // PARIDADE EXATA!
    const decoded = verifyPriceToken(pubVar.price_token);
    assert.equal(decoded.sale_price, 10000);
    assert.equal(decoded.sid, anaShowcaseId);
  });
});
