import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ShoppingBag, Truck, QrCode, CreditCard, ArrowLeft, Loader2, ShieldCheck, RefreshCw, AlertCircle, CheckCircle2, Sparkles, Search, X, Ruler, Tag, ChevronDown } from 'lucide-react';
import apiServerClient from '@/lib/apiServerClient.js';
import { fmtBRL } from '@/lib/dropApi.js';
import { getDropBgPattern } from '@/lib/dropBgPatterns.js';
import { getDropFont } from '@/lib/dropFonts.js';
import { isValidCPF } from '@/utils/documentValidators.js';
import useDropCart, { DROP_MIMO_APPS } from '@/hooks/useDropCart.js';
import ShowcaseProductView from './ShowcaseProductView.jsx';
import ShowcaseProductCard from './ShowcaseProductCard.jsx';
import ShowcaseSizeGuideModal from './ShowcaseSizeGuideModal.jsx';
import DropBagMimoOffer from './DropBagMimoOffer.jsx';
import DropOrderConfirmation from './DropOrderConfirmation.jsx';
import DropCreditCardForm from './DropCreditCardForm.jsx';
import { collectSizes, hasSizeInStock } from './showcaseUtils.js';
import ShowcaseFooter from './ShowcaseFooter.jsx';
import ShowcaseFaq from './ShowcaseFaq.jsx';

const Ctx = createContext(null);
const useShowcase = () => useContext(Ctx);

const RADIUS_MAP = { sm: '6px', md: '12px', lg: '20px' };

const GRID_MAP = {
  'grid-2': 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-2 max-w-4xl mx-auto',
  'grid-3': 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-3',
  editorial: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
};

const fileUrl = (settings, name) =>
  name && settings?.id ? `/hcgi/platform/api/files/drop_showcase_settings/${settings.id}/${name}` : null;

const readJson = async (res) => {
  try {
    return await res.json();
  } catch {
    return null;
  }
};

const utmFromUrl = () => {
  const p = new URLSearchParams(window.location.search);
  const o = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach((k) => {
    if (p.get(k)) o[k] = p.get(k);
  });
  return o;
};

const normalizeText = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const Notice = ({ children }) => (
  <div className="max-w-xl mx-auto my-16 p-6 text-center">{children}</div>
);

function SearchBar({ className = '' }) {
  const { slug, searchQuery, setSearchQuery } = useShowcase();
  const navigate = useNavigate();
  const location = useLocation();
  const homePath = `/v/${slug}`;

  const ensureHome = () => {
    if (location.pathname !== homePath) navigate(homePath, { replace: true });
  };

  const handleChange = (e) => {
    setSearchQuery(e.target.value);
    ensureHome();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    ensureHome();
    e.currentTarget.querySelector('input')?.blur();
  };

  const [active, setActive] = useState(false);
  const [hovered, setHovered] = useState(false);
  const highlight = active || hovered || Boolean(searchQuery);

  return (
    <form onSubmit={handleSubmit} role="search" className={`w-full max-w-md ${className}`}>
      <div
        className="relative"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <Search
          size={16}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-200"
          style={{ color: highlight ? 'var(--drop-primary)' : '#a8a29e' }}
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={handleChange}
          onFocus={() => setActive(true)}
          onBlur={() => setActive(false)}
          placeholder="Escreva o que deseja..."
          aria-label="Pesquisar produtos"
          autoComplete="off"
          enterKeyHint="search"
          className="h-10 w-full rounded-[10px] border bg-white pl-10 pr-9 text-sm text-stone-800 outline-none transition-all duration-200 placeholder:text-stone-400 [&::-webkit-search-cancel-button]:hidden"
          style={{
            borderRadius: '10px',
            borderWidth: '1.5px',
            borderColor: highlight ? 'var(--drop-primary)' : '#d6d3d1',
            boxShadow: active ? '0 0 0 3px color-mix(in srgb, var(--drop-primary) 14%, transparent)' : 'none',
          }}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Limpar busca"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-stone-400 transition-colors hover:text-stone-700"
          >
            <X size={15} />
          </button>
        )}
      </div>
    </form>
  );
}

function ShowcaseLayout({ children }) {
  const { settings, items, slug, cart, setSearchQuery, selectedSize, setSelectedSize } = useShowcase();
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();
  const storeSizes = useMemo(() => collectSizes(items), [items]);

  const handlePickHeaderSize = (sz) => {
    setSelectedSize(sz);
    setSizeMenuOpen(false);
    const homePath = `/v/${slug}`;
    if (loc.pathname !== homePath && loc.pathname !== `${homePath}/`) {
      nav(homePath);
    }
  };
  const t = settings?.theme_json || {};
  const legal = settings?.legal_display_json || {};
  const contact = settings?.contact_json || {};
  const logo = fileUrl(settings, settings?.logo);
  const fonts = getDropFont(t.font);

  useEffect(() => {
    if (!fonts?.google) return undefined;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${fonts.google}&display=swap`;
    link.dataset.dropFont = '1';
    document.head.appendChild(link);
    return () => link.remove();
  }, [fonts?.google]);

  const style = {
    '--drop-primary': t.primary || '#3A2E2A',
    '--drop-accent': t.accent || '#c59b5f',
    '--drop-bg': t.background || t.bg || '#FFFBF8',
    '--drop-text': t.text || '#1f1f1f',
    '--drop-radius': RADIUS_MAP[t.radius] || t.radius || '12px',
    '--drop-font-body': fonts.body,
    '--drop-font-heading': fonts.heading,
    background: 'var(--drop-bg)',
    color: 'var(--drop-text)',
    fontFamily: 'var(--drop-font-body)',
  };
  const legalName = legal.legal_name || legal.razao_social || legal.nome || settings?.display_name || '';
  const place = [contact.city || legal.cidade, contact.state || legal.uf].filter(Boolean).join('/');
  const wa = contact.whatsapp ? String(contact.whatsapp).replace(/\D/g, '') : '';
  const bgPattern = getDropBgPattern(t.bg_pattern);

  return (
    <div className="relative min-h-screen flex flex-col" style={style}>
      {/* Estampa ou ambiente decorativo suave configurado pela revendedora */}
      {bgPattern.image && (
        <div
          aria-hidden="true"
          className={`pointer-events-none z-0 ${
            bgPattern.mode === 'cover' ? 'fixed inset-0' : 'absolute inset-0'
          }`}
          style={{
            backgroundImage: `url('${bgPattern.image}')`,
            backgroundRepeat: bgPattern.mode === 'cover' ? 'no-repeat' : 'repeat',
            backgroundSize: bgPattern.mode === 'cover' ? 'cover' : bgPattern.size,
            backgroundPosition: 'center',
            opacity: bgPattern.opacity,
            ...(bgPattern.blur ? { filter: `blur(${bgPattern.blur}px)`, transform: 'scale(1.02)' } : {}),
          }}
        />
      )}

      <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-white/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 h-16 sm:h-20 flex items-center justify-between gap-2 sm:gap-3">
          <Link
            to={`/v/${slug}`}
            onClick={() => setSearchQuery('')}
            className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 md:flex-none"
          >
            {logo && <img src={logo} alt="" className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 object-cover rounded-full border border-stone-200" />}
            <span className="truncate text-sm sm:text-lg font-semibold tracking-wide" style={{ color: 'var(--drop-primary)' }}>
              {settings?.display_name}
            </span>
          </Link>

          <div className="hidden md:flex flex-1 justify-center px-6">
            <SearchBar />
          </div>

          <div className="flex items-center gap-3 sm:gap-5 shrink-0">
            {/* Menu hover/clique de Tamanhos entre a barra de pesquisa e Medidas */}
            {storeSizes.length > 0 && (
              <div
                className="relative"
                onMouseEnter={() => setSizeMenuOpen(true)}
                onMouseLeave={() => setSizeMenuOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setSizeMenuOpen((o) => !o)}
                  aria-expanded={sizeMenuOpen}
                  aria-haspopup="menu"
                  aria-label={selectedSize ? `Tamanho ${selectedSize}` : 'Tamanhos'}
                  title="Tamanhos"
                  className={`inline-flex items-center gap-1.5 rounded-full px-1.5 sm:px-2 py-1 text-xs font-medium transition ${
                    selectedSize
                      ? 'text-white shadow-xs px-2.5'
                      : 'text-stone-900 hover:opacity-75'
                  }`}
                  style={selectedSize ? { background: 'var(--drop-primary)' } : undefined}
                >
                  <Tag
                    size={21}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className={selectedSize ? undefined : 'text-stone-900'}
                  />
                  <span className={selectedSize ? 'inline text-xs font-semibold' : 'hidden sm:inline text-stone-900 font-medium'}>
                    {selectedSize ? `Tam. ${selectedSize}` : 'Tamanhos'}
                  </span>
                  <ChevronDown
                    size={13}
                    className={`hidden sm:inline transition-transform ${sizeMenuOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {sizeMenuOpen && (
                  <div className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 top-full pt-2 z-40">
                    <div
                      role="menu"
                      className="min-w-[210px] rounded-xl border border-stone-200/90 bg-white/95 p-3 shadow-xl backdrop-blur-md"
                    >
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">
                        Filtrar por tamanho
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handlePickHeaderSize('')}
                          className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                            !selectedSize
                              ? 'border-transparent text-white shadow-xs'
                              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                          }`}
                          style={!selectedSize ? { background: 'var(--drop-primary)' } : undefined}
                        >
                          Todos
                        </button>
                        {storeSizes.map((sz) => {
                          const active = selectedSize === sz;
                          return (
                            <button
                              key={sz}
                              type="button"
                              role="menuitem"
                              onClick={() => handlePickHeaderSize(active ? '' : sz)}
                              className={`min-w-[2.25rem] rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                                active
                                  ? 'border-transparent text-white shadow-xs'
                                  : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                              }`}
                              style={active ? { background: 'var(--drop-primary)' } : undefined}
                            >
                              {sz}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setSizeGuideOpen(true)}
              aria-label="Guia de Medidas"
              title="Medidas"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-900 hover:opacity-75 transition"
            >
              <Ruler size={21} strokeWidth={1.8} className="text-stone-900" aria-hidden="true" />
              <span className="hidden sm:inline">Medidas</span>
            </button>

            <Link
              to={`/v/${slug}/sacola`}
              aria-label={
                cart.count > 0
                  ? `Sacola com ${cart.count} item(ns), total ${fmtBRL(cart.totalWithMimo)}`
                  : 'Sacola'
              }
              className="inline-flex items-center gap-1.5 sm:gap-2 py-1 hover:opacity-75 transition"
            >
              <span className="relative inline-flex" style={{ color: 'var(--drop-primary)' }}>
                <ShoppingBag size={23} strokeWidth={1.8} aria-hidden="true" />
                {cart.count > 0 && (
                  <span
                    className="absolute -top-1.5 -right-1.5 min-w-[1rem] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center text-white"
                    style={{ background: 'var(--drop-primary)' }}
                  >
                    {cart.count}
                  </span>
                )}
              </span>
              <span className="text-xs sm:text-sm font-bold text-stone-900 tabular-nums tracking-tight whitespace-nowrap">
                {fmtBRL(cart.totalWithMimo)}
              </span>
            </Link>
          </div>
        </div>
        <div className="px-3 pb-3 md:hidden">
          <SearchBar className="max-w-none" />
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 py-8">{children}</main>

      <div className="relative z-10">
        <ShowcaseFooter
          slug={slug}
          settings={settings}
          logo={logo}
          legalName={legalName}
          place={place}
          cartCount={cart.count}
          onResetSearch={() => setSearchQuery('')}
        />
      </div>

      {/* Item 4a: Botão Flutuante de WhatsApp da Revendedora (redondo, verde intenso e pulsante) */}
      {wa && (
        <a
          href={`https://wa.me/${wa}?text=${encodeURIComponent('Olá! Vim pela sua loja online e gostaria de tirar uma dúvida sobre uma peça.')}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Falar no WhatsApp"
          title="Fale conosco no WhatsApp"
          className="group fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full bg-[#16A34A]/65 animate-ping"
          />
          <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#22C55E] via-[#16A34A] to-[#128C4A] text-white shadow-[0_8px_24px_rgba(22,163,74,0.48)] ring-2 ring-white/80 transition-transform duration-200 group-hover:scale-110 group-active:scale-95">
            <svg
              viewBox="0 0 32 32"
              className="h-7 w-7 fill-current"
              aria-hidden="true"
            >
              <path d="M16.004 3.2c-7.06 0-12.8 5.74-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 29l6.78-1.78a12.74 12.74 0 0 0 6.12 1.56h.01c7.06 0 12.8-5.74 12.8-12.79 0-3.42-1.33-6.63-3.75-9.05A12.72 12.72 0 0 0 16.004 3.2Zm0 23.43h-.01a10.6 10.6 0 0 1-5.41-1.48l-.39-.23-4.02 1.05 1.07-3.92-.25-.4a10.6 10.6 0 0 1-1.63-5.65c0-5.86 4.77-10.63 10.64-10.63 2.84 0 5.51 1.11 7.52 3.12a10.56 10.56 0 0 1 3.11 7.52c0 5.86-4.77 10.62-10.63 10.62Zm5.83-7.96c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.5-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66 0 1.57 1.14 3.09 1.3 3.3.16.21 2.25 3.44 5.45 4.82.76.33 1.36.53 1.82.67.76.24 1.46.21 2.01.13.61-.09 1.89-.77 2.15-1.52.27-.75.27-1.39.19-1.52-.08-.13-.29-.21-.61-.37Z" />
            </svg>
          </span>
        </a>
      )}

      {/* Item 4b: Modal Guia de Medidas (Padrão BR White-Label) */}
      <ShowcaseSizeGuideModal open={sizeGuideOpen} onClose={() => setSizeGuideOpen(false)} />
    </div>
  );
}

