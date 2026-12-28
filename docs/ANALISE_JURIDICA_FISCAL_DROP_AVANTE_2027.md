# Dossiê Jurídico, Fiscal e de Posicionamento — Drop da Avante 2027

> **Elaborado em:** 28/12/2026 (Alinhado ao Contrato de Decisões D1–D11 em `docs/DROP_AVANTE_DECISOES.md` e à legislação vigente na transição 2026–2027, incluindo LC 214/2025 — Reforma Tributária IBS/CBS).  
> **Aviso Obrigatório:** Este documento é uma análise técnica preventiva para proteger a Avante Lingerie e estruturar corretamente o produto, a copy e os termos. **Os 4 pontos marcados como `[VALIDAR COM CONTADOR/ADVOGADO]` devem ser confirmados pelo contador e/ou advogado da empresa antes de escalar o volume em produção.**

---

## 1. Resposta Direta à Sua Preocupação (Propriedade da Vitrine)

**Sim — sua cautela está 100% certa e é fundamental agir ANTES de divulgar o Guia PDF e rodar anúncios.**

O modelo que você desenhou (a Avante fornece gratuitamente a vitrine, o catálogo, os banners, a logística e o pagamento para ajudar pessoas sem capital a vender) é **idêntico ao modelo consagrado de grandes varejistas brasileiras** (como *Parceiro Magalu* e *Espaço Digital Natura*).

Se a comunicação disser *"damos uma loja para você"*, *"você é dona da loja"* ou *"sua franquia digital"*, surgem **3 riscos jurídicos evitáveis**:
1. **Disputa de propriedade / fundo de comércio:** em caso de suspensão, descumprimento de regras ou encerramento do programa, a parceira pode alegar que a vitrine, a carteira de clientes ou os materiais eram dela.
2. **Risco de "Franquia Disfarçada" (Lei nº 13.966/2019):** usar o termo *"franquia"* sem entregar COF (Circular de Oferta de Franquia) cria vulnerabilidade jurídica desnecessária *(nota: o termo "Sua Franquia Digital" hoje aparece em `QueroRevenderPage.jsx` linha 963 e deve ser substituído!)*.
3. **Risco Trabalhista (Vínculo):** exigir metas mínimas obrigatórias, horários fixos ou exclusividade rígida pode gerar alegação de subordinação.

### Como Blindar 100% (Posicionamento Inteligente)
- **Nome jurídico do modelo:** **Programa de Parceiras Digitais Avante** — concessão de **Licença de Uso Gratuita, Não-Exclusiva, Intransferível e Revogável de Vitrine Digital Parceira**, com remuneração por **comissão/resultado de intermediação de vendas**.
- **Como falar na comunicação (LP, Guia PDF, Vídeos e Lia):**
  - ❌ Evitar: *"ganhe sua própria loja"*, *"franquia digital"*, *"a loja é sua"*, *"você é dona da vitrine"*.
  - ✅ Usar: *"Vitrine Digital Parceira disponibilizada gratuitamente pela Avante"*, *"Ferramenta oficial de vendas da fábrica para você divulgar e lucrar sem investir em estoque"*, *"Parceria de vendas direto da fábrica"*.
- **O que pertence a quem (deve constar no Termo de Adesão com aceite eletrônico obrigatório antes de ativar a vitrine):**
  - **Propriedade exclusiva da Avante Lingerie:** software, código, painel, vitrine, subdomínio/link `avantelingerie.com.br/v/...`, catálogo, fotos, vídeos, os 34 banners, marca e **base de dados de clientes finais (LGPD — Avante como Controladora)**.
  - **Uso autorizado da Parceira:** direito temporário e revogável de divulgar sua Vitrine Parceira, personalizar nome/logo/cores dentro das regras da marca e receber comissão sobre vendas efetivamente pagas e entregues.
  - **Domínio próprio (Fase 2):** se a parceira registrar um domínio `.com.br` em seu nome, o domínio pertence a ela, mas a tecnologia/catálogo/vitrine hospedada nele continua sendo licença revogável da Avante.

---

## 2. Nota Fiscal (NF-e) e Reforma Tributária 2026–2027 (LC 214/2025)

A decisão **D6** que já adotamos (*"Avante vende, recebe e emite NF-e; parceira recebe comissão/resultado"*) é a **mais segura e aderente às regras de 2026–2027**, pois o fluxo fiscal espelha exatamente o fluxo físico da mercadoria:

