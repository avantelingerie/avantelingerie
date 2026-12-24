import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Feather,
  Heart,
  RefreshCw,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { fmtBRL } from '@/lib/dropApi.js';
import { getCompareAtPriceCents, getInstallmentLabel, sizeRank, swatchFor } from './showcaseUtils.js';
import ShowcaseProductCard from './ShowcaseProductCard.jsx';
import ShowcaseSizeGuideModal from './ShowcaseSizeGuideModal.jsx';

const DESCRIPTION_SECTIONS = [
  { key: 'desc_geral', label: 'Sobre a Peça', Icon: Sparkles },
  { key: 'desc_tecido', label: 'Tecido & Conforto', Icon: Feather },
  { key: 'desc_modelagem', label: 'Modelagem & Caimento', Icon: Ruler },
  { key: 'desc_diferenciais', label: 'Diferenciais', Icon: Award },
  { key: 'desc_cuidados', label: 'Cuidados com a Peça', Icon: Heart },
  { key: 'desc_compra_segura', label: 'Compra Segura', Icon: ShieldCheck },
];

export default function ShowcaseProductView({ product, allItems = [], slug = '', cart, onBack }) {
  const variants = useMemo(() => product?.variants || [], [product]);

  const colors = useMemo(() => {
    const map = new Map();
    for (const v of variants) {
      const key = v.cor || 'Padrão';
      if (!map.has(key)) map.set(key, { cor: key, image: '', inStock: false, items: [] });
      const c = map.get(key);
      c.items.push(v);
      if (!c.image && v.imagem_url) c.image = v.imagem_url;
      if (Number(v.estoque) > 0) c.inStock = true;
    }
    return [...map.values()];
  }, [variants]);

  const [color, setColor] = useState(() => (colors.find((c) => c.inStock) || colors[0])?.cor || '');
  const [variantId, setVariantId] = useState('');
  const [activeImg, setActiveImg] = useState('');
  const [msg, setMsg] = useState('');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  const descriptionTabs = useMemo(() => {
    const tabs = [];
    for (const sec of DESCRIPTION_SECTIONS) {
      const content =
        sec.key === 'desc_geral'
          ? String(product?.desc_geral || product?.description || '').trim()
          : String(product?.[sec.key] || '').trim();
      if (content) tabs.push({ ...sec, content });
    }
    return tabs;
  }, [product]);

  const [activeDescKey, setActiveDescKey] = useState(() => descriptionTabs[0]?.key || 'desc_geral');
  const activeTab = descriptionTabs.find((t) => t.key === activeDescKey) || descriptionTabs[0] || null;

  const relatedProducts = useMemo(() => {
    if (!product?.categoria_id && !product?.categoria_nome) return [];
    const curCatName = String(product.categoria_nome || '').trim().toLowerCase();
    return (allItems || [])
      .filter((item) => {
        if (!item || item.product_id === product.product_id) return false;
        if (product.categoria_id && item.categoria_id) {
          return item.categoria_id === product.categoria_id;
        }
        if (curCatName && item.categoria_nome) {
          return String(item.categoria_nome).trim().toLowerCase() === curCatName;
        }
        return false;
      })
      .slice(0, 4);
  }, [allItems, product]);

  const gallery = useMemo(() => {
    const seen = new Set();
    const out = [];
    [...(product.imagens || []), product.imagem_principal, ...colors.map((c) => c.image)].forEach((u) => {
      if (u && !seen.has(u)) {
        seen.add(u);
        out.push(u);
      }
    });
    return out;
  }, [product, colors]);

  const currentColor = colors.find((c) => c.cor === color);
  const sizes = useMemo(
    () => [...(currentColor?.items || [])].sort((a, b) => sizeRank(a.tamanho) - sizeRank(b.tamanho)),
    [currentColor],
  );
  const variant = variants.find((v) => v.id === variantId);

  const prices = variants.map((v) => Number(v.sale_price) || 0).filter((p) => p > 0);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const fallbackImage = product.imagem_principal || gallery[0] || '';
  const mainImage = activeImg || currentColor?.image || fallbackImage;

  const pickColor = (c) => {
    setColor(c.cor);
    setVariantId('');
    setMsg('');
    setActiveImg(c.image || '');
  };

  const add = () => {
    if (!variant) return setMsg('Escolha a cor e o tamanho antes de adicionar à sacola.');
    if (Number(variant.estoque) <= 0) return setMsg('Variação sem estoque no momento.');
    cart.add({
      variant_id: variant.id,
      product_id: product.product_id,
      name: product.name,
      variant_label: [variant.cor, variant.tamanho].filter(Boolean).join(' / '),
      image: variant.imagem_url || mainImage,
      sale_price: variant.sale_price,
      price_token: variant.price_token,
    });
    onBack?.('bag');
  };

  const scrollToDescription = () => {
    const el = document.getElementById('drop-product-description');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const displayPrice = variant ? variant.sale_price : minPrice;
  const compareAtPrice = getCompareAtPriceCents(product, displayPrice);

  return (
    <div className="min-w-0 overflow-x-hidden">
      <button
        type="button"
        onClick={() => onBack?.('home')}
        className="inline-flex items-center gap-1.5 text-sm text-stone-600 hover:text-stone-900 mb-5 transition-colors"
      >
        <ArrowLeft size={16} /> Voltar à vitrine
      </button>

      {/* Bloco único branco transparente englobando galeria, compra, descrição e relacionados */}
      <div
        className="w-full border border-white/75 bg-white/55 shadow-sm p-3 sm:p-6 md:p-7"
        style={{ borderRadius: 'var(--drop-radius)' }}
      >
      <div className="flex flex-col sm:flex-row gap-3 items-start">
        {/* Miniaturas na lateral esquerda (desktop/tablet) e abaixo no mobile */}
        {gallery.length > 1 && (
          <div className="order-2 sm:order-1 flex sm:flex-col gap-2.5 w-full sm:w-[74px] sm:max-h-[580px] overflow-x-auto sm:overflow-y-auto sm:overflow-x-hidden pb-1 sm:pb-0 sm:pr-0.5 shrink-0 [scrollbar-width:thin]">
            {gallery.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setActiveImg(u)}
                className={`shrink-0 w-16 h-20 overflow-hidden bg-white border-2 transition ${
                  u === mainImage ? 'border-[color:var(--drop-primary)] shadow-sm' : 'border-stone-200 opacity-80 hover:opacity-100'
                }`}
                style={{ borderRadius: '8px' }}
              >
                <img src={u} alt="" className="w-full h-full object-contain object-top" />
              </button>
            ))}
          </div>
        )}

        {/* Imagem principal (fundo branco) + divisor gradiente + Informações direto sobre o branco transparente */}
        <div
          className="order-1 sm:order-2 flex-1 min-w-0 w-full grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] md:gap-x-4 items-stretch"
        >
          {/* Imagem principal */}
          <div className="min-w-0 w-full flex items-center justify-center">
            <div
              className="w-full aspect-[3/4] overflow-hidden bg-white border border-stone-200/80 shadow-sm p-2 sm:p-3"
              style={{ borderRadius: 'var(--drop-radius)' }}
            >
              {mainImage ? (
                <img
                  key={mainImage}
                  src={mainImage}
                  alt={product.name}
                  className="w-full h-full object-contain object-top"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fb === '1') return;
                    img.dataset.fb = '1';
                    if (fallbackImage && img.src !== fallbackImage) img.src = fallbackImage;
                  }}
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-stone-100 to-stone-200" />
              )}
            </div>
          </div>

          {/* Linha reta divisória com perda de cor (gradiente) nas pontas */}
          <div
            aria-hidden="true"
            className="my-5 mx-6 h-px bg-gradient-to-r from-transparent via-stone-300 to-transparent md:my-8 md:mx-0 md:h-auto md:w-px md:bg-gradient-to-b"
          />

          {/* Informações & Seletor em 2 passos */}
          <div className="min-w-0 w-full px-1 py-2 sm:px-3 md:px-4 md:py-4 flex flex-col justify-center">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            {product.categoria_nome ? (
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                style={{ color: 'var(--drop-accent)' }}
              >
                {product.categoria_nome}
              </p>
            ) : (
              <span />
            )}
            <div
              className="inline-flex items-center gap-1.5 text-xs"
              aria-label="Avaliação 4,9 de 5 estrelas — Alta aprovação"
            >
              <span className="inline-flex items-center gap-0.5 text-amber-500" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Star key={i} size={13} className="fill-amber-400 text-amber-500" />
                ))}
              </span>
              <span className="font-semibold text-stone-800">4,9</span>
              <span className="text-stone-500">· Alta aprovação</span>
            </div>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 leading-snug">{product.name}</h1>

          <div className="mt-4 pb-4 border-b border-stone-200">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 leading-tight">
              {compareAtPrice > displayPrice && (
                <span className="text-sm sm:text-base text-stone-400 line-through whitespace-nowrap">
                  de {fmtBRL(compareAtPrice)}
                </span>
              )}
              <span className="text-2xl sm:text-3xl whitespace-nowrap" style={{ color: 'var(--drop-primary)' }}>
                <span className="text-sm sm:text-base font-semibold">por </span>
                <strong className="font-black tracking-tight">{fmtBRL(displayPrice)}</strong>
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1.5">
              {getInstallmentLabel(displayPrice)} ou à vista no PIX
            </p>
          </div>

          {descriptionTabs.length > 0 && (
            <div className="mt-4">
              <p className="text-stone-600 text-sm leading-relaxed line-clamp-3 whitespace-pre-line">
                {descriptionTabs[0].content}
              </p>
              <button
                type="button"
                onClick={scrollToDescription}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold hover:underline transition"
                style={{ color: 'var(--drop-primary)' }}
              >
                Ver descrição completa e detalhes da peça ↓
              </button>
            </div>
          )}

          {/* Passo 1: Cor / Estampa */}
          <div className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-700 mb-2.5">
              1. Cor / Estampa: <span className="font-normal normal-case text-stone-600">{color}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {colors.map((c) => {
                const hex = swatchFor(c.cor);
                const active = c.cor === color;
                return (
                  <button
                    key={c.cor}
                    type="button"
                    disabled={!c.inStock}
                    onClick={() => pickColor(c)}
                    className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium border bg-white transition disabled:opacity-40 disabled:line-through ${
                      active
                        ? 'ring-2 ring-[color:var(--drop-primary)] border-transparent text-stone-900 shadow-xs'
                        : 'border-stone-300 text-stone-700 hover:border-stone-500'
                    }`}
                    style={{ borderRadius: '999px' }}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                      style={{
                        background: hex || 'linear-gradient(135deg,#f3d9e3,#d9e3f3,#e3f3d9)',
                      }}
                    />
                    {c.cor}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Passo 2: Tamanho */}
          <div className="mt-5">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-700">2. Tamanho</p>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                style={{ color: 'var(--drop-primary)' }}
              >
                <Ruler size={13} aria-hidden="true" />
                Guia de Medidas
              </button>
            </div>
            <ShowcaseSizeGuideModal open={sizeGuideOpen} onClose={() => setSizeGuideOpen(false)} />
            <div className="flex flex-wrap gap-2">
              {sizes.map((v) => {
                const out = Number(v.estoque) <= 0;
                const active = v.id === variantId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={out}
                    onClick={() => {
                      setVariantId(v.id);
                      setMsg('');
                    }}
                    className={`min-w-[3.25rem] h-11 px-3 text-sm font-semibold border transition disabled:opacity-35 disabled:line-through ${
                      active ? 'text-white border-transparent shadow-sm' : 'bg-white border-stone-300 text-stone-800 hover:border-stone-600'
                    }`}
                    style={{
                      borderRadius: 'var(--drop-radius)',
                      ...(active ? { background: 'var(--drop-primary)' } : {}),
                    }}
                  >
                    {v.tamanho || 'Único'}
                  </button>
                );
              })}
            </div>
          </div>

          {msg && <p className="text-xs font-medium text-red-600 mt-3">{msg}</p>}

          <button
            type="button"
            onClick={add}
            className="mt-6 w-full py-3.5 font-semibold text-white inline-flex items-center justify-center gap-2 shadow-sm hover:opacity-95 transition"
            style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
          >
            <ShoppingBag size={18} /> Adicionar à sacola
          </button>

          <ul className="mt-5 pt-4 border-t border-stone-200 grid sm:grid-cols-3 gap-2 text-xs text-stone-600">
            <li className="flex items-center gap-1.5"><ShieldCheck size={15} className="shrink-0 text-emerald-700" /> Compra segura</li>
            <li className="flex items-center gap-1.5"><RefreshCw size={15} className="shrink-0 text-stone-700" /> Troca 7 dias</li>
            <li className="flex items-center gap-1.5"><Truck size={15} className="shrink-0 text-stone-700" /> Envio com rastreio</li>
          </ul>
          </div>
        </div>
      </div>

      {/* 1. Descrição Editorial Premium do Produto (integrada no mesmo bloco branco transparente) */}
      {descriptionTabs.length > 0 && activeTab && (
        <section
          id="drop-product-description"
          aria-labelledby="drop-product-desc-title"
          className="mt-10 pt-8 border-t border-stone-200/70 w-full scroll-mt-24"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-5 border-b border-stone-200/80">
            <div>
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.2em] mb-1"
                style={{ color: 'var(--drop-accent)' }}
              >
                Detalhes da Peça
              </p>
              <h2
                id="drop-product-desc-title"
                className="font-serif text-2xl font-semibold tracking-tight"
                style={{ color: 'var(--drop-primary)' }}
              >
                Descrição do Produto
              </h2>
            </div>
            {product.categoria_nome && (
              <span className="inline-flex items-center self-start sm:self-auto rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-600">
                Categoria: {product.categoria_nome}
              </span>
            )}
          </div>

          {descriptionTabs.length > 1 && (
            <div
              role="tablist"
              aria-label="Seções da descrição"
              className="mt-5 flex flex-wrap gap-2"
            >
              {descriptionTabs.map(({ key, label, Icon }) => {
                const selected = key === activeTab.key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveDescKey(key)}
                    className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? 'text-white border-transparent shadow-xs'
                        : 'bg-white border-stone-200 text-stone-700 hover:border-stone-400 hover:text-stone-950'
                    }`}
                    style={selected ? { background: 'var(--drop-primary)' } : undefined}
                  >
                    <Icon size={14} strokeWidth={1.8} aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-6 rounded-xl border border-white/80 bg-white/75 p-5 sm:p-6">
            <div className="flex items-center gap-2.5 mb-3">
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--drop-primary) 10%, transparent)',
                  color: 'var(--drop-primary)',
                }}
              >
                <activeTab.Icon size={14} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-stone-900">{activeTab.label}</h3>
            </div>
            <div className="text-sm sm:text-[15px] text-stone-700 leading-relaxed whitespace-pre-line max-w-4xl">
              {activeTab.content}
            </div>
          </div>
        </section>
      )}

      {/* 2. Quem comprou também levou (SOMENTE produtos da mesma categoria) */}
      {relatedProducts.length > 0 && (
        <section aria-labelledby="drop-related-title" className="mt-12 pt-9 border-t border-stone-200/70 w-full">
          <div className="text-center mb-7">
            {product.categoria_nome && (
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.2em] mb-1.5"
                style={{ color: 'var(--drop-accent)' }}
              >
                Mais em {product.categoria_nome}
              </p>
            )}
            <div className="flex items-center justify-center gap-3">
              <span className="hidden sm:block h-px w-10 bg-stone-300/80" aria-hidden="true" />
              <h2
                id="drop-related-title"
                className="font-serif text-2xl sm:text-[26px] font-semibold tracking-tight"
                style={{ color: 'var(--drop-primary)' }}
              >
                Quem comprou também levou
              </h2>
              <span className="hidden sm:block h-px w-10 bg-stone-300/80" aria-hidden="true" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
            {relatedProducts.map((item) => (
              <ShowcaseProductCard key={item.product_id} product={item} slug={slug} />
            ))}
          </div>
        </section>
      )}
      </div>
    </div>
  );
}
