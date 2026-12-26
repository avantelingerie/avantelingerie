# Contrato de Decisões — Drop da Avante (D1–D11)

> **Status:** Fechado na Etapa 0 (07/12/2026) — Base oficial para as Etapas 1 a 5.  
> **Princípio-Mestre:** *Zero-Breakage* — isolamento total entre o Drop da Avante, o Varejo, o Atacado Tradicional e os Mimos/Apps VIP.

| # | Decisão | Regra Oficial Adotada | Bloqueio / Observação |
| :---: | :--- | :--- | :--- |
| **D1 ★** | **Custo-base Drop** | Campo próprio `preco_drop` por variante (desacoplado do atacado tradicional). | Define o schema da Etapa 1 e o motor da Etapa 2. |
| **D2 ★** | **Modelo de precificação** | Revendedora define preço livre **dentro da faixa piso/teto** por categoria/regra. | Separação explícita na UI entre Acréscimo (Markup) e Margem Bruta. |
| **D3 ★** | **Taxas do Mercado Pago / Gateway** | **Aprovado com sócio em 15/12/2026 (D3-rev2):** Taxa única e transparente do gateway (Mercado Pago / Stripe) descontada do ganho da revendedora: **Pix = 1%** e **Cartão de crédito (à vista ou parcelado em até 6x) = 5%** **sobre o total pago** no pedido (produtos + frete; juros de parcelamento seguem pagos pelo cliente final; taxas configuráveis no Admin). Trava no motor de preços garante que o preço mínimo nunca gere lucro líquido negativo no cartão. | Extrato exibe de forma limpa: Valor dos produtos → Custo fábrica → Taxa do gateway (1% PIX / 5% Cartão sobre o total pago) → Lucro líquido. |
| **D4 ★** | **Janela de liberação** | **Aprovado com sócio em 15/12/2026 (D4-rev2):** Máquina `pending → eligible → available` por meio de pagamento, respeitando **7 dias de arrependimento (CDC) + 2 dias de segurança = 9 dias pós-entrega**: **Pix = `delivered_at + 9d`**; **Cartão de crédito = `MAX(paid_at + 30d, delivered_at + 9d)`** (exige ambos: 30 dias da venda E 9 dias após entrega confirmada sem contestação/devolução; se não entregue, nunca libera). | Prazos e taxas configuráveis em `drop_platform_settings`. |
| **D5** | **Saque mínimo e ciclo** | **Atualizado em 26/12/2026 (D5-rev2):** **Sem valor mínimo para saque** (`R$ 0,00` padrão; configurável no Admin), ciclo semanal, pagamento manual via Pix no piloto. | Saldo negativo (estorno pós-saque) bloqueia novos saques. |
| **D6 ★** | **Enquadramento fiscal/jurídico** | Avante vende, recebe e emite NF; revendedora recebe resultado/comissão. | **Bloqueante apenas para o piloto em produção (Etapa 5):** validar com contador/advogado antes de ligar a flag na VPS. |
| **D7** | **Elegibilidade (PF/PJ)** | PF e PJ permitidos, com KYC manual no piloto e teto anual PF conforme contador. | Nunca expor CPF completo na vitrine pública. |
| **D8** | **Trocas e devoluções** | **100% centralizadas na Avante** (selo operacional fixo e não removível no rodapé). | Protege consumidor (CDC) e reduz fraude. |
| **D9** | **Mimos / Apps VIP na vitrine** | **Fora do MVP** (catálogo Drop filtra `is_mimo` e `is_digital`). | Preserva 100% os Pilares 1 e 2 da blindagem. |
| **D10** | **Lia AI / Cupons Avante** | **Desativados na vitrine no MVP** (pré-venda = WhatsApp da revendedora; pós-venda = Avante). | Evita confusão de marca e corrosão da margem da revendedora. |
| **D11** | **Formato da URL no MVP** | `/v/:slug` no MVP (zero risco de SSL/DNS), com resolvedor único preparado para subdomínio na Fase 2. | Cliente final nunca dispara promoção automática B2B (`drop_order: true`). |
