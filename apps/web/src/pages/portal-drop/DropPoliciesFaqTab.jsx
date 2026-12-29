import React, { useState } from 'react';
import {
  Banknote,
  ChevronDown,
  Coins,
  Heart,
  MessageCircle,
  PackageCheck,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
  Wallet,
} from 'lucide-react';
import { DROP_TOUR_POSTER_SRC } from '@/components/drop/DropTourVideoModal.jsx';

const SUMMARY = [
  { icon: Coins, title: 'Você define o preço', text: 'Dentro da faixa piso/teto, com ganho claro por peça.' },
  { icon: Wallet, title: 'Saldo transparente', text: 'PIX: 9 dias após entrega. Cartão: 30 dias da venda + 9d pós-entrega.' },
  { icon: Banknote, title: 'Saque sem valor mínimo', text: 'Ciclo semanal, direto na sua chave Pix cadastrada.' },
  { icon: PackageCheck, title: 'A Avante cuida de tudo', text: 'Produção, estoque, embalagem, envio, NF-e e logística reversa.' },
];

const SECTIONS = [
  {
    id: 'pricing',
    icon: Coins,
    title: 'Guia de Precificação & Ganhos',
    items: [
      {
        q: 'Como é formado o meu ganho?',
        a: (
          <>
            <p>
              Cada peça tem um <strong>custo de fábrica</strong> (preço Drop). Você escolhe o preço de venda da sua
              vitrine livremente dentro da faixa de <strong>piso e teto</strong> definida pela Avante. O seu lucro é:
            </p>
            <p className="mt-2 rounded-lg border border-[#c59b5f]/45 bg-[#FCF9F5] p-3 text-center font-medium text-neutral-800">
              Seu lucro líquido = Preço de venda − Custo de fábrica − Taxa do gateway
            </p>
          </>
        ),
      },
      {
        q: 'Quais são as taxas de pagamento?',
        a: (
          <>
            <p>
              Existe uma única taxa, a do gateway de pagamento, calculada <strong>sobre o total pago</strong> pela cliente:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li><strong>1%</strong> nas vendas no PIX.</li>
              <li><strong>5%</strong> nas vendas no Cartão de Crédito.</li>
            </ul>
            <p className="mt-2">
              A cliente pode parcelar em até <strong>6x</strong> no cartão. Os juros do parcelamento são pagos pela
              cliente final e não reduzem o seu lucro.
            </p>
          </>
        ),
      },
      {
        q: 'Exemplo prático de precificação',
        a: (
          <>
            <p>Peça com custo de fábrica de R$ 60,00, vendida por R$ 129,90 (desconsiderando frete para ilustração):</p>
            <div className="mt-3 overflow-hidden rounded-lg border border-[#c59b5f]/30 text-sm">
              <div className="grid grid-cols-3 bg-[#FCF9F5] px-3 py-2 font-semibold text-neutral-700">
                <span />
                <span className="text-right">PIX (1%)</span>
                <span className="text-right">Cartão (5%)</span>
              </div>
              <div className="grid grid-cols-3 border-t border-stone-300 px-3 py-2">
                <span>Preço de venda</span><span className="text-right">R$ 129,90</span><span className="text-right">R$ 129,90</span>
              </div>
              <div className="grid grid-cols-3 border-t border-stone-300 px-3 py-2">
                <span>Custo fábrica</span><span className="text-right">− R$ 60,00</span><span className="text-right">− R$ 60,00</span>
              </div>
              <div className="grid grid-cols-3 border-t border-stone-300 px-3 py-2">
                <span>Taxa do gateway</span><span className="text-right">− R$ 1,30</span><span className="text-right">− R$ 6,50</span>
              </div>
              <div className="grid grid-cols-3 border-t border-stone-300 bg-emerald-50 px-3 py-2 font-semibold text-emerald-800">
                <span>Seu lucro líquido</span><span className="text-right">R$ 68,60</span><span className="text-right">R$ 63,40</span>
              </div>
            </div>
            <p className="mt-2 text-xs text-neutral-600">
              Valores ilustrativos. Use o Simulador na aba “Catálogo &amp; Preços” para simular cada peça antes de publicar.
            </p>
          </>
        ),
      },
    ],
  },
  {
    id: 'wallet',
    icon: Wallet,
    title: 'Liberação de Saldo & Saques',
    items: [
      {
        q: 'Quando o meu saldo é liberado?',
        a: (
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>PIX:</strong> liberado <strong>9 dias após a confirmação da entrega</strong> (7 dias do direito de
              arrependimento do CDC + 2 dias de segurança).
            </li>
            <li>
              <strong>Cartão de Crédito:</strong> liberado em <strong>30 dias após a venda</strong>, desde que a entrega já
              esteja confirmada e já tenham transcorrido os 9 dias pós-entrega (7 dias CDC + 2 dias de segurança).
            </li>
            <li>
              <strong>Sem entrega confirmada:</strong> o valor permanece como projeção em trânsito até a entrega ser
              confirmada sem contestação ou devolução.
            </li>
          </ul>
        ),
      },
      {
        q: 'Como funcionam os saques?',
        a: (
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Sem valor mínimo</strong> por solicitação de saque — você saca qualquer saldo disponível.</li>
            <li>Ciclo <strong>semanal</strong>: as solicitações são analisadas e pagas pela equipe financeira da Avante.</li>
            <li>Pagamento via <strong>Pix</strong> direto para a chave cadastrada na aba “Carteira & Saques”.</li>
          </ul>
        ),
      },
      {
        q: 'O que acontece se uma venda for estornada ou devolvida?',
        a: (
          <p>
            Em caso de reembolso ou chargeback, a comissão daquele pedido é estornada. Se o estorno ocorrer antes da
            liberação, o saldo pendente é cancelado sem prejuízo. Se ocorrer após o saque já ter sido pago, gera um{' '}
            <strong>saldo negativo</strong> que é abatido automaticamente das próximas vendas, bloqueando novos saques até
            ser quitado — tudo registrado de forma transparente no seu extrato.
          </p>
        ),
      },
    ],
  },
  {
    id: 'shipping',
    icon: Truck,
    title: 'Entregas, Prazos & Rastreamento',
    items: [
      {
        q: 'Qual é o prazo de entrega para informar à minha cliente?',
        a: (
          <p>
            A contagem inicia-se sempre no <strong>dia útil seguinte à confirmação do pagamento</strong>. O prazo médio
            geral é de <strong>5 a 15 dias úteis</strong>, variando conforme o CEP e a transportadora selecionada no
            Melhor Envio. O código de rastreamento é enviado automaticamente por e-mail assim que o pedido é postado.
          </p>
        ),
      },
      {
        q: 'E se a embalagem chegar violada ou avariada?',
        a: (
          <p>
            Oriente a cliente a <strong>recusar o recebimento no ato</strong> caso note sinais de violação, rasgos ou
            avarias graves, e notificar a Central de Atendimento da Avante em até <strong>48 horas úteis</strong>.
          </p>
        ),
      },
    ],
  },
  {
    id: 'returns',
    icon: RefreshCw,
    title: 'Trocas, Devoluções & Direito de Arrependimento (CDC)',
    items: [
      {
        q: 'Quem cuida das trocas e devoluções?',
        a: (
          <p>
            Todo o pós-venda logístico é <strong>100% centralizado pela Avante Lingerie</strong>. Você não precisa
            receber peças de volta nem arcar com fretes de logística reversa.
          </p>
        ),
      },
      {
        q: 'Quais são os prazos garantidos pelo CDC?',
        a: (
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Direito de Arrependimento:</strong> até <strong>7 dias corridos</strong> após a entrega.</li>
            <li><strong>Defeito de Fabricação:</strong> até <strong>30 dias</strong> (com frete de retorno pago pela Avante).</li>
          </ul>
        ),
      },
      {
        q: 'Quais requisitos a peça precisa cumprir?',
        a: (
          <p>
            Peças <strong>sem sinal de uso</strong>, livres de lavagens ou odores, com as{' '}
            <strong>etiquetas originais afixadas</strong> e embalagens preservadas.
          </p>
        ),
      },
      {
        q: 'Qual é a regra de higiene para moda íntima?',
        a: (
          <p className="rounded-lg border-l-4 border-[#c59b5f] bg-[#FCF9F5] p-3">
            Por motivos de higiene pessoal e saúde pública, <strong>calcinhas, bodies e meias-calças não possuem troca ou
            devolução por arrependimento</strong>. A única exceção é defeito comprovado de fabricação ou envio incorreto
            pela nossa equipe.
          </p>
        ),
      },
      {
        q: 'Troca de tamanho penaliza a minha comissão?',
        a: (
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Troca simples de tamanho (sem reembolso):</strong> sua comissão permanece <strong>mantida normalmente</strong>.</li>
            <li><strong>Devolução com reembolso ou cancelamento:</strong> a comissão daquele pedido é estornada.</li>
          </ul>
        ),
      },
      {
        q: 'Qual o prazo de reembolso para a cliente?',
        a: (
          <ul className="list-disc space-y-1 pl-5">
            <li>Análise técnica da peça devolvida: até <strong>2 dias úteis</strong>.</li>
            <li><strong>PIX:</strong> reembolso em até <strong>7 dias úteis</strong>.</li>
            <li><strong>Cartão de crédito:</strong> estorno solicitado imediatamente à operadora, constando em até <strong>2 faturas subsequentes</strong>.</li>
          </ul>
        ),
      },
    ],
  },
  {
    id: 'partnership',
    icon: Heart,
    title: 'Direitos, Deveres & Boas Práticas da Parceria',
    items: [
      {
        q: 'Qual é a natureza jurídica da parceria?',
        a: (
          <p>
            As revendedoras atuam como <strong>empreendedoras autônomas</strong>, sem vínculo empregatício, societário ou
            de subordinação com a Avante Lingerie LTDA. A operação segue a LGPD e as normas oficiais da marca.
          </p>
        ),
      },
      {
        q: 'O que é responsabilidade da Avante e o que é responsabilidade da revendedora?',
        a: (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-[#c59b5f]/40 bg-[#FCF9F5] p-3.5">
              <p className="font-semibold text-[#a98048]">Responsabilidade da Avante</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm">
                <li>Fabricação própria, controle de qualidade e estoque</li>
                <li>Separação, embalagem e envio via transportadora</li>
                <li>Emissão da Nota Fiscal (NF-e) e processamento de pagamento</li>
                <li>Pós-venda logístico, trocas, defeitos e devoluções</li>
              </ul>
            </div>
            <div className="rounded-lg border border-[#c59b5f]/40 bg-[#FCF9F5] p-3.5">
              <p className="font-semibold text-[#a98048]">Responsabilidade da Revendedora</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm">
                <li>Divulgação ética e atendimento pré-venda acolhedor</li>
                <li>Definir seus preços de forma consciente usando o simulador</li>
                <li>Informar corretamente prazos e a regra de higiene de peças íntimas</li>
                <li>Não prometer condições, descontos ou prazos fora da política oficial</li>
              </ul>
            </div>
          </div>
        ),
      },
    ],
  },
];

export default function DropPoliciesFaqTab({ onOpenTour }) {
  const [openKey, setOpenKey] = useState('pricing-0');

  const toggle = (key) => setOpenKey((prev) => (prev === key ? '' : key));

  return (
    <div className="space-y-6">
      {/* Cabeçalho Editorial Premium */}
      <div className="rounded-2xl border border-[#cbbba3] bg-gradient-to-br from-[#F7F1E7] via-white to-[#FBF8F3] p-6 shadow-[0_4px_16px_rgba(24,20,16,0.06)] transition-all duration-200 hover:border-[#b08646] hover:shadow-[0_16px_38px_rgba(24,20,16,0.12)] md:p-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#cbbba3] bg-white px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#8a6328]">
          <Sparkles className="h-3.5 w-3.5" />
          Central da Parceira Avante
        </div>
        <h2 className="mt-3 font-serif text-2xl font-semibold text-neutral-950 md:text-3xl">
          Políticas, Direitos &amp; Guia Prático de Vendas
        </h2>
        <p className="mt-2 max-w-2xl text-sm font-medium leading-relaxed text-neutral-700">
          Tudo o que você precisa saber para precificar com segurança, orientar suas clientes com elegância e construir
          uma parceria transparente e lucrativa com a Avante Lingerie.
        </p>

        <div className="mt-6 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {SUMMARY.map(({ icon: Icon, title, text }) => (
            <div
              key={title}
              className="rounded-2xl border border-[#cbbba3] bg-white p-4 shadow-[0_3px_12px_rgba(24,20,16,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#b08646] hover:shadow-[0_12px_28px_rgba(24,20,16,0.11)]"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#cbbba3] bg-[#F7F1E7] text-[#8a6328]">
                <Icon className="h-4 w-4" />
              </span>
              <p className="mt-3 text-sm font-bold text-neutral-950">{title}</p>
              <p className="mt-1 text-xs font-medium leading-relaxed text-neutral-700">{text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Card Editorial: Tour em Vídeo (100% marca própria) */}
      {onOpenTour && (
        <div className="overflow-hidden rounded-2xl border border-[#b08646]/55 bg-gradient-to-br from-[#14110E] via-[#1c1712] to-[#12100E] p-5 text-white shadow-[0_10px_32px_rgba(18,18,18,0.16)] sm:p-6">
          <div className="grid items-center gap-6 md:grid-cols-12">
            <div className="space-y-3 md:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c59b5f]/45 bg-[#c59b5f]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#f0d8a8]">
                <Play className="h-3 w-3 fill-current" /> Tour Oficial em Vídeo · 3m36s
              </span>
              <h3 className="font-serif text-xl font-semibold text-white sm:text-2xl">
                Prefere ver na prática? Conheça cada aba da sua Central
              </h3>
              <p className="text-xs leading-relaxed text-neutral-300 sm:text-sm">
                Assista ao passo a passo completo: como personalizar sua vitrine e aplicar banners prontos em 1 clique, configurar preços com o simulador de lucro, conectar domínio próprio e acompanhar seus saques PIX sem valor mínimo.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenTour}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#c59b5f] to-[#e6c78f] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#121212] shadow-[0_8px_24px_rgba(197,155,95,0.35)] transition hover:brightness-105"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Assistir Tour Completo
                </button>
              </div>
            </div>
            <div className="md:col-span-5">
              <button
                type="button"
                onClick={onOpenTour}
                aria-label="Assistir ao tour em vídeo da Central das Revendedoras"
                className="group relative block aspect-video w-full overflow-hidden rounded-xl border border-[#c59b5f]/45 bg-black shadow-lg focus:outline-none focus:ring-2 focus:ring-[#c59b5f]"
              >
                <img
                  src={DROP_TOUR_POSTER_SRC}
                  alt="Capa do Tour Oficial da Central das Revendedoras"
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/30 transition group-hover:bg-black/20">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[#f0d8a8]/80 bg-[#121212]/85 text-[#e6c78f] shadow-[0_0_28px_rgba(197,155,95,0.55)] transition group-hover:scale-110">
                    <Play className="ml-0.5 h-6 w-6 fill-current" />
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Acordeão por Categoria */}
      <div className="space-y-5">
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          return (
            <section
              key={sec.id}
              className="rounded-2xl border border-[#cbbba3] bg-white p-5 shadow-[0_4px_16px_rgba(24,20,16,0.06)] transition-all duration-200 hover:border-[#b08646] hover:shadow-[0_16px_38px_rgba(24,20,16,0.12)] sm:p-6"
            >
              <div className="mb-4 flex items-center gap-3 border-b border-stone-300 pb-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#cbbba3] bg-[#F7F1E7] text-[#8a6328]">
                  <Icon className="h-4 w-4" />
                </span>
                <h3 className="font-serif text-lg font-semibold text-neutral-950">{sec.title}</h3>
              </div>

              <div className="divide-y divide-stone-300 overflow-hidden rounded-xl border border-stone-300 bg-white">
                {sec.items.map((item, idx) => {
                  const key = `${sec.id}-${idx}`;
                  const isOpen = openKey === key;
                  return (
                    <div key={key}>
                      <button
                        type="button"
                        onClick={() => toggle(key)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#FAF6F0]"
                      >
                        <span className="text-sm font-semibold text-neutral-950">{item.q}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[#8a6328] transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="border-t border-stone-300 bg-[#FDFCFA] px-5 py-4 text-sm leading-relaxed text-neutral-800">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Guia Rápido para Explicar à Cliente + Canais Oficiais */}
      <div className="rounded-2xl border border-[#b08646]/50 bg-gradient-to-br from-[#121212] via-[#1b1714] to-[#121212] p-6 text-white shadow-[0_8px_28px_rgba(18,18,18,0.18)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#e5c998]">
              <ShieldCheck className="h-4 w-4 text-[#c59b5f]" />
              Canais Oficiais de Pós-Venda (Para suas Clientes)
            </div>
            <p className="text-sm leading-relaxed text-neutral-200">
              Sempre que sua cliente precisar de troca, devolução, análise de defeito ou suporte sobre a entrega, ela
              pode acionar diretamente a equipe da Avante Lingerie:
            </p>
          </div>
          <div className="space-y-1.5 rounded-xl border border-[#c59b5f]/40 bg-white/5 px-4 py-3 text-xs text-neutral-100">
            <p className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-[#c59b5f]" />
              <span>WhatsApp Pós-Venda: <strong>(22) 98122-5010</strong></span>
            </p>
            <p>E-mail: <strong>contato@avantelingerie.com.br</strong></p>
            <p className="text-neutral-300">Nova Friburgo — RJ · Foro da Comarca de Nova Friburgo</p>
          </div>
        </div>
      </div>
    </div>
  );
}
