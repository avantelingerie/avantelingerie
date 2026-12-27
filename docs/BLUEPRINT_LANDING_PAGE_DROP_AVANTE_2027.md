# Blueprint Estratégico & Técnico — Landing Page de Captação Drop da Avante 2027

> **Elaborado em:** 26/12/2026 (Pesquisa via Browser em fontes oficiais: `web.dev`, `support.google.com`, `developers.google.com`, `unbounce.com` + análise de palavras-chave do mercado brasileiro de moda íntima).  
> **Objetivo:** Servir como guia mestre para a construção da Landing Page oficial de anúncios pagos (**Google Ads** e **Meta Ads**) focada em **captar e converter novas revendedoras** para o projeto **Drop da Avante** (início: **03 de Janeiro de 2027**).

---

## 1. Fundamentos de Alta Conversão (CRO & Psicologia de Compra)

### Regras Inegociáveis para Tráfego Pago
1. **Página 100% Dedicada (Zero Vazamento de Navegação):**
   - Nunca enviar tráfego de anúncio para a home da loja varejo/atacado.
   - Remover menu global, barra de busca, links para redes sociais no topo e distrações.
   - Toda a página existe para **1 única Ação Mais Desejada (MWA — Most-Wanted Action):** *capturar a candidata à revendedora (Formulário ultra-curto / Cadastro Gratuito + redirecionamento qualificado para WhatsApp)*.
   - Links legais (Privacidade / Termos) devem abrir em **modal**, mantendo a visitante na página.
2. **Regra dos 15 Segundos (Acima da Dobra / Above-the-Fold):**
   - Visitantes vindas de anúncios decidem em **menos de 15 segundos** se ficam ou fecham a aba (Unbounce).
   - Antes de rolar a tela, precisa ficar 100% claro: **o que é**, **para quem é**, **o diferencial (zero estoque + fábrica própria + saque PIX sem mínimo)** e **o que acontece ao clicar**.
3. **Copy > Design (2x mais impacto em conversão):**
   - Segundo o *Unbounce Conversion Benchmark Report*, a clareza da copy pesa **2x mais** na taxa de conversão do que o design isolado.
   - **Linguagem simples e humana (nível 5ª–7ª série):** páginas escritas de forma direta e acessível convertem em média **11,1%** — **56% a mais** do que textos de nível intermediário e **mais que o dobro** de textos formais/corporativos (**5,3%**).
   - **Message Match exato (Anúncio ↔ Headline):** a promessa principal do anúncio no Google/Instagram deve ser espelhada literalmente na headline da Landing Page.
   - **CTAs orientados a resultado:** trocar *"Saiba Mais"* por *"Quero Minha Loja Virtual Gratuita"* ou *"Garantir Minha Vaga para 03/01"*.
4. **Mobile-First Absoluto:**
   - **83% das visitas** em Landing Pages vêm do celular (Unbounce), e cada **1 segundo de atraso no mobile reduz conversões em até 20%** (Google Ads Help).
   - Layout em coluna única limpa no mobile, botões confortáveis para o polegar (`min-h-[48px]`), formulários de **2 a 3 campos no máximo** (*"eu preencheria isso dentro do ônibus?"*) e **Barra CTA Fixa (Sticky Mobile CTA)** no rodapé após rolar a primeira dobra.

---

## 2. Arquitetura da Página — As 9 Seções ("Um Trabalho por Seção")

