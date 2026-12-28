// Caminho: apps/web/src/components/drop-lp/DropLpSections.jsx
import React, { useState, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Check,
  ChevronDown,
  Crown,
  Factory,
  Globe,
  Image as ImageIcon,
  Layers,
  MapPin,
  PackageCheck,
  Percent,
  Quote,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  Wallet,
  X,
} from 'lucide-react';

export const GOLD = '#C59B5F';
export const GOLD_LIGHT = '#E6C78F';
export const OBSIDIAN = '#090807';
export const IVORY = '#FAF6F0';

export const WHATSAPP_NUMBER = '5522981124281';
export const WHATSAPP_DISPLAY = '(22) 98112-4281';

export const FAQ_ITEMS = [
  {
    q: 'Preciso comprar estoque para começar no Drop da Avante?',
    a: 'Não! No Drop da Avante você trabalha com zero estoque: sua cliente compra na sua loja virtual e a fábrica em Nova Friburgo/RJ separa, embala e envia direto para o endereço dela com rastreio oficial.',
  },
  {
    q: 'Quanto custa para usar a Vitrine Digital Parceira?',
    a: 'A Avante disponibiliza gratuitamente sua Vitrine Digital Parceira (licença gratuita de uso) no link avantelingerie.com.br/v/sualoja, com catálogo completo da fábrica e 34 banners profissionais em 1 clique.',
  },
  {
    q: 'Existe valor mínimo para sacar meu lucro no PIX?',
    a: 'Não! O saque via PIX não tem valor mínimo (R$ 0,00). Assim que a comissão fica disponível na sua Carteira Digital, você solicita o saque direto para sua chave PIX, sujeito às regras fiscais vigentes.',
  },
  {
    q: 'Quais são as taxas sobre as vendas?',
    a: 'Total transparência: apenas 1% nas vendas via PIX ou 5% nas vendas no Cartão de Crédito sobre o valor total pago pelo cliente. Sem mensalidade escondida nem taxa de adesão.',
  },
  {
    q: 'Em quanto tempo minha comissão fica disponível para saque?',
    a: 'Após a entrega confirmada ao cliente: 9 dias corridos nas vendas em PIX; no Cartão de Crédito, 30 dias após o pagamento E 9 dias após a entrega confirmada (o que ocorrer por último), respeitando o Código de Defesa do Consumidor.',
  },
  {
    q: 'Posso começar com CPF ou preciso ter CNPJ?',
    a: 'Você pode iniciar com CPF ou com CNPJ/MEI (com possibilidade de teto anual para CPF e exigência de documentação fiscal conforme legislação vigente).',
  },
  {
    q: 'Quem cuida da embalagem, Nota Fiscal, entrega e trocas?',
    a: '100% a Avante Lingerie! Nossa operação em Nova Friburgo/RJ cuida do pagamento via Mercado Pago, Nota Fiscal, embalagem premium, envio com rastreio e de todo o pós-venda de trocas e devoluções.',
  },
  {
    q: 'Quando começa o Drop da Avante 2027?',
    a: 'A abertura oficial acontece em 03 de Janeiro de 2027. Quem faz a pré-inscrição agora garante prioridade na liberação do acesso e acompanhamento da nossa equipe.',
  },
];

const fadeUp = (reduce, delay = 0) =>
  reduce
    ? {}
    : {
        initial: { opacity: 0, y: 26, scale: 0.985 },
        whileInView: { opacity: 1, y: 0, scale: 1 },
        viewport: { once: true, amount: 0.18 },
        transition: { duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] },
      };

const SectionTitle = ({ eyebrow, title, subtitle, light = false }) => {
  const reduce = useReducedMotion();
  return (
    <motion.div {...fadeUp(reduce)} className="max-w-3xl mx-auto text-center mb-12 md:mb-16 px-4">
      {eyebrow && (
        <span className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.26em] uppercase mb-4 text-[#C59B5F]">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          {eyebrow}
        </span>
      )}
      <h2 className={`font-serif text-3xl sm:text-4xl md:text-5xl font-bold leading-[1.12] tracking-tight ${light ? 'text-[#FAF6F0]' : 'text-[#090807]'}`}>
        {title}
      </h2>
      {subtitle && (
        <p className={`mt-4 text-base md:text-lg font-light leading-relaxed ${light ? 'text-[#FAF6F0]/70' : 'text-[#090807]/65'}`}>
          {subtitle}
        </p>
      )}
    </motion.div>
  );
};

/* -------------------------- Faixa de Autoridade (E-E-A-T) -------------------------- */
const AUTHORITY_ITEMS = [
  'Nova Friburgo/RJ · Capital Nacional da Moda Íntima',
  'Fabricação Própria de Alta Costura',
  'Zero Investimento em Estoque',
  'Nota Fiscal + Rastreio Oficial',
  'Checkout Seguro Mercado Pago',
  'Saque PIX Sem Valor Mínimo',
];

