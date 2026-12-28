/**
 * Suíte da Etapa 1 do Drop da Avante (PocketBase 0.38.0 real efêmero + Express real).
 * Testa:
 * - themeValidator (slug, cores WCAG AA, whitelist, anti-SVG)
 * - pb_hooks de imutabilidade (snapshots, ledger, audit, versões não-draft, sobreposição)
 * - Fluxo real: candidatura → aprovação Admin (+wallet +audit) → vitrine (nome, slug, cores, logo, banner)
 * - Isolamento multi-tenant (anti-IDOR)
 * - Regressão: pedido legado continua idêntico (drop_order=false)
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

const validatorUrl = pathToFileURL(path.join(root, 'apps/api/src/services/drop/themeValidator.js')).href;
const dropRouterUrl = pathToFileURL(path.join(root, 'apps/api/src/routes/drop/index.js')).href;
const adminDropRouterUrl = pathToFileURL(path.join(root, 'apps/api/src/routes/admin-drop.js')).href;

const { validateSlug, validateTheme, validateImageUpload, contrastRatio } = await import(validatorUrl);

// PNG 1x1 válido em base64 para testar upload real de logo e banner
const TINY_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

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
  throw new Error(`PocketBase não respondeu em ${url} dentro de ${timeoutMs}ms`);
}

// ------------------------------------------------------------
// 1. Testes unitários do themeValidator (puros)
// ------------------------------------------------------------
describe('Etapa 1 — themeValidator (unitário)', () => {
  test('validateSlug aceita válidos e bloqueia inválidos/reservados', () => {
    assert.equal(validateSlug('ana-lingerie').valid, true);
    assert.equal(validateSlug('ANA-01').normalized, 'ana-01');
    assert.equal(validateSlug('ab').valid, false);
    assert.equal(validateSlug('ana--loja').valid, false);
    assert.equal(validateSlug('-ana').valid, false);
    assert.equal(validateSlug('admin').valid, false);
    assert.equal(validateSlug('checkout').valid, false);
  });

  test('validateTheme aprova tema WCAG AA e rejeita baixo contraste ou campo extra', () => {
    assert.equal(validateTheme(VALID_THEME).valid, true);
    assert.ok(contrastRatio('#1a1a1a', '#fffaf5') >= 4.5);

    const lowContrast = validateTheme({ ...VALID_THEME, text: '#cccccc', background: '#ffffff' });
    assert.equal(lowContrast.valid, false);
    assert.ok(lowContrast.suggestions.length > 0);

    const extraField = validateTheme({ ...VALID_THEME, customHtml: '<script>alert(1)</script>' });
    assert.equal(extraField.valid, false);
  });

  test('validateImageUpload aceita PNG/JPEG/WebP e bloqueia SVG e tamanho excessivo', () => {
    assert.equal(validateImageUpload({ mimeType: 'image/png', sizeBytes: 1024, maxBytes: 2097152, fieldName: 'logo' }).valid, true);
    assert.equal(validateImageUpload({ mimeType: 'image/svg+xml', sizeBytes: 512, maxBytes: 2097152, fieldName: 'logo' }).valid, false);
    assert.equal(validateImageUpload({ mimeType: 'image/png', sizeBytes: 3 * 1024 * 1024, maxBytes: 2097152, fieldName: 'logo' }).valid, false);
  });
});

// ------------------------------------------------------------
// 2. Testes reais de integração contra PocketBase 0.38.0 + Express
// ------------------------------------------------------------
describe('Etapa 1 — PocketBase real (imutabilidade, identidade, vitrine, anti-IDOR, legado)', () => {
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
  let biaToken;
  let anaResellerId;
  let biaResellerId;
  let anaShowcaseId;

  before(async () => {
    originalPbUrl = process.env.POCKETBASE_URL;
    originalDropEnabled = process.env.DROP_ENABLED;

    const pbBin = path.join(root, 'apps/pocketbase', process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase');
    assert.equal(fs.existsSync(pbBin), true, `Binário PocketBase não encontrado em ${pbBin}`);

    pbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avante-drop-s1-'));
    const pbPort = await getFreePort();
    pbUrl = `http://127.0.0.1:${pbPort}`;

    const pbEnv = {
      ...process.env,
      PB_SUPERUSER_EMAIL: 'superuser@avante.local',
      PB_SUPERUSER_PASSWORD: 'SuperPassword123!',
    };

    pbProc = spawn(pbBin, [
      'serve',
      `--http=127.0.0.1:${pbPort}`,
      `--dir=${pbDir}`,
      `--migrationsDir=${path.join(root, 'apps/pocketbase/pb_migrations')}`,
      `--hooksDir=${path.join(root, 'apps/pocketbase/pb_hooks')}`,
    ], { env: pbEnv, stdio: 'pipe' });

    await waitForPb(pbUrl);

    process.env.POCKETBASE_URL = pbUrl;
    process.env.DROP_ENABLED = 'true';

    pbAdmin = new PocketBase(pbUrl);
    pbAdmin.autoCancellation(false);
    await pbAdmin.collection('_superusers').authWithPassword('superuser@avante.local', 'SuperPassword123!');

    // Cria 1 admin em `usuarios` e 2 usuárias em `users`
    const adminRec = await pbAdmin.collection('usuarios').create({
      email: 'gestor-drop@avante.local',
      password: 'AdminPassword123!',
      passwordConfirm: 'AdminPassword123!',
      nome: 'Gestor Drop',
    });
    assert.ok(adminRec.id);
    const tmpAdmin = new PocketBase(pbUrl);
    await tmpAdmin.collection('usuarios').authWithPassword('gestor-drop@avante.local', 'AdminPassword123!');
    adminToken = tmpAdmin.authStore.token;

    await pbAdmin.collection('users').create({
      email: 'ana@revenda.local',
      password: 'UserPassword123!',
      passwordConfirm: 'UserPassword123!',
      name: 'Ana Revendedora',
    });
    const tmpAna = new PocketBase(pbUrl);
    await tmpAna.collection('users').authWithPassword('ana@revenda.local', 'UserPassword123!');
    anaToken = tmpAna.authStore.token;

    await pbAdmin.collection('users').create({
      email: 'bia@revenda.local',
      password: 'UserPassword123!',
      passwordConfirm: 'UserPassword123!',
      name: 'Bia Revendedora',
    });
    const tmpBia = new PocketBase(pbUrl);
    await tmpBia.collection('users').authWithPassword('bia@revenda.local', 'UserPassword123!');
    biaToken = tmpBia.authStore.token;

    // Importa routers após setar POCKETBASE_URL e injeta pbAdmin em req.pb
    const { default: dropRouter } = await import(dropRouterUrl);
    const { default: adminDropRouter } = await import(adminDropRouterUrl);

    const app = express();
    app.use(express.json({ limit: '10mb' }));
    app.use((req, res, next) => { req.pb = pbAdmin; next(); });
    app.use('/drop', dropRouter);
    app.use('/admin/drop', adminDropRouter);
    app.use((err, req, res, next) => {
      void next;
      res.status(err.status || 500).json({ error: err.message });
    });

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

  test('Candidatura de revendedoras, bloqueio pré-aprovação e aprovação Admin (+ wallet + audit)', async () => {
    const rAna = await fetch(`${apiBase}/drop/portal/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ person_type: 'PF', full_name: 'Ana Silva', document: '12345678901' }),
    });
    assert.equal(rAna.status, 201);
    const anaData = await rAna.json();
    anaResellerId = anaData.id;
    assert.equal(anaData.status, 'pending');

    // Candidatura duplicada → 409
    const rDup = await fetch(`${apiBase}/drop/portal/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ person_type: 'PF', full_name: 'Ana Silva', document: '12345678901' }),
    });
    assert.equal(rDup.status, 409);

    // Antes de aprovar, não acessa /showcase → 403
    const rBlocked = await fetch(`${apiBase}/drop/portal/showcase`, {
      headers: { Authorization: `Bearer ${anaToken}` },
    });
    assert.equal(rBlocked.status, 403);

    // Bia se candidata também
    const rBia = await fetch(`${apiBase}/drop/portal/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${biaToken}` },
      body: JSON.stringify({ person_type: 'PJ', full_name: 'Bia Moda', legal_name: 'Bia Ltda', document: '12345678000199' }),
    });
    assert.equal(rBia.status, 201);
    biaResellerId = (await rBia.json()).id;

    // Admin lista pendentes
    const rList = await fetch(`${apiBase}/admin/drop/resellers?status=pending`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(rList.status, 200);
    const listBody = await rList.json();
    assert.equal(listBody.items.length, 2);

    // Admin aprova Ana e Bia
    for (const id of [anaResellerId, biaResellerId]) {
      const rDec = await fetch(`${apiBase}/admin/drop/resellers/${id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ decision: 'approve', reason: 'Aprovada no piloto local' }),
      });
      assert.equal(rDec.status, 200);
      const decBody = await rDec.json();
      assert.equal(decBody.status, 'approved');
      assert.equal(decBody.drop_enabled, true);
    }

    // Wallet da Ana foi criada automaticamente
    const wallet = await pbAdmin.collection('drop_wallets').getFirstListItem(
      pbAdmin.filter('reseller = {:r}', { r: anaResellerId })
    );
    assert.equal(wallet.currency, 'BRL');
    assert.equal(wallet.status, 'active');

    // Bloqueio obrigatório de Termos de Parceria antes de qualquer ação na Central
    const rNoTerms = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ slug: 'ana-blocked', display_name: 'Ana', theme_json: VALID_THEME }),
    });
    assert.equal(rNoTerms.status, 403);
    assert.equal((await rNoTerms.json()).code, 'TERMS_NOT_ACCEPTED');

    // Tentativa de aceitar sem rolar até o final é rejeitada (422)
    const rNotScrolled = await fetch(`${apiBase}/drop/portal/terms/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ version: '2027-01-v1', scrolledToEnd: false }),
    });
    assert.equal(rNotScrolled.status, 422);

    // Ana e Bia leem até o final e aceitam os Termos (imutável + bloqueado)
    for (const tok of [anaToken, biaToken]) {
      const rAcc = await fetch(`${apiBase}/drop/portal/terms/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ version: '2027-01-v1', scrolledToEnd: true }),
      });
      assert.equal(rAcc.status, 201);
      const accBody = await rAcc.json();
      assert.equal(accBody.accepted, true);
      assert.equal(accBody.locked, true);
    }

    // Admin desbloqueia os Termos da Ana -> volta a bloquear até novo aceite -> Ana reaceita
    const rUnlock = await fetch(`${apiBase}/admin/drop/resellers/${anaResellerId}/unlock-terms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: 'Teste de desbloqueio pelo Admin' }),
    });
    assert.equal(rUnlock.status, 200);
    const rBlockedAgain = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ slug: 'ana-blocked-2', display_name: 'Ana', theme_json: VALID_THEME }),
    });
    assert.equal(rBlockedAgain.status, 403);
    const rReAccept = await fetch(`${apiBase}/drop/portal/terms/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({ version: '2027-01-v1', scrolledToEnd: true }),
    });
    assert.equal(rReAccept.status, 201);
  });

  test('Vitrine (nome, slug, cores WCAG AA, logo, banner), validações e proteção anti-IDOR', async () => {
    // Ana cria vitrine válida
    const rAnaSc = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({
        slug: 'ana-lingerie',
        display_name: 'Ana Intimate Store',
        description: 'Curadoria exclusiva',
        theme_json: VALID_THEME,
        contact_json: { whatsapp: '22999990000', city: 'Nova Friburgo', state: 'RJ' },
      }),
    });
    assert.equal(rAnaSc.status, 200);
    const anaSc = await rAnaSc.json();
    anaShowcaseId = anaSc.showcase.id;
    assert.equal(anaSc.showcase.slug, 'ana-lingerie');
    assert.equal(anaSc.settings.display_name, 'Ana Intimate Store');

    // Bia tenta slug reservado → 422
    const rRes = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${biaToken}` },
      body: JSON.stringify({ slug: 'admin', display_name: 'Fake', theme_json: VALID_THEME }),
    });
    assert.equal(rRes.status, 422);

    // Bia tenta slug duplicado → 409
    const rDupSlug = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${biaToken}` },
      body: JSON.stringify({ slug: 'ana-lingerie', display_name: 'Copia', theme_json: VALID_THEME }),
    });
    assert.equal(rDupSlug.status, 409);

    // Bia tenta contraste inválido → 422
    const rBadTheme = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${biaToken}` },
      body: JSON.stringify({
        slug: 'bia-store',
        display_name: 'Bia Store',
        theme_json: { ...VALID_THEME, text: '#eeeeee', background: '#ffffff' },
      }),
    });
    assert.equal(rBadTheme.status, 422);

    // Anti-IDOR: Bia envia reseller/showcase da Ana no body → servidor ignora e grava só para Bia
    const rIdor = await fetch(`${apiBase}/drop/portal/showcase`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${biaToken}` },
      body: JSON.stringify({
        reseller: anaResellerId,
        showcase: anaShowcaseId,
        slug: 'bia-store',
        display_name: 'Bia Store Oficial',
        theme_json: VALID_THEME,
      }),
    });
    assert.equal(rIdor.status, 200);
    const biaSc = await rIdor.json();
    assert.equal(biaSc.showcase.reseller, biaResellerId);
    assert.notEqual(biaSc.showcase.id, anaShowcaseId);

    // Confirma que a vitrine da Ana permanece intacta
    const rAnaCheck = await fetch(`${apiBase}/drop/portal/showcase`, {
      headers: { Authorization: `Bearer ${anaToken}` },
    });
    const anaCheck = await rAnaCheck.json();
    assert.equal(anaCheck.settings.display_name, 'Ana Intimate Store');

    // Upload real de logo e banner (PNG válido)
    for (const field of ['logo', 'banner']) {
      const rMedia = await fetch(`${apiBase}/drop/portal/showcase/media`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
        body: JSON.stringify({
          field,
          mimeType: 'image/png',
          filename: `${field}.png`,
          dataBase64: TINY_PNG_B64,
        }),
      });
      assert.equal(rMedia.status, 200);
      const mediaBody = await rMedia.json();
      assert.ok(mediaBody[field], `Campo ${field} deveria conter o nome do arquivo salvo no PocketBase`);
    }

    // Upload de SVG bloqueado (XSS) → 422
    const rSvg = await fetch(`${apiBase}/drop/portal/showcase/media`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anaToken}` },
      body: JSON.stringify({
        field: 'logo',
        mimeType: 'image/svg+xml',
        filename: 'evil.svg',
        dataBase64: Buffer.from('<svg onload=alert(1)></svg>').toString('base64'),
      }),
    });
    assert.equal(rSvg.status, 422);
  });

  test('pb_hooks bloqueiam update/delete em audit, ledger, snapshots e sobreposição de regras', async () => {
    // 1. drop_audit_logs imutável
    const logs = await pbAdmin.collection('drop_audit_logs').getList(1, 1);
    assert.ok(logs.items.length > 0);
    const logId = logs.items[0].id;
    await assert.rejects(() => pbAdmin.collection('drop_audit_logs').update(logId, { action: 'tampered' }), /403|immutable/i);
    await assert.rejects(() => pbAdmin.collection('drop_audit_logs').delete(logId), /403|immutable/i);

    // 2. drop_ledger_entries imutável
    const wallet = await pbAdmin.collection('drop_wallets').getFirstListItem(
      pbAdmin.filter('reseller = {:r}', { r: anaResellerId })
    );
    const entry = await pbAdmin.collection('drop_ledger_entries').create({
      wallet: wallet.id,
      showcase: anaShowcaseId,
      entry_type: 'sale_result',
      direction: 'credit',
      amount: 1500,
      status: 'pending',
      idempotency_key: 'test-immutability-1',
    });
    await assert.rejects(() => pbAdmin.collection('drop_ledger_entries').update(entry.id, { amount: 9999 }), /403|immutable/i);
    await assert.rejects(() => pbAdmin.collection('drop_ledger_entries').delete(entry.id), /403|immutable/i);

    // 3. drop_price_rule_versions: imutável após draft + trava de sobreposição
    const rule = await pbAdmin.collection('drop_price_rules').create({
      scope_type: 'showcase',
      scope_ref: '',
      showcase: anaShowcaseId,
      priority: 10,
    });
    const v1 = await pbAdmin.collection('drop_price_rule_versions').create({
      rule: rule.id,
      version: 1,
      calculation_type: 'markup',
      value: 0.5,
      valid_from: '2026-12-01 00:00:00.000Z',
      valid_until: '2026-12-31 23:59:59.000Z',
      status: 'draft',
    });
    // Em draft pode editar value
    const v1Edited = await pbAdmin.collection('drop_price_rule_versions').update(v1.id, { value: 0.6 });
    assert.equal(v1Edited.value, 0.6);

    // Transição draft -> active permitida
    const v1Active = await pbAdmin.collection('drop_price_rule_versions').update(v1.id, { status: 'active' });
    assert.equal(v1Active.status, 'active');

    // Após active, tentar alterar value → rejeitado (400/403); tentar delete → 403
    await assert.rejects(() => pbAdmin.collection('drop_price_rule_versions').update(v1.id, { value: 0.9 }), /403|400|cannot be modified|Failed to update/i);
    await assert.rejects(() => pbAdmin.collection('drop_price_rule_versions').delete(v1.id), /403|immutable/i);

    // Segunda versão sobreposta na mesma regra → rejeitada (400)
    await assert.rejects(
      () => pbAdmin.collection('drop_price_rule_versions').create({
        rule: rule.id,
        version: 2,
        calculation_type: 'markup',
        value: 0.7,
        valid_from: '2026-12-15 00:00:00.000Z',
        valid_until: '2027-01-15 00:00:00.000Z',
        status: 'active',
      }),
      /400|Overlapping|Failed to create/i
    );
  });

  test('Regressão: pedido legado criado sem campos Drop continua idêntico (drop_order=false)', async () => {
    const legacy = await pbAdmin.collection('pedidos').create({
      numero_pedido: 'PED-LEGACY-TEST-1',
      cliente_nome: 'Cliente Varejo Teste',
      cliente_email: 'cliente@varejo.local',
      data_pedido: new Date().toISOString(),
      status: 'pendente',
      valor_total: 129.9,
      endereco_entrega: 'Rua Teste 100',
      cidade: 'Nova Friburgo',
      estado: 'RJ',
      cep: '28600-000',
      itens: [{ variacao_id: 'var_legacy_1', nome: 'Conjunto Renda', quantidade: 1, preco: 129.9 }],
    });
    assert.equal(legacy.drop_order, false);
    assert.equal(legacy.drop_showcase, '');
    assert.equal(legacy.drop_reseller, '');
  });
});