const BENEFITS = [
  { Icon: CreditCard, text: 'Parcele em até 6x no cartão' },
  { Icon: QrCode, text: 'PIX com aprovação imediata' },
  { Icon: Truck, text: 'Envio com rastreio para todo o Brasil' },
  { Icon: ShieldCheck, text: 'Compra 100% segura e protegida' },
  { Icon: RefreshCw, text: 'Troca facilitada em até 7 dias' },
  { Icon: Sparkles, text: 'Acabamento premium e toque macio' },
];

const MARQUEE_MASK =
  'linear-gradient(to right, transparent, black 8%, black 92%, transparent)';

function BenefitsMarquee() {
  const renderTrack = (ariaHidden) => (
    <ul
      className="drop-marquee-track flex shrink-0 items-center"
      aria-hidden={ariaHidden || undefined}
    >
      {BENEFITS.map(({ Icon, text }) => (
        <li key={text} className="flex shrink-0 items-center">
          <span className="flex items-center gap-2.5 px-5 md:px-7">
            <span
              className="flex h-6 w-6 items-center justify-center rounded-full"
              style={{
                backgroundColor:
                  'color-mix(in srgb, var(--drop-primary) 10%, transparent)',
              }}
            >
              <Icon
                size={15}
                strokeWidth={1.75}
                style={{ color: 'var(--drop-primary)' }}
                aria-hidden="true"
              />
            </span>
            <span className="whitespace-nowrap text-xs font-medium tracking-wide text-stone-700 md:text-[13px]">
              {text}
            </span>
          </span>
          <span
            className="h-1 w-1 shrink-0 rounded-full bg-stone-300"
            aria-hidden="true"
          />
        </li>
      ))}
    </ul>
  );

  return (
    <section
      aria-label="Benefícios da loja"
      className="drop-marquee mb-7 overflow-hidden border-y border-stone-200/80 bg-white/80 py-3"
      style={{ WebkitMaskImage: MARQUEE_MASK, maskImage: MARQUEE_MASK }}
    >
      <style>{`
        @keyframes drop-marquee {
          0%   { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        .drop-marquee-inner {
          display: flex;
          width: max-content;
          animation: drop-marquee 28s linear infinite;
          will-change: transform;
        }
        .drop-marquee:hover .drop-marquee-inner {
          animation-play-state: paused;
        }
      `}</style>

      <div className="drop-marquee-inner flex w-max">
        {renderTrack(false)}
        {renderTrack(true)}
      </div>
    </section>
  );
}

