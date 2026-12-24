import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  CreditCard,
  Headphones,
  MessageCircle,
  PackageCheck,
  RefreshCw,
  Ruler,
  ShieldCheck,
  Truck,
} from 'lucide-react';

const FAQ_ITEMS = [
  {
    id: 'seguranca',
    Icon: ShieldCheck,
    question: 'É seguro comprar nesta loja?',
    answer:
      'Sim! Todo o ambiente possui criptografia SSL 256-bit e os pagamentos são processados diretamente pelo Mercado Pago. Seus dados financeiros nunca ficam expostos e sua compra conta com proteção completa até a entrega.',
  },
  {
    id: 'pagamento',
    Icon: CreditCard,
    question: 'Quais são as formas de pagamento aceitas?',
    answer:
      'Você pode pagar via PIX com aprovação imediata ou no Cartão de Crédito em até 6x nas principais bandeiras (Visa, Mastercard, Elo e American Express), tudo com total segurança.',
  },
  {
    id: 'envio',
    Icon: Truck,
    question: 'Como funciona o envio e o código de rastreio?',
    answer:
      'Após a confirmação do pagamento, seu pedido é preparado com cuidado e despachado para todo o Brasil com código de rastreio. Você pode consultar o prazo e o valor exato do frete informando seu CEP no carrinho ou checkout.',
  },
  {
    id: 'embalagem',
    Icon: PackageCheck,
    question: 'A embalagem é discreta?',
    answer:
      'Sim! Todos os pedidos seguem em embalagem lacrada, segura e totalmente discreta, sem exposição do conteúdo interno, respeitando sua privacidade do envio até a chegada na sua casa.',
  },
  {
    id: 'troca',
    Icon: RefreshCw,
    question: 'Posso trocar ou devolver se não servir?',
    answer:
      'Com certeza. Você tem até 7 dias corridos após o recebimento para solicitar troca ou devolução por arrependimento (conforme o Código de Defesa do Consumidor), desde que a peça esteja sem uso, sem lavagem e com a etiqueta original intacta.',
  },
  {
    id: 'tamanho',
    Icon: Ruler,
    question: 'Como escolher o tamanho ideal da minha peça?',
    answer:
      'Na página de cada produto você seleciona a cor e o tamanho disponíveis. Se ficar em dúvida entre dois tamanhos ou quiser saber mais sobre a modelagem, chame nossa consultora no WhatsApp antes de fechar o pedido.',
  },
  {
    id: 'fotos',
    Icon: Camera,
    question: 'As fotos são reais das peças?',
    answer:
      'Sim! As imagens representam fielmente os modelos, rendas e cores disponíveis em estoque. Pequenas variações de tonalidade podem ocorrer apenas de acordo com o brilho e a configuração de cada tela.',
  },
  {
    id: 'suporte',
    Icon: Headphones,
    question: 'Como acompanho meu pedido ou falo com a loja?',
    answer:
      'Assim que seu pedido for postado, você acompanha cada etapa pelo código de rastreio. E sempre que precisar de ajuda antes ou depois da compra, nosso atendimento pelo WhatsApp está à disposição.',
  },
];

function buildWhatsAppHref(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  const full = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${full}`;
}

export default function ShowcaseFaq({ whatsapp, embedded = false }) {
  const [openId, setOpenId] = useState(null);
  const waHref = buildWhatsAppHref(whatsapp);

  const toggle = (id) => {
    setOpenId((curr) => (curr === id ? null : id));
  };

  return (
    <section
      aria-labelledby="drop-faq-title"
      className={
        embedded
          ? 'mt-14 w-full border-t border-stone-200/70 pt-10 pb-2 sm:pt-12'
          : 'mt-14 w-full border border-white/75 bg-white/55 shadow-sm px-5 py-9 sm:px-8 sm:py-11'
      }
      style={embedded ? undefined : { borderRadius: 'var(--drop-radius)' }}
    >
      {/* Cabeçalho editorial centralizado */}
      <div className="text-center max-w-2xl mx-auto mb-8">
        <p
          className="text-[11px] font-semibold uppercase tracking-[0.2em] mb-2"
          style={{ color: 'var(--drop-accent)' }}
        >
          Compra tranquila &amp; segura
        </p>
        <div className="flex items-center justify-center gap-3">
          <span className="hidden sm:block h-px w-10 bg-stone-300/80" aria-hidden="true" />
          <h2
            id="drop-faq-title"
            className="font-serif text-2xl sm:text-[26px] font-semibold tracking-tight"
            style={{ color: 'var(--drop-primary)' }}
          >
            Perguntas Frequentes
          </h2>
          <span className="hidden sm:block h-px w-10 bg-stone-300/80" aria-hidden="true" />
        </div>
        <p className="mt-2 text-sm text-stone-500">
          Reunimos as principais respostas para você escolher suas peças com total confiança.
        </p>
      </div>

      {/* Grade 2 colunas ocupando exatamente a largura dos cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
        {FAQ_ITEMS.map(({ id, Icon, question, answer }) => {
          const isOpen = openId === id;
          return (
            <div
              key={id}
              className="rounded-xl border transition-all duration-200 overflow-hidden"
              style={{
                borderColor: isOpen
                  ? 'color-mix(in srgb, var(--drop-primary) 45%, rgba(255, 255, 255, 0.85))'
                  : 'rgba(255, 255, 255, 0.8)',
                backgroundColor: isOpen
                  ? 'color-mix(in srgb, var(--drop-primary) 5%, rgba(255, 255, 255, 0.92))'
                  : 'rgba(255, 255, 255, 0.72)',
              }}
            >
              <button
                type="button"
                onClick={() => toggle(id)}
                aria-expanded={isOpen}
                aria-controls={`faq-panel-${id}`}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer group"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors"
                    style={{
                      backgroundColor: isOpen
                        ? 'color-mix(in srgb, var(--drop-primary) 14%, transparent)'
                        : 'color-mix(in srgb, var(--drop-primary) 8%, transparent)',
                      color: 'var(--drop-primary)',
                    }}
                  >
                    <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-stone-800 group-hover:text-stone-950 leading-snug">
                    {question}
                  </span>
                </span>
                <ChevronDown
                  size={17}
                  aria-hidden="true"
                  className={`shrink-0 text-stone-400 transition-transform duration-200 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                  style={isOpen ? { color: 'var(--drop-primary)' } : undefined}
                />
              </button>

              {isOpen && (
                <div
                  id={`faq-panel-${id}`}
                  className="px-4 pb-4 pl-[3.75rem] text-sm text-stone-600 leading-relaxed"
                >
                  {answer}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Faixa de apoio WhatsApp */}
      {waHref && (
        <div className="mt-7 pt-6 border-t border-stone-200/80 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <p className="text-sm font-semibold text-stone-800">
              Ainda ficou com alguma dúvida?
            </p>
            <p className="text-xs text-stone-500 mt-0.5">
              Fale diretamente pelo WhatsApp — teremos prazer em ajudar na sua escolha.
            </p>
          </div>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:opacity-95 transition shrink-0"
            style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
          >
            <MessageCircle size={15} aria-hidden="true" />
            Tirar dúvida no WhatsApp
          </a>
        </div>
      )}
    </section>
  );
}