1. **Quem emite a NF-e do produto:**
   - A **Avante Lingerie (`CNPJ 54.615.037/0001-53`)** emite a **NF-e diretamente para o consumidor final** pelo **valor total pago no pedido** (já integrado ao Bling ERP).
   - Com a transição da Reforma Tributária (**LC 214/2025 — IBS e CBS**, princípio do destino), a NF-e emitida pela fábrica diretamente com os dados do destinatário final evita bitributação e operação inidônea.
2. **Selo Obrigatório na Vitrine (CDC — Decreto nº 7.962/2013):**
   - A vitrine **DEVE** exibir de forma clara e não removível no rodapé e no checkout:  
     **"Vendido, faturado e entregue por Avante Lingerie LTDA - ME (CNPJ 54.615.037/0001-53 — Nova Friburgo/RJ) · Vitrine Parceira operada por [Nome da Parceira]"**.
   - Isso elimina confusão do consumidor, protege no Procon e comprova ao Fisco quem é o vendedor real.
3. **⚠️ PONTO DE ATENÇÃO #1 — Imposto sobre o preço cheio da NF-e `[VALIDAR COM CONTADOR]`:**
   - Exemplo: custo-base (`preco_drop`) = `R$ 35,00`; parceira vende por `R$ 75,00` (acréscimo de `R$ 40,00`).
   - A NF-e da Avante sai em **`R$ 75,00`**, então o imposto da Avante (ex: Simples Nacional) incide sobre **`R$ 75,00`** — inclusive sobre os `R$ 40,00` que serão repassados à parceira!
   - **Ação inteligente:** validar com o contador a alíquota efetiva da Avante hoje e garantir que a fórmula financeira (ou o `preco_drop` / taxa de serviço da plataforma) já cubra o tributo incidente sobre o valor cheio, evitando que a Avante pague imposto sobre a comissão repassada.
4. **⚠️ PONTO DE ATENÇÃO #2 — Pagamento da Comissão para PF (CPF) vs PJ/MEI `[VALIDAR COM CONTADOR]`:**
   - Com o cruzamento automático de PIX, e-Financeira, EFD-Reinf e Split Payment em 2026–2027, **nunca se deve fazer PIX recorrente para CPF sem lastro contábil**.
   - **Parceira PJ (ME/Simples Nacional):** emite **NFS-e de intermediação/promoção de vendas** para a Avante no valor do saque. *(Atenção: o CNAE de intermediação `7490-1/04` **não é permitido no MEI** — confirmar com o contador qual CNAE de promoção/divulgação/comércio é aceito caso a parceira seja MEI).*
   - **Parceira PF (CPF):** o repasse de PJ para CPF por intermediação/serviço exige **RPA (Recibo de Pagamento Autônomo)** com retenção de INSS (11%) + IRRF conforme tabela progressiva + envio no eSocial/EFD-Reinf (e checar se há contribuição patronal conforme o Anexo do Simples da Avante).
   - **Ação inteligente para o piloto:** definir com o contador um **teto mensal/anual seguro para PF** (como previsto em **D7**) e exigir migração para PJ com emissão de NFS-e para parceiras que escalarem acima desse patamar.

---

## 3. Checklist de Blindagem Antes de Escalar (4 Ações Práticas)

1. **`[VALIDAR COM CONTADOR]`** Alíquota efetiva sobre a NF-e cheia vs comissão repassada (para ajustar se necessário a taxa/custo-base antes de 03/01/2027).
2. **`[VALIDAR COM CONTADOR]`** Regra contábil exata para pagamento de saques via PIX para **CPF (RPA/teto)** vs **CNPJ (NFS-e)**.
3. **`[VALIDAR COM ADVOGADO]`** Revisão final do **Termo de Adesão do Programa de Parceiras Digitais** (licença revogável de uso, propriedade da marca/vitrine/base de clientes, inexistência de vínculo empregatício e de relação de franquia, regras de cancelamento/suspensão).
4. **`[APLICAR NO SISTEMA — ADA]`**
   - Ajustar a copy da LP `/drop-avante`, do `QueroRevenderPage.jsx` (remover *"Sua Franquia Digital"*) e do futuro **Guia PDF** para o posicionamento blindado (**Vitrine Digital Parceira disponibilizada gratuitamente pela Avante**);
   - Incluir caixa de **aceite eletrônico obrigatório dos Termos de Parceria** (gravando data/hora/IP/versão no `audit_log`) no momento da ativação da vitrine na Central.
