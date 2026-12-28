import { createHash } from 'node:crypto';
import defaultPb from '../../utils/pocketbaseClient.js';
import { writeAuditLog } from './auditService.js';
import { HttpError } from './showcaseService.js';

export const TERMS_VERSION = '2027-01-v1';

export const TERMS_TITLE = 'Termo de Adesão e Licença de Uso — Programa de Parceiras Digitais (Drop da Avante)';

export const TERMS_2027_V1_TEXT = `TERMO DE ADESÃO E LICENÇA DE USO
PROGRAMA DE PARCEIRAS DIGITAIS — DROP DA AVANTE
Versão 2027-01-v1

CONTRATANTE / LICENCIANTE: AVANTE LINGERIE LTDA - ME, inscrita no CNPJ sob o nº 54.615.037/0001-53, com sede na Rua Odenir Pinheiro, nº 20 - 3º Andar, Loteamento Nosso Sonho, Nova Friburgo/RJ, CEP 28623-620 ("AVANTE").

PARCEIRA / LICENCIADA: pessoa física ou jurídica que aceita eletronicamente este Termo na Central da Revendedora ("PARCEIRA").

Ao marcar a opção de aceite após a leitura integral deste Termo, a PARCEIRA declara que leu, compreendeu e concorda com todas as cláusulas abaixo.


1. OBJETO E NATUREZA DA PARCERIA (LICENÇA GRATUITA E REVOGÁVEL)

1.1. A AVANTE disponibiliza gratuitamente à PARCEIRA uma ferramenta digital denominada "Vitrine Digital Parceira", para facilitar o empreendedorismo sem necessidade de capital de estoque.

1.2. Trata-se de licença de uso gratuita, não exclusiva, intransferível e revogável a qualquer tempo, nos termos deste Termo.

1.3. Este Termo NÃO transfere à PARCEIRA a propriedade de site, sistema, marca, catálogo, base de clientes ou fundo de comércio da AVANTE, nem gera qualquer direito de indenização pelo encerramento da licença.


2. PROPRIEDADE INTELECTUAL E EXCLUSIVIDADE DA AVANTE

2.1. Pertencem exclusivamente à AVANTE: o software, o código-fonte, o painel, o link/subdomínio no formato avantelingerie.com.br/v/..., o catálogo de produtos, as fotografias, os vídeos, os 34 banners profissionais disponibilizados e a marca "Avante Lingerie".

2.2. É vedado à PARCEIRA copiar, reproduzir, revender, sublicenciar, modificar ou utilizar tais materiais fora da Vitrine Parceira autorizada, bem como registrar marca, domínio ou perfil que possa gerar confusão com a marca AVANTE.

2.3. A PARCEIRA poderá divulgar a Vitrine e os materiais disponibilizados em suas redes sociais e canais de atendimento, respeitadas as regras deste Termo.


3. INEXISTÊNCIA DE FRANQUIA, VÍNCULO EMPREGATÍCIO OU EXCLUSIVIDADE

3.1. Esta parceria não configura franquia empresarial (Lei nº 13.966/2019). Não há taxa de adesão, taxa de franquia, royalties, nem obrigação de adquirir estoque, pacote ou produto da AVANTE.

3.2. Não há vínculo empregatício, societário, de representação comercial ou de subordinação entre as partes. A PARCEIRA não está sujeita a horário fixo, metas obrigatórias ou exclusividade, e atua com total autonomia na divulgação.

3.3. A PARCEIRA não tem poderes para assumir obrigações em nome da AVANTE, nem para prestar garantias, prometer condições ou emitir documentos fiscais em nome dela.


4. VENDA, FATURAMENTO, NOTA FISCAL (NF-e) E CÓDIGO DE DEFESA DO CONSUMIDOR

4.1. A AVANTE é a vendedora oficial perante o consumidor final. É responsável pelo recebimento do pagamento (via Mercado Pago ou gateway equivalente), pela emissão da NF-e, pela embalagem, pelo envio com código de rastreio e pelo tratamento de trocas, devoluções e arrependimento, conforme o Código de Defesa do Consumidor (Lei nº 8.078/1990).

4.2. A Vitrine exibirá obrigatoriamente, em seu rodapé, o selo operacional da AVANTE com seus dados de identificação, o qual não pode ser removido, ocultado ou alterado pela PARCEIRA.

4.3. Trocas e devoluções são centralizadas na AVANTE. A PARCEIRA não deve prometer ao consumidor condições diferentes das praticadas pela AVANTE.

4.4. Os produtos digitais, os "Mimos" e os aplicativos VIP não integram o catálogo da Vitrine Parceira na versão atual do programa.


5. FORMAÇÃO DE PREÇOS E COMISSÕES/RESULTADOS

5.1. A PARCEIRA define seus preços de venda livremente, desde que dentro das faixas de piso e teto configuradas pela AVANTE por categoria ou regra. Preços fora da faixa não serão aceitos pelo sistema.

5.2. O resultado (ganho) da PARCEIRA corresponde ao valor de venda dos produtos, deduzidos o custo-base de fábrica (preço Drop), as taxas do gateway de pagamento e eventuais reservas tributárias ou operacionais configuradas no painel.

5.3. As taxas do gateway são transparentes e calculadas sobre o total pago no pedido (produtos + frete): Pix = 1% e Cartão de crédito (à vista ou parcelado em até 6x) = 5%. Eventuais juros de parcelamento são pagos pelo cliente final. Os percentuais podem ser ajustados pela AVANTE no painel administrativo, com aplicação apenas para pedidos realizados após o ajuste.

5.4. O sistema impede a prática de preço que gere resultado líquido negativo à PARCEIRA. O extrato exibirá de forma clara: valor dos produtos, custo de fábrica, taxa do gateway e lucro líquido.

5.5. Não há garantia de volume de vendas ou de ganho mínimo.


6. PRAZOS DE LIBERAÇÃO E SAQUE VIA PIX

6.1. O ganho de cada pedido segue os estados "pendente", "elegível" e "disponível". A liberação respeita o prazo legal de arrependimento (7 dias, CDC) acrescido de 2 dias de segurança, totalizando 9 dias após a entrega.

6.2. Pedidos pagos via Pix: liberação em 9 dias após a entrega confirmada.

6.3. Pedidos pagos via cartão de crédito: liberação na data que ocorrer por último entre (a) 30 dias após o pagamento e (b) 9 dias após a entrega confirmada, sem contestação ou devolução. Pedido não entregue não libera valor.

6.4. O saque é realizado via Pix, em ciclo semanal, sem valor mínimo (R$ 0,00, salvo alteração configurada pela AVANTE), e está sujeito a: (i) validação anti-fraude e de titularidade da chave Pix; (ii) existência de saldo disponível, sem chargeback, estorno ou contestação pendente; e (iii) cumprimento das regras fiscais vigentes.

6.5. Havendo estorno, devolução ou chargeback após o saque, o valor correspondente poderá ser compensado em saldos futuros. Saldo negativo bloqueia novos saques até sua regularização.

6.6. Os prazos acima podem ser ajustados pela AVANTE, com aviso prévio na Central da Revendedora, sem efeito retroativo sobre pedidos já realizados.


7. OBRIGAÇÕES FISCAIS DA PARCEIRA (PESSOA FÍSICA E PESSOA JURÍDICA)

7.1. Cada parte responde pelos tributos que lhe forem próprios. A AVANTE é responsável pelos tributos incidentes sobre a venda ao consumidor final e pela emissão da NF-e dessa operação.

7.2. A PARCEIRA é responsável por declarar e recolher os tributos incidentes sobre os valores que receber da AVANTE, conforme seu enquadramento (pessoa física ou jurídica).

7.3. Para PARCEIRA pessoa física (CPF), a AVANTE poderá aplicar teto anual e/ou mensal de pagamentos e exigir documentação fiscal adequada (como RPA ou migração para pessoa jurídica com emissão de NFS-e), conforme a legislação vigente, incluindo as regras do período de transição tributária de 2026 a 2027.

7.4. Para PARCEIRA pessoa jurídica (CNPJ), a AVANTE poderá exigir a emissão de documento fiscal correspondente ao valor repassado, como condição para o pagamento.

7.5. A AVANTE poderá reter valores ou solicitar documentos quando exigido por lei, pelo contador ou por autoridade competente. A PARCEIRA deve fornecer dados cadastrais verdadeiros e mantê-los atualizados, sujeitos a verificação (KYC).


8. DOMÍNIO PRÓPRIO (OPCIONAL)

8.1. Caso a PARCEIRA adquira e conecte domínio próprio à Vitrine, a titularidade do domínio permanece com ela.

8.2. O sistema, o catálogo, a Vitrine e os dados nela hospedados permanecem de propriedade da AVANTE e sob licença revogável. Revogada a licença, a conexão do domínio à Vitrine será desativada, sem direito a indenização.

8.3. O domínio próprio não pode utilizar a marca "Avante" de forma que induza o consumidor a erro quanto à origem ou à responsabilidade pela venda.


9. PRIVACIDADE E PROTEÇÃO DE DADOS (LGPD — LEI Nº 13.709/2018)

9.1. A AVANTE atua como Controladora dos dados pessoais dos consumidores finais coletados nas compras realizadas pela Vitrine.

9.2. A PARCEIRA compromete-se a não exportar, copiar, vender, ceder ou utilizar indevidamente tais dados, nem a usá-los para finalidade diversa da prevista neste Termo. A PARCEIRA terá acesso apenas às informações estritamente necessárias à sua atividade, e dados sensíveis, como CPF completo do consumidor, não serão expostos.

9.3. Os dados pessoais da própria PARCEIRA (cadastro, documentos, dados bancários e Pix) serão tratados pela AVANTE para execução deste Termo, prevenção a fraudes, cumprimento de obrigações legais e fiscais, nos termos da LGPD.

9.4. Eventual contato da PARCEIRA com seus próprios clientes (por exemplo, via WhatsApp, na fase de pré-venda) é de sua responsabilidade e deve respeitar a LGPD, incluindo a vedação de envio de mensagens indesejadas (spam).


10. VIGÊNCIA, SUSPENSÃO, ACEITE ELETRÔNICO IMUTÁVEL E FORO

10.1. Este Termo vigora por prazo indeterminado, a partir do aceite eletrônico. Qualquer das partes pode encerrá-lo a qualquer tempo, mediante comunicação pelos canais oficiais, sem multa. Os ganhos já devidos e livres de estorno, conforme a Cláusula 6, serão pagos à PARCEIRA mesmo após o encerramento.

10.2. A AVANTE poderá suspender ou encerrar imediatamente a Vitrine e/ou os saques em caso de fraude, violação deste Termo, uso indevido da marca ou de dados, descumprimento fiscal ou ordem legal, sem prejuízo dos valores comprovadamente devidos e livres de contestação.

10.3. O aceite eletrônico é realizado somente após a leitura integral do Termo, com registro da versão, do hash SHA-256 do texto, da data e hora, do endereço IP e do navegador (user agent) utilizados. O aceite registrado é imutável e não pode ser alterado ou removido pela PARCEIRA. Somente o administrador da AVANTE pode desbloqueá-lo, em caso de publicação de nova versão do Termo ou de revisão cadastral.

10.4. A AVANTE poderá publicar nova versão deste Termo. A continuidade de uso da Vitrine ou de saques poderá depender de novo aceite. A PARCEIRA que não concordar poderá encerrar a parceria conforme a Cláusula 10.1.

10.5. Fica eleito o foro da Comarca de Nova Friburgo/RJ para dirimir quaisquer controvérsias oriundas deste Termo, com renúncia a qualquer outro, por mais privilegiado que seja, ressalvado o foro do domicílio do consumidor nas relações de consumo.

Canais oficiais de contato: WhatsApp (22) 98112-4281 | avantelingerie.com.br

AVANTE LINGERIE LTDA - ME
CNPJ 54.615.037/0001-53
Rua Odenir Pinheiro, nº 20 - 3º Andar, Loteamento Nosso Sonho, Nova Friburgo/RJ - CEP 28623-620
`;