function CategoryCircles({ categories, selected, onSelect }) {
  return (
    <nav aria-label="Categorias" className="mb-7">
      <div className="overflow-x-auto py-1 px-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex w-max min-w-full items-start justify-start sm:justify-center gap-5 md:gap-9 mx-auto">
        {categories.map((cat) => {
          const isSelected = selected === cat.name;
          const showPhoto = !cat.isAll && !!cat.image;

          return (
            <button
              key={cat.name}
              type="button"
              onClick={() => onSelect(cat.name)}
              aria-pressed={isSelected}
              className="group flex flex-col items-center shrink-0 focus:outline-none"
            >
              <div
                className={`w-[78px] h-[78px] md:w-[90px] md:h-[90px] rounded-full p-[3px] bg-white transition-all duration-300 ${
                  isSelected
                    ? 'border-2 shadow-md'
                    : 'border border-stone-200 hover:border-stone-400 group-hover:scale-[1.04]'
                }`}
                style={isSelected ? { borderColor: 'var(--drop-primary)' } : undefined}
              >
                <div
                  className="w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-stone-100"
                  style={
                    !showPhoto
                      ? { backgroundColor: 'color-mix(in srgb, var(--drop-primary) 9%, #faf7f5)' }
                      : undefined
                  }
                >
                  {showPhoto ? (
                    <img
                      src={cat.image}
                      alt={cat.name}
                      loading="lazy"
                      className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-110"
                    />
                  ) : (
                    <Sparkles
                      size={26}
                      strokeWidth={1.5}
                      style={{ color: 'var(--drop-primary)' }}
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>

              <span
                className={`mt-2 text-xs md:text-[13px] tracking-wide transition-colors text-center max-w-[94px] leading-tight ${
                  isSelected
                    ? 'font-semibold'
                    : 'font-medium text-stone-600 group-hover:text-stone-900'
                }`}
                style={isSelected ? { color: 'var(--drop-primary)' } : undefined}
              >
                {cat.name}
              </span>

              {isSelected && (
                <span
                  className="w-4 h-[2px] rounded-full mt-1 mx-auto"
                  style={{ backgroundColor: 'var(--drop-primary)' }}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
        </div>
      </div>
    </nav>
  );
}

const SPRIG_THEMES = {
  floral: {
    variant: 'rose',
    stem: '#6E8F72',
    leafFill: '#B6D0B4',
    leafStroke: '#5F8064',
    petalFill: '#F4A6B8',
    petalInner: '#E57993',
    petalStroke: '#C95674',
    center: '#D98E4E',
  },
  'rose-mist-petals': {
    variant: 'rose',
    stem: '#B47B8C',
    leafFill: '#F7C6D4',
    leafStroke: '#C97B93',
    petalFill: '#F9B8CB',
    petalInner: '#EC86A5',
    petalStroke: '#CF5E82',
    center: '#F2C166',
  },
  'vintage-rose-watercolor': {
    variant: 'rose',
    stem: '#7B4652',
    leafFill: '#C79AA3',
    leafStroke: '#7B4652',
    petalFill: '#D47B8B',
    petalInner: '#B45064',
    petalStroke: '#8F3346',
    center: '#E2B478',
  },
  'frame-marsala-blossom': {
    variant: 'rose',
    stem: '#6D2E3B',
    leafFill: '#B5707E',
    leafStroke: '#6D2E3B',
    petalFill: '#C95C70',
    petalInner: '#9E3147',
    petalStroke: '#7A1F33',
    center: '#E6B87A',
  },
  'frame-garden-watercolor': {
    variant: 'rose',
    stem: '#4E7D78',
    leafFill: '#9BC4BE',
    leafStroke: '#446F6A',
    petalFill: '#F28A9E',
    petalInner: '#E05B78',
    petalStroke: '#C23E5C',
    center: '#F2C14E',
  },
  'white-flowers-3d': {
    variant: 'rose',
    stem: '#8C969E',
    leafFill: '#DDE3E8',
    leafStroke: '#7F8B94',
    petalFill: '#FFFFFF',
    petalInner: '#F1F3F5',
    petalStroke: '#9AA5AE',
    center: '#D4B475',
  },
  'botanical-silk': {
    variant: 'botanical',
    stem: '#7D6F63',
    leafFill: '#D7CCC0',
    leafStroke: '#7D6F63',
    accent: '#D8A3A8',
  },
  'watercolor-gold-leaves': {
    variant: 'botanical',
    stem: '#B8893E',
    leafFill: '#F2DFC2',
    leafStroke: '#B8893E',
    accent: '#E39AA8',
  },
  'boutique-gold': {
    variant: 'filigree',
    stroke: '#B5893D',
    fill: '#E6C98B',
  },
  'showroom-minimal': {
    variant: 'filigree',
    stroke: '#9B8358',
    fill: '#E3D5B8',
  },
  'frame-golden-lavender': {
    variant: 'botanical',
    stem: '#B8893E',
    leafFill: '#EFE0B8',
    leafStroke: '#B8893E',
    accent: '#9B7BB5',
  },
  'frame-hummingbird-floral': {
    variant: 'rose',
    stem: '#3E8E8C',
    leafFill: '#A3D8D6',
    leafStroke: '#367A78',
    petalFill: '#F4A6C8',
    petalInner: '#DC75A6',
    petalStroke: '#B84E84',
    center: '#F2C14E',
  },
  'frame-autumn-leaves': {
    variant: 'botanical',
    stem: '#9E4B2B',
    leafFill: '#EBA06E',
    leafStroke: '#B5572F',
    accent: '#D97B38',
  },
  'frame-jesus-pastoral': {
    variant: 'rose',
    stem: '#7B8A6E',
    leafFill: '#C5D1B8',
    leafStroke: '#6D7D60',
    petalFill: '#EBC2BA',
    petalInner: '#D6998F',
    petalStroke: '#B37368',
    center: '#D9B166',
  },
  'frame-jesus-garden': {
    variant: 'rose',
    stem: '#6D8F6B',
    leafFill: '#B9D6B5',
    leafStroke: '#5B7D59',
    petalFill: '#F4A9B4',
    petalInner: '#E5798B',
    petalStroke: '#C25368',
    center: '#F2C14E',
  },
  'frame-boho-nude': {
    variant: 'rose',
    stem: '#7D8B74',
    leafFill: '#C5D1BE',
    leafStroke: '#6B7A62',
    petalFill: '#E8C5B0',
    petalInner: '#D6A488',
    petalStroke: '#B07C60',
    center: '#5C4B42',
  },
  'frame-peach-sketch': {
    variant: 'rose',
    stem: '#A66346',
    leafFill: '#F3C9B3',
    leafStroke: '#A66346',
    petalFill: '#F7BEA0',
    petalInner: '#E5926C',
    petalStroke: '#B56340',
    center: '#D98E4E',
  },
};

// Ornamento botânico adaptativo ao fundo escolhido (transparente, sem caixa de fundo)
function BotanicalSprig({ mirrored = false, bgPattern = 'none', className = '' }) {
  const theme = SPRIG_THEMES[bgPattern];
  const mirrorStyle = mirrored ? { transform: 'scaleX(-1)' } : undefined;

  if (theme?.variant === 'filigree') {
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 64 32"
        fill="none"
        stroke={theme.stroke}
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={mirrorStyle}
        className={`h-8 w-12 shrink-0 md:w-16 ${className}`}
      >
        <path d="M4 16 C 14 16, 20 11, 28 16 C 20 21, 14 16, 4 16 Z" fill={theme.fill} fillOpacity="0.45" />
        <path d="M28 16 C 34 11, 41 11, 45 16 C 41 21, 34 21, 28 16 Z" fill={theme.fill} fillOpacity="0.65" />
        <path d="M52 7 L 54.4 13.6 L 61 16 L 54.4 18.4 L 52 25 L 49.6 18.4 L 43 16 L 49.6 13.6 Z" fill={theme.fill} />
        <circle cx="36.5" cy="16" r="1.5" fill={theme.stroke} />
      </svg>
    );
  }

  if (theme?.variant === 'botanical') {
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 64 32"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={mirrorStyle}
        className={`h-8 w-12 shrink-0 md:w-16 ${className}`}
      >
        <path d="M3 22 C 16 20, 32 16, 56 14" stroke={theme.stem} strokeWidth="1.25" />
        <path d="M12 20 C 11 15, 14 11, 19 11 C 19 15.5, 16.5 18.5, 12 20 Z" fill={theme.leafFill} stroke={theme.leafStroke} strokeWidth="1.1" />
        <path d="M24 18 C 23 13, 26.5 9.5, 31.5 9.5 C 31.5 14, 28.5 17, 24 18 Z" fill={theme.leafFill} stroke={theme.leafStroke} strokeWidth="1.1" />
        <path d="M37 16 C 36.5 11.5, 39.5 8.5, 44.5 8.5 C 44.5 12.5, 41.5 15, 37 16 Z" fill={theme.leafFill} stroke={theme.leafStroke} strokeWidth="1.1" />
        <path d="M20 19.5 C 21 24, 25 26.5, 29.5 26 C 28.5 22, 24.5 19.8, 20 19.5 Z" fill={theme.leafFill} stroke={theme.leafStroke} strokeWidth="1.1" />
        <path d="M34 17.5 C 35 22, 39 24.5, 43.5 24 C 42.5 20, 38.5 17.8, 34 17.5 Z" fill={theme.leafFill} stroke={theme.leafStroke} strokeWidth="1.1" />
        <circle cx="57" cy="13.5" r="3" fill={theme.accent} stroke={theme.stem} strokeWidth="1" />
        <circle cx="51" cy="10.5" r="2" fill={theme.accent} fillOpacity="0.85" />
      </svg>
    );
  }

  if (theme?.variant === 'rose') {
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 64 32"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={mirrorStyle}
        className={`h-8 w-12 shrink-0 md:w-16 ${className}`}
      >
        <path d="M2 22 C 12 22, 18 17, 28 16.5 C 34 16.2, 38 16, 41 16" stroke={theme.stem} strokeWidth="1.3" />
        <path d="M2 22 C 0.8 20.5, 1 18.5, 2.6 17.8 C 4 18.6, 4 20.8, 2 22 Z" fill={theme.leafFill} stroke={theme.leafStroke} strokeWidth="1.1" />
        <path d="M12 20.2 C 11 16.5, 13.5 13.5, 17.5 12.8 C 18 16.2, 16 19, 12 20.2 Z" fill={theme.leafFill} stroke={theme.leafStroke} strokeWidth="1.1" />
        <path d="M22.5 17.6 C 22.2 14, 24.6 11.4, 28.4 10.8 C 28.8 14, 26.8 16.6, 22.5 17.6 Z" fill={theme.leafFill} stroke={theme.leafStroke} strokeWidth="1.1" />
        <path d="M18 19.4 C 18.6 22.8, 21.6 25, 25.4 25.2 C 25 21.8, 22.2 19.6, 18 19.4 Z" fill={theme.leafFill} stroke={theme.leafStroke} strokeWidth="1.1" />
        <path d="M36 14.6 C 34.8 12.4, 35.4 10, 37.4 9 C 38.6 11, 38.2 13.2, 36 14.6 Z" fill={theme.petalFill} stroke={theme.petalStroke} strokeWidth="1.1" />
        {/* Rosa preenchida com pétalas vivas (sem fundo) */}
        <circle cx="50.5" cy="14.8" r="8.4" fill={theme.petalFill} stroke={theme.petalStroke} strokeWidth="1.2" />
        <circle cx="50.5" cy="14.8" r="5.2" fill={theme.petalInner} stroke={theme.petalStroke} strokeWidth="1.1" />
        <path d="M48.2 15.8 C 46.6 14.2, 47 11.6, 49 10.6 C 51.2 9.6, 53.6 11, 53.8 13.4" stroke={theme.petalStroke} strokeWidth="1.1" />
        <path d="M53.8 13.4 C 55 15.6, 53.8 18.4, 51.4 19 C 49.4 19.4, 47.6 18.2, 47.2 16.4" stroke={theme.petalStroke} strokeWidth="1.1" />
        <circle cx="50.7" cy="14.7" r="2" fill={theme.center} />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 64 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={mirrorStyle}
      className={`h-8 w-12 shrink-0 text-stone-400 md:w-16 ${className}`}
    >
      {/* Haste principal (curva suave até a flor) */}
      <path d="M2 22 C 12 22, 18 17, 28 16.5 C 34 16.2, 38 16, 41 16" />

      {/* Broto na ponta externa */}
      <path d="M2 22 C 0.8 20.5, 1 18.5, 2.6 17.8 C 4 18.6, 4 20.8, 2 22 Z" />

      {/* Folhas superiores */}
      <path d="M12 20.2 C 11 16.5, 13.5 13.5, 17.5 12.8 C 18 16.2, 16 19, 12 20.2 Z" />
      <path d="M22.5 17.6 C 22.2 14, 24.6 11.4, 28.4 10.8 C 28.8 14, 26.8 16.6, 22.5 17.6 Z" />

      {/* Folha inferior */}
      <path d="M18 19.4 C 18.6 22.8, 21.6 25, 25.4 25.2 C 25 21.8, 22.2 19.6, 18 19.4 Z" />

      {/* Rosa: pétalas externas (5) */}
      <path d="M48 16 C 43.2 14.6, 41.6 9.6, 45 6.6 C 47 5, 49.8 5.4, 51 7.4" />
      <path d="M51 7.4 C 54.6 5.2, 59 7.6, 58.6 11.6 C 58.4 13.4, 57 14.8, 55.4 15.2" />
      <path d="M55.4 15.2 C 58.8 17.4, 58.2 22.4, 54.4 23.8 C 52.6 24.4, 50.6 23.8, 49.6 22.4" />
      <path d="M49.6 22.4 C 45.8 24, 41.8 21.2, 42.2 17.6 C 42.3 16.8, 42.7 16.2, 43.2 15.8" />
      <path d="M43.2 15.8 C 41.8 13.6, 42.4 10.6, 44.6 9" />

      {/* Rosa: pétalas internas */}
      <path d="M48.2 15.8 C 46.6 14.2, 47 11.6, 49 10.6 C 51.2 9.6, 53.6 11, 53.8 13.4" />
      <path d="M53.8 13.4 C 55 15.6, 53.8 18.4, 51.4 19 C 49.4 19.4, 47.6 18.2, 47.2 16.4" />

      {/* Rosa: miolo em espiral */}
      <path d="M50 15.2 C 49.2 14.2, 50.2 13, 51.4 13.4 C 52.6 13.8, 52.6 15.4, 51.4 16 C 50.4 16.4, 49.6 15.8, 49.6 15" />

      {/* Botão pequeno de acento acima da rosa */}
      <path d="M36 14.6 C 34.8 12.4, 35.4 10, 37.4 9 C 38.6 11, 38.2 13.2, 36 14.6 Z" />
    </svg>
  );
}

function ShowcaseHeadline({ title, subtitle, bgPattern = 'none' }) {
  const headline = title || 'Coleção Exclusiva';
  const sub = subtitle || 'Peças delicadas, pensadas para realçar sua essência.';

  return (
    <header className="mb-5 sm:mb-7 px-2 text-center">
      <div className="mx-auto flex w-full items-center gap-3 md:gap-4">
        <div className="hidden flex-1 items-center gap-2 sm:flex" aria-hidden="true">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent via-stone-300/80 to-stone-300" />
          <BotanicalSprig bgPattern={bgPattern} />
        </div>

        <h1
          className="max-w-full shrink-0 text-xl font-semibold tracking-tight sm:max-w-[70%] sm:text-2xl md:text-[26px] md:leading-tight"
          style={{ color: 'var(--drop-primary)', fontFamily: 'var(--drop-font-heading)' }}
        >
          {headline}
        </h1>

        <div className="hidden flex-1 items-center gap-2 sm:flex" aria-hidden="true">
          <BotanicalSprig mirrored bgPattern={bgPattern} />
          <span className="h-px flex-1 bg-gradient-to-l from-transparent via-stone-300/80 to-stone-300" />
        </div>
      </div>

      <p className="mx-auto mt-2.5 max-w-3xl text-xs leading-relaxed tracking-wide text-stone-600 sm:whitespace-nowrap sm:text-sm md:text-[15px]">
        {sub}
      </p>
    </header>
  );
}

function ShowcaseBanners({ settings }) {
  const layout = settings?.theme_json?.banner_layout || 'single';
  const available = [
    fileUrl(settings, settings?.banner),
    fileUrl(settings, settings?.banner_2),
    fileUrl(settings, settings?.banner_3),
  ].filter(Boolean);

  if (available.length === 0) return null;

  const frameCls = 'w-full overflow-hidden border border-stone-200/80 shadow-sm bg-stone-100';
  const radiusStyle = { borderRadius: 'var(--drop-radius)' };

  if (layout === 'mosaic' && available.length >= 2) {
    const [main, ...sides] = available;
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-0 items-stretch">
        <div className={`${frameCls} md:col-span-2`} style={radiusStyle}>
          <img
            src={main}
            alt="Banner principal da vitrine"
            className="w-full h-full aspect-[16/9] md:aspect-auto md:max-h-[420px] object-cover"
          />
        </div>
        <div
          className={`grid gap-3 md:gap-4 ${
            sides.length >= 2 ? 'grid-cols-2 md:grid-cols-1 md:grid-rows-2' : 'grid-cols-1'
          }`}
        >
          {sides.slice(0, 2).map((src, idx) => (
            <div key={src} className={frameCls} style={radiusStyle}>
              <img
                src={src}
                alt={`Banner destaque ${idx + 2}`}
                className="w-full h-full aspect-[16/9] md:aspect-auto md:max-h-[202px] object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (layout === 'double' && available.length >= 2) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-0">
        {available.slice(0, 2).map((src, idx) => (
          <div key={src} className={frameCls} style={radiusStyle}>
            <img
              src={src}
              alt={`Banner ${idx + 1} da vitrine`}
              className="w-full aspect-[16/10] max-h-[340px] object-cover"
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`${frameCls} mb-0 border-b-0`}
      style={{
        borderTopLeftRadius: 'var(--drop-radius)',
        borderTopRightRadius: 'var(--drop-radius)',
      }}
    >
      <img
        src={available[0]}
        alt="Banner da vitrine"
        className="block w-full max-h-[360px] object-cover"
      />
    </div>
  );
}

function Home() {
  const { settings, items, slug, searchQuery, setSearchQuery, selectedSize, setSelectedSize } = useShowcase();
  const [activeCat, setActiveCat] = useState('Todas');
  const trimmedQuery = searchQuery.trim();

  const categoryCards = useMemo(() => {
    const firstByCategory = new Map();
    for (const p of items || []) {
      const name = p.categoria_nome || 'Destaques';
      if (!firstByCategory.has(name)) {
        firstByCategory.set(name, p.imagem_principal || '');
      }
    }
    return [
      { name: 'Todas', image: null, isAll: true },
      ...Array.from(firstByCategory, ([name, image]) => ({ name, image, isAll: false })),
    ];
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = normalizeText(searchQuery);
    return items.filter((p) => {
      const matchesCat = Boolean(q) || activeCat === 'Todas' || (p.categoria_nome || 'Destaques') === activeCat;
      if (!matchesCat) return false;
      if (selectedSize && !hasSizeInStock(p, selectedSize)) return false;
      if (!q) return true;
      const variantsText = (p.variants || [])
        .map((v) => `${v.cor || ''} ${v.tamanho || ''}`)
        .join(' ');
      const haystack = normalizeText(
        `${p.name || ''} ${p.description || ''} ${p.categoria_nome || ''} ${variantsText}`,
      );
      return q.split(/\s+/).every((term) => haystack.includes(term));
    });
  }, [items, activeCat, searchQuery, selectedSize]);

  return (
    <>
      <ShowcaseBanners settings={settings} />

      <BenefitsMarquee />

      {items.length > 0 && (
        <CategoryCircles
          categories={categoryCards}
          selected={activeCat}
          onSelect={setActiveCat}
        />
      )}

      <section
        className="mt-2 border border-white/75 bg-white/55 shadow-sm px-2.5 py-5 sm:px-7 sm:py-8"
        style={{ borderRadius: 'var(--drop-radius)' }}
      >
        <ShowcaseHeadline
          title={settings?.description}
          subtitle={settings?.subheadline}
          bgPattern={settings?.theme_json?.bg_pattern || 'none'}
        />

        {selectedSize && (
          <div
            className="mb-4 sm:mb-5 flex items-center justify-between gap-3 border border-white/70 bg-white/80 px-3.5 py-2.5 text-xs sm:text-sm text-stone-700 backdrop-blur-sm"
            style={{ borderRadius: 'var(--drop-radius)' }}
          >
            <span>
              Exibindo <strong className="text-stone-900">{visibleItems.length}</strong>{' '}
              {visibleItems.length === 1 ? 'peça' : 'peças'} disponíveis no tamanho{' '}
              <strong className="text-stone-900">{selectedSize}</strong>
            </span>
            <button
              type="button"
              onClick={() => setSelectedSize('')}
              className="shrink-0 text-xs font-semibold underline underline-offset-2 hover:opacity-80"
              style={{ color: 'var(--drop-primary)' }}
            >
              Mostrar todos os tamanhos
            </button>
          </div>
        )}

        {trimmedQuery && (
          <div className="mb-4 sm:mb-5 flex items-center justify-between gap-3 rounded-lg border border-white/70 bg-white/80 px-3.5 py-2.5 text-xs sm:text-sm text-stone-600">
            <span>
              Mostrando <strong className="text-stone-900">{visibleItems.length}</strong>{' '}
              {visibleItems.length === 1 ? 'resultado' : 'resultados'} para &ldquo;<strong className="text-stone-900">{trimmedQuery}</strong>&rdquo;
            </span>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="shrink-0 text-xs font-semibold underline underline-offset-2 hover:opacity-80"
              style={{ color: 'var(--drop-primary)' }}
            >
              Limpar busca
            </button>
          </div>
        )}

        {items.length === 0 ? (
          <Notice>Nenhum produto disponível no momento.</Notice>
        ) : visibleItems.length === 0 ? (
          <Notice>
            <p className="text-stone-600 mb-4">
              {trimmedQuery ? (
                <>Nenhuma peça encontrada para &ldquo;<strong>{trimmedQuery}</strong>&rdquo;.</>
              ) : (
                'Nenhuma peça disponível nesta categoria.'
              )}
            </p>
            {trimmedQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95 transition"
                style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
              >
                Ver toda a coleção
              </button>
            )}
          </Notice>
        ) : (
          <div className={`grid gap-2.5 sm:gap-5 ${GRID_MAP[settings?.theme_json?.layout] || GRID_MAP.editorial}`}>
            {visibleItems.map((p) => (
              <ShowcaseProductCard key={p.product_id} product={p} slug={slug} />
            ))}
          </div>
        )}

        <ShowcaseFaq whatsapp={settings?.contact_json?.whatsapp} embedded />
      </section>
    </>
  );
}

function ProductRoute() {
  const { productId } = useParams();
  const { items, cart, slug } = useShowcase();
  const nav = useNavigate();
  const product = items.find((p) => p.product_id === productId);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [productId]);
  if (!product) return <Notice>Produto não encontrado nesta vitrine.</Notice>;
  return (
    <ShowcaseProductView
      key={product.product_id}
      product={product}
      allItems={items}
      slug={slug}
      cart={cart}
      onBack={(target) => nav(target === 'bag' ? `/v/${slug}/sacola` : `/v/${slug}`)}
    />
  );
}

function resolveBagLineImage(line, items) {
  const product = items.find((p) => p.product_id === line.product_id);
  const variant = product?.variants?.find((v) => v.id === line.variant_id);
  return {
    src: variant?.imagem_url || product?.imagem_principal || line.image || '',
    fallback: product?.imagem_principal || '',
  };
}

function Bag() {
  const { cart, slug, items } = useShowcase();
  if (cart.lines.length === 0) {
    return (
      <Notice>
        <p className="mb-4 text-stone-600">Sua sacola está vazia.</p>
        <Link
          className="inline-block px-5 py-2.5 text-sm font-semibold text-white"
          style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
          to={`/v/${slug}`}
        >
          Ver produtos
        </Link>
      </Notice>
    );
  }
  return (
    <div>
      <Link to={`/v/${slug}`} className="inline-flex items-center gap-1.5 text-sm text-stone-600 hover:text-stone-900 mb-5">
        <ArrowLeft size={16} /> Continuar comprando
      </Link>
      <h1 className="text-2xl font-semibold text-stone-900 mb-6">Sua sacola</h1>
      <div className="grid lg:grid-cols-3 gap-8 items-start">
        <div
          className="lg:col-span-2 border border-white/75 bg-white/55 shadow-sm p-3.5 sm:p-6 space-y-3"
          style={{ borderRadius: 'var(--drop-radius)' }}
        >
          {cart.lines.map((l) => {
            const { src, fallback } = resolveBagLineImage(l, items);
            return (
            <div key={l.variant_id} className="flex gap-4 bg-white border border-stone-200 p-4 shadow-xs" style={{ borderRadius: 'var(--drop-radius)' }}>
              {src ? (
                <img
                  src={src}
                  alt={l.name}
                  className="w-20 h-24 object-cover rounded-lg border border-stone-200 shrink-0"
                  onError={(e) => {
                    const el = e.currentTarget;
                    if (el.dataset.fb === '1') return;
                    el.dataset.fb = '1';
                    if (fallback && el.src !== fallback) el.src = fallback;
                  }}
                />
              ) : (
                <div className="w-20 h-24 rounded-lg bg-stone-100 shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm text-stone-900 line-clamp-2">{l.name}</p>
                <p className="text-xs text-stone-500 mt-0.5">{l.variant_label}</p>
                <p className="text-sm font-bold mt-1.5" style={{ color: 'var(--drop-primary)' }}>{fmtBRL(l.sale_price)}</p>
                <div className="flex items-center gap-2 mt-3">
                  <button type="button" className="w-8 h-8 border border-stone-300 rounded-md hover:bg-stone-100" onClick={() => cart.setQty(l.variant_id, l.quantity - 1)}>−</button>
                  <span className="text-sm font-medium w-6 text-center">{l.quantity}</span>
                  <button type="button" className="w-8 h-8 border border-stone-300 rounded-md hover:bg-stone-100" onClick={() => cart.setQty(l.variant_id, l.quantity + 1)}>+</button>
                  <button type="button" className="ml-auto text-xs text-red-600 hover:underline" onClick={() => cart.remove(l.variant_id)}>Remover</button>
                </div>
              </div>
            </div>
            );
          })}

          <DropBagMimoOffer
            mimoChoice={cart.mimoChoice}
            onSelectFree={cart.setMimoFree}
            onSelectCombo={cart.setMimoCombo}
            embedded
          />
        </div>

        <div className="bg-white border border-stone-200 p-5 shadow-sm space-y-4 lg:sticky lg:top-24" style={{ borderRadius: 'var(--drop-radius)' }}>
          <h2 className="text-base font-semibold text-stone-900">Resumo</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal ({cart.count} {cart.count === 1 ? 'peça' : 'peças'})</span>
              <span className="font-semibold text-stone-900">{fmtBRL(cart.subtotal)}</span>
            </div>
            {cart.selectedMimoApps.length > 0 && (
              <div className="flex items-center justify-between gap-2 text-stone-600">
                <span className="flex items-center gap-2 min-w-0">
                  <img
                    src={
                      cart.mimoChoice?.type === 'combo'
                        ? '/assets/mimos/caixa-presente-ganhouu.png'
                        : cart.selectedMimoApps[0].coverImage
                    }
                    alt=""
                    className="w-12 h-12 object-contain shrink-0 drop-shadow-xs"
                  />
                  <span className="truncate text-xs">
                    {cart.mimoChoice?.type === 'combo'
                      ? 'Combo 3 Apps VIP'
                      : `App VIP: ${cart.selectedMimoApps[0].name}`}
                  </span>
                </span>
                <span className={`font-semibold whitespace-nowrap ${cart.mimoPriceCents > 0 ? 'text-stone-900' : 'text-emerald-700'}`}>
                  {cart.mimoPriceCents > 0 ? `+${fmtBRL(cart.mimoPriceCents)}` : 'Grátis'}
                </span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-stone-900 pt-2 border-t border-stone-200">
              <span>Total</span>
              <span style={{ color: 'var(--drop-primary)' }}>{fmtBRL(cart.totalWithMimo)}</span>
            </div>
          </div>
          <p className="text-xs text-stone-500">Frete calculado no próximo passo pelo seu CEP.</p>
          <Link
            to={`/v/${slug}/checkout`}
            className="block text-center py-3 font-semibold text-white hover:opacity-95 transition"
            style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
          >
            Finalizar compra
          </Link>
        </div>
      </div>
    </div>
  );
}

const onlyDigits = (v) => String(v || '').replace(/\D/g, '');

const maskCPF = (v) => {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
};

const maskCEP = (v) => {
  const d = onlyDigits(v).slice(0, 8);
  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`;
};

const maskUF = (v) => String(v || '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 2);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const FIELD_LABELS = {
  nome: 'Nome completo',
  email: 'E-mail',
  cpf: 'CPF',
  cep: 'CEP',
  shipping: 'Frete',
  rua: 'Rua / Logradouro',
  numero: 'Número',
  bairro: 'Bairro',
  cidade: 'Cidade',
  estado: 'UF',
  consent: 'Autorização LGPD',
};

const FIELD_ORDER = ['nome', 'email', 'cpf', 'cep', 'shipping', 'rua', 'numero', 'bairro', 'cidade', 'estado', 'consent'];

const CEP_NOT_FOUND = 'CEP não encontrado. Verifique os 8 dígitos e tente novamente.';
const SHIPPING_FAIL = 'Não foi possível calcular o frete para este CEP. Confira o CEP ou tente novamente.';

function validateCheckoutField(name, f, ctx) {
  const v = typeof f[name] === 'string' ? f[name].trim() : f[name];
  switch (name) {
    case 'nome':
      if (!v) return 'Preenchimento obrigatório: informe seu nome completo.';
      if (v.length < 3 || v.split(/\s+/).length < 2) return 'Informe nome e sobrenome.';
      return '';
    case 'email':
      if (!v) return 'Preenchimento obrigatório: informe seu e-mail.';
      if (!EMAIL_RE.test(v)) return 'E-mail inválido. Ex.: seuemail@exemplo.com';
      return '';
    case 'cpf':
      if (!v) return 'Preenchimento obrigatório: informe seu CPF.';
      if (!isValidCPF(f.cpf)) return 'CPF inválido. Confira os 11 dígitos.';
      return '';
    case 'cep':
      if (onlyDigits(f.cep).length !== 8) return 'Preenchimento obrigatório: informe o CEP com 8 dígitos.';
      if (ctx.cepValid !== true) return CEP_NOT_FOUND;
      return '';
    case 'shipping':
      return ctx.selectedShip ? '' : 'Calcule e selecione uma opção de frete pelo CEP.';
    case 'rua':
      return v ? '' : 'Preenchimento obrigatório: informe a rua ou logradouro.';
    case 'numero':
      return v ? '' : 'Preenchimento obrigatório: informe o número (ou S/N).';
    case 'bairro':
      return v ? '' : 'Preenchimento obrigatório: informe o bairro.';
    case 'cidade':
      return v ? '' : 'Preenchimento obrigatório: informe a cidade.';
    case 'estado':
      return /^[A-Z]{2}$/.test(String(v || '').toUpperCase()) ? '' : 'Informe a UF (2 letras).';
    case 'consent':
      return f.consent ? '' : 'Marque a autorização de privacidade (LGPD) para continuar.';
    default:
      return '';
  }
}

function CheckoutLabel({ children, required = true }) {
  return (
    <span className="block text-xs font-semibold text-stone-700 mb-1">
      {children} {required && <span className="text-red-600">*</span>}
    </span>
  );
}

function CheckoutFieldError({ message }) {
  if (!message) return null;
  return (
    <p className="mt-1 flex items-start gap-1 text-xs text-red-600" role="alert">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

const EMPTY_CHECKOUT = {
  nome: '',
  email: '',
  cpf: '',
  cep: '',
  rua: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  estado: '',
  paymentMethod: 'pix',
  consent: false,
};

function CheckoutView() {
  const { cart, slug, reload, items, settings, showcase } = useShowcase();
  const [f, setF] = useState(EMPTY_CHECKOUT);
  const [errors, setErrors] = useState({});
  const [cepValid, setCepValid] = useState(null); // null | true | false
  const [cepLoading, setCepLoading] = useState(false);
  const [shippingOpts, setShippingOpts] = useState([]);
  const [selectedShip, setSelectedShip] = useState(null);
  const [shippingState, setShippingState] = useState('idle'); // idle | loading | error | ready
  const [shippingError, setShippingError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [warn, setWarn] = useState('');
  const [summaryError, setSummaryError] = useState('');
  const [done, setDone] = useState(null);

  const lastCepRef = useRef('');
  const lookupSeqRef = useRef(0);
  const cardFormRef = useRef(null);
  const submittingRef = useRef(false);

  const cartLinesKey = useMemo(
    () => cart.lines.map((l) => `${l.variant_id}:${l.quantity}`).sort().join('|'),
    [cart.lines],
  );
  const prevCartKeyRef = useRef(cartLinesKey);
  useEffect(() => {
    if (prevCartKeyRef.current !== cartLinesKey) {
      prevCartKeyRef.current = cartLinesKey;
      setShippingOpts([]);
      setSelectedShip(null);
      setShippingState('idle');
      setShippingError('');
      lastCepRef.current = '';
    }
  }, [cartLinesKey]);

  const setField = (name, value) => {
    setF((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => (prev[name] ? { ...prev, [name]: '' } : prev));
    if (summaryError) setSummaryError('');
  };

  const validateOne = (name, override) => {
    const form = override ? { ...f, ...override } : f;
    const msg = validateCheckoutField(name, form, { cepValid, selectedShip });
    setErrors((prev) => ({ ...prev, [name]: msg }));
    return msg;
  };

  const resetShipping = () => {
    setShippingOpts([]);
    setSelectedShip(null);
    setShippingState('idle');
    setShippingError('');
  };

  const calculateShipping = useCallback(
    async (cleanCep, city, uf, seq) => {
      setShippingState('loading');
      setShippingError('');
      try {
        const res = await apiServerClient.fetch('/drop/shipping/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            toCep: cleanCep,
            cidade: city,
            estado: uf,
            items: cart.lines.map((l) => ({ id: l.product_id, quantity: l.quantity })),
          }),
        });
        const data = await readJson(res);
        if (seq !== lookupSeqRef.current) return;
        if (!res.ok) throw new Error('shipping_failed');

        const opts = (Array.isArray(data?.options) ? data.options : [])
          .filter(Boolean)
          .map((o) => ({
            id: String(o.id),
            label: `${o.company || ''} ${o.name || 'Envio'}`.trim(),
            days: o.delivery_time || '',
            cents: o.isFree ? 0 : Math.round(Number(o.price || 0) * 100),
            isFree: Boolean(o.isFree),
            isLocalPickup: Boolean(o.isLocalPickup || o.id === 'retirada_local'),
            pickupInfo: o.pickup_info || null,
            shipping_token: o.shipping_token || '',
          }))
          .sort((a, b) => a.cents - b.cents);

        if (opts.length === 0) throw new Error('no_options');

        setShippingOpts(opts);
        setSelectedShip(opts[0]);
        setShippingState('ready');
        setErrors((prev) => ({ ...prev, shipping: '' }));
      } catch {
        if (seq !== lookupSeqRef.current) return;
        setShippingOpts([]);
        setSelectedShip(null);
        setShippingState('error');
        setShippingError(SHIPPING_FAIL);
      }
    },
    [cart.lines],
  );

  const lookupCep = useCallback(
    async (rawCep, force = false) => {
      const cleanCep = onlyDigits(rawCep);
      if (cleanCep.length !== 8) {
        setCepValid(false);
        setErrors((prev) => ({ ...prev, cep: 'Preenchimento obrigatório: informe o CEP com 8 dígitos.' }));
        return;
      }
      if (!force && lastCepRef.current === cleanCep) return;

      lastCepRef.current = cleanCep;
      const seq = ++lookupSeqRef.current;
      setCepLoading(true);
      resetShipping();

      try {
        const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
        const data = await res.json().catch(() => null);
        if (seq !== lookupSeqRef.current) return;

        if (!res.ok || !data || data.erro) {
          setCepValid(false);
          setErrors((prev) => ({ ...prev, cep: CEP_NOT_FOUND }));
          return;
        }

        const city = data.localidade || '';
        const uf = data.uf || '';
        setCepValid(true);
        setF((prev) => ({
          ...prev,
          rua: data.logradouro || '',
          bairro: data.bairro || '',
          cidade: city,
          estado: uf,
        }));
        setErrors((prev) => ({
          ...prev,
          cep: '',
          ...(data.logradouro ? { rua: '' } : {}),
          ...(data.bairro ? { bairro: '' } : {}),
          ...(city ? { cidade: '' } : {}),
          ...(uf ? { estado: '' } : {}),
        }));

        await calculateShipping(cleanCep, city, uf, seq);
      } catch {
        if (seq !== lookupSeqRef.current) return;
        setCepValid(false);
        setErrors((prev) => ({ ...prev, cep: CEP_NOT_FOUND }));
      } finally {
        if (seq === lookupSeqRef.current) setCepLoading(false);
      }
    },
    [calculateShipping],
  );

  const onCepChange = (e) => {
    const masked = maskCEP(e.target.value);
    const digits = onlyDigits(masked);
    setF((prev) => ({ ...prev, cep: masked }));
    setErrors((prev) => ({ ...prev, cep: '' }));
    if (summaryError) setSummaryError('');

    if (digits !== lastCepRef.current) {
      lookupSeqRef.current += 1;
      setCepValid(null);
      setCepLoading(false);
      resetShipping();
      if (digits.length < 8) lastCepRef.current = '';
    }
    if (digits.length === 8) lookupCep(digits);
  };

  if (done) {
    return <DropOrderConfirmation data={done} slug={slug} settings={settings} />;
  }

  if (cart.lines.length === 0) {
    return <Notice><Link className="underline" to={`/v/${slug}`}>Sua sacola está vazia. Ver produtos</Link></Notice>;
  }

  const shippingCents = selectedShip ? selectedShip.cents : 0;
  const totalCents = cart.subtotal + cart.mimoPriceCents + shippingCents;
  const cepDigits = onlyDigits(f.cep);

  const scrollToField = (name) => {
    const el = document.querySelector(`[data-field="${name}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const focusable = el.matches('input,select,textarea,button') ? el : el.querySelector('input,select,textarea,button');
    if (focusable) setTimeout(() => focusable.focus({ preventScroll: true }), 300);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy || submittingRef.current) return;
    setError('');
    setWarn('');

    const found = {};
    FIELD_ORDER.forEach((name) => {
      const msg = validateCheckoutField(name, f, { cepValid, selectedShip });
      if (msg) found[name] = msg;
    });
    const missingKeys = FIELD_ORDER.filter((k) => found[k]);
    if (missingKeys.length > 0) {
      setErrors(found);
      setSummaryError(`Falta preencher ou corrigir: ${missingKeys.map((k) => FIELD_LABELS[k]).join(', ')}.`);
      scrollToField(missingKeys[0]);
      return;
    }
    setSummaryError('');

    submittingRef.current = true;
    setBusy(true);
    try {
      let cardData;
      if (f.paymentMethod === 'card') {
        if (!cardFormRef.current) {
          throw new Error('Preencha os dados do cartão de crédito antes de finalizar.');
        }
        const tokenRes = await cardFormRef.current.createToken();
        if (!tokenRes || tokenRes.error || !tokenRes.token) {
          throw new Error(tokenRes?.error || 'Verifique os dados do cartão de crédito e tente novamente.');
        }
        cardData = tokenRes;
      }

      const res = await apiServerClient.fetch('/drop/checkout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.lines.map((l) => ({ variant_id: l.variant_id, quantity: l.quantity, price_token: l.price_token })),
          customer: { nome: f.nome.trim(), email: f.email.trim(), cpf: onlyDigits(f.cpf) },
          address: {
            endereco: [`${f.rua.trim()}, ${f.numero.trim()}`, f.complemento.trim(), f.bairro.trim()]
              .filter(Boolean)
              .join(' - '),
            cidade: f.cidade.trim(),
            estado: f.estado.trim().toUpperCase(),
            cep: cepDigits,
          },
          shippingCents,
          shippingToken: selectedShip?.shipping_token || undefined,
          paymentMethod: f.paymentMethod,
          consentAccepted: true,
          mimoChoice: cart.mimoChoice,
          ...(cardData ? { cardData } : {}),
        }),
      });
      const data = await readJson(res);
      if (res.status === 409) {
        const fresh = await reload();
        cart.refreshPrices(fresh);
        setWarn('O preço ou estoque de um item foi atualizado. Revise os valores da sacola e confirme novamente.');
        return;
      }
      if (!res.ok) throw new Error(data?.message || data?.error || `Erro ${res.status}`);
      const payStatus = String(data?.payment?.status || '').toLowerCase();
      if (['rejected', 'cancelled', 'error'].includes(payStatus)) {
        setError(data?.payment?.human_message || 'Pagamento recusado. Revise os dados do cartão ou tente pagar via PIX.');
        return;
      }
      try {
        const safeOrder = data?.order
          ? { ...data.order, cliente_cpf: undefined }
          : data?.order;
        sessionStorage.setItem(
          `drop_last_order_${showcase?.id || slug}`,
          JSON.stringify({ ts: Date.now(), data: { ...data, order: safeOrder } }),
        );
      } catch {
        /* storage opcional */
      }
      cart.clear();
      setDone(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message || 'Não foi possível concluir o pedido. Tente novamente.');
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  const inputCls = (name) =>
    `w-full rounded-lg border px-3 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 transition ${
      errors[name]
        ? 'border-red-500 bg-red-50/40 focus:ring-red-200'
        : 'border-stone-300 bg-white focus:ring-[color:var(--drop-primary)]'
    }`;

  return (
    <div>
      <Link to={`/v/${slug}/sacola`} className="inline-flex items-center gap-1.5 text-sm text-stone-600 hover:text-stone-900 mb-5">
        <ArrowLeft size={16} /> Voltar à sacola
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-6">
        <h1 className="text-2xl font-semibold text-stone-900">Finalizar compra</h1>
        <p className="text-xs text-stone-500">Campos marcados com <span className="text-red-600 font-semibold">*</span> são obrigatórios</p>
      </div>

      <form onSubmit={submit} noValidate className="grid lg:grid-cols-3 gap-8 items-start">
        <div
          className="lg:col-span-2 border border-white/75 bg-white/55 shadow-sm p-3 sm:p-5"
          style={{ borderRadius: 'var(--drop-radius)' }}
        >
          <div className="bg-white border border-stone-200/90 p-4 sm:p-6 shadow-xs space-y-5" style={{ borderRadius: 'var(--drop-radius)' }}>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-700">Dados pessoais</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2" data-field="nome">
              <CheckoutLabel>Nome completo</CheckoutLabel>
              <input
                type="text"
                autoComplete="name"
                className={inputCls('nome')}
                placeholder="Seu nome completo"
                value={f.nome}
                onChange={(e) => setField('nome', e.target.value)}
                onBlur={() => validateOne('nome')}
              />
              <CheckoutFieldError message={errors.nome} />
            </div>

            <div data-field="email">
              <CheckoutLabel>E-mail</CheckoutLabel>
              <input
                type="email"
                autoComplete="email"
                className={inputCls('email')}
                placeholder="seuemail@exemplo.com"
                value={f.email}
                onChange={(e) => setField('email', e.target.value)}
                onBlur={() => validateOne('email')}
              />
              <CheckoutFieldError message={errors.email} />
            </div>

            <div data-field="cpf">
              <CheckoutLabel>CPF</CheckoutLabel>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                className={inputCls('cpf')}
                placeholder="000.000.000-00"
                value={f.cpf}
                onChange={(e) => setField('cpf', maskCPF(e.target.value))}
                onBlur={() => validateOne('cpf')}
              />
              <CheckoutFieldError message={errors.cpf} />
            </div>
          </div>

          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-700 pt-3 border-t border-stone-200">Entrega e frete</h2>
          <div data-field="cep">
            <CheckoutLabel>CEP</CheckoutLabel>
            <div className="grid sm:grid-cols-3 gap-3 items-start">
              <div className="sm:col-span-2 relative">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  className={inputCls('cep')}
                  placeholder="00000-000"
                  value={f.cep}
                  onChange={onCepChange}
                  onBlur={() => {
                    if (cepDigits.length === 8) lookupCep(cepDigits);
                    else if (cepDigits.length > 0) validateOne('cep');
                  }}
                />
                {cepLoading && <Loader2 size={16} className="absolute right-3 top-3 animate-spin text-stone-500" />}
              </div>
              <button
                type="button"
                disabled={cepLoading || shippingState === 'loading'}
                onClick={() => lookupCep(cepDigits, true)}
                className="h-[42px] px-4 rounded-lg border border-stone-400 bg-stone-50 text-xs font-semibold text-stone-800 hover:bg-stone-100 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {cepLoading || shippingState === 'loading' ? <Loader2 size={14} className="animate-spin" /> : <Truck size={14} />}
                Calcular frete
              </button>
            </div>
            <CheckoutFieldError message={errors.cep} />
          </div>

          <div data-field="shipping">
            {shippingState === 'loading' && (
              <p className="text-xs text-stone-600 flex items-center gap-2 py-2">
                <Loader2 size={14} className="animate-spin" /> Calculando opções de entrega via Melhor Envio…
              </p>
            )}

            {shippingState === 'error' && shippingError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5 flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{shippingError}</span>
              </p>
            )}

            {shippingOpts.length > 0 && (
              <div className="space-y-2">
                <CheckoutLabel>Escolha o frete</CheckoutLabel>
                {shippingOpts.map((opt) => (
                  <label
                    key={opt.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-sm cursor-pointer transition ${
                      selectedShip?.id === opt.id ? 'border-[color:var(--drop-primary)] bg-stone-50 ring-1 ring-[color:var(--drop-primary)]' : 'border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="shipping_opt"
                        checked={selectedShip?.id === opt.id}
                        onChange={() => {
                          setSelectedShip(opt);
                          setErrors((prev) => ({ ...prev, shipping: '' }));
                          if (summaryError) setSummaryError('');
                        }}
                      />
                      <span>
                        <strong className="text-stone-900">{opt.label}</strong>
                        {opt.days && (
                          <span className="ml-1.5 text-xs text-stone-500">
                            ({typeof opt.days === 'number' || /^\d+$/.test(String(opt.days)) ? `${opt.days} dias úteis` : opt.days})
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="font-semibold text-stone-900">
                      {opt.isFree || opt.cents === 0 ? <span className="text-emerald-700">Grátis</span> : fmtBRL(opt.cents)}
                    </span>
                  </label>
                ))}
                {selectedShip?.isLocalPickup && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/75 p-3.5 text-xs text-stone-700 space-y-1.5">
                    <p className="font-semibold text-emerald-900">Informações para Retirada no Local</p>
                    <p>
                      <strong>Horário de atendimento:</strong>{' '}
                      {selectedShip.pickupInfo?.horario || 'Segunda a quinta das 8h até as 17h e sexta das 8h até as 13h.'}
                    </p>
                    <p className="text-stone-800">
                      <strong>Importante:</strong>{' '}
                      {selectedShip.pickupInfo?.requisito ||
                        'É imprescindível apresentar o número do pedido acompanhado por um documento com foto.'}
                    </p>
                  </div>
                )}
              </div>
            )}
            <CheckoutFieldError message={errors.shipping} />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2" data-field="rua">
              <CheckoutLabel>Rua / Logradouro</CheckoutLabel>
              <input
                type="text"
                autoComplete="address-line1"
                className={inputCls('rua')}
                placeholder="Rua, avenida, travessa..."
                value={f.rua}
                onChange={(e) => setField('rua', e.target.value)}
                onBlur={() => validateOne('rua')}
              />
              <CheckoutFieldError message={errors.rua} />
            </div>

            <div data-field="numero">
              <CheckoutLabel>Número</CheckoutLabel>
              <input
                type="text"
                className={inputCls('numero')}
                placeholder="Nº"
                value={f.numero}
                onChange={(e) => setField('numero', e.target.value)}
                onBlur={() => validateOne('numero')}
              />
              <CheckoutFieldError message={errors.numero} />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <CheckoutLabel required={false}>Complemento</CheckoutLabel>
              <input
                type="text"
                autoComplete="address-line2"
                className={inputCls('complemento')}
                placeholder="Apto, bloco, ref. (opcional)"
                value={f.complemento}
                onChange={(e) => setField('complemento', e.target.value)}
              />
            </div>

            <div data-field="bairro">
              <CheckoutLabel>Bairro</CheckoutLabel>
              <input
                type="text"
                className={inputCls('bairro')}
                placeholder="Seu bairro"
                value={f.bairro}
                onChange={(e) => setField('bairro', e.target.value)}
                onBlur={() => validateOne('bairro')}
              />
              <CheckoutFieldError message={errors.bairro} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="col-span-2" data-field="cidade">
              <CheckoutLabel>Cidade</CheckoutLabel>
              <input
                type="text"
                autoComplete="address-level2"
                className={inputCls('cidade')}
                placeholder="Sua cidade"
                value={f.cidade}
                onChange={(e) => setField('cidade', e.target.value)}
                onBlur={() => validateOne('cidade')}
              />
              <CheckoutFieldError message={errors.cidade} />
            </div>

            <div data-field="estado">
              <CheckoutLabel>UF</CheckoutLabel>
              <input
                type="text"
                maxLength={2}
                autoComplete="address-level1"
                className={inputCls('estado')}
                placeholder="UF"
                value={f.estado}
                onChange={(e) => setField('estado', maskUF(e.target.value))}
                onBlur={() => validateOne('estado')}
              />
              <CheckoutFieldError message={errors.estado} />
            </div>
          </div>

          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-700 pt-3 border-t border-stone-200">Forma de pagamento</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {[
              { id: 'pix', label: 'PIX à vista', hint: 'Aprovação imediata', icon: QrCode },
              { id: 'card', label: 'Cartão de Crédito', hint: 'Em até 6x', icon: CreditCard },
            ].map(({ id, label, hint, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setField('paymentMethod', id)}
                className={`flex items-center gap-3 rounded-lg border p-3.5 text-left transition ${
                  f.paymentMethod === id
                    ? 'border-[color:var(--drop-primary)] bg-stone-50 ring-1 ring-[color:var(--drop-primary)]'
                    : 'border-stone-200 hover:border-stone-400'
                }`}
              >
                <Icon size={20} style={{ color: 'var(--drop-primary)' }} />
                <div>
                  <p className="text-sm font-semibold text-stone-900">{label}</p>
                  <p className="text-xs text-stone-500">{hint}</p>
                </div>
              </button>
            ))}
          </div>

          {f.paymentMethod === 'card' && (
            <DropCreditCardForm
              ref={cardFormRef}
              totalCents={totalCents}
              defaultCpf={f.cpf}
              defaultName={f.nome}
            />
          )}

          <div data-field="consent" className="pt-2">
            <label className={`flex gap-2.5 text-xs rounded-lg p-2.5 border transition cursor-pointer ${errors.consent ? 'border-red-400 bg-red-50/40 text-red-900' : 'border-transparent text-stone-600'}`}>
              <input
                type="checkbox"
                className="mt-0.5"
                checked={f.consent}
                onChange={(e) => setField('consent', e.target.checked)}
              />
              <span>
                Autorizo o tratamento dos meus dados para processar, pagar e enviar este pedido conforme a LGPD, e li as
                condições de troca e devolução. <span className="text-red-600 font-semibold">*</span>
              </span>
            </label>
            <CheckoutFieldError message={errors.consent} />
          </div>

          {warn && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 p-3 rounded-lg">{warn}</p>}
          {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 p-3 rounded-lg font-medium">{error}</p>}
          </div>
        </div>

        {/* Resumo lateral */}
        <div className="bg-white border border-stone-200 p-5 shadow-sm space-y-4 lg:sticky lg:top-20" style={{ borderRadius: 'var(--drop-radius)' }}>
          <h2 className="text-base font-semibold text-stone-900">Resumo do pedido</h2>
          <ul className="divide-y divide-stone-100">
            {cart.lines.map((l) => {
              const { src, fallback } = resolveBagLineImage(l, items);
              return (
                <li key={l.variant_id} className="py-2.5 flex gap-3 items-center">
                  {src ? (
                    <img
                      src={src}
                      alt={l.name}
                      className="w-12 h-14 object-cover rounded border border-stone-200 shrink-0"
                      onError={(e) => {
                        const el = e.currentTarget;
                        if (el.dataset.fb === '1') return;
                        el.dataset.fb = '1';
                        if (fallback && el.src !== fallback) el.src = fallback;
                      }}
                    />
                  ) : (
                    <div className="w-12 h-14 rounded bg-stone-100 shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-stone-900 line-clamp-1">{l.name}</p>
                    <p className="text-[11px] text-stone-500">{l.variant_label} · Qtd {l.quantity}</p>
                  </div>
                  <span className="text-xs font-semibold text-stone-900 whitespace-nowrap">{fmtBRL(l.sale_price * l.quantity)}</span>
                </li>
              );
            })}
          </ul>

          <div className="border-t border-stone-200 pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-stone-600">
              <span>Produtos</span>
              <span>{fmtBRL(cart.subtotal)}</span>
            </div>
            {cart.selectedMimoApps.length > 0 && (
              <div className="flex items-center justify-between gap-2 text-stone-600">
                <span className="flex items-center gap-1.5 min-w-0">
                  <img
                    src={
                      cart.mimoChoice?.type === 'combo'
                        ? '/assets/mimos/caixa-presente-ganhouu.png'
                        : cart.selectedMimoApps[0].coverImage
                    }
                    alt=""
                    className="w-11 h-11 object-contain shrink-0 drop-shadow-xs"
                  />
                  <span className="truncate text-xs">
                    {cart.mimoChoice?.type === 'combo'
                      ? 'Combo 3 Apps VIP'
                      : `App VIP: ${cart.selectedMimoApps[0].name}`}
                  </span>
                </span>
                <span className={`font-medium whitespace-nowrap ${cart.mimoPriceCents > 0 ? 'text-stone-900' : 'text-emerald-700'}`}>
                  {cart.mimoPriceCents > 0 ? `+${fmtBRL(cart.mimoPriceCents)}` : 'Grátis'}
                </span>
              </div>
            )}
            <div className="flex justify-between text-stone-600">
              <span>Frete</span>
              <span>
                {selectedShip
                  ? selectedShip.isFree || shippingCents === 0
                    ? <span className="text-emerald-700 font-medium">Grátis</span>
                    : fmtBRL(shippingCents)
                  : 'Calcule pelo CEP'}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-stone-900 pt-2 border-t border-stone-200">
              <span>Total</span>
              <span style={{ color: 'var(--drop-primary)' }}>{fmtBRL(totalCents)}</span>
            </div>
          </div>

          {summaryError && (
            <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-700 flex items-start gap-2" role="alert">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{summaryError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3.5 font-semibold text-white disabled:opacity-60 hover:opacity-95 transition"
            style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
          >
            {busy ? 'Processando…' : 'Confirmar pedido'}
          </button>
          <p className="text-[11px] text-center text-stone-500">Pagamento processado com segurança via Mercado Pago.</p>
        </div>
      </form>
    </div>
  );
}

function OrderConfirmedRoute() {
  const { slug, settings, showcase } = useShowcase();
  const loc = useLocation();
  const params = new URLSearchParams(loc.search);
  const isDev = Boolean(import.meta.env.DEV);
  const isPreview = isDev && params.get('preview') === '1';
  const forceApproved = isPreview;

  const saved = useMemo(() => {
    try {
      const storageKey = `drop_last_order_${showcase?.id || slug}`;
      const raw = sessionStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && 'ts' in parsed && 'data' in parsed) {
        if (Date.now() - Number(parsed.ts) > 30 * 60 * 1000) {
          sessionStorage.removeItem(storageKey);
          return null;
        }
        return parsed.data;
      }
      return parsed;
    } catch {
      /* ignore */
    }
    return null;
  }, [showcase?.id, slug]);

  if (saved) {
    return <DropOrderConfirmation data={saved} slug={slug} settings={settings} forceApproved={forceApproved} />;
  }

  if (isPreview) {
    const demoData = {
      order: {
        numero_pedido: 'DRP-EXEMPLO-VIP',
        cliente_nome: 'Cliente Demonstração',
        cliente_email: 'cliente@exemplo.com',
        endereco_entrega: 'Av. Central, 120 - Centro',
        cidade: 'Nova Friburgo',
        estado: 'RJ',
        cep: '28610000',
        drop_payment_status: 'approved',
        valor_total: 127.6,
        valor_frete: 0,
        drop_mimo_cents: 990,
        itens: [
          { variacao_id: 'demo-1', nome: 'Pijama Feminino Longo Suede Light · Preto / M', quantidade: 1, preco: 74.25 },
          { variacao_id: 'demo-2', nome: 'Cropped Regata Canelada Gola Alta · Vinho / G', quantidade: 1, preco: 43.45 },
        ],
      },
      totals: { subtotal_cents: 11770, shipping_cents: 0, mimo_cents: 990, total_cents: 12760 },
      mimo_apps: DROP_MIMO_APPS,
      payment: { status: 'approved' },
    };
    return <DropOrderConfirmation data={demoData} slug={slug} settings={settings} forceApproved />;
  }

  return (
    <Notice>
      <p className="mb-4 text-stone-600">Nenhum pedido recente encontrado nesta sessão.</p>
      <Link
        className="inline-block px-5 py-2.5 text-sm font-semibold text-white"
        style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
        to={`/v/${slug}`}
      >
        Voltar para a vitrine
      </Link>
    </Notice>
  );
}

export default function ShowcaseApp({ customHost = '' } = {}) {
  const { slug: paramSlug } = useParams();
  const [state, setState] = useState({ status: 'loading', showcase: null, settings: null, items: [], slug: paramSlug || '' });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const activeSlug = state.slug || paramSlug || '';
  const cart = useDropCart(state.showcase?.id);

  const loadCatalog = useCallback(async () => {
    if (!activeSlug) return [];
    const res = await apiServerClient.fetch(`/drop/catalog?slug=${encodeURIComponent(activeSlug)}`, {
      credentials: 'include',
    });
    const data = await readJson(res);
    const items = data?.items || [];
    setState((s) => ({ ...s, items }));
    return items;
  }, [activeSlug]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const resolveUrl = paramSlug
          ? `/drop/showcases/resolve?slug=${encodeURIComponent(paramSlug)}`
          : `/drop/showcases/resolve?host=${encodeURIComponent(customHost)}`;
        const res = await apiServerClient.fetch(resolveUrl, {
          credentials: 'include',
        });
        if (!res.ok) {
          if (alive) setState({ status: 'not_found', showcase: null, settings: null, items: [], slug: '' });
          return;
        }
        const resolved = await readJson(res);
        const resolvedSlug = resolved?.showcase?.slug || paramSlug || '';
        apiServerClient.fetch('/drop/attribution', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: resolvedSlug, utm: utmFromUrl() }),
        }).catch(() => {});

        const catRes = await apiServerClient.fetch(`/drop/catalog?slug=${encodeURIComponent(resolvedSlug)}`, {
          credentials: 'include',
        });
        const catData = await readJson(catRes);
        if (alive) {
          setState({
            status: 'ready',
            showcase: resolved.showcase,
            settings: resolved.settings,
            items: catData?.items || [],
            slug: resolvedSlug,
          });
        }
      } catch {
        if (alive) setState({ status: 'error', showcase: null, settings: null, items: [], slug: '' });
      }
    })();
    return () => { alive = false; };
  }, [paramSlug, customHost]);

  if (state.status === 'loading') return <Notice>Carregando vitrine…</Notice>;
  if (state.status === 'not_found') return <Notice>Vitrine não encontrada ou indisponível.</Notice>;
  if (state.status === 'error') return <Notice>Não foi possível carregar esta vitrine. Tente novamente.</Notice>;

  return (
    <Ctx.Provider value={{ ...state, slug: activeSlug, cart, reload: loadCatalog, searchQuery, setSearchQuery, selectedSize, setSelectedSize }}>
      <ShowcaseLayout>
        <Routes>
          <Route index element={<Home />} />
          <Route path="p/:productId" element={<ProductRoute />} />
          <Route path="sacola" element={<Bag />} />
          <Route path="checkout" element={<CheckoutView />} />
          <Route path="pedido-confirmado" element={<OrderConfirmedRoute />} />
          <Route path="v/:slug" element={<Home />} />
          <Route path="v/:slug/p/:productId" element={<ProductRoute />} />
          <Route path="v/:slug/sacola" element={<Bag />} />
          <Route path="v/:slug/checkout" element={<CheckoutView />} />
          <Route path="v/:slug/pedido-confirmado" element={<OrderConfirmedRoute />} />
        </Routes>
      </ShowcaseLayout>
    </Ctx.Provider>
  );
}
