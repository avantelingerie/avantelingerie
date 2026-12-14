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
* **Ponto de retomada (11/12/2026 — aguardando alinhamento com sócio antes de codar):**
  1. **Regras D3-rev1 e D4-rev1 registradas em `docs/DROP_AVANTE_DECISOES.md` (pendentes de validação final com sócio):**
     - **D3-rev1 (Taxas):** Pix = `1%` e Cartão (à vista ou parcelado) = `5%` sobre o valor dos produtos vendidos (juros de parcelamento pagos pela cliente final; trava de lucro mínimo no cartão).
     - **D4-rev1 (Liberação):** Pix = `10 dias pós-entrega`; Cartão = `MAX(paid_at + 30d, delivered_at + 7d)` (se não entregue, nunca libera sozinho).
     - **D5 (Saques):** Mínimo R$ 50,00, ciclo semanal, aprovação manual Pix, trava em saldo negativo pós-saque.
  2. **Etapa 4 — Financeiro:** Blueprint do `claude-arquiteto` (Claude API) já gerado em rascunho (`parecer_claude_etapa4.md`); **nenhum arquivo de código foi alterado ainda**. Assim que o usuário retornar com o ok/ajustes do sócio, iniciar a implementação e testes da Etapa 4 (`webhooks.js` idempotente, `drop_payment_events`, `ledgerService` append-only, máquina D4-rev1, saldo negativo D5, saques Pix manuais, Admin Financeiro/Auditoria + Portal Carteira/Saques e Histórico de Vendas LGPD).
  3. **Etapa 5 — E2E Completo, Dark Launch na VPS e Piloto Controlado** (incluindo validação contábil/jurídica D6 e eventual decisão sobre domínio neutro ou particular).