| # | Seção | Trabalho Principal (CRO) | Elementos & Interatividade |
| :-: | :--- | :--- | :--- |
| **1** | **Hero Editorial + VSL (Acima da Dobra)** | Capturar atenção em <15s e gerar play/clique imediato | Eyebrow `LANÇAMENTO 03 DE JANEIRO DE 2027 · NOVA FRIBURGO/RJ` · Headline persuasiva · Subhead simples · **Player do vídeo oficial (`tour-central-revendedoras.mp4`) com capa oficial `drop-tour-poster.webp` (`fetchpriority="high"`, `preload="none"`)** · CTA dourado principal + 3 selos (Zero Estoque · Fábrica Própria · Saque PIX Sem Mínimo). |
| **2** | **Faixa de Autoridade Real (E-E-A-T)** | Gerar confiança imediata em oferta ligada a renda | CNPJ real da Avante Lingerie, endereço/polo de Nova Friburgo (RJ), fabricação própria de alta costura, nota fiscal e envio nacional com rastreio. |
| **3** | **Como Funciona em 3 Passos Vivos** | Tornar o modelo simples e palpável | 3 cards animados via scroll-reveal: **01. Monte sua loja em minutos** (banners prontos em 1 clique) → **02. Defina seu lucro** (piso/teto transparente) → **03. A fábrica entrega e você saca no PIX** (sem valor mínimo). |
| **4** | **Simulador Interativo de Lucro** | Fazer a visitante *sentir* o próprio ganho (Main Content de alto valor SEO) | Sliders interativos: *"Peças vendidas por semana"* × *"Lucro médio por peça"* → calcula projeção semanal/mensal líquida em tempo real (`INP <= 200ms`), já considerando taxas transparentes (1% PIX / 5% Cartão). |
| **5** | **Tour Interativo pelas 6 Abas da Central** | Mostrar que o sistema é real, pronto e luxuoso | Abas clicáveis com mockup de MacBook/iPhone mostrando os **prints reais em HD** (`Minha Vitrine + Biblioteca Pronta de Banners`, `Catálogo & Preços`, `Domínio Próprio`, `Minhas Vendas`, `Carteira & Saques Sem Mínimo`, `Políticas & FAQ`). |
| **6** | **Comparativo Visual** | Quebrar a objeção "por que não revender do jeito comum?" | Tabela lado a lado: **Revenda Tradicional** (dinheiro preso em estoque, correr nos Correios, risco de encalhe) vs. **Drop da Avante 2027** (zero estoque, embalagem e envio pela fábrica, saque PIX sem mínimo). |
| **7** | **Bastidores da Fábrica & Provas Reais** | Provar que existe indústria real por trás | Fotos reais da confecção em Nova Friburgo e peças com modelos reais + depoimentos autênticos. *(Regra E-E-A-T: nunca usar fotos falsas de IA para simular depoimentos.)* |
| **8** | **Quebra de Objeções & FAQ Inteligente** | Eliminar dúvidas financeiras/operacionais perto da decisão | Acordeão limpo + Schema `FAQPage` JSON-LD cobrindo: CPF vs. CNPJ, saque PIX sem valor mínimo, prazos de liberação (9d PIX / 30d Cartão), taxas (1% / 5%), trocas 100% pela Avante, início em 03/01/2027. |
| **9** | **CTA Final + Formulário Ultra-Curto (2–3 campos)** | Converter quem leu tudo | Formulário direto: **Nome**, **WhatsApp (com DDD)** e seleção rápida (**Já revende lingerie?** Sim / Quero começar). Ao enviar: registra lead no PocketBase, dispara evento `Lead` (Meta CAPI + Google Ads) e abre botão direto para falar com a equipe no WhatsApp. |

---

## 3. Animações Vivas & Premium SEM Destruir Performance (`web.dev`)

Para a página ser **viva, fluida, sofisticada (Obsidian, Dourado e Creme)** e ainda atingir **nota 95–100 no PageSpeed Insights**:

1. **Apenas Propriedades de Compositor (GPU):**
   - Animar **exclusivamente `transform`** (`translate3d`, `scale`, `rotate`) e **`opacity`**.
   - **Proibido** animar `top`, `left`, `width`, `height` ou `box-shadow` com blur grande (demos oficiais do `web.dev` mostram ~50% de quadros perdidos com `top/left` contra ~1% com `transform`).
   - Animações compositadas com `transform` **não contam como CLS**.
   - Usar `will-change: transform, opacity` apenas de forma pontual (nunca em todos os elementos).
2. **Scroll-Reveal Seguro (`IntersectionObserver`):**
   - Reservar sempre a geometria final (`width`, `height`, `aspect-ratio`) para que nenhum elemento empurre o layout ao aparecer (`CLS <= 0.1`).
   - **Nunca esconder nem atrasar o Hero (LCP):** a headline, o CTA principal e o poster do vídeo devem renderizar visíveis no frame inicial sem depender de JavaScript de animação para aparecer.