export const TERMS_DOC_HASH = createHash('sha256').update(TERMS_2027_V1_TEXT, 'utf8').digest('hex');

export function hasAcceptedCurrentTerms(reseller) {
  return Boolean(
    reseller &&
    reseller.terms_locked === true &&
    String(reseller.terms_accepted_version || '') === TERMS_VERSION,
  );
}

export function getTermsStatus(reseller) {
  const accepted = hasAcceptedCurrentTerms(reseller);
  return {
    version: TERMS_VERSION,
    doc_hash: TERMS_DOC_HASH,
    title: TERMS_TITLE,
    content: TERMS_2027_V1_TEXT,
    accepted,
    locked: Boolean(reseller?.terms_locked),
    accepted_version: reseller?.terms_accepted_version || '',
    accepted_at: reseller?.terms_accepted_at || null,
  };
}

export async function acceptPartnerTerms(
  pb = defaultPb,
  reseller,
  { version, scrolledToEnd } = {},
  { ip = '', userAgent = '', requestId = '' } = {},
) {
  if (!reseller?.id) throw new HttpError(403, 'Cadastro de parceira não encontrado.');
  if (String(version || '') !== TERMS_VERSION) {
    throw new HttpError(422, 'Versão do Termo desatualizada. Recarregue a página e leia o Termo vigente.');
  }
  if (scrolledToEnd !== true) {
    throw new HttpError(422, 'Role o Termo até o final para confirmar a leitura integral antes de aceitar.');
  }

  const fresh = await pb.collection('drop_resellers').getOne(reseller.id, { $autoCancel: false });
  if (hasAcceptedCurrentTerms(fresh)) {
    return getTermsStatus(fresh);
  }

  const nowIso = new Date().toISOString();
  const cleanIp = String(ip || '').slice(0, 120);
  const cleanUa = String(userAgent || '').slice(0, 400);

  await pb.collection('drop_terms_acceptances').create({
    reseller: fresh.id,
    version: TERMS_VERSION,
    doc_hash: TERMS_DOC_HASH,
    ip: cleanIp,
    user_agent: cleanUa,
    accepted_at: nowIso,
  }, { $autoCancel: false });

  const updated = await pb.collection('drop_resellers').update(fresh.id, {
    terms_accepted_version: TERMS_VERSION,
    terms_accepted_at: nowIso,
    terms_doc_hash: TERMS_DOC_HASH,
    terms_locked: true,
  }, { $autoCancel: false });

  await writeAuditLog(pb, {
    actor: fresh.user || fresh.id,
    actorType: 'reseller',
    tenant: fresh.id,
    action: 'terms.accepted',
    entityType: 'drop_resellers',
    entityId: fresh.id,
    before: { terms_locked: Boolean(fresh.terms_locked), terms_accepted_version: fresh.terms_accepted_version || '' },
    after: { terms_locked: true, terms_accepted_version: TERMS_VERSION, doc_hash: TERMS_DOC_HASH, accepted_at: nowIso },
    requestId,
  });

  return getTermsStatus(updated);
}

