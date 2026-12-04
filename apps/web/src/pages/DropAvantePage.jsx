// Caminho do arquivo: apps/web/src/pages/DropAvantePage.jsx
import React, { useState } from 'react';
import { Helmet } from 'react-helmet';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  Crown,
  Factory,
  Layers,
  Lock,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  UserCheck,
  Wallet,
  X
} from 'lucide-react';

const WHATSAPP_NUMBER = '5522981124281';
const WHATSAPP_DISPLAY = '(22) 98112-4281';
const WHATSAPP_MESSAGE = encodeURIComponent(
  'Olá! Vi a página oficial do Drop da Avante e quero garantir minha vaga como parceira(o) de Dropshipping da Avante Lingerie.'
);
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${WHATSAPP_MESSAGE}`;

const CTA_LABEL = 'Quero Participar do Drop Avante';

const STEPS = [
  {
    number: '01',
    title: 'Sua Vitrine Personalizada',
    description:
      'Você recebe seu endereço exclusivo (avantelingerie.com.br/v/sualoja), configura sua logo, paleta de cores, nome comercial (CPF ou CNPJ/MEI) e seu WhatsApp para atender suas clientes.',
    icon: Store
  },
  {
    number: '02',
    title: 'Você Escolhe e Precifica',
    description:
      'Seleciona as peças do catálogo oficial da fábrica em Nova Friburgo e define seus preços usando nosso Simulador de Lucro transparente, com faixas inteligentes que protegem sua margem.',
    icon: TrendingUp
  },
  {
    number: '03',
    title: 'A Avante Embala e Envia',
    description:
      'Sua cliente compra na sua loja virtual com PIX ou cartão. A Avante recebe, emite a Nota Fiscal, separa, embala com padrão premium e envia direto para o endereço dela com rastreio oficial.',
    icon: Truck
  },
  {
    number: '04',
    title: 'Lucro na Carteira e Saque via Pix',
    description:
      'Você acompanha cada venda no seu Painel da Parceira com extrato claro (pendente, liberando e disponível) e solicita seu saque direto para sua chave Pix.',
    icon: Wallet
  }
];

const COMPARISON_TRADITIONAL = [
  'Precisa investir alto para montar estoque antes de fazer a primeira venda',
  'Risco de ficar com tamanhos e cores parados sem girar capital',
  'Horas perdidas comprando embalagens, imprimindo etiquetas e indo aos Correios',
  'Prejuízo e dor de cabeça quando surge uma troca ou devolução',
  'Dificuldade para montar site profissional com checkout seguro'
];

const COMPARISON_DROP = [
  'Zero investimento em estoque: você só vende o que já está pronto na fábrica',
  'Catálogo sempre atualizado direto de Nova Friburgo/RJ com preço de fábrica',
  'Logística, Nota Fiscal, embalagem e rastreio 100% operados pela Avante',
  'Trocas e devoluções 100% centralizadas na Avante — sem desgaste no pós-venda',
  'Sua própria loja online pronta, personalizada e com pagamento via Mercado Pago'
];

const PANEL_MODULES = [
  { name: 'Visão Geral', detail: 'Link da loja e indicadores do mês em tempo real' },
  { name: 'Minha Vitrine', detail: 'Logo, cores, tema editorial e dados comerciais' },
  { name: 'Catálogo', detail: 'Escolha e ordene exatamente quais peças publicar' },
  { name: 'Preços + Simulador', detail: 'Veja custo, preço de venda e lucro antes de salvar' },
  { name: 'Pedidos', detail: 'Acompanhe o status de pagamento e entrega' },
  { name: 'Carteira & Pix', detail: 'Extrato completo e solicitação rápida de saque' }
];

const FAQ_ITEMS = [
  {
    q: 'Preciso investir algum valor em estoque para começar no Drop da Avante?',
    a: 'Não! No Drop da Avante você não compra peças antecipadas nem corre risco de ficar com mercadoria parada. Você monta sua vitrine online com o catálogo da nossa fábrica e só ocorre a expedição quando sua cliente finaliza a compra.'
  },
  {
    q: 'Preciso ter CNPJ ou posso começar com meu CPF?',
    a: 'Você pode começar tanto como Pessoa Física (CPF, com validação simples de cadastro) quanto como Pessoa Jurídica (MEI ou CNPJ). Sua vitrine exibe seus dados comerciais de forma profissional e dentro da lei.'
  },
  {
    q: 'Quem faz o envio, emite a Nota Fiscal e cuida de trocas e devoluções?',
    a: '100% a Avante Lingerie! Nossa operação em Nova Friburgo/RJ cuida do pagamento via Mercado Pago, emissão de Nota Fiscal, separação, embalagem, envio com rastreio oficial e também de todo o pós-venda de trocas e devoluções. Você foca apenas em divulgar e conquistar clientes.'
  },
  {
    q: 'Eu posso escolher quais produtos vender e quanto lucrar em cada peça?',
    a: 'Sim! No seu painel exclusivo você escolhe quais peças da fábrica quer exibir na sua loja e define sua estratégia de preço usando um Simulador de Lucro transparente. Trabalhamos com faixas de piso e teto inteligentes que protegem tanto a sua margem quanto a força da marca.'
  },
  {
    q: 'Como funciona o recebimento dos meus lucros?',
    a: 'Cada venda aprovada aparece imediatamente na sua Carteira Digital com transparência total: saldo pendente (enquanto o pedido é enviado), liberando (após entrega, durante a janela de garantia/CDC) e disponível para saque via Pix (a partir de R$ 50, em ciclo semanal no piloto).'
  },
  {
    q: 'Se uma cliente clicar no meu link e comprar dias depois, eu perco a venda?',
    a: 'Não! Nossa tecnologia conta com atribuição segura de 7 dias. Quando a cliente acessa sua vitrine pelo seu link exclusivo, a origem dela fica vinculada à sua loja para proteger o seu trabalho de divulgação.'
  },
  {
    q: 'Como faço para entrar no Grupo Piloto do Drop da Avante?',
    a: 'Estamos selecionando o primeiro grupo de parceiras piloto com acompanhamento próximo da nossa equipe. Basta clicar no botão desta página para falar diretamente no nosso WhatsApp (22) 98112-4281 e garantir sua avaliação prioritária.'
  }
];

function WhatsAppCTA({ className = '', size = 'lg' }) {
  const sizeClasses =
    size === 'lg'
      ? 'px-8 py-4 text-sm sm:text-base'
      : 'px-6 py-3.5 text-sm';

  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`group inline-flex items-center justify-center gap-3 whitespace-nowrap rounded-full bg-gradient-to-r from-[#D4AF37] via-[#E8C97A] to-[#C59B5F] text-[#120D0A] font-bold tracking-wide shadow-[0_10px_35px_rgba(212,175,55,0.32)] hover:shadow-[0_14px_45px_rgba(212,175,55,0.48)] hover:brightness-105 active:scale-[0.98] transition-all duration-300 ${sizeClasses} ${className}`}
    >
      <MessageCircle className="w-5 h-5 shrink-0 stroke-[2.2]" />
      <span>{CTA_LABEL}</span>
      <ArrowRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
    </a>
  );
}

