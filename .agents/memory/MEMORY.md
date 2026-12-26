# MEMORY.md — Memória de Longo Prazo do Ecossistema Avante Lingerie

Este documento consolida os identificadores definitivos, credenciais, configurações e decisões arquiteturais permanentes do projeto.

---

## 1. Identificadores Oficiais de Tráfego & Contas (NUNCA ESQUECER)

### Google Ads & Google Shopping
* **Google Ads Account ID:** `139-429-2049` (Customer ID numérico: `1394292049`)
* **Google Merchant Center ID:** `5860101191` (Nome da Conta: `Avante Lingerie 5860101191`)
* **E-mail Oficial das Contas Google:** `avantelingerie@gmail.com`
* **Feed XML de Produtos da Loja:** `https://avantelingerie.com.br/hcgi/api/marketing/feed.xml` (especificação RSS 2.0 / Google Base, 14 produtos ativos higienizados e livres de termos adultos restritos)
* **MCP Server na IDE:** `google-ads` localizado em `C:\Users\comer\.gemini\config\mcp\google-ads\server.js` (conector unificado 2-em-1 para Google Ads API v25 e Google Content API for Shopping)
* **Arquivo .env do MCP:** `C:\Users\comer\.gemini\config\mcp\google-ads\.env`
* **Escopos OAuth 2.0 Ativos:**
  * `https://www.googleapis.com/auth/adwords` (Google Ads)
  * `https://www.googleapis.com/auth/content` (Google Merchant Center / Content API)
* **Campanhas Google Ads Ativas:**
  * `[GOOGLE] B2C - Varejo | Kits & Renda` (ID: `24368401149`) — R$ 20,00/dia
  * `[GOOGLE] B2B - Atacado | Fábrica Friburgo Mínimo R$ 69,90` (ID: `24365539579`) — R$ 20,00/dia

### Meta Ads & Instagram (@avante.lingerie)
* **Meta App ID:** `1987006575274084` ("Avante Ads Hub")
* **Catalog ID:** `28203576722654659` ("Catálogo Oficial Avante Lingerie")
* **Instagram Business Account ID:** `17841421480843011` (@avante.lingerie)
* **Facebook Page ID:** Conectada via `entry.messaging` e `entry.changes`
* **Webhook URL:** `https://avantelingerie.com.br/hcgi/api/webhooks/instagram`

---

## 2. Infraestrutura, Deploy e Banco de Dados

* **Hospedagem:** VPS Hostinger (Ubuntu / Docker / Nginx / Node.js).
* **Deploy de Código:** NUNCA usar WinSCP para código. Deploy 100% automatizado via GitHub Actions ao fazer push na branch `main`.
* **Upload de Mídias Pesadas:** Vídeos > 5MB enviados via WinSCP para `/root/avantelingerie/public_media/video` na VPS.
* **Banco de Dados:** PocketBase local/produção com coleções `products`, `variacoes`, `categories`, `orders`, `integracoes_config`.
* **E-mail Transacional:** Resend via API exclusivamente para e-mails automáticos do sistema. (Equipe humana usa Zoho Mail).

---

## 3. Diretrizes de Tráfego e Conversão (Auditadas em 11/11/2026)

* **Varejo (B2C):** Necessita de formato visual (Google Shopping / PMax) para converter compras individuais (1-2.5% CR).
* **Atacado (B2B):** Buscas por *"atacado"*, *"revenda"* e *"fábrica"* não devem cair na Home de varejo; devem cair em página de revenda ou direto no WhatsApp da Lia com oferta de pedido mínimo (R$ 69,90 direto de Friburgo).
* **Políticas de Conteúdo:** O gerador do Feed XML (`apps/api/src/routes/marketing.js`) possui a função permanente `sanitizeForGoogleShopping` para filtrar palavras que geram falsos positivos de "conteúdo adulto" no Google.

---

## 4. Arquitetura da Vitrine de Atacado da Fábrica & Promoção Automática B2B (Implementada em 11/11/2026)

* **URL Oficial de Atacado:** `https://avantelingerie.com.br/categoria/todas?modo=atacado`
* **Mídia Hero:** Vídeo de alta costura da fábrica `https://avantelingerie.com.br/video/hero_2.mp4` (loop, muted).
* **Copywriting:** *"Confeccionamos nossas próprias peças com padrão de alta costura em Nova Friburgo. Venda direta da fábrica no Varejo e Atacado."*
* **Atendimento Humano no Atacado:** Botão direto para o WhatsApp pessoal e administrativo do Sr. Luiz Machado (`https://wa.me/5522981124281` - `(22) 98112-4281`).
* **Regra de Exibição:** Quando em `?modo=atacado`, os cards exibem o preço de atacado como custo principal (`Seu Custo de Fábrica`), com preço de varejo riscado e margem de lucro. A ordenação padrão é pelo Menor Preço (`price`).
* **Trava no Carrinho / Checkout:** Pedidos no modo atacado exigem o valor mínimo de **R$ 69,90** em produtos para liberar a finalização.
* **Promoção Automática B2B no Banco:**
  * Ao criar o pedido e confirmar o pagamento, o cliente é atualizado para `tipo_cliente: 'revendedor'`, `commercial_profile: 'reseller'` e `account_level: 'verified'`.
  * Isso faz a cliente aparecer imediatamente com a **Tag Laranja [Aprovado B2B]** no painel administrativo (`Base de Clientes`).
  * Se houver solicitação pendente em `solicitacoes_revendedor`, ela é aprovada automaticamente.
  * O sistema despacha o e-mail VIP de boas-vindas com o acesso ao Portal de Fotos/Vídeos para revenda.

## 5. Protocolo de Transbordo e Atendimento Humano (Luiz Machado) (Atualizado em 22/11/2026)

