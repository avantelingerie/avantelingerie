/**
 * Suíte da Etapa 0 do Drop da Avante.
 * Sem dependências novas: node:test + express (já instalado em apps/api) + fetch nativo.
 * Execução: npm run test:drop
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
const express = apiRequire('express');

const mwUrl = pathToFileURL(path.join(root, 'apps/api/src/middleware/requireDropEnabled.js')).href;
const dropUrl = pathToFileURL(path.join(root, 'apps/api/src/routes/drop/index.js')).href;
const adminUrl = pathToFileURL(path.join(root, 'apps/api/src/routes/admin-drop.js')).href;

const { default: requireDropEnabled, isDropEnabled } = await import(mwUrl);
const { default: dropRouter } = await import(dropUrl);
const { default: adminDropRouter } = await import(adminUrl);

const ORIGINAL = process.env.DROP_ENABLED;
function setFlag(v) {
  if (v === undefined) delete process.env.DROP_ENABLED;
  else process.env.DROP_ENABLED = v;
}

// ------------------------------------------------------------
describe('requireDropEnabled (unitário)', () => {
  const makeRes = () => {
    const res = { statusCode: null, body: null };
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (b) => { res.body = b; return res; };
    return res;
  };

  for (const [label, value, expectOn] of [
    ['indefinido', undefined, false],
    ["'false'", 'false', false],
    ["'TRUE' (case-sensitive)", 'TRUE', false],
    ["'true'", 'true', true],
  ]) {
    test(`DROP_ENABLED ${label} → ${expectOn ? 'passa (next)' : '404'}`, () => {
      setFlag(value);
      assert.equal(isDropEnabled(), expectOn);
      const res = makeRes();
      let nextCalled = false;
      requireDropEnabled({}, res, () => { nextCalled = true; });
      if (expectOn) {
        assert.equal(nextCalled, true);
        assert.equal(res.statusCode, null);
      } else {
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 404);
        assert.deepEqual(res.body, { error: 'Route not found' });
      }
    });
  }

  test('flag é lida por requisição (alternância sem recarregar módulo)', () => {
    setFlag('false');
    assert.equal(isDropEnabled(), false);
    setFlag('true');
    assert.equal(isDropEnabled(), true);
    setFlag('false');
    assert.equal(isDropEnabled(), false);
  });
});

// ------------------------------------------------------------
describe('HTTP real em porta efêmera', () => {
  let server;
  let base;

  before(async () => {
    const app = express();
    app.use('/drop', dropRouter);
    app.use('/admin/drop', adminDropRouter);
    app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
    await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    if (ORIGINAL === undefined) delete process.env.DROP_ENABLED;
    else process.env.DROP_ENABLED = ORIGINAL;
  });

  test('DROP_ENABLED=false: GET /drop/health → 404', async () => {
    setFlag('false');
    const r = await fetch(`${base}/drop/health`);
    assert.equal(r.status, 404);
    assert.deepEqual(await r.json(), { error: 'Route not found' });
  });

  test('DROP_ENABLED=false: GET /admin/drop/health → 404', async () => {
    setFlag('false');
    const r = await fetch(`${base}/admin/drop/health`);
    assert.equal(r.status, 404);
    assert.deepEqual(await r.json(), { error: 'Route not found' });
  });

  test('DROP_ENABLED indefinido: ambas as rotas → 404', async () => {
    setFlag(undefined);
    assert.equal((await fetch(`${base}/drop/health`)).status, 404);
    assert.equal((await fetch(`${base}/admin/drop/health`)).status, 404);
  });

  test('DROP_ENABLED=true: GET /drop/health → 200 com payload esperado', async () => {
    setFlag('true');
    const r = await fetch(`${base}/drop/health`);
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.ok, true);
    assert.equal(body.module, 'drop');
    assert.equal(typeof body.stage, 'number');
  });

  test('DROP_ENABLED=true: GET /admin/drop/health → 200 com payload esperado', async () => {
    setFlag('true');
    const r = await fetch(`${base}/admin/drop/health`);
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.ok, true);
    assert.equal(body.module, 'admin-drop');
    assert.equal(typeof body.stage, 'number');
  });

  test('Voltar a false derruba as rotas novamente (sem restart)', async () => {
    setFlag('true');
    assert.equal((await fetch(`${base}/drop/health`)).status, 200);
    setFlag('false');
    assert.equal((await fetch(`${base}/drop/health`)).status, 404);
  });
});

// ------------------------------------------------------------
describe('Bundle web sem Drop quando VITE_DROP_ENABLED != true', () => {
  const distDir = path.join(root, 'dist/apps/web');
  const forbidden = ['/admin/drop', 'ShowcaseLayout'];

  function walk(dir, out = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.(js|css|html)$/.test(e.name)) out.push(p);
    }
    return out;
  }

  test('dist/apps/web existe e não contém símbolos do Drop com flag desligada', {
    skip: process.env.VITE_DROP_ENABLED === 'true' ? 'VITE_DROP_ENABLED=true ativo no ambiente' : false,
  }, () => {
    assert.equal(
      fs.existsSync(distDir),
      true,
      'dist/apps/web não encontrado — execute `npm run build` antes de `npm run test:drop`'
    );
    const files = walk(distDir);
    assert.ok(files.length > 0, 'Nenhum arquivo de bundle encontrado em dist/apps/web');

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const token of forbidden) {
        assert.equal(
          content.includes(token),
          false,
          `Símbolo proibido "${token}" vazou no bundle: ${path.relative(root, file)}`
        );
      }
    }
  });
});