export async function unlockResellerTerms(pb = defaultPb, adminUser, resellerId, { reason } = {}, requestId = '') {
  const cleanReason = String(reason || '').trim().slice(0, 500);
  if (!cleanReason) {
    throw new HttpError(422, 'Informe o motivo para desbloquear os Termos desta parceira.');
  }
  const fresh = await pb.collection('drop_resellers').getOne(resellerId, { $autoCancel: false }).catch(() => null);
  if (!fresh) throw new HttpError(404, 'Revendedora não encontrada.');

  const before = {
    terms_locked: Boolean(fresh.terms_locked),
    terms_accepted_version: fresh.terms_accepted_version || '',
    terms_accepted_at: fresh.terms_accepted_at || null,
  };

  const updated = await pb.collection('drop_resellers').update(fresh.id, {
    terms_locked: false,
    terms_accepted_version: '',
    terms_accepted_at: '',
    terms_doc_hash: '',
  }, { $autoCancel: false });

  await writeAuditLog(pb, {
    actor: adminUser?.id || 'admin',
    actorType: 'admin',
    tenant: fresh.id,
    action: 'terms.unlocked_by_admin',
    entityType: 'drop_resellers',
    entityId: fresh.id,
    before,
    after: { terms_locked: false, reason: cleanReason },
    requestId,
  });

  return { ok: true, reseller: updated };
}
