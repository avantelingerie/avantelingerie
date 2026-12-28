/**
 * Suíte da Etapa 6 (Fase 2) do Drop da Avante:
 * 1) Configurações de Domínio Próprio & Parceria Hostinger em drop_platform_settings
 * 2) Validação de domínio (bloqueia Avante/localhost/protocolo; aceita domínio válido)
 * 3) Elegibilidade por meta mínima de vendas aprovadas + bloqueio quando desligado
 * 4) Solicitação assistida e self-service, unicidade de domínio, verificação DNS (resolver injetado)
 * 5) Automação 1-Clique Hostinger (sem token retorna missing_token + whatsapp_text; com mock 200 ativa)
 * 6) Endpoint Caddy On-Demand TLS (200 somente para ativo + vitrine publicada; 403 nos demais; 404 com DROP_ENABLED=false)
 * 7) Resolução pública por host (GET /drop/showcases/resolve?host=...)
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
const domainSvcUrl = pathToFileURL(path.join(root, 'apps/api/src/services/drop/customDomainService.js')).href;
const hostingerSvcUrl = pathToFileURL(path.join(root, 'apps/api/src/services/drop/hostingerDnsService.js')).href;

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
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`PocketBase não respondeu em ${url}`);
}

describe('Etapa 6 (Fase 2) — Domínio Próprio, Hostinger 1-Clique & Caddy On-Demand TLS', () => {
  let pbProc;
  let pbDir;
  let pbUrl;
  let pbAdmin;
  let apiServer;
  let apiBase;
  let originalPbUrl;
  let originalDropEnabled;
  let originalHostingerToken;

  let adminToken;
  let adminUser;
  let anaToken;
  let anaReseller;
  let anaShowcase;
  let biaToken;

  let domainSvc;
  let hostingerSvc;

  before(async () => {
    originalPbUrl = process.env.POCKETBASE_URL;
    originalDropEnabled = process.env.DROP_ENABLED;
    originalHostingerToken = process.env.HOSTINGER_API_TOKEN;

    pbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avante-drop-s6-'));
    const pbPort = await getFreePort();
    pbUrl = `http://127.0.0.1:${pbPort}`;

    const pbBin = path.join(root, 'apps/pocketbase', process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase');
    pbProc = spawn(pbBin, [
      'serve',
      `--http=127.0.0.1:${pbPort}`,
      `--dir=${pbDir}`,
      `--migrationsDir=${path.join(root, 'apps/pocketbase/pb_migrations')}`,
      `--hooksDir=${path.join(root, 'apps/pocketbase/pb_hooks')}`,
    ], {
      env: { ...process.env, PB_SUPERUSER_EMAIL: 'superuser@avante.local', PB_SUPERUSER_PASSWORD: 'SuperPassword123!' },
      stdio: 'ignore',
    });

    await waitForPb(pbUrl);

    pbAdmin = new PocketBase(pbUrl);
    pbAdmin.autoCancellation(false);
    await pbAdmin.collection('_superusers').authWithPassword('superuser@avante.local', 'SuperPassword123!');

    process.env.POCKETBASE_URL = pbUrl;
    process.env.DROP_ENABLED = 'true';
    delete process.env.HOSTINGER_API_TOKEN;

    const { default: dropRouter } = await import(dropRouterUrl);
    const { default: adminDropRouter } = await import(adminDropRouterUrl);
    domainSvc = await import(domainSvcUrl);
    hostingerSvc = await import(hostingerSvcUrl);

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { req.pb = pbAdmin; next(); });
    app.use('/drop', dropRouter);
    app.use('/admin/drop', adminDropRouter);
    app.use((err, _req, res, _next) => {
      res.status(err.status || 500).json({ error: err.message });
    });

    const apiPort = await getFreePort();
    apiServer = await new Promise((resolve) => {
      const s = app.listen(apiPort, '127.0.0.1', () => resolve(s));
    });
    apiBase = `http://127.0.0.1:${apiPort}`;

    // Cria admin (coleção usuarios) + 2 revendedoras aprovadas com vitrines publicadas
    adminUser = await pbAdmin.collection('usuarios').create({
      email: 'gestor@avante.local',
      password: 'Password123!',
      passwordConfirm: 'Password123!',
      nome: 'Gestor Avante',
      role: 'admin',
    });
    const pbAdminAuth = new PocketBase(pbUrl);
    await pbAdminAuth.collection('usuarios').authWithPassword('gestor@avante.local', 'Password123!');
    adminToken = pbAdminAuth.authStore.token;

    const createReseller = async (email, name, slug) => {
      const user = await pbAdmin.collection('users').create({
        email,
        password: 'Password123!',
        passwordConfirm: 'Password123!',
        name,
      });
      const reseller = await pbAdmin.collection('drop_resellers').create({
        user: user.id,
        person_type: 'PF',
        full_name: name,
        document_last4: '1234',
        status: 'approved',
        drop_enabled: true,
        terms_locked: true,
        terms_accepted_version: '2027-01-v1',
        terms_accepted_at: new Date().toISOString(),
      });
      const showcase = await pbAdmin.collection('drop_showcases').create({
        reseller: reseller.id,
        slug,
        status: 'published',
      });
      await pbAdmin.collection('drop_showcase_settings').create({
        showcase: showcase.id,
        display_name: name,
        theme_json: VALID_THEME,
      });
      const pbUser = new PocketBase(pbUrl);
      await pbUser.collection('users').authWithPassword(email, 'Password123!');
      return { token: pbUser.authStore.token, reseller, showcase };
    };

    const ana = await createReseller('ana.domain@test.local', 'Ana Boutique', 'ana-domain');
    anaToken = ana.token;
    anaReseller = ana.reseller;
    anaShowcase = ana.showcase;

    const bia = await createReseller('bia.domain@test.local', 'Bia Store', 'bia-domain');
    biaToken = bia.token;
  });

  after(async () => {
    if (apiServer) await new Promise((r) => apiServer.close(r));
    if (pbProc) {
      pbProc.kill();
      await new Promise((r) => setTimeout(r, 250));
    }
    if (pbDir) {
      try { fs.rmSync(pbDir, { recursive: true, force: true }); } catch { /* Windows SQLite lock */ }
    }
    if (originalPbUrl === undefined) delete process.env.POCKETBASE_URL; else process.env.POCKETBASE_URL = originalPbUrl;
    if (originalDropEnabled === undefined) delete process.env.DROP_ENABLED; else process.env.DROP_ENABLED = originalDropEnabled;
    if (originalHostingerToken === undefined) delete process.env.HOSTINGER_API_TOKEN; else process.env.HOSTINGER_API_TOKEN = originalHostingerToken;
  });

  const api = async (method, urlPath, { token, body } = {}) => {
    const res = await fetch(`${apiBase}${urlPath}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* empty */ }
    return { status: res.status, json, text };
  };

  test('1. Validação de domínio e splitDomain bloqueiam domínios proibidos e aceitam válidos', () => {
    assert.equal(domainSvc.normalizeAndValidateDomain('  WWW.LojaAna.com.br '), 'lojaana.com.br');
    assert.deepEqual(hostingerSvc.splitDomain('lojaana.com.br'), { rootDomain: 'lojaana.com.br', subdomain: '' });
    assert.deepEqual(hostingerSvc.splitDomain('shop.lojaana.com.br'), { rootDomain: 'lojaana.com.br', subdomain: 'shop' });
    assert.throws(() => domainSvc.normalizeAndValidateDomain('https://lojaana.com.br'), /sem https/);
    assert.throws(() => domainSvc.normalizeAndValidateDomain('avantelingerie.com.br'), /Avante/);
    assert.throws(() => domainSvc.normalizeAndValidateDomain('sub.avantelingerie.com.br'), /Avante/);
    assert.throws(() => domainSvc.normalizeAndValidateDomain('localhost'), /inválido/);
    assert.throws(() => domainSvc.normalizeAndValidateDomain('127.0.0.1'), /inválido/);
  });

  test('2. Configs em drop_platform_settings validam URL https:// e bloqueiam domínio quando desligado', async () => {
    // Desligado por padrão => portal.domain retorna enabled=false e POST retorna 403
    const st0 = await api('GET', '/drop/portal/domain', { token: anaToken });
    assert.equal(st0.status, 200);
    assert.equal(st0.json.enabled, false);

    const blocked = await api('POST', '/drop/portal/domain', {
      token: anaToken,
      body: { domain: 'ana-lingerie.com.br', mode: 'assisted' },
    });
    assert.equal(blocked.status, 403);

    // URL não-https deve falhar 422
    const badUrl = await api('PUT', '/admin/drop/settings', {
      token: adminToken,
      body: { hostinger_affiliate_url: 'http://hostinger.com.br/ref' },
    });
    assert.equal(badUrl.status, 422);

    // Habilita com meta de 1 venda aprovada + link Hostinger + alvo DNS IPv4
    const saved = await api('PUT', '/admin/drop/settings', {
      token: adminToken,
      body: {
        custom_domain_enabled: true,
        hostinger_affiliate_url: 'https://hostinger.com.br/?REFERRALCODE=AVANTE',
        custom_domain_min_orders: 1,
        custom_domain_dns_target: '72.60.10.20',
      },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.custom_domain_enabled, true);
    assert.equal(saved.json.custom_domain_min_orders, 1);

    // Sem venda aprovada ainda => elegibilidade bloqueada (403)
    const st1 = await api('GET', '/drop/portal/domain', { token: anaToken });
    assert.equal(st1.json.eligible, false);
    assert.equal(st1.json.missing_orders, 1);

    const blockedSales = await api('POST', '/drop/portal/domain', {
      token: anaToken,
      body: { domain: 'ana-lingerie.com.br', mode: 'assisted' },
    });
    assert.equal(blockedSales.status, 403);

    // Zera meta para 0 => liberado para todas
    const open = await api('PUT', '/admin/drop/settings', {
      token: adminToken,
      body: { custom_domain_min_orders: 0 },
    });
    assert.equal(open.status, 200);
  });

  test('3. Fluxo completo: solicitação assistida, unicidade, fallback Hostinger + WhatsApp e ativação 1-clique', async () => {
    // Ana solicita domínio
    const reqAna = await api('POST', '/drop/portal/domain', {
      token: anaToken,
      body: { domain: 'ana-lingerie.com.br', mode: 'assisted', provider_hint: 'hostinger', notes: 'Comprei na Hostinger' },
    });
    assert.equal(reqAna.status, 201);
    assert.equal(reqAna.json.status, 'requested');
    const domainId = reqAna.json.id;

    // Bia tenta o mesmo domínio => 409 conflito
    const reqBia = await api('POST', '/drop/portal/domain', {
      token: biaToken,
      body: { domain: 'ana-lingerie.com.br', mode: 'assisted' },
    });
    assert.equal(reqBia.status, 409);

    // Enquanto pendente, Caddy DEVE recusar (403)
    const caddyPending = await api('GET', '/drop/caddy/allow-domain?domain=ana-lingerie.com.br');
    assert.equal(caddyPending.status, 403);

    // Sem HOSTINGER_API_TOKEN => retorna ok:false, reason:missing_token e whatsapp_text pronto (sem throw 500)
    const autoNoToken = await api('POST', `/admin/drop/domains/${domainId}/auto-configure`, {
      token: adminToken,
      body: {},
    });
    assert.equal(autoNoToken.status, 200);
    assert.equal(autoNoToken.json.ok, false);
    assert.equal(autoNoToken.json.reason, 'missing_token');
    assert.match(autoNoToken.json.whatsapp_text, /ana-lingerie\.com\.br/);

    // Com mock da API Hostinger + resolver DNS apontado => ativa em 1 clique!
    process.env.HOSTINGER_API_TOKEN = 'test_token_mock';
    let putCalled = false;
    const mockHttp = {
      get: async () => ({ status: 200, data: [] }),
      put: async (_url, payload) => {
        putCalled = true;
        assert.equal(payload.overwrite, false);
        assert.equal(payload.zone[0].type, 'A');
        assert.equal(payload.zone[0].records[0].content, '72.60.10.20');
        return { status: 200, data: { ok: true } };
      },
    };
    const mockResolver = {
      resolve4: async () => ['72.60.10.20'],
    };

    const autoOk = await domainSvc.autoConfigureAndActivateDomain(
      pbAdmin,
      adminUser,
      domainId,
      { httpClient: mockHttp, resolver: mockResolver },
      'req-test-1',
    );
    assert.equal(putCalled, true);
    assert.equal(autoOk.ok, true);
    assert.equal(autoOk.domain.status, 'active');
    assert.equal(autoOk.domain.hostinger_auto_configured, true);
    delete process.env.HOSTINGER_API_TOKEN;
  });

  test('4. Caddy On-Demand TLS (200) e resolução pública por host funcionam quando ativo e respeitam DROP_ENABLED', async () => {
    const caddyOk = await api('GET', '/drop/caddy/allow-domain?domain=www.ana-lingerie.com.br');
    assert.equal(caddyOk.status, 200);

    const caddyUnknown = await api('GET', '/drop/caddy/allow-domain?domain=naoexiste.com.br');
    assert.equal(caddyUnknown.status, 403);

    const resolved = await api('GET', '/drop/showcases/resolve?host=ana-lingerie.com.br');
    assert.equal(resolved.status, 200);
    assert.equal(resolved.json.showcase.slug, anaShowcase.slug);

    // Verifica auditoria registrada
    const logs = await pbAdmin.collection('drop_audit_logs').getFullList({
      filter: 'action = "custom_domain.activate"',
    });
    assert.ok(logs.length >= 1, 'Ativação de domínio deve estar auditada em drop_audit_logs');

    // Com DROP_ENABLED=false => 404 global (Pilar 7)
    process.env.DROP_ENABLED = 'false';
    const hiddenCaddy = await api('GET', '/drop/caddy/allow-domain?domain=ana-lingerie.com.br');
    assert.equal(hiddenCaddy.status, 404);
    process.env.DROP_ENABLED = 'true';
  });

  test('5. Fase 2.1: Buscador Hostinger, trava anti-premium, venda direta pela Avante e mark_paid', async () => {
    // Ativa venda direta pela Avante (R$ 129,90/ano, TLDs com.br,com) + WhatsApp de suporte
    const cfgRes = await api('PUT', '/admin/drop/settings', {
      token: adminToken,
      body: {
        domain_sale_enabled: true,
        domain_sale_price_cents: 12990,
        domain_sale_tlds: 'com.br,com',
        custom_domain_support_whatsapp: '5522981124281',
      },
    });
    assert.equal(cfgRes.status, 200);
    assert.equal(cfgRes.json.domain_sale_enabled, true);
    assert.equal(cfgRes.json.domain_sale_price_cents, 12990);

    // Mock da API de disponibilidade da Hostinger: 1 livre, 1 premium (deve bloquear!), 1 ocupado
    process.env.HOSTINGER_API_TOKEN = 'test_token_mock';
    const mockAvailHttp = {
      post: async (_url, payload) => {
        if (payload.tlds.length > 1 && payload.with_alternatives) {
          const err = new Error('Alternatives only with single TLD');
          err.response = { status: 404 };
          throw err;
        }
        if (payload.domain === 'premiumvip') {
          return {
            data: [{ domain: 'premiumvip.com.br', is_available: true, is_premium: true, is_alternative: false }],
          };
        }
        return {
          data: [
            { domain: 'biamoda.com.br', is_available: true, is_premium: false, is_alternative: false },
            { domain: 'biamoda.com', is_available: false, is_premium: false, is_alternative: false },
          ],
        };
      },
    };

    const biaResellerRec = await pbAdmin.collection('drop_resellers').getFirstListItem('full_name = "Bia Store"');

    // 5a) Busca normal
    const search = await domainSvc.checkDomainAvailabilityForPortal(pbAdmin, biaResellerRec, {
      query: 'Bia Moda',
      httpClient: mockAvailHttp,
    });
    assert.equal(search.ok, true);
    assert.equal(search.price_cents, 12990);
    assert.equal(search.results.length, 2);
    assert.equal(search.results[0].sellable, true);
    assert.equal(search.results[1].sellable, false);
    assert.equal(search.results[1].blocked_reason, 'unavailable');

    // 5b) Bloqueio anti-premium (422)
    await assert.rejects(
      () => domainSvc.requestDomainPurchase(
        pbAdmin,
        biaResellerRec,
        { domain: 'premiumvip.com.br', httpClient: mockAvailHttp },
        'req-prem',
      ),
      (err) => err?.status === 422 && /premium/i.test(err.message),
    );

    // 5c) Bloqueio de extensão fora da tabela (422)
    await assert.rejects(
      () => domainSvc.requestDomainPurchase(
        pbAdmin,
        biaResellerRec,
        { domain: 'biamoda.xyz', httpClient: mockAvailHttp },
        'req-tld',
      ),
      (err) => err?.status === 422,
    );

    // 5d) Solicitação válida congela preço, gera link WhatsApp e fica payment_status = 'pending'
    const bought = await domainSvc.requestDomainPurchase(
      pbAdmin,
      biaResellerRec,
      { domain: 'biamoda.com.br', httpClient: mockAvailHttp },
      'req-buy',
    );
    assert.equal(bought.domain.purchase_requested, true);
    assert.equal(bought.domain.quoted_price_cents, 12990);
    assert.equal(bought.domain.payment_status, 'pending');
    assert.match(bought.whatsapp_url, /https:\/\/wa\.me\/5522981124281/);

    // 5e) Admin marca como pago (mark_paid) + auditoria
    const paidRes = await api('POST', `/admin/drop/domains/${bought.domain.id}/decision`, {
      token: adminToken,
      body: { action: 'mark_paid' },
    });
    assert.equal(paidRes.status, 200);
    assert.equal(paidRes.json.domain.payment_status, 'paid');

    const paidLogs = await pbAdmin.collection('drop_audit_logs').getFullList({
      filter: 'action = "custom_domain.payment_paid"',
    });
    assert.ok(paidLogs.length >= 1, 'mark_paid deve ser auditado em drop_audit_logs');
    delete process.env.HOSTINGER_API_TOKEN;
  });
});