export default function DropAvantePage() {
  const [pedidosSemana, setPedidosSemana] = useState(15);
  const [lucroPorPedido, setLucroPorPedido] = useState(45);
  const [openFaq, setOpenFaq] = useState(0);

  const ganhoSemanal = pedidosSemana * lucroPorPedido;
  const ganhoMensal = ganhoSemanal * 4;
  const ganhoAnual = ganhoMensal * 12;

  return (
    <div className="min-h-screen bg-[#0B0908] text-[#F5EFE6] overflow-x-hidden font-sans selection:bg-[#C59B5F]/30 selection:text-white">
      <Helmet>
        <title>Drop da Avante | Sua Própria Loja de Lingerie Sem Estoque — Avante Lingerie</title>
        <meta
          name="description"
          content="Tenha sua própria loja online de lingerie com preço de fábrica direto de Nova Friburgo/RJ, sem estoque, sem burocracia e com entrega 100% operada pela Avante Lingerie."
        />
      </Helmet>

      {/* =====================================================================
          SEÇÃO 1: HERO — BANNER PRINCIPAL ÚNICO DE ALTO IMPACTO
          ===================================================================== */}
      <section className="relative pt-24 md:pt-28 pb-14 md:pb-20">
        {/* Ambient luxury glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[620px] bg-[radial-gradient(ellipse_at_top,rgba(124,20,42,0.28),rgba(197,155,95,0.08)_45%,transparent_75%)]"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 md:space-y-10">
          {/* Banner Oficial Único */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative group"
          >
            <div
              aria-hidden="true"
              className="absolute -inset-1 rounded-[28px] bg-gradient-to-r from-[#C59B5F]/40 via-[#7C142A]/50 to-[#C59B5F]/40 blur-xl opacity-55 group-hover:opacity-80 transition-opacity duration-500"
            />
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Drop da Avante — Falar no WhatsApp para participar"
              className="relative block rounded-2xl md:rounded-[24px] overflow-hidden border border-[#C59B5F]/40 bg-[#140E0D] shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
            >
              <img
                src="/assets/banner-drop-avante.jpg"
                alt="Drop da Avante — Sua própria loja online de lingerie com preço de fábrica, sem complicação"
                className="w-full h-auto block object-cover transition-transform duration-700 group-hover:scale-[1.01]"
              />
            </a>
          </motion.div>

          {/* Headline Concisa + CTA Principal */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.12 }}
            className="max-w-4xl mx-auto text-center space-y-6"
          >
            <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
              <Crown className="w-3.5 h-3.5" />
              Programa Oficial de Dropshipping · Nova Friburgo/RJ
            </p>

            <h1 className="font-serif text-3xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.12] text-white">
              Venda lingerie de alta costura com{' '}
              <span className="text-[#D4AF37] italic pb-1">sua própria loja</span> e zero estoque
            </h1>

            <p className="text-base sm:text-lg text-[#D5CCC2] font-light leading-relaxed max-w-2xl mx-auto">
              A Avante entrega a vitrine pronta, o preço de fábrica, o pagamento seguro, a Nota Fiscal e o envio direto para sua cliente. Você só divulga e lucra.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
              <WhatsAppCTA />
              <a
                href="#como-funciona"
                className="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-full border border-[#C59B5F]/35 bg-white/[0.03] hover:bg-white/[0.07] text-[#F5EFE6] text-sm font-medium transition-colors whitespace-nowrap"
              >
                Entender Como Funciona
              </a>
            </div>
          </motion.div>

          {/* Faixa de Credenciais Reais */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-4">
            {[
              { label: 'Investimento em Estoque', value: 'R$ 0,00', icon: PackageCheck },
              { label: 'Origem dos Produtos', value: 'Fábrica Própria', icon: Factory },
              { label: 'Envio, NF e Trocas', value: '100% Avante', icon: Truck },
              { label: 'Repasse de Lucros', value: 'Saque via Pix', icon: Wallet }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/10 bg-[#141110]/90 px-5 py-4 flex items-center gap-3.5"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#C59B5F]/12 border border-[#C59B5F]/25 flex items-center justify-center text-[#D4AF37] shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-serif text-lg sm:text-xl font-bold text-white leading-tight truncate">
                      {item.value}
                    </p>
                    <p className="text-xs text-[#B5AAA0] truncate">{item.label}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SEÇÃO 2: CONTRASTE — REVENDA TRADICIONAL VS. DROP DA AVANTE
          ===================================================================== */}
      <section className="py-16 md:py-24 border-t border-white/10 bg-[#100D0C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.15]">
              Por que o Drop da Avante muda o jogo para quem revende?
            </h2>
            <p className="text-[#C7BEB5] text-base sm:text-lg font-light leading-relaxed">
              Tiramos todo o peso financeiro e operacional das suas costas para que você construa uma operação escalável desde o primeiro dia.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Coluna Tradicional */}
            <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#171312] p-7 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <h3 className="font-serif text-xl font-semibold text-[#C7BEB5]">
                    Modelo Tradicional
                  </h3>
                  <span className="text-xs font-medium text-red-400/90 bg-red-500/10 border border-red-500/20 px-3 py-1 rounded-full">
                    Alto Risco
                  </span>
                </div>
                <ul className="space-y-4">
                  {COMPARISON_TRADITIONAL.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-sm text-[#A89E96] leading-relaxed">
                      <span className="mt-0.5 w-5 h-5 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center shrink-0">
                        <X className="w-3.5 h-3.5" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-xs text-[#8D847C] pt-4 border-t border-white/10">
                Você assume o risco do estoque e gasta seu tempo na operação em vez de vender.
              </p>
            </div>

            {/* Coluna Drop da Avante (Destaque) */}
            <div className="lg:col-span-7 rounded-2xl border border-[#C59B5F]/45 bg-gradient-to-br from-[#1C1513] via-[#171110] to-[#241016] p-7 sm:p-9 shadow-[0_20px_60px_rgba(0,0,0,0.5)] flex flex-col justify-between space-y-8 relative overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#C59B5F]/12 blur-3xl"
              />
              <div className="relative space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C59B5F]/25 pb-4">
                  <div className="flex items-center gap-2.5">
                    <Crown className="w-5 h-5 text-[#D4AF37]" />
                    <h3 className="font-serif text-2xl font-bold text-white">
                      Drop da Avante
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-[#120D0A] bg-[#D4AF37] px-3.5 py-1 rounded-full">
                    Escala Inteligente
                  </span>
                </div>

                <ul className="space-y-4">
                  {COMPARISON_DROP.map((item) => (
                    <li key={item} className="flex items-start gap-3.5 text-sm sm:text-base text-[#F3ECE4] leading-relaxed">
                      <span className="mt-0.5 w-5 h-5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative pt-4 border-t border-[#C59B5F]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-sm text-[#D5CCC2]">
                  Foco total no que gera dinheiro: <strong className="text-white">atrair clientes e fechar vendas.</strong>
                </p>
                <WhatsAppCTA size="md" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SEÇÃO 3: COMO FUNCIONA NA PRÁTICA (4 PASSOS)
          ===================================================================== */}
      <section id="como-funciona" className="py-16 md:py-24 border-t border-white/10 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.15]">
              Do seu link exclusivo ao Pix na conta em 4 passos
            </h2>
            <p className="text-[#C7BEB5] text-base sm:text-lg font-light leading-relaxed">
              Um fluxo pensado nos mínimos detalhes para ser simples para você e irresistível para quem compra na sua loja.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.number}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.45, delay: index * 0.08 }}
                  className="rounded-2xl border border-white/10 bg-[#141110] p-6 sm:p-7 flex flex-col justify-between space-y-6 hover:border-[#C59B5F]/45 transition-colors"
                >
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="font-serif text-3xl font-bold text-[#C59B5F]/45">
                        {step.number}
                      </span>
                      <div className="w-11 h-11 rounded-xl bg-[#C59B5F]/12 border border-[#C59B5F]/25 flex items-center justify-center text-[#D4AF37]">
                        <Icon className="w-5 h-5" />
                      </div>
                    </div>
                    <h3 className="font-serif text-xl font-bold text-white leading-snug">
                      {step.title}
                    </h3>
                    <p className="text-sm text-[#BEB4AA] leading-relaxed font-light">
                      {step.description}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SEÇÃO 4: SIMULADOR INTERATIVO DE GANHOS NO DROP (R$ 0 ESTOQUE)
          ===================================================================== */}
      <section className="py-16 md:py-24 border-t border-white/10 bg-[#100D0C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.15]">
              Simule o potencial da sua loja virtual sem estoque
            </h2>
            <p className="text-[#C7BEB5] text-base sm:text-lg font-light leading-relaxed">
              Ajuste o ritmo de vendas por semana e o lucro médio que você deseja definir por pedido para visualizar o tamanho dessa oportunidade.
            </p>
          </div>

          <div className="rounded-3xl border border-[#C59B5F]/35 bg-gradient-to-br from-[#181312] via-[#13100F] to-[#1D0F14] p-6 sm:p-10 shadow-2xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Controles */}
            <div className="lg:col-span-7 space-y-8">
              {/* Slider 1 */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="drop-pedidos-semana" className="text-sm font-medium text-[#E5DDD4]">
                    Vendas por semana na sua vitrine
                  </label>
                  <span className="font-serif text-2xl sm:text-3xl font-bold text-[#D4AF37]">
                    {pedidosSemana} pedidos
                  </span>
                </div>
                <input
                  id="drop-pedidos-semana"
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={pedidosSemana}
                  onChange={(e) => setPedidosSemana(Number(e.target.value))}
                  className="w-full h-2.5 rounded-lg bg-[#282220] accent-[#D4AF37] cursor-pointer"
                />
                <div className="flex justify-between text-xs text-[#9C9289]">
                  <span>5/semana (início)</span>
                  <span>30/semana (constante)</span>
                  <span>60/semana (escala)</span>
                </div>
              </div>

              {/* Slider 2 */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="drop-lucro-pedido" className="text-sm font-medium text-[#E5DDD4]">
                    Lucro médio estimado por pedido
                  </label>
                  <span className="font-serif text-2xl sm:text-3xl font-bold text-[#D4AF37]">
                    R$ {lucroPorPedido}
                  </span>
                </div>
                <input
                  id="drop-lucro-pedido"
                  type="range"
                  min={25}
                  max={90}
                  step={5}
                  value={lucroPorPedido}
                  onChange={(e) => setLucroPorPedido(Number(e.target.value))}
                  className="w-full h-2.5 rounded-lg bg-[#282220] accent-[#D4AF37] cursor-pointer"
                />
                <div className="flex justify-between text-xs text-[#9C9289]">
                  <span>R$ 25</span>
                  <span>R$ 55</span>
                  <span>R$ 90</span>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/30 p-4 flex items-center justify-between gap-4">
                <span className="text-xs sm:text-sm text-[#C7BEB5]">
                  Capital empatado em estoque físico:
                </span>
                <span className="font-serif text-lg sm:text-xl font-bold text-emerald-400">
                  R$ 0,00
                </span>
              </div>
            </div>

            {/* Painel de Projeção */}
            <div className="lg:col-span-5 rounded-2xl border border-[#C59B5F]/35 bg-[#0F0C0B] p-6 sm:p-8 space-y-6">
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-[0.18em] text-[#D4AF37] font-semibold">
                  Projeção Mensal Estimada
                </p>
                <p className="font-serif text-4xl sm:text-5xl font-bold text-white">
                  R$ {ganhoMensal.toLocaleString('pt-BR')}
                </p>
                <p className="text-xs text-[#A89E96]">
                  Equivalente a R$ {ganhoSemanal.toLocaleString('pt-BR')}/semana ou R$ {ganhoAnual.toLocaleString('pt-BR')}/ano
                </p>
              </div>

              <div className="border-t border-white/10 pt-5 space-y-3">
                <WhatsAppCTA className="w-full" size="md" />
                <p className="text-[11px] text-[#8E847C] leading-relaxed">
                  *Simulação ilustrativa baseada no ritmo de vendas e margem configurados por você. No Painel da Parceira você conta com o Simulador de Preço oficial antes de publicar cada peça.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SEÇÃO 5: BENTO GRID — O TAMANHO DA ESTRUTURA POR TRÁS DE VOCÊ
          ===================================================================== */}
      <section className="py-16 md:py-24 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.15]">
              Uma operação completa de fábrica trabalhando nos bastidores da sua marca
            </h2>
            <p className="text-[#C7BEB5] text-base sm:text-lg font-light leading-relaxed">
              O Drop da Avante não é um improviso: é uma plataforma profissional com tecnologia, logística e segurança pensadas para crescer junto com você.
            </p>
          </div>

          {/* Bento Grid Assimétrico (6 células, 0 espaços vazios) */}
          <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
            {/* Card 1 (Grande - 4 cols): Painel de 6 Módulos */}
            <div className="md:col-span-4 rounded-2xl border border-[#C59B5F]/30 bg-gradient-to-br from-[#191412] to-[#120F0E] p-7 sm:p-8 space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <h3 className="font-serif text-2xl font-bold text-white">
                    Seu Painel Exclusivo de Gestão
                  </h3>
                  <p className="text-sm text-[#BEB4AA] max-w-xl font-light">
                    Controle sua loja virtual de ponta a ponta pelo celular ou computador, com 6 módulos feitos para dar clareza total sobre suas vendas e lucros.
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-[#C59B5F]/15 border border-[#C59B5F]/30 flex items-center justify-center text-[#D4AF37] shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {PANEL_MODULES.map((mod) => (
                  <div
                    key={mod.name}
                    className="rounded-xl border border-white/10 bg-black/30 p-4 space-y-1"
                  >
                    <p className="text-sm font-semibold text-[#E8C97A]">{mod.name}</p>
                    <p className="text-xs text-[#A89E96] leading-relaxed">{mod.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 2 (2 cols): Fábrica Nova Friburgo */}
            <div className="md:col-span-2 rounded-2xl border border-[#7C142A]/50 bg-gradient-to-b from-[#2A1018] to-[#140D0E] p-7 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37]">
                <Factory className="w-5 h-5" />
              </div>
              <div className="space-y-2.5">
                <h3 className="font-serif text-2xl font-bold text-white">
                  Direto de Nova Friburgo/RJ
                </h3>
                <p className="text-sm text-[#DACFD0] font-light leading-relaxed">
                  Produção própria na Capital Nacional da Lingerie. Preço de fábrica real para você competir e lucrar de verdade, sem intermediários.
                </p>
              </div>
            </div>

            {/* Card 3 (2 cols): Proteção de 7 dias */}
            <div className="md:col-span-2 rounded-2xl border border-white/10 bg-[#141110] p-7 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[#C59B5F]/12 text-[#D4AF37] flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-xl font-bold text-white">
                Atribuição Protegida por 7 Dias
              </h3>
              <p className="text-sm text-[#BEB4AA] font-light leading-relaxed">
                A cliente acessou seu link hoje e só decidiu comprar dias depois? Nosso sistema preserva o vínculo com sua vitrine na janela de 7 dias.
              </p>
            </div>

            {/* Card 4 (2 cols): Checkout + Selo Operacional */}
            <div className="md:col-span-2 rounded-2xl border border-white/10 bg-[#141110] p-7 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[#C59B5F]/12 text-[#D4AF37] flex items-center justify-center">
                <CreditCard className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-xl font-bold text-white">
                Checkout Seguro + Selo de Confiança
              </h3>
              <p className="text-sm text-[#BEB4AA] font-light leading-relaxed">
                Pagamento integrado com Mercado Pago (PIX e Cartão) e selo operacional oficial da Avante Lingerie no rodapé, aumentando a confiança para sua cliente finalizar a compra.
              </p>
            </div>

            {/* Card 5 (2 cols): PF e PJ/MEI */}
            <div className="md:col-span-2 rounded-2xl border border-white/10 bg-[#141110] p-7 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[#C59B5F]/12 text-[#D4AF37] flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-xl font-bold text-white">
                Aberto para CPF e CNPJ/MEI
              </h3>
              <p className="text-sm text-[#BEB4AA] font-light leading-relaxed">
                Comece com seu CPF ou formalize com seu MEI/CNPJ. Você atende suas clientes no seu WhatsApp na pré-venda e a Avante garante todo o pós-venda.
              </p>
            </div>

            {/* Card 6 (Full width - 6 cols): Transparência Financeira */}
            <div className="md:col-span-6 rounded-2xl border border-[#C59B5F]/25 bg-[#151110] p-7 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex items-start gap-4 max-w-3xl">
                <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-serif text-xl sm:text-2xl font-bold text-white">
                    Extrato Financeiro Auditável e Transparência Total
                  </h3>
                  <p className="text-sm text-[#BEB4AA] font-light leading-relaxed">
                    Cada pedido registra o preço exato, o custo-base e o seu resultado líquido em um extrato claro e imutável. Nada de contas escondidas: você acompanha centavo por centavo até o Pix cair na sua conta.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#D4AF37] font-semibold shrink-0 bg-[#C59B5F]/10 border border-[#C59B5F]/25 px-4 py-2.5 rounded-full">
                <Lock className="w-4 h-4" />
                <span>Operação 100% Transparente</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SEÇÃO 6: PERGUNTAS FREQUENTES (FAQ)
          ===================================================================== */}
      <section className="py-16 md:py-24 border-t border-white/10 bg-[#100D0C]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center space-y-3">
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-white">
              Dúvidas Frequentes sobre o Drop da Avante
            </h2>
            <p className="text-[#C7BEB5] text-base font-light">
              Tudo o que você precisa saber antes de dar o próximo passo com a nossa fábrica.
            </p>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className={`rounded-2xl border transition-colors ${
                    isOpen
                      ? 'border-[#C59B5F]/45 bg-[#181312]'
                      : 'border-white/10 bg-[#141110] hover:border-white/20'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-6 py-5 text-left flex items-center justify-between gap-4"
                  >
                    <span className="font-medium text-sm sm:text-base text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-[#D4AF37] shrink-0 transition-transform duration-300 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="px-6 pb-5 text-sm text-[#C7BEB5] font-light leading-relaxed border-t border-white/5 pt-4">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SEÇÃO 7: CHAMADA FINAL EXCLUSIVA (GRUPO PILOTO)
          ===================================================================== */}
      <section className="py-20 md:py-28 border-t border-white/10 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(124,20,42,0.30),rgba(197,155,95,0.08)_45%,transparent_75%)]"
        />

        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-[#C59B5F]/45 bg-gradient-to-b from-[#1B1413]/95 to-[#120D0C]/95 p-8 sm:p-14 text-center space-y-7 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
            <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
              <Sparkles className="w-3.5 h-3.5" />
              Vagas Prioritárias · Grupo Piloto
            </p>

            <h2 className="font-serif text-3xl sm:text-5xl font-bold text-white leading-[1.12]">
              Garanta sua vaga entre as primeiras parceiras do{' '}
              <span className="text-[#D4AF37] italic pb-1">Drop da Avante</span>
            </h2>

            <p className="text-base sm:text-lg text-[#D5CCC2] font-light leading-relaxed max-w-2xl mx-auto">
              Estamos iniciando com um grupo selecionado de parceiras acompanhadas de perto pela nossa gestão. Clique abaixo, fale direto no nosso WhatsApp e receba todas as orientações para ativar a sua loja online.
            </p>

            <div className="pt-2 flex flex-col items-center gap-4">
              <WhatsAppCTA />
              <p className="text-xs sm:text-sm text-[#B5AAA0]">
                Atendimento direto da fábrica pelo WhatsApp:{' '}
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#D4AF37] font-semibold hover:underline"
                >
                  {WHATSAPP_DISPLAY}
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
