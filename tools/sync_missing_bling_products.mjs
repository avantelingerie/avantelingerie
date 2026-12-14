/**
 * Sincroniza produtos ATIVOS do PocketBase que ainda não possuem todas as variações no Bling.
 *
 * Uso:
 *   node tools/sync_missing_bling_products.mjs           # Modo --dry-run (somente leitura)
 *   node tools/sync_missing_bling_products.mjs --apply   # Executa a sincronização real no Bling
 *   node tools/sync_missing_bling_products.mjs --apply --only=ho2pxru5h7ou8na
 */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { createRequire } from 'module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

const require = createRequire(path.join(repoRoot, 'apps/api/package.json'));
const dotenv = require('dotenv');
const axios = require('axios');

dotenv.config({ path: path.join(repoRoot, 'apps/api/.env') });

const pbMod = await import(pathToFileURL(path.join(repoRoot, 'apps/api/src/utils/pocketbaseClient.js')).href);
const tokenMod = await import(pathToFileURL(path.join(repoRoot, 'apps/api/src/utils/blingTokenManager.js')).href);
const blingMod = await import(pathToFileURL(path.join(repoRoot, 'apps/api/src/services/blingService.js')).href);

const pb = pbMod.default;
const { getBlingToken } = tokenMod;
const { executeBlingRequestWithRetry } = blingMod;

const args = process.argv.slice(2);
const applyMode = args.includes('--apply');
const onlyArg = args.find((a) => a.startsWith('--only='));
const onlyId = onlyArg ? onlyArg.split('=')[1].trim() : null;

const blingToken = await getBlingToken();
const headers = { Authorization: `Bearer ${blingToken}`, Accept: 'application/json' };

// 1. Carrega SKUs existentes no Bling
const blingSkus = new Set();
for (let pagina = 1; pagina <= 25; pagina++) {
  const res = await executeBlingRequestWithRetry(() =>
    axios.get(`https://api.bling.com.br/Api/v3/produtos?pagina=${pagina}&limite=100`, { headers })
  );
  const list = res.data?.data || [];
  if (list.length === 0) break;
  for (const p of list) {
    if (p.codigo) blingSkus.add(String(p.codigo).trim().toUpperCase());
  }
  if (list.length < 100) break;
}

// 2. Carrega produtos ativos e variações no PocketBase
const pbProducts = await pb.collection('products').getFullList({ $autoCancel: false });
const pbVariacoes = await pb.collection('variacoes').getFullList({ $autoCancel: false });

const varsByProd = new Map();
for (const v of pbVariacoes) {
  if (!varsByProd.has(v.produto_id)) varsByProd.set(v.produto_id, []);
  varsByProd.get(v.produto_id).push(v);
}

const missing = [];
for (const prod of pbProducts) {
  if (prod.status === false) continue;
  if (onlyId && prod.id !== onlyId) continue;
  const vars = varsByProd.get(prod.id) || [];
  if (vars.length === 0) continue;
  const missingVars = vars.filter((v) => !v.sku || !blingSkus.has(String(v.sku).trim().toUpperCase()));
  if (missingVars.length > 0) {
    missing.push({ prod, vars, missingCount: missingVars.length });
  }
}

console.log(`\nModo: ${applyMode ? 'APPLY (escrita real no Bling)' : 'DRY-RUN (somente leitura)'}`);
console.log(`Produtos ativos com variações faltando no Bling: ${missing.length}\n`);
for (const m of missing) {
  console.log(`- ${m.prod.id} | ${m.prod.name} | NCM: ${m.prod.ncm || '(vazio)'} | faltam ${m.missingCount}/${m.vars.length} SKUs`);
}

if (!applyMode) {
  console.log('\nPara executar a sincronização real, rode com --apply.');
  process.exit(0);
}

// 3. No modo --apply, reutiliza exatamente o endpoint/lógica de cadastro de produto com retry anti-429
const depRes = await executeBlingRequestWithRetry(() =>
  axios.get('https://api.bling.com.br/Api/v3/depositos', { headers })
).catch(() => null);
const depositoId = depRes?.data?.data?.[0]?.id || null;

let okCount = 0;
let failCount = 0;