export const AuthorityStrip = () => {
  const reduce = useReducedMotion();
  const items = [...AUTHORITY_ITEMS, ...AUTHORITY_ITEMS];
  return (
    <div className="border-y border-[#C59B5F]/20 bg-[#0F0D0B] overflow-hidden py-4" aria-label="Diferenciais oficiais Avante Lingerie">
      <motion.div
        className="flex gap-10 whitespace-nowrap w-max"
        animate={reduce ? undefined : { x: ['0%', '-50%'] }}
        transition={reduce ? undefined : { duration: 34, ease: 'linear', repeat: Infinity }}
      >
        {items.map((text, idx) => (
          <span
            key={idx}
            className="text-[11px] md:text-xs font-semibold tracking-[0.2em] uppercase text-[#E6C78F]/90 flex items-center gap-10"
          >
            {text}
            <span className="text-[#C59B5F]" aria-hidden="true">◆</span>
          </span>
        ))}
      </motion.div>
    </div>
  );
};

/* ------------------------------ Bento Grid 2026 ------------------------------ */
const BENTO_TILES = [
  {
    icon: PackageCheck,
    eyebrow: 'Modelo 100% Sem Risco',
    title: 'Zero Estoque. Zero Encalhe.',
    desc: 'Você nunca compra peças antecipadas nem fica com tamanhos parados. Sua cliente escolhe na sua vitrine e a fábrica em Nova Friburgo envia direto para a casa dela.',
    span: 'md:col-span-2 md:row-span-2',
    dark: true,
    stat: 'R$ 0 em estoque inicial',
  },
  {
    icon: Wallet,
    eyebrow: 'Liquidez Total',
    title: 'Saque PIX Sem Mínimo',
    desc: 'Lucro liberado cai na sua Carteira Digital e você saca via PIX a partir de qualquer valor (R$ 0,00 mínimo).',
    span: '',
  },
  {
    icon: ImageIcon,
    eyebrow: 'Marketing Pronto',
    title: '34 Banners em 1 Clique',
    desc: 'Artes profissionais em Desktop, Mobile e Quadrado já carregadas na sua Central para ativar sem saber design.',
    span: '',
  },
  {
    icon: Truck,
    eyebrow: 'Operação Industrial',
    title: 'Entrega, Nota Fiscal e Trocas 100% pela Fábrica',
    desc: 'Embalagem premium, despacho com rastreio oficial e pós-venda completo operados pela Avante Lingerie. Você foca só em vender.',
    span: 'md:col-span-2',
  },
  {
    icon: TrendingUp,
    eyebrow: 'Margem Protegida',
    title: 'Lucro Transparente',
    desc: 'Você define seus preços com simulador em tempo real e taxas claras (1% PIX · 5% Cartão).',
    span: '',
  },
  {
    icon: Globe,
    eyebrow: 'Identidade de Parceira',
    title: 'Vitrine Parceira com Link Exclusivo',
    desc: 'A Avante disponibiliza gratuitamente sua Vitrine Parceira (avantelingerie.com.br/v/sualoja), operada e faturada pela fábrica.',
    span: '',
  },
];