3. **Vídeo VSL Ultra-Leve (`preload="none"`):**
   - Usar `<video controls playsInline preload="none" poster="/drop-tour-poster.webp">` com `<link rel="preload" as="image" href="/drop-tour-poster.webp" fetchpriority="high">` no `<head>`.
   - Opcionalmente fazer upgrade para `preload="metadata"` no `onMouseEnter` / `onTouchStart` para resposta instantânea ao clique sem gastar banda na abertura.
   - Se usar micro-loops ambientais (ex.: brilho sutil de fábrica), usar `<video muted loop playsinline loading="lazy">` em vez de GIFs pesados.
4. **Simulador Interativo Rápido (`INP <= 200ms`):**
   - Cálculos síncronos leves em React (sem bibliotecas pesadas de gráfico); manter callbacks de slider minimalistas para renderizar o próximo frame em `< 16ms`.
5. **Acessibilidade Obrigatória (`prefers-reduced-motion`):**
   - Respeitar `@media (prefers-reduced-motion: reduce)` desligando movimentos decorativos, parallax e zooms para usuárias sensíveis a movimento.

---

## 4. SEO Impecável, Algoritmo do Google & Google Ads Quality Score

### 4.1 Metas Core Web Vitals (Percentil 75 — Mobile & Desktop)
| Métrica | O que mede | Meta Google ("Bom") | Nossa Meta Avante |
| :--- | :--- | :---: | :---: |
| **LCP** (*Largest Contentful Paint*) | Velocidade de carregamento do elemento principal (Hero/Poster) | `<= 2,5 s` | **`<= 1,8 s`** |
| **INP** (*Interaction to Next Paint*) | Rapidez de resposta a cliques, abas e sliders do simulador | `<= 200 ms` | **`<= 100 ms`** |
| **CLS** (*Cumulative Layout Shift*) | Estabilidade visual durante toda a vida da página | `<= 0,1` | **`<= 0,02`** |

### 4.2 Google Ads Quality Score (1–10) & Redução de CPC
O Índice de Qualidade (Quality Score) avalia 3 pilares: **CTR Esperado**, **Relevância do Anúncio** e **Experiência na Página de Destino**.
- Quanto maior a nota de *Experiência na Página de Destino* (*Acima da média*), **menor o CPC real pago por clique** e maior o *Ad Rank*.
- Como garantir nota máxima:
  1. **Velocidade mobile real** (LCP < 2s, zero popups invasivos bloqueando o conteúdo — **não** exibir WelcomeModal/SocialProofToast/LiaWidget na LP!).
  2. **Alinhamento semântico natural** entre a palavra-chave do anúncio, o título do anúncio, o `<title>`, o `<h1>` e o primeiro parágrafo (sem *keyword stuffing*).
  3. **Transparência comercial (E-E-A-T):** política clara de taxas, prazos, CNPJ, endereço em Nova Friburgo/RJ e contato oficial visíveis no rodapé.

### 4.3 Banco de Palavras-Chave (Brasil — Moda Íntima, Fábrica & Dropshipping)

#### A) Fundo de Funil (Alta Intenção — Google Ads Pesquisa + `<h1>` / `<title>`)
- `dropshipping moda íntima nacional`
- `fornecedor de dropshipping lingerie`
- `fábrica que faz dropshipping de lingerie`
- `revender lingerie sem estoque`
- `lingerie direto da fábrica para revenda`
- `fábrica de lingerie Nova Friburgo atacado`
- `moda íntima atacado direto da fábrica`
- `como abrir loja virtual de lingerie sem estoque`

#### B) Meio de Funil (Descoberta & Conteúdo SEO / FAQ)
- `como começar a revender lingerie`
- `como funciona dropshipping de moda íntima`
- `melhor fábrica de lingerie para revender`
- `marcas de lingerie para revender com margem alta`
- `revenda de moda íntima online lucro`

#### C) Cauda Longa (Long-Tail — CPC mais barato e alta conversão)
- `fornecedor de lingerie para dropshipping Brasil`
- `revender lingerie de renda direto de fábrica`
- `loja virtual própria de moda íntima sem investir em estoque`
- `pijamas e lingeries direto de fábrica para revenda`

#### D) Palavras-Chave NEGATIVAS Obrigatórias no Google Ads (Proteção de Verba!)
Para evitar pagar cliques de consumidor final comprando 1 peça ou curiosos fora do perfil:
- `varejo`, `comprar 1 peça`, `loja perto de mim`, `shein`, `shopee`, `mercado livre`, `aliexpress`, `usada`, `brechó`, `grátis sem trabalhar`, `vaga de emprego`, `costureira`, `molde`, `curso grátis`.

