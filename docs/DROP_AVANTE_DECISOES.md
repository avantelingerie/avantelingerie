# Contrato de Decisões — Drop da Avante (D1–D11)

> **Status:** Fechado na Etapa 0 (07/12/2026) — Base oficial para as Etapas 1 a 5.  
> **Princípio-Mestre:** *Zero-Breakage* — isolamento total entre o Drop da Avante, o Varejo, o Atacado Tradicional e os Mimos/Apps VIP.

| # | Decisão | Regra Oficial Adotada | Bloqueio / Observação |
| :---: | :--- | :--- | :--- |
| **D1 ★** | **Custo-base Drop** | Campo próprio `preco_drop` por variante (desacoplado do atacado tradicional). | Define o schema da Etapa 1 e o motor da Etapa 2. |
| **D2 ★** | **Modelo de precificação** | Revendedora define preço livre **dentro da faixa piso/teto** por categoria/regra. | Separação explícita na UI entre Acréscimo (Markup) e Margem Bruta. |
| **D3 ★** | **Taxas do Mercado Pago** | Avante absorve no piloto (custo já embutido no `preco_drop`). | Conta cristalina no extrato da revendedora. |
| **D4 ★** | **Janela de liberação** | **15 dias pós-entrega** confirmada (`pending → eligible → available`). | Cobre 7 dias do CDC + margem operacional/chargeback. |
| **D5** | **Saque mínimo e ciclo** | Mínimo **R$ 50,00**, ciclo semanal, pagamento manual via Pix no piloto. | Saldo negativo (estorno pós-saque) bloqueia novos saques. |
| **D6 ★** | **Enquadramento fiscal/jurídico** | Avante vende, recebe e emite NF; revendedora recebe resultado/comissão. | **Bloqueante apenas para o piloto em produção (Etapa 5):** validar com contador/advogado antes de ligar a flag na VPS. |
| **D7** | **Elegibilidade (PF/PJ)** | PF e PJ permitidos, com KYC manual no piloto e teto anual PF conforme contador. | Nunca expor CPF completo na vitrine pública. |
| **D8** | **Trocas e devoluções** | **100% centralizadas na Avante** (selo operacional fixo e não removível no rodapé). | Protege consumidor (CDC) e reduz fraude. |
| **D9** | **Mimos / Apps VIP na vitrine** | **Fora do MVP** (catálogo Drop filtra `is_mimo` e `is_digital`). | Preserva 100% os Pilares 1 e 2 da blindagem. |
| **D10** | **Lia AI / Cupons Avante** | **Desativados na vitrine no MVP** (pré-venda = WhatsApp da revendedora; pós-venda = Avante). | Evita confusão de marca e corrosão da margem da revendedora. |
| **D11** | **Formato da URL no MVP** | `/v/:slug` no MVP (zero risco de SSL/DNS), com resolvedor único preparado para subdomínio na Fase 2. | Cliente final nunca dispara promoção automática B2B (`drop_order: true`). |