* **Princípio:** A Lia AI é a consultora oficial de vendas e atende com autonomia, simpatia e acolhimento no site e no WhatsApp oficial (`(22) 98122-5010`).
* **Regra Anti-Descarte de Leads:** A Lia NUNCA deve transferir o cliente por respostas curtas afirmativas (ex: "Sim", "Quero", "Como funciona") ou dúvidas de compra. Ela deve conduzir a venda, enviar o catálogo geral (`https://avantelingerie.com.br/categoria/todas`) e explicar o pedido mínimo de atacado (R$ 69,90 direto de fábrica).
* **Condição Estrita de Transbordo Humano:** SE E SOMENTE SE:
  1. O cliente pedir explicitamente para falar com uma pessoa real, atendente humano ou Luiz;
  2. For pedido de lote industrial pesado para loja física (centenas de peças) ou confecção sob encomenda exclusiva;
  3. **Insatisfação / Objeção de Preço ou Condições:** Se a cliente demonstrar insatisfação por preço, frete ou outro motivo, a Lia acolhe e pergunta proativamente se ela gostaria de falar com o Luiz no WhatsApp para ver uma condição especial.
* **Objeção "Tem Pouco Produto no Site":** Se o cliente comentar que a vitrine tem poucos produtos ou pouca variedade, a Lia deve explicar de forma muito gentil e educada que somos fábrica própria em Nova Friburgo e que ainda há muitos produtos e novidades para subir no site! Em seguida, pergunta qual modelo ou tamanho o cliente procura.
* **Tom e Contato Direto do Gestor Luiz Machado:**
  * Tom acolhedor e humanizado (sem jargões frios de "passar para o administrativo"). Exemplo: *"Vou te colocar em contato direto com o Luiz, nosso gestor aqui da fábrica! Ele vai cuidar de você com muito carinho."*
  * Contato direto: WhatsApp `(22) 98112-4281` (`https://wa.me/5522981124281`).
  * No WhatsApp, links NUNCA devem usar sintaxe Markdown `[texto](url)`, devendo ser enviados sempre como URLs puras e limpas.
* **Botão na Vitrine de Atacado (`/categoria/todas?modo=atacado`):** Aponta diretamente para o WhatsApp do Luiz Machado (`https://wa.me/5522981124281`) para fechar vendas de grandes revendedoras e lojistas.

---

## 6. Pendências & Próximos Passos Registrados (02/12/2026)

* **Correções de Expedição / Melhor Envio concluídas hoje (`PED-010` — Suellen Ap Faleiros, rastreio `TXAQ670364439TX`):**
  * Resolução automática de agência (`resolveMelhorEnvioAgency`) em Nova Friburgo/RJ para serviços que exigem agência (ex: Total Express).
  * Respeito à troca manual de transportadora no painel admin e falha explícita caso o checkout no Melhor Envio falhe.
  * Remoção dos fallbacks falsos (`ME262FS47I1BR` e NF-e `000015`) na etiqueta térmica Gainscha + trava no botão do frontend.
  * Polling e sincronização automática de rastreio assíncrono (`fetchMelhorEnvioTracking`) ao gerar e ao imprimir na Gainscha.
* **Publicação Drop da Avante (02/12/2026):** Carrossel (Feed) + 3 Stories publicados no Facebook e Instagram (`@avante.lingerie`) via Meta Business Suite.
* **⚠️ LEMBRETE PARA AMANHÃ (Não esquecer!):**
  1. **Auditoria completa de blindagem para escala com `claude-arquiteto` (Claude API) + Ada:** revisar expedição/Melhor Envio, checkout/Mercado Pago/estoque (concorrência e webhooks), Bling ERP/NF-e e transformar todos os pontos críticos em novas verificações permanentes no `npm run test:shield` (`tools/verify_system_integrity.js`).
  2. **Stories do Drop da Avante:** lembrar de adicionar figurinha de link (WhatsApp ou página do Drop) nos próximos Stories.

---

## 7. Projeto Drop da Avante — Ponto de Parada (07/12/2026)

* **Fluxo Oficial:** Claude Sonnet 5.5 (`claude-arquiteto` via API) constrói a lógica e o código de cada etapa; Ada audita contra o repositório real, integra localmente atrás das feature flags (`DROP_ENABLED=false` / `VITE_DROP_ENABLED=false`) e valida com `npm run test:shield`, `npm run test:drop`, ESLint e `vite build`. Produção só liga no final (Etapa 5).
* **Concluído e validado localmente hoje (45/45 `test:shield`, 27/27 `test:drop` contra PocketBase 0.38.0 real, 0 erros ESLint Web/API Drop, build Web limpo):**
  * **Etapa 0:** Feature flags (`DROP_ENABLED`, `VITE_DROP_ENABLED`, `DROP_PRICE_SECRET`), `requireDropEnabled.js`, `.env.example`, `Dockerfile.web`, `docker-compose.yml`, Pilar 7 da blindagem e contrato de decisões `docs/DROP_AVANTE_DECISOES.md` (D1–D11).
  * **Etapa 1:** Migrações das 14 coleções `drop_*` + campos opcionais em `variacoes` (`preco_drop`) e `pedidos` (`drop_order`, `drop_showcase`, `drop_reseller`, 4 máquinas de estado), hooks Goja `drop-immutability.pb.js` (append-only + sobreposição de vigência), `requireDropAuth.js`, `themeValidator.js` (slug + contraste WCAG AA + bloqueio SVG), `auditService.js`, `showcaseService.js` (candidatura, aprovação Admin + wallet, vitrine anti-IDOR, upload de logo e banner).
  * **Etapa 2:** `pricingEngine.js` puro em centavos (hierarquia `campaign > variant > product > category > showcase > platform`), `priceTokenService.js` (HMAC-SHA256 15 min), `catalogService.js` (simulador == catálogo, filtro anti-Mimos/inativos, moderação), `DropAdminRoutes.jsx` (Modo Claro/Escuro), `DropPortalPage.jsx` (Vitrine, Logo, Banner, Cores, Catálogo, Preços + Simulador), submenu colapsável em `AdminLayout.jsx` e rotas lazy em `App.jsx`.
  * **Etapa 3:** `attributionService.js` (cookie `HttpOnly` `drop_attr` 7 dias), `dropCheckoutService.js` (recálculo server-side, `409` se divergir, lock contra estoque negativo, snapshots imutáveis, zero promoção B2B), `useDropCart.js` (`drop_cart_${showcaseId}` isolado), `ShowcaseApp.jsx` (`/v/:slug/*` com CSS vars, rodapé PF/PJ e selo fixo Avante) e bypass em `StoreLayout`/`GlobalStoreOverlays`.
