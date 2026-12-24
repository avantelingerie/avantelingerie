/**
 * VERIFICADOR AUTOMATIZADO DE BLINDAGEM E INTEGRIDADE DO ECOSSISTEMA AVANTE LINGERIE
 * 
 * Executa uma bateria completa de testes de não-regressão cobrindo:
 * 1. Sintaxe de todos os arquivos críticos do backend
 * 2. Invariantes de Mimos e Apps VIP (transparência, extensões .png, sem vazamentos de fundo escuro)
 * 3. Invariantes de Carrinho, Frete e Checkout (isenção de frete para produtos digitais/mimos)
 * 4. Invariantes de Rotas da API e Integrações (Google Ads, Lia, Recuperação de Vendas)
 * 5. Invariantes do Admin Analytics (Aba Google Ads ativa, suporte claro/escuro)
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

let totalChecks = 0;
let passedChecks = 0;
let failedChecks = [];

function check(title, fn) {
  totalChecks++;
  try {
    const result = fn();
    if (result !== false) {
      console.log(`  ✓ [PASS] ${title}`);
      passedChecks++;
    } else {
      console.error(`  ✗ [FAIL] ${title}`);
      failedChecks.push(title);
    }
  } catch (err) {
    console.error(`  ✗ [ERROR] ${title}: ${err.message}`);
    failedChecks.push(`${title} (${err.message})`);
  }
}

console.log('\n=================================================================');
console.log('🛡️  INICIANDO AUDITORIA DE BLINDAGEM DO ECOSSISTEMA AVANTE LINGERIE');
console.log('=================================================================\n');

// -------------------------------------------------------------
// PILAR 1: SINTAXE DE ARQUIVOS CRÍTICOS DO BACKEND
// -------------------------------------------------------------
console.log('📦 PILAR 1: Sintaxe do Backend & Rotas Críticas');

const backendFiles = [
  'apps/api/src/routes/ads.js',
  'apps/api/src/routes/lia.js',
  'apps/api/src/routes/index.js',
  'apps/api/src/services/recoveryService.js',
  'apps/api/src/services/notificationService.js',
  'apps/api/src/services/blingService.js',
  'apps/api/src/routes/bling.js'
];

for (const file of backendFiles) {
  check(`Sintaxe limpa em ${file}`, () => {
    execSync(`node -c "${path.resolve(__dirname, '..', file)}"`, { stdio: 'pipe' });
    return true;
  });
}

// -------------------------------------------------------------
// PILAR 2: BLINDAGEM DE MIMOS, APPS VIP E POP-UP DE RETENÇÃO
// -------------------------------------------------------------
console.log('\n🎁 PILAR 2: Blindagem dos Apps VIP & Pop-up de Retenção');

const mimosDir = path.resolve(__dirname, '../apps/web/public/assets/mimos');

check('Imagens PNG dos 3 Apps VIP existem e são arquivos válidos', () => {
  const apps = [
    'capa-maquina-vendas-3d.png',
    'capa-cintura-esculpida-3d.png',
    'capa-espelho-secreto-3d.png',
    'caixa-presente-transparente.png',
    'caixa-presente-ganhouu.png'
  ];
  return apps.every(app => {
    const full = path.join(mimosDir, app);
    return fs.existsSync(full) && fs.statSync(full).size > 1000;
  });
});

check('UI dos Mimos e Apps nunca importa arquivos .jpg com fundo preto', () => {
  const filesToCheck = [
    'apps/web/src/components/MimoRetentionModal.jsx',
    'apps/web/src/pages/mimos/MaquinaVendasAppPage.jsx',
    'apps/web/src/pages/mimos/CinturaEsculpidaAppPage.jsx',
    'apps/web/src/pages/mimos/EspelhoSecretoAppPage.jsx'
  ];
  
  for (const f of filesToCheck) {
    const content = fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');
    if (/capa-.*\.jpg/i.test(content) || /caixa-.*\.jpg/i.test(content)) {
      throw new Error(`Referência a .jpg detectada em ${f}`);
    }
  }
  return true;
});

check('Pop-up de Retenção VIP possui a insígnia destacada "GANHOU!!"', () => {
  const modalContent = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/components/MimoRetentionModal.jsx'), 'utf8');
  return modalContent.includes('GANHOU!!') && modalContent.includes('caixa-presente-transparente.png');
});

// -------------------------------------------------------------
// PILAR 3: BLINDAGEM DE CARRINHO, FRETE E REGRAS DE ATACADO/DIGITAL
// -------------------------------------------------------------
console.log('\n🛒 PILAR 3: Blindagem de Carrinho, Checkout & Regras Comerciais');

check('useCart.js isenta itens is_mimo e is_digital de regras conflitantes', () => {
  const cartHook = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/hooks/useCart.js'), 'utf8');
  return cartHook.includes('item.is_mimo || item.is_digital');
});

check('useCheckoutLogic.js exclui itens digitais/mimos do cálculo de frete físico', () => {
  const checkoutHook = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/hooks/useCheckoutLogic.js'), 'utf8');
  return checkoutHook.includes('!item.is_digital && !item.is_mimo');
});

check('CartItem.jsx trata mimos com visual proporcional e capa transparente', () => {
  const cartItem = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/components/CartItem.jsx'), 'utf8');
  return cartItem.includes('item.is_mimo') && cartItem.includes("replace('.jpg', '.png')");
});

check('CartPage.jsx e Checkout.jsx impedem ida ao checkout sem produtos físicos', () => {
  const cartPage = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/pages/CartPage.jsx'), 'utf8');
  const checkoutPage = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/pages/Checkout.jsx'), 'utf8');
  const checkoutLogic = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/hooks/useCheckoutLogic.js'), 'utf8');

  const cartProtected = cartPage.includes('physicalItems.length === 0') && cartPage.includes('Adicione pelo menos 1 peça de lingerie');
  const checkoutProtected = checkoutPage.includes('physicalItems.length === 0') && checkoutPage.includes('Sua sacola precisa de peças de lingerie');
  const logicProtected = checkoutLogic.includes('physicalItems.length === 0');

  return cartProtected && checkoutProtected && logicProtected;
});

check('payment.js /create-order rejeita pedidos contendo apenas mimos/digitais sem peças físicas', () => {
  const paymentRoute = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/payment.js'), 'utf8');
  return paymentRoute.includes('physicalItems.length === 0') && paymentRoute.includes('pelo menos 1 peça física de lingerie');
});

check('UpsellSection.jsx não injeta variação fabricada (color: Padrão) nem ignora seleção de cor/tamanho', () => {
  const upsellSrc = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/components/UpsellSection.jsx'), 'utf8');
  return !/color\s*:\s*['"]Padrão['"]/.test(upsellSrc) && !/onAddToCart\s*=/.test(upsellSrc);
});

check('payment.js /create-order valida variações obrigatórias de produtos físicos (anti-AVT sem SKU)', () => {
  const paymentRoute = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/payment.js'), 'utf8');
  return paymentRoute.includes("pb.collection('variacoes')") && paymentRoute.includes('VARIATION_REQUIRED');
});

// -------------------------------------------------------------
// PILAR 4: BLINDAGEM DO PAINEL GOOGLE ADS & ANALYTICS
// -------------------------------------------------------------
console.log('\n🎯 PILAR 4: Blindagem do Painel Google Ads & Analytics');

check('apps/api/src/routes/index.js possui a rota /ads registrada via ESM', () => {
  const routesIndex = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/index.js'), 'utf8');
  return routesIndex.includes("import adsRouter from './ads.js'") && routesIndex.includes("router.use('/ads', adsRouter)");
});

check('GoogleAdsTab.jsx possui controles de mutação e todas as macro-segmentações', () => {
  const tabContent = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/components/admin/GoogleAdsTab.jsx'), 'utf8');
  const requiredSegments = [
    'A. Gatilhos de Busca',
    'B & C. Demografia Básica & Renda Familiar',
    'D. Localização Geográfica, Horários & Idiomas',
    'E. Tecnologia, Redes & Dispositivos',
    'Públicos-Alvo & DSA'
  ];
  return requiredSegments.every(seg => tabContent.includes(seg));
});

check('AnalyticsPage.jsx inclui a aba Google Ads (Search)', () => {
  const analyticsPage = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/pages/admin/AnalyticsPage.jsx'), 'utf8');
  return analyticsPage.includes('GoogleAdsTab') && analyticsPage.includes('google_ads');
});

// -------------------------------------------------------------
// PILAR 5: LIA & RECUPERAÇÃO DE VENDAS NO WHATSAPP
// -------------------------------------------------------------
console.log('\n🤖 PILAR 5: Blindagem da Lia & Notificações de Venda');

check('recoveryService.js possui facilidade de pagamento (PIX/Cartão 6x) e contato da fábrica', () => {
  const recContent = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/services/recoveryService.js'), 'utf8');
  return recContent.includes('PIX ou Cartão') && recContent.includes('wa.me/5522981124281');
});

// -------------------------------------------------------------
// PILAR 6: BLINDAGEM DA INTEGRAÇÃO BLING ERP (VENDAS & ITENS)
// -------------------------------------------------------------
console.log('\n📊 PILAR 6: Blindagem da Integração Bling ERP');

check('blingService.js implementa controle anti-rate limit e retry para status 429', () => {
  const blingContent = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/services/blingService.js'), 'utf8');
  return blingContent.includes('executeBlingRequestWithRetry') && blingContent.includes('TOO_MANY_REQUESTS');
});

check('blingService.js isenta itens digitais/mimos gratuitos dos itens tributáveis de venda no Bling', () => {
  const blingContent = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/services/blingService.js'), 'utf8');
  return blingContent.includes('is_mimo') && blingContent.includes('is_digital') && blingContent.includes('brindesDigitaisObservacao');
});

check('blingService.js implementa resolução hierárquica por ID e fallback com SKU único', () => {
  const blingContent = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/services/blingService.js'), 'utf8');
  return blingContent.includes('blingProdutoId') && blingContent.includes('uniqueSku');
});

check('blingService.js NUNCA usa /produtos?pesquisa= (parâmetro inexistente na API v3) e exige match exato de SKU/nome', () => {
  const blingContent = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/services/blingService.js'), 'utf8');
  const usesBrokenPesquisa = /\/produtos\?[^\n'"]*pesquisa=/.test(blingContent);
  return !usesBrokenPesquisa
    && blingContent.includes('findExactBlingProductBySku')
    && blingContent.includes('findExactBlingProductByName');
});

check('routes/bling.js usa executeBlingRequestWithRetry, criterio=5 (ativos+inativos) e regex NCM válida', () => {
  const blingRoute = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/bling.js'), 'utf8');
  return blingRoute.includes('executeBlingRequestWithRetry')
    && blingRoute.includes('criterio=5')
    && !blingRoute.includes('replace(/\\\\D/g');
});

check('ProdutoForm.jsx usa timeout >= 60s e não esconde falha de sincronização do Bling', () => {
  const formContent = fs.readFileSync(path.resolve(__dirname, '../apps/web/src/pages/admin/ProdutoForm.jsx'), 'utf8');
  const timeoutMatch = formContent.match(/controller\.abort\(\),\s*(\d+)/);
  const timeoutMs = timeoutMatch ? Number(timeoutMatch[1]) : 0;
  return timeoutMs >= 60000
    && formContent.includes('blingSyncOk')
    && formContent.includes('NÃO foi sincronizado no Bling');
});

check('routes/shipping.js preserva consultarNfeBlingPorPedido e leitura direta /Api/v3/nfe/{nfeId}', () => {
  const shippingRoute = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/shipping.js'), 'utf8');
  return shippingRoute.includes('consultarNfeBlingPorPedido')
    && shippingRoute.includes('https://api.bling.com.br/Api/v3/nfe/${nfeId}')
    && shippingRoute.includes('notaFiscal?.id');
});

// -------------------------------------------------------------
// PILAR 7: DROP DA AVANTE (FEATURE FLAG & NÃO-REGRESSÃO)
// -------------------------------------------------------------
console.log('\n🛍️  PILAR 7: Blindagem do Drop da Avante (Etapa 0)');

const dropBackendFiles = [
  'apps/api/src/middleware/requireDropEnabled.js',
  'apps/api/src/middleware/requireDropAuth.js',
  'apps/api/src/services/drop/themeValidator.js',
  'apps/api/src/services/drop/auditService.js',
  'apps/api/src/services/drop/showcaseService.js',
  'apps/api/src/services/drop/pricingEngine.js',
  'apps/api/src/services/drop/priceTokenService.js',
  'apps/api/src/services/drop/catalogService.js',
  'apps/api/src/services/drop/attributionService.js',
  'apps/api/src/services/drop/locks.js',
  'apps/api/src/services/drop/pixCryptoService.js',
  'apps/api/src/services/drop/financialSettingsService.js',
  'apps/api/src/services/drop/ledgerService.js',
  'apps/api/src/services/drop/payoutService.js',
  'apps/api/src/services/drop/gateways/mercadopagoAdapter.js',
  'apps/api/src/services/drop/gateways/dropMercadoPagoGateway.js',
  'apps/api/src/services/drop/gateways/stripeAdapter.js',
  'apps/api/src/services/drop/gateways/index.js',
  'apps/api/src/services/drop/dropNotificationService.js',
  'apps/api/src/services/drop/dropWebhookService.js',
  'apps/api/src/services/drop/dropLogisticsService.js',
  'apps/api/src/services/drop/dropTrackingScheduler.js',
  'apps/api/src/services/drop/dropMimoApps.js',
  'apps/api/src/services/drop/dropCheckoutService.js',
  'apps/api/src/services/drop/rankingService.js',
  'apps/api/src/routes/drop/index.js',
  'apps/api/src/routes/drop/public.js',
  'apps/api/src/routes/drop/checkout.js',
  'apps/api/src/routes/drop/portal.js',
  'apps/api/src/routes/admin-drop.js'
];

for (const file of dropBackendFiles) {
  check(`Sintaxe limpa em ${file}`, () => {
    execSync(`node --check "${path.resolve(__dirname, '..', file)}"`, { stdio: 'pipe' });
    return true;
  });
}

check('requireDropEnabled lê DROP_ENABLED em tempo de requisição e responde 404 quando desligado', () => {
  const mw = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/middleware/requireDropEnabled.js'), 'utf8');
  return mw.includes("process.env.DROP_ENABLED === 'true'")
    && mw.includes('status(404)')
    && mw.includes('Route not found')
    && !/^\s*const\s+\w+\s*=\s*process\.env\.DROP_ENABLED/m.test(mw);
});

check('Routers Drop aplicam requireDropEnabled em todo o router', () => {
  const pub = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/drop/index.js'), 'utf8');
  const adm = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/admin-drop.js'), 'utf8');
  return pub.includes('router.use(requireDropEnabled)') && adm.includes('router.use(requireDropEnabled)');
});

check('routes/index.js registra /drop e /admin/drop', () => {
  const idx = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/index.js'), 'utf8');
  return idx.includes("import dropRouter from './drop/index.js'")
    && idx.includes("import adminDropRouter from './admin-drop.js'")
    && idx.includes("router.use('/drop', dropRouter)")
    && idx.includes("router.use('/admin/drop', adminDropRouter)");
});

check('Rotas existentes (/payment, /webhooks, /lia, /ads, /shipping, /bling) permanecem registradas', () => {
  const idx = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/index.js'), 'utf8');
  return ['/payment', '/webhooks', '/lia', '/ads', '/shipping', '/bling']
    .every(r => idx.includes(`router.use('${r}'`));
});

check('Dockerfile.web fixa VITE_DROP_ENABLED=false por padrão', () => {
  const df = fs.readFileSync(path.resolve(__dirname, '../Dockerfile.web'), 'utf8');
  return df.includes('ARG VITE_DROP_ENABLED=false') && df.includes('ENV VITE_DROP_ENABLED=${VITE_DROP_ENABLED}');
});

check('docker-compose.yml repassa flags com default false (web build-arg e api env)', () => {
  const dc = fs.readFileSync(path.resolve(__dirname, '../docker-compose.yml'), 'utf8');
  return dc.includes('VITE_DROP_ENABLED: ${VITE_DROP_ENABLED:-false}')
    && dc.includes('DROP_ENABLED=${DROP_ENABLED:-false}');
});

check('.env.example existe com flags Drop desligadas e sem segredo real', () => {
  const p = path.resolve(__dirname, '../.env.example');
  if (!fs.existsSync(p)) return false;
  const env = fs.readFileSync(p, 'utf8');
  return /^DROP_ENABLED=false$/m.test(env)
    && /^VITE_DROP_ENABLED=false$/m.test(env)
    && /^DROP_PRICE_SECRET=change_me_in_local_env_only$/m.test(env);
});

check('Migrações Drop e hook de imutabilidade existem em apps/pocketbase', () => {
  const files = [
    'apps/pocketbase/pb_migrations/1788000000_create_drop_collections.js',
    'apps/pocketbase/pb_migrations/1788000010_add_drop_fields_to_existing.js',
    'apps/pocketbase/pb_migrations/1788000020_drop_stage4_financial.js',
    'apps/pocketbase/pb_migrations/1788000050_drop_custom_domains.js',
    'apps/pocketbase/pb_migrations/1788000060_drop_domain_purchase_offer.js',
    'apps/pocketbase/pb_hooks/drop-immutability.pb.js'
  ];
  return files.every(f => fs.existsSync(path.resolve(__dirname, '..', f)));
});

check('Fase 2 (Domínio Próprio + Hostinger 1-Clique) isolada atrás de /drop e /admin/drop sem quebrar Caddyfile', () => {
  const pub = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/drop/public.js'), 'utf8');
  const adm = fs.readFileSync(path.resolve(__dirname, '../apps/api/src/routes/admin-drop.js'), 'utf8');
  const caddy = fs.readFileSync(path.resolve(__dirname, '../Caddyfile'), 'utf8');
  return pub.includes("'/caddy/allow-domain'")
    && adm.includes("'/domains/:id/auto-configure'")
    && caddy.includes('avantelingerie.com.br, www.avantelingerie.com.br {');
});

// -------------------------------------------------------------
// RELATÓRIO FINAL
// -------------------------------------------------------------
console.log('\n=================================================================');
console.log(`📊 RESULTADO DA AUDITORIA: ${passedChecks}/${totalChecks} VERIFICAÇÕES APROVADAS`);
if (failedChecks.length === 0) {
  console.log('✅ TODAS AS INVARIANTES E BLINDAGENS DO SISTEMA ESTÃO 100% INTACTAS!');
} else {
  console.error(`❌ FORAM DETECTADAS ${failedChecks.length} FALHAS DE REGRESSÃO:`);
  failedChecks.forEach(f => console.error(`   - ${f}`));
}
console.log('=================================================================\n');

if (failedChecks.length > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
