import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fmtBRL } from '@/lib/dropApi.js';
import {
  SWATCH_FALLBACK,
  getCompareAtPriceCents,
  getDiscountPct,
  getInstallmentLabel,
  getMinPriceCents,
  getProductColors,
  getTotalStock,
  swatchFor,
} from './showcaseUtils.js';

const MAX_DOTS = 5;

export default function ShowcaseProductCard({ product, slug }) {
  const colors = useMemo(() => getProductColors(product), [product]);
  const minPrice = useMemo(() => getMinPriceCents(product), [product]);
  const totalStock = useMemo(() => getTotalStock(product), [product]);
  const compareAtPrice = useMemo(() => getCompareAtPriceCents(product, minPrice), [product, minPrice]);
  const discountPct = useMemo(() => getDiscountPct(product, minPrice), [product, minPrice]);

  const [activeColor, setActiveColor] = useState('');

  const baseImage = product.imagem_principal || colors.find((c) => c.image)?.image || '';
  const active = colors.find((c) => c.cor === activeColor);
  const image = active?.image || baseImage;

  const visibleColors = colors.slice(0, MAX_DOTS);
  const extra = colors.length - visibleColors.length;
  const showLowStock = totalStock > 0 && totalStock <= 3;

  const pickColor = (e, cor) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveColor(cor);
  };

  return (
    <Link
      to={`/v/${slug}/p/${product.product_id}`}
      className="group bg-white border border-stone-200/90 overflow-hidden hover:shadow-lg transition flex flex-col"
      style={{ borderRadius: 'var(--drop-radius)' }}
    >
      <div className="relative aspect-[3/4] overflow-hidden bg-white">
        {image ? (
          <img
            key={image}
            src={image}
            alt={product.name}
            loading="lazy"
            className="w-full h-full object-contain object-top transition-transform duration-500 group-hover:scale-[1.03]"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fb === '1') return;
              img.dataset.fb = '1';
              if (baseImage && img.src !== baseImage) img.src = baseImage;
            }}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-stone-100 to-stone-200" />
        )}

        {discountPct > 0 && (
          <span
            className="absolute top-2 left-2 inline-flex items-center gap-1 bg-red-600 pl-2.5 pr-2 py-0.5 text-[9.5px] font-bold leading-tight tracking-wide text-white rounded-r-[4px] drop-shadow-xs"
            style={{ clipPath: 'polygon(7px 0%, 100% 0%, 100% 100%, 7px 100%, 0% 50%)' }}
          >
            <span className="h-1 w-1 shrink-0 rounded-full bg-white/95" aria-hidden="true" />
            <span>{discountPct}% OFF</span>
          </span>
        )}

        {showLowStock && (
          <span className="absolute top-2.5 right-2.5 bg-amber-950/85 text-amber-100 backdrop-blur-sm text-[10px] font-semibold px-2.5 py-1 rounded-full">
            Últimas unidades
          </span>
        )}

        {colors.length > 1 && (
          <div
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 max-w-[calc(100%-1rem)] flex items-center justify-center gap-1.5 rounded-full bg-white/92 px-2.5 py-1 shadow-sm backdrop-blur-sm"
            role="group"
            aria-label="Cores disponíveis"
          >
            {visibleColors.map((c) => {
              const selected = c.cor === (active?.cor || '');
              return (
                <button
                  key={c.cor}
                  type="button"
                  title={c.cor}
                  aria-label={`Ver cor ${c.cor}`}
                  aria-pressed={selected}
                  onClick={(e) => pickColor(e, c.cor)}
                  className={`w-4 h-4 rounded-full border border-black/20 shrink-0 transition ${
                    selected ? 'ring-2 ring-offset-1 ring-[color:var(--drop-primary)]' : 'hover:scale-110'
                  } ${c.inStock ? '' : 'opacity-40'}`}
                  style={{ background: swatchFor(c.cor) || SWATCH_FALLBACK }}
                />
              );
            })}
            {extra > 0 && (
              <span className="text-[10px] font-semibold text-stone-700 pl-0.5">+{extra}</span>
            )}
          </div>
        )}
      </div>

      <div className="p-3.5 flex-1 flex flex-col justify-between">
        <p className="text-sm font-medium text-stone-800 line-clamp-2 leading-snug">{product.name}</p>
        <div className="mt-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 leading-tight">
            {compareAtPrice > minPrice ? (
              <span className="text-[11px] sm:text-xs text-stone-400 line-through whitespace-nowrap">
                de {fmtBRL(compareAtPrice)}
              </span>
            ) : (
              <span />
            )}
            <span className="text-sm sm:text-[15px] whitespace-nowrap" style={{ color: 'var(--drop-primary)' }}>
              <span className="text-[11px] sm:text-xs font-semibold">por </span>
              <strong className="font-black tracking-tight">{fmtBRL(minPrice)}</strong>
            </span>
          </div>
          <p className="text-[11px] text-stone-500 mt-0.5">{getInstallmentLabel(minPrice)}</p>
          <span
            className="mt-2.5 block text-center text-xs font-semibold py-1.5 border border-[color-mix(in_srgb,var(--drop-primary)_52%,white)] bg-[color-mix(in_srgb,var(--drop-primary)_26%,white)] text-[color-mix(in_srgb,var(--drop-primary)_92%,black)] transition-all duration-200 group-hover:bg-[var(--drop-primary)] group-hover:text-white group-hover:border-[var(--drop-primary)] group-hover:shadow-sm group-focus-visible:bg-[var(--drop-primary)] group-focus-visible:text-white"
            style={{ borderRadius: 'var(--drop-radius)' }}
          >
            Ver peça
          </span>
        </div>
      </div>
    </Link>
  );
}
