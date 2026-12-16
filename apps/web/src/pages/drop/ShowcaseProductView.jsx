import React, { useMemo, useState } from 'react';
import { ShoppingBag, ShieldCheck, RefreshCw, Truck, ArrowLeft } from 'lucide-react';
import { fmtBRL } from '@/lib/dropApi.js';

const SWATCHES = [
  ['azul marinho', '#1f2a44'],
  ['marinho', '#1f2a44'],
  ['azul serenity', '#8fb2d9'],
  ['serenity', '#8fb2d9'],
  ['amarelo manteiga', '#f5e29e'],
  ['rosa chiclete', '#eb6ca5'],
  ['rosa claro', '#f6c4d5'],
  ['preto', '#161616'],
  ['preta', '#161616'],
  ['branco', '#ffffff'],
  ['branca', '#ffffff'],
  ['off white', '#f5f0e6'],
  ['vinho', '#6d1a36'],
  ['bordô', '#6d1a36'],
  ['vermelho', '#c1272d'],
  ['vermelha', '#c1272d'],
  ['rosa', '#e88fb0'],
  ['pink', '#e0457b'],
  ['azul', '#3b6fb6'],
  ['amarelo', '#f2c94c'],
  ['verde', '#3f8f5b'],
  ['bege', '#d9c3a5'],
  ['marrom', '#6b4a35'],
  ['cinza', '#9a9a9a'],
  ['nude', '#e3bba1'],
  ['roxo', '#6a3fa0'],
  ['lilás', '#b79ad6'],
  ['lilas', '#b79ad6'],
  ['coral', '#f2765d'],
  ['laranja', '#ef8a2a'],
  ['dourado', '#c9a227'],
  ['prata', '#c0c0c0'],
];

const swatchFor = (cor) => {
  const n = String(cor || '').toLowerCase();
  const hit = SWATCHES.find(([k]) => n.includes(k));
  return hit ? hit[1] : null;
};

const SIZE_ORDER = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', 'ÚNICO', 'UNICO', 'U'];
const sizeRank = (t) => {
  const s = String(t || '').toUpperCase().trim();
  const i = SIZE_ORDER.indexOf(s);
  if (i >= 0) return i;
  const num = Number(s);
  return Number.isFinite(num) ? 100 + num : 999;
};

export default function ShowcaseProductView({ product, cart, onBack }) {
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

  return (
    <div>
      <button
        type="button"
        onClick={() => onBack?.('home')}
        className="inline-flex items-center gap-1.5 text-sm text-stone-600 hover:text-stone-900 mb-5 transition-colors"
      >
        <ArrowLeft size={16} /> Voltar à vitrine
      </button>

      <div className="grid md:grid-cols-2 gap-8 lg:gap-12 items-start">
        {/* Galeria Fashion */}
        <div>
          <div
            className="w-full aspect-[3/4] overflow-hidden bg-stone-100 border border-stone-200/80 shadow-sm"
            style={{ borderRadius: 'var(--drop-radius)' }}
          >
            {mainImage ? (
              <img
                key={mainImage}
                src={mainImage}
                alt={product.name}
                className="w-full h-full object-cover"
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
          {gallery.length > 1 && (
            <div className="flex gap-2.5 mt-3 overflow-x-auto pb-1">
              {gallery.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setActiveImg(u)}
                  className={`shrink-0 w-16 h-20 overflow-hidden border-2 transition ${
                    u === mainImage ? 'border-[color:var(--drop-primary)] shadow-sm' : 'border-stone-200 opacity-80 hover:opacity-100'
                  }`}
                  style={{ borderRadius: '8px' }}
                >
                  <img src={u} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Informações & Seletor em 2 passos */}
        <div className="bg-white border border-stone-200/90 p-6 md:p-7 shadow-sm" style={{ borderRadius: 'var(--drop-radius)' }}>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 leading-snug">{product.name}</h1>

          <div className="mt-4 pb-4 border-b border-stone-200">
            <p className="text-3xl font-bold" style={{ color: 'var(--drop-primary)' }}>
              {variant ? fmtBRL(variant.sale_price) : `a partir de ${fmtBRL(minPrice)}`}
            </p>
            <p className="text-xs text-stone-500 mt-1">em até 6x no cartão ou à vista no PIX</p>
          </div>

          {product.description && (
            <p className="text-stone-600 mt-4 text-sm leading-relaxed whitespace-pre-line">{product.description}</p>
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
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-700 mb-2.5">2. Tamanho</p>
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
  );
}