for (const { prod, vars } of missing) {
  try {
    console.log(`\n>>> Sincronizando ${prod.id} (${prod.name}) — ${vars.length} variações...`);
    const produtoNcm = prod.ncm ? prod.ncm.replace(/\D/g, '') : '';
    const parentSku = prod.reference || `REF-${prod.id.substring(0, 8).toUpperCase()}`;

    const blingVariacoes = vars.map((v) => {
      const attrs = [];
      if (v.cor) attrs.push(`Cor:${v.cor}`);
      if (v.tamanho) attrs.push(`Tamanho:${v.tamanho}`);
      return {
        nome: `${prod.name} - ${v.cor || ''} ${v.tamanho || ''}`.trim(),
        codigo: v.sku,
        preco: v.preco || prod.price || 0,
        tipo: 'P',
        formato: 'S',
        condicao: 1,
        marca: 'Avante Lingerie',
        situacao: 'A',
        unidade: 'UN',
        pesoLiquido: prod.peso_g ? parseFloat(prod.peso_g) / 1000 : 0.2,
        pesoBruto: prod.peso_g ? parseFloat(prod.peso_g) / 1000 : 0.2,
        volumes: 1,
        dimensoes: {
          largura: parseFloat(prod.largura_cm) || 20,
          altura: parseFloat(prod.altura_cm) || 5,
          profundidade: parseFloat(prod.comprimento_cm) || 15,
          unidadeMedida: 1,
        },
        tributacao: produtoNcm ? { ncm: produtoNcm } : undefined,
        estoque: { quantidade: v.estoque || 0 },
        variacao: { nome: attrs.length > 0 ? attrs.join(';') : 'Variação:Padrão' },
      };
    });

    const parentPayload = {
      nome: prod.name,
      codigo: parentSku,
      formato: 'V',
      tipo: 'P',
      condicao: 1,
      marca: 'Avante Lingerie',
      situacao: 'A',
      preco: prod.price || 0,
      unidade: 'UN',
      pesoLiquido: prod.peso_g ? parseFloat(prod.peso_g) / 1000 : 0.2,
      pesoBruto: prod.peso_g ? parseFloat(prod.peso_g) / 1000 : 0.2,
      volumes: 1,
      dimensoes: {
        largura: parseFloat(prod.largura_cm) || 20,
        altura: parseFloat(prod.altura_cm) || 5,
        profundidade: parseFloat(prod.comprimento_cm) || 15,
        unidadeMedida: 1,
      },
      tributacao: produtoNcm ? { ncm: produtoNcm } : undefined,
      descricaoCurta: prod.description || '',
      variacoes: blingVariacoes,
    };

    const checkParent = await executeBlingRequestWithRetry(() =>
      axios.get(`https://api.bling.com.br/Api/v3/produtos?codigo=${encodeURIComponent(parentSku)}&criterio=5&limite=100`, { headers })
    );
    const matchedParent = (checkParent.data?.data || []).find(
      (p) => String(p?.codigo || '').trim().toUpperCase() === parentSku.trim().toUpperCase()
    );

    let blingParentId;
    if (matchedParent?.id) {
      blingParentId = matchedParent.id;
      const fullParent = await executeBlingRequestWithRetry(() =>
        axios.get(`https://api.bling.com.br/Api/v3/produtos/${blingParentId}`, { headers })
      );
      const existingVars = fullParent.data?.data?.variacoes || [];
      const putPayload = {
        ...parentPayload,
        variacoes: blingVariacoes.map((nv) => {
          const ex = existingVars.find((ev) => String(ev.codigo || '').trim().toUpperCase() === String(nv.codigo || '').trim().toUpperCase());
          return ex?.id ? { ...nv, id: ex.id } : nv;
        }),
      };
      await executeBlingRequestWithRetry(() =>
        axios.put(`https://api.bling.com.br/Api/v3/produtos/${blingParentId}`, putPayload, {
          headers: { ...headers, 'Content-Type': 'application/json' },
        })
      );
    } else {
      const created = await executeBlingRequestWithRetry(() =>
        axios.post('https://api.bling.com.br/Api/v3/produtos', parentPayload, {
          headers: { ...headers, 'Content-Type': 'application/json' },
        })
      );
      blingParentId = created.data?.data?.id;
    }

    await new Promise((r) => setTimeout(r, 1500));
    const refreshed = await executeBlingRequestWithRetry(() =>
      axios.get(`https://api.bling.com.br/Api/v3/produtos/${blingParentId}`, { headers })
    );
    const childIdBySku = new Map();
    for (const v of refreshed.data?.data?.variacoes || []) {
      if (v?.codigo && v?.id) childIdBySku.set(String(v.codigo).trim().toUpperCase(), v.id);
    }

    let stockLaunched = 0;
    for (const v of vars) {
      const childId = childIdBySku.get(String(v.sku || '').trim().toUpperCase());
      if (childId && v.estoque > 0) {
        const stockPayload = {
          produto: { id: childId },
          operacao: 'B',
          quantidade: v.estoque,
          preco: v.preco || prod.price || 0,
          custo: 0,
          observacoes: 'Sincronizado via tools/sync_missing_bling_products.mjs',
        };
        if (depositoId) stockPayload.deposito = { id: depositoId };
        await executeBlingRequestWithRetry(() =>
          axios.post('https://api.bling.com.br/Api/v3/estoques', stockPayload, {
            headers: { ...headers, 'Content-Type': 'application/json' },
          })
        );
        stockLaunched++;
      }
    }

    console.log(`  OK: blingParentId=${blingParentId} | variações mapeadas=${childIdBySku.size}/${vars.length} | estoques lançados=${stockLaunched}`);
    okCount++;
  } catch (err) {
    console.error(`  ERRO em ${prod.id} (${prod.name}):`, JSON.stringify(err.response?.data || err.message, null, 2));
    failCount++;
  }
}

console.log(`\nResumo final: ${okCount} sincronizados com sucesso, ${failCount} com falha.`);
process.exit(failCount > 0 ? 1 : 0);