export const BentoGrid = () => {
  const reduce = useReducedMotion();
  return (
    <section id="beneficios" className="bg-[#FAF6F0] py-20 md:py-28">
      <SectionTitle
        eyebrow="Por que o Drop da Avante"
        title="Uma fábrica inteira trabalhando nos bastidores da sua loja"
        subtitle="Estrutura de alta costura, tecnologia white-label e logística nacional — sem precisar empatar capital em estoque."
      />
      <div className="max-w-6xl mx-auto px-4 grid grid-cols-1 md:grid-cols-4 auto-rows-[minmax(190px,auto)] gap-4">
        {BENTO_TILES.map((b, i) => {
          const Icon = b.icon;
          return (
            <motion.div
              key={b.title}
              {...fadeUp(reduce, i * 0.06)}
              whileHover={reduce ? undefined : { y: -4 }}
              transition={{ duration: 0.25 }}
              className={`${b.span} relative overflow-hidden rounded-3xl p-6 md:p-8 border flex flex-col justify-between ${
                b.dark
                  ? 'bg-gradient-to-br from-[#090807] via-[#15110C] to-[#1D160F] border-[#C59B5F]/40 text-[#FAF6F0] shadow-2xl'
                  : 'bg-white border-[#C59B5F]/20 text-[#090807] shadow-sm hover:border-[#C59B5F]/50'
              }`}
            >
              {b.dark && (
                <div
                  className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#C59B5F]/15 blur-3xl"
                  aria-hidden="true"
                />
              )}
              <div className="flex items-center justify-between gap-3 mb-6">
                <span className={`text-[10px] font-bold uppercase tracking-[0.2em] ${b.dark ? 'text-[#E6C78F]' : 'text-[#9A743E]'}`}>
                  {b.eyebrow}
                </span>
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${b.dark ? 'bg-[#C59B5F]/20 text-[#E6C78F]' : 'bg-[#FAF6F0] text-[#9A743E]'}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div>
                <h3 className={`font-serif font-bold mb-2.5 leading-snug ${b.dark ? 'text-3xl md:text-4xl text-[#FAF6F0]' : 'text-xl text-[#090807]'}`}>
                  {b.title}
                </h3>
                <p className={`font-light leading-relaxed ${b.dark ? 'text-base text-[#FAF6F0]/75' : 'text-sm text-[#090807]/65'}`}>
                  {b.desc}
                </p>
                {b.stat && (
                  <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#C59B5F]/15 border border-[#C59B5F]/40 px-4 py-1.5 text-xs font-bold text-[#E6C78F]">
                    <Check className="w-3.5 h-3.5" />
                    {b.stat}
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
};

/* ------------------------------ 4 Passos Vivos ------------------------------ */
const STEPS = [
  { n: '01', title: 'Garanta sua vaga', desc: 'Faça sua pré-inscrição rápida abaixo em menos de 1 minuto (CPF ou CNPJ).' },
  { n: '02', title: 'Personalize em minutos', desc: 'Escolha sua logo, cores, link gratuito e ative banners prontos em 1 clique.' },
  { n: '03', title: 'Divulgue e venda', desc: 'Compartilhe sua vitrine no WhatsApp e Instagram — suas clientes pagam por PIX ou cartão.' },
  { n: '04', title: 'A fábrica entrega e você saca', desc: 'A Avante embala, envia com rastreio e seu lucro cai na Carteira para saque PIX sem mínimo.' },
];

export const StepsSection = () => {
  const reduce = useReducedMotion();
  return (
    <section id="como-funciona" className="bg-white py-20 md:py-28">
      <SectionTitle
        eyebrow="Simples de começar"
        title="Da inscrição ao lucro no PIX em 4 passos"
        subtitle="Desenhado para você começar mesmo sem experiência técnica com sites ou logística."
      />
      <div className="max-w-6xl mx-auto px-4 relative">
        <div className="hidden md:block absolute top-11 left-[12%] right-[12%] h-px bg-[#C59B5F]/20" aria-hidden="true">
          <motion.div
            className="h-full bg-gradient-to-r from-[#C59B5F] via-[#E6C78F] to-[#C59B5F] origin-left"
            initial={reduce ? false : { scaleX: 0 }}
            whileInView={reduce ? undefined : { scaleX: 1 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5 relative">
          {STEPS.map((s, i) => (
            <motion.div
              key={s.n}
              {...fadeUp(reduce, i * 0.09)}
              className="bg-[#FAF6F0] border border-[#C59B5F]/20 rounded-3xl p-6 text-center flex flex-col items-center"
            >
              <div className="w-14 h-14 rounded-full bg-[#090807] text-[#E6C78F] border-2 border-[#C59B5F]/60 font-serif font-bold text-lg flex items-center justify-center mb-5 relative z-10 shadow-md">
                {s.n}
              </div>
              <h3 className="font-serif font-bold text-xl mb-2 text-[#090807]">{s.title}</h3>
              <p className="text-sm font-light text-[#090807]/65 leading-relaxed">{s.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

/* -------------------------------- Simulador Interativo -------------------------------- */
const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

export const ProfitSimulator = ({ onInteract, onCta }) => {
  const [pieces, setPieces] = useState(15);
  const [margin, setMargin] = useState(40);
  const [pay, setPay] = useState('pix');
  const interacted = useRef(false);

  const touch = () => {
    if (!interacted.current) {
      interacted.current = true;
      onInteract?.();
    }
  };

  // Estimativa realista considerando custo médio de peça (~R$ 35) + margem escolhida e taxa sobre valor total
  const avgSalePrice = 35 + margin;
  const rate = pay === 'pix' ? 0.01 : 0.05;
  const netPerPiece = Math.max(0, margin - avgSalePrice * rate);
  const weekly = pieces * netPerPiece;
  const monthly = weekly * 4.33;
  const yearly = weekly * 52;

  return (
    <section id="simulador" className="bg-[#090807] py-20 md:py-28 relative overflow-hidden">
      <div
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[640px] h-[260px] rounded-full bg-[#C59B5F]/10 blur-3xl"
        aria-hidden="true"
      />
      <SectionTitle
        light
        eyebrow="Simulador de Lucro 2027"
        title="Simule quanto você pode colocar no bolso toda semana"
        subtitle="Arraste os controles e veja sua projeção líquida estimada já descontando a taxa transparente do pagamento."
      />
      <div className="max-w-5xl mx-auto px-4 grid md:grid-cols-12 gap-6 relative z-10">
        <div className="md:col-span-7 bg-[#14110E] border border-[#C59B5F]/25 rounded-3xl p-6 md:p-8 space-y-7">
          <div>
            <div className="flex justify-between items-baseline text-sm text-[#FAF6F0] mb-3">
              <label htmlFor="sim-pieces" className="font-semibold">Peças vendidas por semana</label>
              <span className="font-serif text-[#E6C78F] text-2xl font-bold">{pieces} peças</span>
            </div>
            <input
              id="sim-pieces"
              type="range"
              min={3}
              max={60}
              value={pieces}
              onChange={(e) => { touch(); setPieces(Number(e.target.value)); }}
              className="w-full h-2 accent-[#C59B5F] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-[#FAF6F0]/45 mt-1.5">
              <span>3 peças/sem (começo leve)</span>
              <span>60 peças/sem (escala)</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-baseline text-sm text-[#FAF6F0] mb-3">
              <label htmlFor="sim-margin" className="font-semibold">Margem média adicionada por peça</label>
              <span className="font-serif text-[#E6C78F] text-2xl font-bold">{brl(margin)}</span>
            </div>
            <input
              id="sim-margin"
              type="range"
              min={20}
              max={80}
              step={5}
              value={margin}
              onChange={(e) => { touch(); setMargin(Number(e.target.value)); }}
              className="w-full h-2 accent-[#C59B5F] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-[#FAF6F0]/45 mt-1.5">
              <span>R$ 20 (giro rápido)</span>
              <span>R$ 80 (linha luxo)</span>
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold text-[#FAF6F0] mb-3">Forma de pagamento predominante das suas clientes</p>
            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Pagamento predominante">
              {[
                { k: 'pix', label: 'PIX · taxa 1%', sub: 'Liberação em 9 dias' },
                { k: 'card', label: 'Cartão · taxa 5%', sub: 'Liberação em 30 dias' },
              ].map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  role="radio"
                  aria-checked={pay === opt.k}
                  onClick={() => { touch(); setPay(opt.k); }}
                  className={`py-3.5 px-4 rounded-2xl text-left border transition-all min-h-[56px] ${
                    pay === opt.k
                      ? 'bg-[#C59B5F] text-[#090807] border-[#C59B5F] shadow-lg'
                      : 'bg-transparent text-[#FAF6F0] border-[#C59B5F]/30 hover:border-[#C59B5F]'
                  }`}
                >
                  <div className="text-sm font-bold">{opt.label}</div>
                  <div className={`text-[11px] mt-0.5 ${pay === opt.k ? 'text-[#090807]/75' : 'text-[#FAF6F0]/55'}`}>
                    {opt.sub}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="md:col-span-5 bg-gradient-to-br from-[#C59B5F] via-[#D8B479] to-[#E6C78F] rounded-3xl p-6 md:p-8 text-[#090807] flex flex-col justify-between shadow-2xl">
          <div className="space-y-5" aria-live="polite">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#090807]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
              <Percent className="w-3.5 h-3.5" />
              Exemplo ilustrativo de comissão
            </div>
            {[
              { label: 'Por semana', value: weekly },
              { label: 'Por mês', value: monthly, highlight: true },
              { label: 'Referência anual', value: yearly },
            ].map((row) => (
              <div key={row.label} className="flex items-baseline justify-between border-b border-[#090807]/15 pb-3.5">
                <span className="text-xs font-bold uppercase tracking-wider opacity-80">{row.label}</span>
                <span className={`font-serif font-bold ${row.highlight ? 'text-4xl md:text-5xl' : 'text-2xl md:text-3xl'}`}>
                  {brl(row.value)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-7">
            <button
              type="button"
              onClick={onCta}
              className="w-full bg-[#090807] text-[#E6C78F] font-bold py-4 px-5 rounded-full uppercase tracking-wider text-xs hover:bg-black transition-colors flex items-center justify-center gap-2 min-h-[52px]"
            >
              Quero Ser Parceira Avante
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-[11px] mt-3 opacity-75 leading-snug">
              Exemplo meramente ilustrativo (comissão bruta estimada antes de eventuais tributos do seu enquadramento; não constitui promessa de ganho).
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ------------------------------ Tour Interativo pelas 6 Abas ------------------------------ */
const CENTRAL_TABS = [
  {
    key: 'vitrine',
    label: 'Minha Vitrine + 34 Banners',
    icon: Store,
    headline: 'Sua loja com a sua cara — pronta em minutos',
    desc: 'Suba sua logo, escolha sua paleta de cores e selecione entre 34 banners profissionais prontos (Desktop, Mobile e Quadrado) para datas comemorativas em 1 clique.',
    highlights: ['Link exclusivo avantelingerie.com.br/v/sualoja', '34 banners profissionais já prontos por tamanho', 'Atendimento direto no seu WhatsApp'],
    metricLabel: 'Banners disponíveis',
    metricValue: '34 artes HD',
  },
  {
    key: 'catalogo',
    label: 'Catálogo & Preços',
    icon: Layers,
    headline: 'Todas as peças da fábrica prontas para vender',
    desc: 'Todo o catálogo de Nova Friburgo já chega ativo na sua loja. Você ajusta seus preços com simulador transparente de lucro e desativa qualquer peça se preferir.',
    highlights: ['Catálogo já sincronizado com o estoque real da fábrica', 'Simulador de lucro antes de salvar cada preço', 'Piso e teto inteligentes que protegem sua margem'],
    metricLabel: 'Variações ativas',
    metricValue: '488+ opções',
  },
  {
    key: 'dominio',
    label: 'Domínio Próprio',
    icon: Globe,
    headline: 'Comece grátis ou conecte seu domínio .com.br',
    desc: 'Quer usar sua própria marca com endereço exclusivo (ex: sualoja.com.br)? Nossa Central traz buscador e ativação assistida com certificado SSL automático.',
    highlights: ['Link exclusivo gratuito disponibilizado pela Avante', 'Opção de domínio próprio (Fase 2) sob licença de uso da vitrine', 'Vitrine com sua identidade de parceira, operada e faturada pela Avante'],
    metricLabel: 'SSL & Hospedagem',
    metricValue: '100% incluso',
  },
  {
    key: 'vendas',
    label: 'Minhas Vendas',
    icon: PackageCheck,
    headline: 'Acompanhe cada pedido da compra à entrega',
    desc: 'Veja em tempo real quando sua cliente pagou via PIX ou cartão, quando a fábrica despachou e o código de rastreio oficial — sem precisar ir aos Correios.',
    highlights: ['Checkout seguro via Mercado Pago (PIX e Cartão)', 'Nota Fiscal e expedição 100% pela Avante', 'Atualização automática de rastreio'],
    metricLabel: 'Logística',
    metricValue: '100% fábrica',
  },
  {
    key: 'carteira',
    label: 'Carteira & Saque PIX',
    icon: Wallet,
    headline: 'Extrato cristalino e saque PIX sem valor mínimo',
    desc: 'Acompanhe saldo pendente, saldo liberando (9 dias PIX / 30 dias Cartão após entrega) e saldo disponível para sacar direto na sua chave PIX sem mínimo.',
    highlights: ['Saque PIX sem valor mínimo (R$ 0,00)', 'Extrato imutável venda por venda', 'Taxas claras: 1% PIX ou 5% Cartão'],
    metricLabel: 'Valor mínimo de saque',
    metricValue: 'R$ 0,00',
  },
  {
    key: 'politicas',
    label: 'Políticas & FAQ',
    icon: ShieldCheck,
    headline: 'Suporte claro e trocas sem dor de cabeça',
    desc: 'Todas as regras comerciais, vídeo tour oficial sempre à mão e política de trocas e devoluções assumida integralmente pela Avante Lingerie.',
    highlights: ['Trocas e devoluções operadas pela Avante', 'Vídeo tour guiado dentro da própria Central', 'Apoio direto da equipe da fábrica'],
    metricLabel: 'Trocas e pós-venda',
    metricValue: '100% Avante',
  },
];

export const CentralTour = () => {
  const [activeKey, setActiveKey] = useState(CENTRAL_TABS[0].key);
  const reduce = useReducedMotion();
  const current = CENTRAL_TABS.find((t) => t.key === activeKey) || CENTRAL_TABS[0];
  const CurrentIcon = current.icon;

  return (
    <section id="central" className="bg-[#FAF6F0] py-20 md:py-28">
      <SectionTitle
        eyebrow="Por Dentro da Central"
        title="Conheça as 6 abas que colocam sua loja no piloto automático"
        subtitle="Um painel exclusivo, elegante e intuitivo — feito para você gerenciar tudo pelo celular ou computador."
      />
      <div className="max-w-5xl mx-auto px-4">
        <div className="rounded-3xl border border-[#C59B5F]/30 bg-white shadow-xl overflow-hidden">
          {/* Top Bar */}
          <div className="flex items-center justify-between px-5 py-3.5 bg-[#090807] border-b border-[#C59B5F]/20">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#C59B5F]/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#C59B5F]/45" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#C59B5F]/25" />
              <span className="ml-3 text-[11px] font-mono text-[#FAF6F0]/60 truncate">
                avantelingerie.com.br/portal-revenda
              </span>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#E6C78F]">
              <Crown className="w-3.5 h-3.5" />
              Central da Revendedora
            </span>
          </div>

          {/* Tabs */}
          <div className="flex overflow-x-auto border-b border-[#C59B5F]/15 bg-[#FAF6F0]/70 px-3 py-2.5 gap-2" role="tablist">
            {CENTRAL_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = tab.key === activeKey;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveKey(tab.key)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all min-h-[42px] ${
                    isSelected
                      ? 'bg-[#090807] text-[#E6C78F] shadow-sm'
                      : 'text-[#090807]/70 hover:bg-white hover:text-[#090807]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Animated Tab Content */}
          <div className="p-6 md:p-10 min-h-[290px] flex items-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.key}
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -12 }}
                transition={{ duration: 0.25 }}
                className="w-full grid md:grid-cols-12 gap-8 items-center"
              >
                <div className="md:col-span-8 space-y-4">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#9A743E]">
                    <CurrentIcon className="w-4 h-4" />
                    {current.label}
                  </div>
                  <h3 className="font-serif text-2xl md:text-3xl font-bold text-[#090807] leading-tight">
                    {current.headline}
                  </h3>
                  <p className="text-sm md:text-base font-light text-[#090807]/70 leading-relaxed">
                    {current.desc}
                  </p>
                  <ul className="space-y-2.5 pt-2">
                    {current.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm text-[#090807]/85">
                        <span className="w-5 h-5 rounded-full bg-[#C59B5F]/20 text-[#9A743E] flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3 h-3" />
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="md:col-span-4">
                  <div className="rounded-2xl bg-[#090807] text-[#FAF6F0] p-6 border border-[#C59B5F]/30 text-center space-y-3">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-[#C59B5F]/15 text-[#E6C78F] flex items-center justify-center">
                      <CurrentIcon className="w-6 h-6" />
                    </div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-[#FAF6F0]/55 font-semibold">
                      {current.metricLabel}
                    </p>
                    <p className="font-serif text-3xl font-bold text-[#E6C78F]">
                      {current.metricValue}
                    </p>
                    <p className="text-[11px] text-[#FAF6F0]/60">
                      Disponível na sua Central a partir de 03/01/2027
                    </p>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ------------------------------ Comparativo Visual ------------------------------ */
const TRADITIONAL_LIST = [
  'Exige investimento alto adiantado para montar grade de tamanhos e cores',
  'Dinheiro parado em peças que não giraram na estação',
  'Horas perdidas embalando caixas, imprimindo etiquetas e enfrentando fila nos Correios',
  'Prejuízo e desgaste pessoal quando uma cliente pede troca ou devolução',
  'Custo mensal alto para manter site, designer de banners e gateway de pagamento',
];

const DROP_AVANTE_LIST = [
  'Zero investimento em estoque: você só vende o que já está pronto na fábrica',
  'Catálogo sempre atualizado direto de Nova Friburgo/RJ com preço de fábrica',
  'Nota Fiscal, embalagem premium e envio nacional com rastreio 100% pela Avante',
  'Trocas e devoluções centralizadas na fábrica — zero dor de cabeça para você',
  'Vitrine profissional + 34 banners prontos + Carteira com saque PIX sem valor mínimo',
];

export const ComparisonSection = () => {
  const reduce = useReducedMotion();
  return (
    <section className="bg-white py-20 md:py-28">
      <SectionTitle
        eyebrow="Comparativo Transparente"
        title="Por que o Drop da Avante supera a revenda tradicional"
        subtitle="Compare lado a lado o peso da operação antiga com a leveza da sua loja conectada à fábrica."
      />
      <div className="max-w-5xl mx-auto px-4 grid md:grid-cols-2 gap-6">
        <motion.div {...fadeUp(reduce)} className="rounded-3xl border border-stone-200 bg-[#FAF6F0]/60 p-7 md:p-8">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-stone-500 mb-2">Modelo Antigo</div>
          <h3 className="font-serif text-2xl font-bold text-stone-800 mb-6">Revenda Tradicional</h3>
          <ul className="space-y-4">
            {TRADITIONAL_LIST.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-stone-600 leading-relaxed">
                <span className="w-5 h-5 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0 mt-0.5">
                  <X className="w-3.5 h-3.5" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>

        <motion.div
          {...fadeUp(reduce, 0.1)}
          className="rounded-3xl border-2 border-[#C59B5F] bg-[#090807] text-[#FAF6F0] p-7 md:p-8 shadow-2xl relative overflow-hidden"
        >
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#C59B5F]/20 text-[#E6C78F] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] mb-3">
            <Crown className="w-3.5 h-3.5" />
            Novo Padrão 2027
          </div>
          <h3 className="font-serif text-2xl font-bold text-[#E6C78F] mb-6">Drop da Avante 2027</h3>
          <ul className="space-y-4">
            {DROP_AVANTE_LIST.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-[#FAF6F0]/90 leading-relaxed">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-3.5 h-3.5" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>
      </div>
    </section>
  );
};

/* ------------------------------ Depoimentos Editoriais + Fábrica ------------------------------ */
const PARTNER_VOICES = [
  {
    quote: 'Eu sempre quis vender moda íntima com cara de boutique, mas travava no medo de empatar dinheiro em estoque. Ter a fábrica de Nova Friburgo enviando tudo no meu nome mudou completamente o meu jogo.',
    author: 'Perfil: Revendedora de Atacado Avante',
    location: 'São Paulo · SP',
    tag: 'Migrou do atacado para o Drop',
  },
  {
    quote: 'Os 34 banners prontos economizam horas toda semana. Em vez de perder tempo tentando montar arte no celular, eu só escolho o banner da campanha, posto no Instagram e mando o link da minha loja.',
    author: 'Perfil: Empreendedora Digital',
    location: 'Belo Horizonte · MG',
    tag: 'Vendas pelo Instagram & WhatsApp',
  },
  {
    quote: 'O que mais me deu segurança foi a transparência: saque PIX sem valor mínimo, nota fiscal e trocas por conta da Avante. Eu sei exatamente quanto lucro em cada peça antes mesmo de divulgar.',
    author: 'Perfil: Consultora de Moda Íntima',
    location: 'Curitiba · PR',
    tag: 'Foco em lucro líquido previsível',
  },
];

export const TestimonialsAndFactory = () => {
  const reduce = useReducedMotion();
  return (
    <section id="depoimentos" className="bg-[#FAF6F0] py-20 md:py-28">
      <SectionTitle
        eyebrow="Quem Conhece a Fábrica Confia"
        title="Feito com quem vende lingerie todos os dias no Brasil"
        subtitle="Qualidade real de Nova Friburgo/RJ unida a um modelo desenhado para proteger o tempo e o bolso da revendedora."
      />

      <div className="max-w-6xl mx-auto px-4 space-y-12">
        {/* Editorial Pull Quotes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PARTNER_VOICES.map((item, i) => (
            <motion.blockquote
              key={item.author}
              {...fadeUp(reduce, i * 0.08)}
              className="rounded-3xl bg-white border border-[#C59B5F]/20 p-7 flex flex-col justify-between shadow-sm"
            >
              <div>
                <Quote className="w-7 h-7 text-[#C59B5F]/50 mb-4" aria-hidden="true" />
                <p className="text-sm md:text-[15px] font-light text-[#090807]/80 leading-relaxed">
                  “{item.quote}”
                </p>
              </div>
              <footer className="mt-6 pt-5 border-t border-[#C59B5F]/15">
                <div className="font-serif font-bold text-base text-[#090807]">{item.author}</div>
                <div className="text-xs text-[#090807]/55 flex items-center justify-between gap-2 mt-1">
                  <span>{item.location}</span>
                  <span className="text-[#9A743E] font-semibold">{item.tag}</span>
                </div>
              </footer>
            </motion.blockquote>
          ))}
        </div>

        {/* Bastidores da Fábrica */}
        <motion.div
          {...fadeUp(reduce)}
          className="rounded-3xl bg-[#090807] text-[#FAF6F0] border border-[#C59B5F]/30 overflow-hidden grid md:grid-cols-12 items-center shadow-2xl"
        >
          <div className="md:col-span-5 h-64 md:h-full relative overflow-hidden">
            <img
              src="/banner-avante-institucional.jpg"
              alt="Coleções de alta costura da fábrica Avante Lingerie em Nova Friburgo/RJ"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090807]/70 via-transparent to-transparent md:bg-gradient-to-r md:from-transparent md:to-[#090807]/70" />
          </div>
          <div className="md:col-span-7 p-7 md:p-10 space-y-5">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-[#E6C78F]">
              <Factory className="w-4 h-4" />
              Indústria Real · Nova Friburgo/RJ
            </div>
            <h3 className="font-serif text-2xl md:text-4xl font-bold leading-tight">
              Por trás da sua loja virtual existe uma fábrica real
            </h3>
            <p className="text-sm md:text-base font-light text-[#FAF6F0]/75 leading-relaxed">
              A <strong className="text-white font-semibold">Avante Lingerie</strong> produz em Nova Friburgo (RJ), o maior polo de moda íntima do Brasil. Nada de fornecedor chinês demorando 40 dias: suas clientes recebem peças nacionais com modelagem impecável, acabamento de luxo, Nota Fiscal e envio rápido para todo o país.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              {[
                { icon: MapPin, label: 'Nova Friburgo · RJ' },
                { icon: Award, label: 'Alta Costura Nacional' },
                { icon: ShieldCheck, label: 'NF-e & Rastreio' },
              ].map((badge) => {
                const Icon = badge.icon;
                return (
                  <div key={badge.label} className="flex items-center gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 text-xs text-[#FAF6F0]/85">
                    <Icon className="w-4 h-4 text-[#C59B5F] shrink-0" />
                    <span>{badge.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

/* ------------------------------ FAQ Inteligente ------------------------------ */
export const FaqSection = () => {
  const [openIdx, setOpenIdx] = useState(0);
  const reduce = useReducedMotion();

  return (
    <section id="faq" className="bg-white py-20 md:py-28">
      <SectionTitle
        eyebrow="Dúvidas Frequentes"
        title="Tudo explicado com clareza antes de você começar"
        subtitle="Sem letras miúdas: veja como funcionam taxas, prazos, saque PIX e entrega."
      />
      <div className="max-w-3xl mx-auto px-4 space-y-3">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={item.q}
              className={`rounded-2xl border transition-colors ${
                isOpen ? 'border-[#C59B5F]/60 bg-[#FAF6F0]/70' : 'border-stone-200 bg-white hover:border-[#C59B5F]/30'
              }`}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                className="w-full px-6 py-5 text-left flex items-center justify-between gap-4"
              >
                <span className="font-serif font-bold text-base md:text-lg text-[#090807]">{item.q}</span>
                <ChevronDown
                  className={`w-5 h-5 text-[#9A743E] shrink-0 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={reduce ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={reduce ? undefined : { opacity: 0, height: 0 }}
                    transition={{ duration: 0.25 }}
                    className="overflow-hidden"
                  >
                    <p className="px-6 pb-5 text-sm md:text-[15px] font-light text-[#090807]/75 leading-relaxed">
                      {item.a}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
};

/* ------------------------------ Modal Legal (Zero Fuga) ------------------------------ */
export const LegalModal = ({ type, onClose }) => {
  if (!type) return null;
  const isPrivacy = type === 'privacy';
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isPrivacy ? 'Política de Privacidade' : 'Termos do Drop da Avante'}
      onClick={onClose}
    >
      <div
        className="bg-[#12100E] text-[#FAF6F0] border border-[#C59B5F]/35 rounded-3xl max-w-lg w-full p-6 md:p-8 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <h3 className="font-serif text-xl font-bold text-[#E6C78F]">
            {isPrivacy ? 'Política de Privacidade (LGPD)' : 'Regras e Termos do Drop da Avante'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {isPrivacy ? (
          <div className="text-sm text-[#FAF6F0]/75 space-y-3 leading-relaxed">
            <p>Os dados informados nesta página (nome, WhatsApp e perfil de revenda) são utilizados exclusivamente pela Avante Lingerie para contato comercial sobre o programa Drop da Avante 2027.</p>
            <p>Nunca vendemos ou compartilhamos seus dados com terceiros. Você pode solicitar a exclusão a qualquer momento pelo WhatsApp {WHATSAPP_DISPLAY}.</p>
          </div>
        ) : (
          <div className="text-sm text-[#FAF6F0]/75 space-y-3 leading-relaxed">
            <p>O Programa de Parceiras Digitais — Drop da Avante concede licença gratuita, não exclusiva, intransferível e revogável de uso da Vitrine Digital Parceira. A plataforma, o catálogo, as fotos, os 34 banners e a base de dados de clientes (LGPD) pertencem exclusivamente à Avante Lingerie LTDA - ME (CNPJ 54.615.037/0001-53). Não configura franquia (Lei nº 13.966/2019) nem vínculo empregatício.</p>
            <p>A Avante Lingerie realiza a venda, emite a NF-e, embala, envia e cuida de trocas/devoluções. Taxas transparentes: 1% (PIX) e 5% (Cartão) sobre o total pago. Liberação: 9 dias pós-entrega (PIX) ou 30 dias pós-pagamento E 9 dias pós-entrega (Cartão). Saque PIX sem valor mínimo, sujeito ao aceite integral dos Termos na Central da Revendedora.</p>
          </div>
        )}
      </div>
    </div>
  );
};
