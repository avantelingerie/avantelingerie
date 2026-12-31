# Plano de Execução — Fábrica Invisível (*Blind Shipping*) & Private Label (Drop da Avante 2027)

> **Registrado em:** 30/12/2026  
> **Objetivo Estratégico:** Manter a **Avante Lingerie 100% discreta** para o consumidor final das vitrines Drop (`DRP-...`) — destacando a marca da revendedora em e-mails, vitrine e embalagem — preservando intacta a operação direta de **Varejo & Atacado (`PED-...`)** e preparando o terreno para a futura linha de receita com **Etiqueta Própria (*Private Label*)**.

---

## Ordem de Prioridade (Execução Cirúrgica)

### Prioridade 1 — Aquisição do Domínio Neutro + Verificação no Resend *(Infraestrutura)*
- [ ] Adquirir 1 domínio neutro na Hostinger (~R$ 40/ano), sem referência à marca Avante (ex.: `centraldepedidos.com.br`, `avisodeenvio.com.br`, `meupedidoseguro.com.br`).
- [ ] Adicionar e verificar esse domínio na mesma conta do **Resend** (sem custo adicional de assinatura), configurando os registros DNS (SPF/DKIM/DMARC) na Hostinger.
- [ ] Adicionar no `/root/avantelingerie/.env` da VPS:
  ```env
  DROP_RESEND_FROM=pedidos@SEU_DOMINIO_NEUTRO.com.br
  ```
  *(O domínio `avantelingerie.com.br` continua em `RESEND_FROM` exclusivamente para Varejo & Atacado `PED-...`.)*

### Prioridade 2 — Isolamento Total de E-mails, Rastreio e WhatsApp (`PED-` vs. `DRP-`) *(Código)*
- [ ] **E-mail da Cliente Final (`apps/api/src/services/drop/dropNotificationService.js`):**
  - Ler `process.env.DROP_RESEND_FROM` (com fallback seguro se ainda não estiver preenchido).
  - Montar remetente dinâmico com o nome da vitrine da revendedora: `[Nome da Vitrine] <pedidos@dominio-neutro.com.br>`.
  - Reformular o layout do e-mail para usar **nome, cores e WhatsApp da revendedora**, removendo qualquer menção a *"Avante Lingerie — Moda íntima de fábrica"* e qualquer link para `avantelingerie.com.br`.
  - Manter apenas 1 linha discreta técnica no rodapé para cumprimento do Decreto nº 7.962/2013 (faturamento/logística), sem link clicável e sem propaganda.
- [ ] **Trava Anti-Vazamento em Rastreio e WhatsApp (`shipping.js` / `notificationService.js` / `recoveryService.js`):**
  - Garantir verificação explícita (`String(order.numero_pedido).startsWith('DRP-')`): pedidos Drop **nunca** disparam WhatsApp da Avante/Lia nem templates de e-mail da loja oficial para a cliente final da revendedora — todo aviso de rastreio de pedido `DRP-` sai pelo canal neutro do Drop.
- [ ] **Revisão de Textos Residuais na Vitrine/Domínio:**
  - Garantir que nenhum texto da vitrine pública ou checkout direcione a cliente para `avantelingerie.com.br`.

### Prioridade 3 — Expedição Física Neutra (*Blind Shipping*) + Upsell de Embalagem *(Operação)*
- [ ] Separar fluxo físico na expedição para pedidos com prefixo **`DRP-`**:
  - Enviar em **caixa/envelope liso neutro** (sem logo da Avante, sem cartão/panfleto da Avante, sem QR Code da loja oficial).
  - DANFE/NF-e dobrada de forma discreta (único documento legal onde consta o CNPJ faturador `54.615.037/0001-53`).
- [ ] *(Opcional de receita extra)* Criar opção paga para a revendedora incluir **Cartão de Agradecimento Personalizado** com a marca/Instagram dela dentro da caixa.

### Prioridade 4 — Fase 2: Etiqueta Própria (*Private Label*) *(Nova Fonte de Receita)*
- [ ] Estruturar serviço sob demanda de **etiqueta/tag própria da revendedora**:
  - Revendedora adquire lote de etiquetas/tags com sua marca (mantido em estoque identificado na fábrica em Nova Friburgo).
  - Cobrança de taxa fixa por peça aplicada nos pedidos Drop da revendedora (ex.: +R$ 2,50 a R$ 4,00/peça).
- [ ] **Evolução Fiscal (quando houver grandes parceiras com CNPJ):** validar com o contador o fluxo de **Venda à Ordem (CFOP 5.118/6.118 + 5.923/6.923)** para permitir que parceiras PJ de alto volume emitam a própria NF-e ao consumidor final.

---

## Regras de Ouro de Isolamento (Nunca Quebrar)
1. **Pedidos `PED-...` (Varejo & Atacado):** 100% marca **Avante Lingerie** (e-mail `@avantelingerie.com.br`, WhatsApp da Lia/fábrica, embalagem oficial Avante).
2. **Pedidos `DRP-...` (Vitrines Drop):** 100% identidade da **Revendedora** (e-mail neutro `DROP_RESEND_FROM`, zero contato da Avante no WhatsApp da cliente final, embalagem neutra *blind shipping*, CNPJ Avante apenas no registro fiscal obrigatório).