### 4.4 SEO Técnico & Dados Estruturados (JSON-LD)
- **URL limpa e canônica:** `https://avantelingerie.com.br/drop-avante` (com `<link rel="canonical">`, OpenGraph completo com `drop-tour-poster.webp`, e Twitter Card para compartilhamento bonito no WhatsApp!).
- **Title Tag (55–60 chars):** `Drop da Avante | Sua Loja Virtual de Lingerie Sem Estoque`
- **Meta Description (145–155 chars):** `Tenha sua própria loja virtual de moda íntima direto da fábrica em Nova Friburgo. Zero estoque, entrega por nossa conta e saque PIX sem valor mínimo.`
- **JSON-LD (`<script type="application/ld+json">`):**
  1. `Organization` (Avante Lingerie LTDA - ME, CNPJ, endereço Nova Friburgo/RJ, logo, contatos);
  2. `VideoObject` (Tour Oficial da Central das Revendedoras, thumbnail `drop-tour-poster.webp`, `contentUrl` `/video/tour-central-revendedoras.mp4`, duração `PT4M33S`);
  3. `FAQPage` (todas as perguntas/respostas da Seção 8 — estudos de caso do Google apontam **+25% a +82% de CTR** com rich results).
- **Indexação Mobile-First:** Design 100% responsivo na mesma URL, com o mesmo HTML, metadados e JSON-LD no mobile e desktop.

---

## 5. Rastreamento Inteligente de Conversões (Ads + Analytics)

Para alimentar os algoritmos de otimização do Google Ads e Meta Ads desde o 1º clique:
- **Eventos de Funil (DataLayer / gtag + Meta Pixel + Meta CAPI `/hcgi/api/marketing/capi`):**
  1. `PageView` / `ViewContent` (com UTMs preservadas: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `gclid`, `fbclid`);
  2. `VideoPlay` e `VideoProgress` (25%, 50%, 75%) no player do Tour Oficial;
  3. `CalculatorInteract` quando a visitante mexe nos sliders do Simulador de Lucro (sinal fortíssimo de intenção para remarketing!);
  4. `Lead` (Conversão Principal — enviado com `event_id` único para deduplicação Pixel + CAPI) ao enviar o formulário de cadastro/pré-inscrição.
- **Armazenamento de Leads:** salvar cada lead em PocketBase (com UTMs e origem) + notificação instantânea no WhatsApp da equipe se desejado.

---

## 6. Plano de Construção para Amanhã (Checklist Ada + Lumi + Vértice + Sentinel)

1. **Etapa 1 — Estrutura & Isolamento:**
   - Evoluir `apps/web/src/pages/DropAvantePage.jsx` (ou rota dedicada `/drop-avante`) ocultando `WelcomeModal`, `SocialProofToast` e `LiaWidget` para foco 100% em conversão (sem alterar a loja principal — Pilar 7 preservado).
2. **Etapa 2 — Design System Editorial + Motion GPU:**
   - Implementar as 9 seções com paleta Obsidian `#0B0A09`, Dourado `#C59B5F` / `#E6C78F` e Creme `#FAF6F0`, animações `transform`/`opacity` via `IntersectionObserver`, `prefers-reduced-motion` e **Simulador Interativo de Lucro**.
3. **Etapa 3 — SEO, JSON-LD & Rastreamento:**
   - Injetar `<title>`, meta description, OpenGraph, `Organization` + `VideoObject` + `FAQPage` JSON-LD, `preload` do `drop-tour-poster.webp` e eventos CAPI/Google Ads com captura de UTMs.
4. **Etapa 4 — Formulário de Captação + WhatsApp:**
   - Formulário 3 campos (Nome, WhatsApp, Experiência) persistindo lead no backend + botão de continuidade imediata no WhatsApp + Sticky Mobile CTA.
5. **Etapa 5 — QA & Auditoria Empírica (Primeira Regra de Ouro):**
   - Testar desktop (`1440×900`) e mobile (`390×844`) no navegador real, validar `test:shield`, `test:drop`, `vite build` (`true`/`false`), validar zero CLS/erros de console e testar o envio real de um lead de teste antes do deploy!