* **Ponto de retomada (15/12/2026 — Etapa 4 concluída e validada localmente; próximo passo: Etapa 5):**
  1. **Regras D3-rev2 e D4-rev2 aprovadas com sócio e atualizadas em `docs/DROP_AVANTE_DECISOES.md`:**
     - **D3-rev2 (Taxas):** Taxa única do gateway descontada do ganho da revendedora: Pix = `1%` e Cartão de crédito (à vista ou parcelado até 6x) = `5%` **sobre o total pago** no pedido (juros de parcelamento pagos pelo cliente final; extrato exibe *"Taxa do gateway (1% PIX / 5% Cartão sobre o total pago)"*; trava de lucro mínimo no cartão).
     - **D4-rev2 (Liberação):** Regra de **7 dias (CDC) + 2 dias de segurança = 9 dias pós-entrega**: Pix = `delivered_at + 9d`; Cartão de crédito = `MAX(paid_at + 30d, delivered_at + 9d)` (sem entrega confirmada ou com contestação/devolução, nunca libera).
     - **D5 (Saques):** Mínimo R$ 50,00, ciclo semanal, aprovação manual Pix, trava em saldo negativo pós-saque.
  2. **Etapa 4 — Financeiro, Webhooks, Entregas e FAQ Premium (Concluída e validada em 15/12/2026):**
     - **Migração `1788000020_drop_stage4_financial.js`:** coleção `drop_platform_settings` (seed `default`), campos financeiros/logísticos em `pedidos`, `breakdown_json` + `payout_release` no ledger append-only, campos de reserva/liberação/idempotência em `drop_payout_requests` e campos extras em `drop_payment_events`.
     - **Backend:** `locks.js`, `pixCryptoService.js` (AES-256-GCM), `financialSettingsService.js`, `ledgerService.js` (100% append-only compatível com hook Goja), `payoutService.js` (lock `wallet:*`, revelação auditada `Cache-Control: no-store`), `gateways/` (Mercado Pago + Stripe pronto), `dropWebhookService.js` (gancho isolado em `webhooks.js`), `dropLogisticsService.js` (sync Melhor Rastreio, alerta rastreio parado, confirmação manual de entrega, listagem LGPD).
     - **Frontend:** `DropPoliciesFaqTab.jsx` (FAQ premium fiel à Central da Cliente + D1–D11), `DropWalletAndOrdersTabs.jsx` (Carteira, Saques, Extrato e Minhas Vendas LGPD), simulador PIX/Cartão em `DropPortalPage.jsx`, e `DropAdminFinance.jsx` (Financeiro/Saques, Entregas/Alertas, Configurações e Auditoria em Modo Claro/Escuro).
     - **Validação real:** `60/60` `test:shield`, `34/34` `test:drop` (Etapas 0–5 contra PocketBase 0.38.0 real), `0` erros ESLint Web, `vite build` limpo tanto com `VITE_DROP_ENABLED=false` quanto com `VITE_DROP_ENABLED=true`.
  3. **Etapa 5 — Scheduler de Rastreio, Vitrine Fashion White-Label, Checkout Completo & Origem da Fábrica (15/12/2026):**
     - `dropTrackingScheduler.js` conectado em `apps/api/src/main.js` (intervalo 6h, `DROP_ENABLED` lido por tick, guarda anti-sobreposição, `timer.unref()`, parado em `SIGTERM`).
     - Refino visual do **Modo Claro** em `DropAdminRoutes.jsx` e `DropAdminFinance.jsx` (bordas `stone-300`/`stone-400`, `thead` `stone-100`, divisórias nítidas, hover creme `#FCF9F5`, abas ativas em dourado `#a98048`, mantendo 100% do Modo Escuro intacto). **Aprovado pelo usuário em 15/12/2026 — LEMBRETE:** após concluir o Drop da Avante, replicar este mesmo padrão de Modo Claro nítido em todo o Painel Admin!
     - **Vitrine Fashion White-Label (`/v/:slug`)** (`ShowcaseApp.jsx`, `ShowcaseProductView.jsx`, `catalogService.js`): headline editorial + filtro de categorias com sublinhado (`categoria_nome`), rodapé 100% protagonista da revendedora (zero "Avante"/"Nova Friburgo"), seletor em 2 passos (swatches de cores + chips de tamanho), selo `"Envio com rastreio"`, `resolveVariantImage` (apontando `v.imagem_url` para `products/{product.id}/{filename}` — 24/24 URLs HTTP 200) e `resolveBagLineImage` na Sacola/Resumo.
     - **Checkout Drop Blindado (`ShowcaseApp.jsx`):** placeholders 100% genéricos/white-label, máscaras (`CPF`, `CEP`, `UF`), ViaCEP automático, validação real de CPF (`isValidCPF`), campos obrigatórios com `*` e erro inline, bloqueio no botão "Confirmar pedido" listando pendências e rolando ao 1º erro.
     - **Endereço de Origem da Fábrica (Ponto de Partida do Frete):** migração `1788000030_drop_origin_address.js` (`origin_cep`, `origin_address`, `origin_city`, `origin_state`), editável exclusivamente no **Admin Drop → Configurações** (`DropAdminFinance.jsx`), visível em **modo somente leitura com cadeado** na **Central da Revendedora → Minha Vitrine** (`DropPortalPage.jsx`), e novo endpoint isolado `POST /drop/shipping/calculate` (`routes/drop/public.js`, mantendo `routes/shipping.js` intocado — Pilar 7).
     - **Contas demo locais (somente PB local, sem impacto em produção):** `teste.drop@avante.local` / `TesteDrop123!` (`/v/ana-boutique-teste`) e `admin.drop@avante.local` / `AdminDrop123!`.
     - **Estado ao encerrar 15/12/2026:** servidores locais desligados, `vite.config.js` restaurado, `60/60` `test:shield`, `34/34` `test:drop`, `0` erros ESLint.
  4. **Evolução 16/12/2026 — Blindagens em Produção + Vitrine Drop Premium + Portal Unificado:**
     - **Produção (já no ar via deploy do usuário):**
       - Resgate e pagamento de `PED-016` (Paula Fernanda Urias Cardoso — boleto → cartão 6x Mercado Pago Checkout Pro) + emissão NF-e SEFAZ.
       - **Blindagem 4 Camadas de Variação/SKU** (anti-`AVT-...` sem NCM no Bling): `UpsellSection.jsx`, `CartPage.jsx`, `apps/api/src/routes/payment.js` (`400 VARIATION_REQUIRED`) + 2 verificações permanentes no Pilar 3 (`test:shield` agora **62/62**).
       - **Correção da Transportadora na Etiqueta Gainscha** (anti-`"OUTRA"`): `apps/api/src/routes/shipping.js` (`MELHOR_ENVIO_SERVICE_NAMES`, `resolveCarrierNameFromService`, `buslog -> 22`, persistência real em `POST /gerar-etiqueta-unificada` e fallback em `GET /etiqueta-unificada/:pedidoId`) + `PedidoDetalhePage.jsx` (`Buslog Rodoviário` + inferência).
     - **Vitrine Pública Drop (`/v/:slug`) — `ShowcaseApp.jsx`:**
       - `BenefitsMarquee`: faixa contínua animada (`translate3d`, `28s linear infinite`, pausa no hover) com 6 ícones e mensagens persuasivas white-label.
       - `CategoryCircles`: categorias em círculos com foto real (`object-cover object-top`) + círculo `"Todas"` com ícone delicado `Sparkles` + headline invertida logo abaixo dos círculos.
       - `SearchBar`: centralizada no header, cantos `10px`, borda cinza em repouso que muda para `--drop-primary` no hover/foco/digitação, busca sem acentos + valor da sacola (`fmtBRL`) exibido ao lado direito.
       - `ShowcaseHeadline` + `BotanicalSprig` (v2): headline centralizada (`text-[26px]` na cor da loja), subheadline curta em 1 linha (`"Peças delicadas, pensadas para realçar sua essência."`), linhas laterais finas em cinza suave e rosa estilizada espelhada dos dois lados.
     - **Portal da Revendedora (`/portal-revenda/drop`) — `DropPortalPage.jsx`, `DropWalletAndOrdersTabs.jsx`, `DropPoliciesFaqTab.jsx`, `catalogService.js`:**
       - Unificação de *"Meu Catálogo"* + *"Meus Preços & Simulador"* na aba única **`Catálogo & Preços`** (reduzindo para **5 abas** distribuídas 100% em largura `sm:grid-cols-5`).
       - Faixa superior expansível (`Regra geral da vitrine` + `MassRulesPanel` com `Valor (%)` e botões alinhados em grid `1.4fr_1fr_1fr` altura `42px`), prateleira visual com foto/categoria/lucro estimado PIX e Cartão + `PriceDrawer` inline por peça.
       - **Refinamento do Modo Claro nítido** em todo o `portal-drop/` (bordas +1 degrau em passada única, cinzas levemente mais escuros preservando `#121212` e textos da FAQ atualizados para `"Catálogo & Preços"`).
     - **Estado ao encerrar 16/12/2026:** servidor local (`task-797`) desligado, `apps/web/vite.config.js` restaurado (`https://avantelingerie.com.br`), `62/62` `test:shield`, `0` erros ESLint Web, build de produção `VITE_DROP_ENABLED=false` validado.
  5. **Evolução 21/12/2026 — Logística Olaria/Claramel em Produção + Redesign Premium da Área da Parceira (Drop Local):**
     - **Produção (Deploy `#211` validado online em `https://avantelingerie.com.br/hcgi/api/shipping/calculate`):**
       - Whitelist oficial do Melhor Envio em `apps/api/src/routes/shipping.js` e `apps/api/src/routes/drop/public.js`: ativas apenas **Loggi Express/Ponto (`31`/`34`)**, **J&T Express (`33`)**, **iMile (`36`)**, **Buslog Rodoviário (`22`)** *(Claramel)* e **Correios PAC/SEDEX (`1`/`2`)** *(AGF Imperador — Olaria)*. Bloqueadas `Jadlog (3/4/27)`, `Total Express (35)`, `LATAM Cargo (12)`, `Azul Cargo (15/16)`, `Mini Envios (17)` e `Loggi Coleta (32)`.
       - `resolveMelhorEnvioAgency` prioriza automaticamente **Claramel (CEP `28623-440`)** para privadas e **AGF Imperador (Olaria)** para Correios; CEP de origem fallback atualizado para `28623-660`; suporte a `iMile (36)` e dropdown alinhado em `PedidoDetalhePage.jsx`.
       - Reemitidas etiquetas J&T Express de `PED-019` (`888031151715838`) e `PED-020` (`888031154550205`).
     - **Drop da Avante (Local — `62/62 test:shield`, `0` erros ESLint Web, `vite build` limpo):**
       - Novo plano de fundo **Moldura Borboletas & Eucalipto** (`frame-eucalyptus-butterflies` em `apps/web/public/drop/frame-eucalyptus-butterflies-bg.jpg`, `dropBgPatterns.js` e `themeValidator.js`).
       - Redesign editorial premium com alto contraste (`#cbbba3`, `neutral-950/700`, `#8a6328`) e sombra envolvente no `hover`/`focus-within` em todo o **Portal da Parceira** (`DropPortalPage.jsx`, `DropWalletAndOrdersTabs.jsx`, `DropPoliciesFaqTab.jsx` — Hero, Barra de 5 Abas e todas as 5 abas).
       - `apps/web/vite.config.js` atualizado para aceitar `VITE_PB_PROXY_TARGET` mantendo `https://avantelingerie.com.br` como default.
       - Servidor local (`task-194`) desligado ao encerrar.
     - **Ponto exato de retomada amanhã:** (1) decidir se sobe o redesign da Área da Parceira + fundo Borboletas & Eucalipto em Dark Launch (`DROP_ENABLED=false`) ou se faz ajustes finais na vitrine pública `/v/:slug` → (2) testar fluxo completo de compra ponta a ponta no Drop local → (3) validação contábil/jurídica (**D6**) antes de ligar em produção → (4) replicar Modo Claro nítido no restante do Admin.





  6. **Evolução 22/12/2026 — Fechamento Técnico do Checkout, Frete Assinado & Pós-Venda Drop (Claude Arquiteto + Ada):**
     - **Gateway Mercado Pago Drop (`dropMercadoPagoGateway.js` + `routes/drop/checkout.js` + `ShowcaseApp.jsx`):** conectado ao `mercadoPagoService` real para PIX Transparente (QR Code + Copia e Cola + botão copiar) e Cartão Checkout Pro (`init_point` até 6x), com fallback seguro `pending_config` quando sem credenciais.
     - **Assinatura HMAC de Frete (`priceTokenService.js` + `routes/drop/public.js` + `dropCheckoutService.js`):** `POST /drop/shipping/calculate` assina cada opção com `shipping_token` (CEP + serviço + valor + `items_hash`). No checkout, o token assinado prevalece sobre `shippingCents` do body (`409` se adulterado/CEP/itens divergirem; `422` obrigatório em `NODE_ENV=production`).
     - **Pós-Venda Drop Isolado (`dropNotificationService.js` + `dropWebhookService.js`):** webhook aprovado dispara sincronização não-bloqueante com `blingService.sincronizarPedido` (idempotente) + e-mails transacionais Resend (cliente D8/sem Lia D10; revendedora LGPD com `display_name` de `drop_showcase_settings` e sem CPF/endereço/e-mail da cliente), auditados em `drop_audit_logs`.
     - **Validação real:** `64/64` `test:shield`, `37/37` `test:drop` (nova suíte `tools/test_drop_stage5.mjs` contra PocketBase 0.38.0 real), `0` erros ESLint Web, `vite build` limpo com `VITE_DROP_ENABLED=true` e `VITE_DROP_ENABLED=false`. Recibo Claude Arquiteto: `msg_011CiHNN2p1dWhEf6fimfMae`.
     - **Evoluções adicionais no Admin Drop (22/12/2026 — noite):**
       - **Ranking Inteligente de Revendedoras (`/admin/drop/ranking` — `rankingService.js` + `DropAdminRankingTab.jsx`, construído via Claude Arquiteto `msg_011CiHTzjJvBGZ4F97Gxm9ak`):** contabiliza somente pedidos Drop aprovados (`drop_order=true && drop_payment_status='approved'`), oculta revendedoras com 0 vendas, ordena por desempenho (faturamento ou nº de vendas, nunca cronológico), 7 períodos (`today` BRT, `7d`, `15d`, `30d`, `60d`, `90d`, `all`), 3 KPIs sincronizados com o período e **régua proporcional progressiva** (barra acompanha o valor real sem preencher 100% em valores baixos). Validado com `65/65` `test:shield`, `38/38` `test:drop` e `0` erros ESLint.
       - **Auditoria Humana (`/admin/drop/auditoria` — `admin-drop.js` + `DropAdminFinance.jsx`):** enriquecimento somente leitura exibindo nome real da revendedora/admin, rótulo legível da vitrine/pedido, tradução + explicação em português para cada ação e filtro por responsável (`Admin`, `Revendedora`, `Cliente`, `Sistema`), mantendo 100% intacta a imutabilidade de `drop_audit_logs`.
     - **Gatilho "Ada! Fase 2" — Blueprint Oficial Aprovado (Domínio Próprio + Automação 1-Clique Hostinger + Caixa via Link de Indicação):**
       1. **Fluxo no Portal da Parceira (aba `Minha Vitrine`):** esconder DNS técnico por padrão e mostrar 2 botões humanos: (a) **"Quero conectar meu domínio (nós configuramos para você)"** (solicitação enviada ao Admin Drop); (b) **"Ainda não tenho domínio (comprar na Hostinger)"** apontando para o link de indicação configurável do gestor; + link discreto colapsável *"Já sei configurar DNS sozinha (avançado)"*.
       2. **Configurações no Admin Drop (`drop_platform_settings`):** chavinha `custom_domain_enabled`, campo `hostinger_affiliate_url` (link de indicação Hostinger para gerar caixa), meta opcional de vendas mínimas (`custom_domain_min_orders`) e alvo DNS da VPS (`custom_domain_dns_target`).
       3. **Automação 1-Clique no Admin Drop:** botão **"Configurar na Hostinger & Ativar"** que usa a **API oficial de DNS da Hostinger** (via `HOSTINGER_API_TOKEN` no `.env` da VPS — para domínios na conta Hostinger do gestor ou compartilhados via "Compartilhar acesso" pela revendedora) para criar automaticamente o apontamento `A`/`CNAME`, validar propagação e liberar no endpoint interno do **Caddy On-Demand TLS** (`GET /drop/caddy/allow-domain`), ativando HTTPS automático sem trabalho manual na VPS. Se o domínio estiver fora da Hostinger, gera aviso claro + link de WhatsApp pronto para a revendedora.
       4. **Fluxo de execução:** construir via **Claude Arquiteto (API)** + auditoria, implementação exclusiva e validação empírica completa pela **Ada** (`test:shield`, `test:drop`, `lint`, `vite build`).
     - **Ponto de retomada:** servidor local desligado em 22/12/2026. Próximos passos possíveis: (1) **"Ada! Fase 2"** (Domínio Próprio + Automação Hostinger) → (2) commit + deploy em Dark Launch (`DROP_ENABLED=false`) → (3) validação contábil/jurídica (**D6**) + segredos fortes (`DROP_PRICE_SECRET`, `DROP_PIX_SECRET`) na VPS para ligar o piloto → (4) replicar Modo Claro nítido no restante do Admin.
  7. **Evolução 23/12/2026 — Fase 2 Concluída (Domínio Próprio + Automação 1-Clique Hostinger + Link de Indicação + Caddy On-Demand TLS):**
     - **Construção Claude Arquiteto (API Sonnet 5.5) + Auditoria/Implementação Ada:** recibos `msg_011CiJbrURBjEbD9mCMDQu9A` (Parte 1) e `msg_011CiJbyEtHXrf146PkdvmZL` (Parte 2).
     - **Migração PocketBase `1788000050_drop_custom_domains.js`:** campos `custom_domain_enabled`, `hostinger_affiliate_url`, `custom_domain_min_orders`, `custom_domain_dns_target` e `custom_domain_support_whatsapp` em `drop_platform_settings` + nova coleção `drop_custom_domains` (índice único de domínio).
     - **Backend (`hostingerDnsService.js`, `customDomainService.js`, `financialSettingsService.js`, `routes/drop/public.js`, `portal.js`, `admin-drop.js`):** automação 1-clique via API DNS da Hostinger (`HOSTINGER_API_TOKEN`), fallback gracioso com texto pronto de WhatsApp, endpoint interno Caddy On-Demand TLS (`GET /drop/caddy/allow-domain`), resolução pública por host (`GET /drop/showcases/resolve?host=...`) e auditoria em `drop_audit_logs`.
     - **Frontend:** `DropDomainCard.jsx` (Portal da Parceira → `Minha Vitrine`), `DropAdminDomainsTab.jsx` (`/admin/drop/dominios`), novo card em `SettingsTab` + traduções `custom_domain.*` na Auditoria Humana (`DropAdminFinance.jsx`), suporte a domínio próprio em `App.jsx` e `ShowcaseApp.jsx`.
     - **Validação empírica:** `66/66` `test:shield`, `42/42` `test:drop` (`tools/test_drop_stage6.mjs` contra PocketBase 0.38.0 real), `0` erros ESLint Web, `vite build` limpo (`VITE_DROP_ENABLED=false` e `true`).
     - **Credenciais & Dados Hostinger (23/12/2026 — sem segredos aqui):**
       - **Link de Indicação Hostinger:** `https://www.hostinger.com/br?REFERRALCODE=RT7AVANTERND`
       - **IPv4 Público da VPS Avante:** `179.198.100.7` (`srv1860757.hstgr.cloud`, KVM 2)
       - **Token de API (`avante-drop-dns`):** gerado com sucesso (validado empiricamente com `HTTP 200` em `/api/domains/v1/portfolio`) e salvo somente nos arquivos locais `.env` e `apps/api/.env` (ignorados pelo Git).
     - **Fase 2.1 Concluída (23/12/2026 — Claude Arquiteto `msg_011CiJmPmffwZTiLTtqxyeSn` + Ada):**
       - Migração `1788000060_drop_domain_purchase_offer.js`: `domain_sale_enabled`, `domain_sale_price_cents` (`12990`), `domain_sale_tlds` (`com.br,com`) em `drop_platform_settings` + `purchase_requested`, `quoted_price_cents`, `payment_status` (`not_required|pending|paid`) em `drop_custom_domains`.
       - `hostingerDnsService.js` (`checkHostingerDomainAvailability` via `/api/domains/v1/availability` validado com `HTTP 200` real), `customDomainService.js` (`checkDomainAvailabilityForPortal`, `requestDomainPurchase` com revalidação anti-ocupado/anti-premium e cruzamento local, `decideCustomDomainAdmin` com `mark_paid`), rotas `POST /drop/portal/domain/check-availability` e `/request-purchase`.
       - UI: aba dedicada **`Domínio Próprio`** no Portal da Parceira (`DropPortalPage.jsx` + `DropDomainCard.jsx` com buscador em tempo real + botão PIX WhatsApp), configurações unificadas na aba **`Domínios`** do Admin Drop (`DropAdminDomainsTab.jsx` com toggle de venda direta + botão **`Marcar Pago`**).
       - Validação: `66/66` `test:shield`, `43/43` `test:drop`, `0` erros ESLint Web, `vite build` (`false` e `true`).
     - **Melhorias de Conversão & Design da Vitrine Pública (`/v/:slug` — Itens 1 a 4b, 23/12/2026, Claude Arquiteto `msg_011CiJuHZh7Zui1YgxQjVFLJ` + Ada):**
       - Painel vidro fosco apenas na Headline/Subheadline; `showcaseUtils.js`, `ShowcaseProductCard.jsx` (bolinhas reais de cor clicáveis que trocam a foto, parcelamento real Avante R$ 9,90 mín / 6x máx, selo `Últimas unidades` <= 3, badge vermelha `XX% OFF` real, botão `Ver peça` vivo na cor da loja no hover); barra de filtro por tamanho (`Todos · P · M · G · GG`) + ordenação; WhatsApp flutuante da revendedora; Modal `ShowcaseSizeGuideModal.jsx` padrão BR (3 abas) acessível no Header e na página da peça. Validado: `66/66` `test:shield`, `43/43` `test:drop`, `0` erros ESLint Web, `vite build` limpo.
     - **Auditoria & Correção Completa de Responsividade Mobile (`375×812`) + Desktop (`1280×800`) no Drop (23/12/2026):**
       - Corrigidos e revalidados empiricamente no navegador (`0px` de overflow em todas as telas): Header da vitrine (`min-w-0 truncate` + botão `Medidas` no mobile + sacola minimalista), `CategoryCircles` sem corte à esquerda, `ShowcaseProductView` (`min-w-0` eliminando overflow de `+312px`), `ShowcaseSizeGuideModal` via `createPortal` (`z-[9999]` acima do header), `ShowcaseFaq` em vidro fosco idêntico à Headline, `DropPortalPage` (`Catálogo & Preços` empilhando botões sem sobreposição) e `DropAdminRankingTab` (quebra limpa do link `/v/:slug` e eixo responsivo). Validado: `66/66` `test:shield`, `0` erros ESLint Web, `vite build` limpo, 4/4 `PASS` no reteste mobile real.

      - **Fechamento UX/Conversão & Checkout Completo do Drop (23/12/2026 — noite):**
        - **Vitrine (`/v/:slug`):** banner colado ao carrossel horizontal; header limpo (removido `Atendimento`, ícones `Tamanhos` e `Medidas` pretos); botão flutuante do WhatsApp redondo, verde intenso e pulsante com ícone oficial; bloco único branco transparente (`bg-white/55 border-white/75`) unificando Headline + Cards + FAQ; cards padronizados em todas as páginas (`ShowcaseProductCard` único, inclusive em *"Quem comprou também levou"* na página do produto) com bolinhas de cor centralizadas, foto sem corte (`object-contain`), etiqueta vermelha compacta, botão `Ver peça` mais encorpado e preço `de R$ XX,XX` (riscado) ↔ `por R$ XX,XX` (negrito real com pesos 800/900 em `dropFonts.js`).
        - **Página do Produto (`ShowcaseProductView.jsx`):** miniaturas na lateral esquerda (desktop), bloco único branco transparente englobando foto (fundo branco) + divisor gradiente + informações + descrição + *"Quem comprou também levou"*, 5 estrelas douradas (`4,9 · Alta aprovação`) ao lado da categoria e preço `de ... por ...`.
        - **Apps VIP na Sacola & Checkout do Drop (auditado via Claude Arquiteto `msg_011CiKURJ8Yq3LXWrmAi4x8C`):** 1 App VIP Grátis à escolha OU Combo dos 3 Apps por **+R$ 9,90 (100% Avante, fora de `drop_order_items` e do ledger da revendedora)**; migração `1788000070_drop_mimo_fields.js` (`drop_mimo_type`, `drop_mimo_cents`), `dropMimoApps.js` (anti-fraude `422`), `DropBagMimoOffer.jsx` integrado no bloco único branco transparente da sacola, miniaturas ampliadas no Resumo e cobertura real no `test_drop_stage3.mjs`.
        - **Checkout 100% Transparente (PIX + Cartão de Crédito sem sair da loja):** `GET /drop/payment/public-key`, `dropMercadoPagoGateway.js` migrado para `createCardPayment` PCI-DSS, `DropCreditCardForm.jsx` nativo em até 6x (recusa `402` com rollback de estoque sem perder sacola), bloco esquerdo no branco transparente, e **Retirada no Local (Grátis)** para CEPs da região de saída (`28600-000` a `28636-999` / Nova Friburgo) com horários (seg–qui 8h–17h, sex 8h–13h) e exigência de número do pedido + documento com foto.
        - **Página de Compra Confirmada (`DropOrderConfirmation.jsx`):** chuva contínua de confetes em Canvas nativo, bloco branco transparente, progresso, PIX Copia e Cola, Apps VIP reservados/liberados e rota `/v/:slug/pedido-confirmado` (com `?preview=1`).
        - **Validação final do dia:** `67/67` `test:shield`, `3/3` `test_drop_stage3.mjs` (PocketBase 0.38.0 real), `0` erros ESLint Web, `vite build` limpo.
      - **Auditoria Completa Panorâmica + Blindagem Loja Principal + Apps VIP Exclusivos (24/12/2026 — Claude API Sonnet 5.5 em 3 blocos + Ada):**
        - **Popup Inicial 2027:** atualizado para `/popup-drop-avante-2027.png?v=2` (PNG RGBA 100% transparente sem fundo preto, `shadow-none` + `drop-shadow` na silhueta, chave `avante_welcome_seen_2027`).
        - **Auditoria 3 Blocos Claude API (`msg_011CiLaagoWmrQVvv1sDzK8C`, `msg_011CiLahUHtLi1Gt65bqTHzg`, `msg_011CiLakXHo3ePszKB1BH3H6`):** 15 correções cirúrgicas no Drop (migração `1788000080_drop_schema_hardening.js`, normalização de datas no hook `drop-immutability.pb.js`, isolamento total no webhook Drop mesmo com flag desligada, anti-fraude Retirada no Local apenas faixa CEP `28600-000`–`28636-999` + `rateLimit` de frete, LGPD hash em `drop_audit_logs.actor`, idempotência de `drop_payment_events`/`drop_wallets`, bloqueio de segredo hardcoded em produção, `overwrite: false` DNS Hostinger, bloqueio externo `404` de `/hcgi/api/drop/caddy/*`, faturamento líquido no ranking, bloqueio de `?preview=1`/`?status=approved` em produção, preservação da sacola em recusa de cartão + trava anti-duplo clique + TTL 30 min sem CPF, `mp.getPaymentMethods({ bin })` + limpeza de `cardNumber`/`cvv` e isolamento total de `customDropHost` em `App.jsx`).
        - **Blindagem dos Webhooks da Loja Principal (`apps/api/src/routes/webhooks.js`):** validação HMAC/token Bling (`verifyBlingWebhookRequest`) + 100% dos filtros parametrizados via `pb.filter(...)`; assinatura estrita Mercado Pago (`401` em inválida) + retry `503` em falhas transitórias; `withLock('order:...')` com re-leitura atômica impedindo baixa dupla de estoque no Mercado Pago e Stripe.
        - **Apps VIP Exclusivos (`/mimos/*`):** criado `apps/api/src/services/mimoAccessService.js`, endpoints `/payment/mimo-access/verify`, `/claim` e `/order-tokens` em `payment.js`, guarda `MimoAccessGuard.jsx` nas 3 rotas `/mimos/*` e links assinados `?t=<token>` emitidos automaticamente após pagamento em `OrderConfirmation.jsx` e `DropOrderConfirmation.jsx`.
        - **Alinhamento comercial confirmado pelo usuário (24/12/2026):** manter preço `de/por` automático (+30% quando sem preço antigo) e `4,9 ⭐ Alta aprovação` fixo na vitrine Drop; manter `/mimos/*` trancado por link exclusivo assinado pós-compra.
        - **Prova Social 100% Real & Limpeza no Drop (`0a0e775`):** removidos todos os pedidos fictícios e fotos Unsplash de `marketing.js` e `SocialProofToast.jsx` (agora exibe somente pedidos reais confirmados/pagos/enviados/entregues com foto real do produto no PocketBase); `SocialProofToast` e `LiaWidget` 100% removidos de todas as rotas do Drop (`/v/*`, domínio próprio, `/portal-revenda/drop`, `/admin/drop`, `/drop-avante`).
        - **Validação final:** `67/67` `test:shield`, `44/44` `test:drop` (PocketBase 0.38.0 real), `6/6` unitário `mimoAccessService`, `0` erros ESLint Web, `vite build` limpo (`VITE_DROP_ENABLED=true` e `false`).
        - **Biblioteca de Banners Prontos White-Label (26/12/2026):**
          - Migração `1788000090_drop_banner_presets.js` (coleção `drop_banner_presets`: `title`, `slot_type`, `campaign`, `image`, `active`, `sort_order`; API rules `null`).
          - Backend `bannerLibraryService.js` + rotas Admin (`/admin/drop/banner-presets`) e Portal (`/drop/portal/banner-presets` + `POST /drop/portal/showcase/apply-banner-preset` copiando a imagem para `drop_showcase_settings` em 1 clique).
          - UI: aba **`Banners`** em `/admin/drop/banners` (`DropAdminBannersTab.jsx`, Modo Claro/Escuro) + botão **`Biblioteca Pronta`** em cada slot de banner na Central da Revendedora (`DropPortalPage.jsx` + `DropBannerLibraryModal.jsx` filtrada automaticamente pelo tamanho do slot e campanha).
          - **34 banners prontos** (Ano Todo, Janeiro e Fevereiro) otimizados de ~83 MB para **2,98 MB em WebP** e importados no PocketBase local via `tools/import_drop_banners.mjs` (idempotente — aceita rodar de novo quando o usuário criar Março/Maio/Junho/Novembro/Dezembro e também contra produção usando `DROP_IMPORT_PB_URL`).
          - Validação: `67/67` `test:shield`, `44/44` `test:drop`, `0` erros ESLint Web, `vite build` limpo (`VITE_DROP_ENABLED=true` e `false`).

---

### 8. Bling ERP (`Avante AdminAPI`) — Escopos OAuth & Blindagem (14/12/2026)
* **Aplicativo Bling:** `Avante AdminAPI` (Privado, Aprovado).
* **Escopo Obrigatório Adicional:** **`Notas Fiscais`** (*Permite visualizar os registros de Notas Fiscais*) — indispensável para o botão **"Puxar NF-e do Bling"** no painel de pedidos (`consultarNfeBlingPorPedido` em `apps/api/src/routes/shipping.js`). Sem ele, `GET /Api/v3/nfe/{id}` retorna `403 insufficient_scope`.
* **Invariantes Blindadas no Pilar 6 (`npm run test:shield`):** proibido `/produtos?pesquisa=`; obrigatório match exato SKU/nome; obrigatório `criterio=5` para reativar produtos inativos; `executeBlingRequestWithRetry` em `blingService.js` e `routes/bling.js`; timeout `90s` + alerta explícito em `ProdutoForm.jsx`; preservação de `consultarNfeBlingPorPedido` em `shipping.js`.
