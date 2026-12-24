import { fmtBRL } from '@/lib/dropApi.js';

export const SWATCHES = [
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

export const swatchFor = (cor) => {
  const n = String(cor || '').toLowerCase();
  const hit = SWATCHES.find(([k]) => n.includes(k));
  return hit ? hit[1] : null;
};

export const SWATCH_FALLBACK = 'linear-gradient(135deg,#f3d9e3,#d9e3f3,#e3f3d9)';

const SIZE_ORDER = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', 'EG', 'G1', 'G2', 'G3', 'ÚNICO', 'UNICO', 'U'];

/** Extrai o tamanho principal limpo ("P (38-40)" -> "P", "GG (46-48)" -> "GG"). */
export function normalizeBaseSize(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  const withoutParens = s.replace(/\s*\([^)]*\)/g, '').trim();
  const token = withoutParens.split(/[\s/,-]+/)[0] || withoutParens;
  if (token === 'UNICO' || token === 'U') return 'ÚNICO';
  return token;
}

export const sizeRank = (t) => {
  const s = normalizeBaseSize(t);
  const i = SIZE_ORDER.indexOf(s);
  if (i >= 0) return i;
  const num = Number(s);
  return Number.isFinite(num) ? 100 + num : 999;
};

/** Cores únicas de um produto, na ordem de aparição. */
export function getProductColors(product) {
  const map = new Map();
  for (const v of product?.variants || []) {
    const key = v.cor || 'Padrão';
    if (!map.has(key)) map.set(key, { cor: key, image: '', inStock: false });
    const c = map.get(key);
    if (!c.image && v.imagem_url) c.image = v.imagem_url;
    if (Number(v.estoque) > 0) c.inStock = true;
  }
  return [...map.values()];
}

export function getMinPriceCents(product) {
  const prices = (product?.variants || [])
    .map((v) => Number(v.sale_price) || 0)
    .filter((p) => p > 0);
  return prices.length ? Math.min(...prices) : 0;
}

export function getTotalStock(product) {
  return (product?.variants || []).reduce((sum, v) => sum + (Number(v.estoque) || 0), 0);
}

/** Mesma regra do ProductCard da Avante: parcela mínima R$ 9,90, máx. 6x. */
export function getInstallmentLabel(minPriceCents) {
  const maxParc = Math.min(6, Math.floor(minPriceCents / 990));
  if (maxParc >= 2) {
    return `em até ${maxParc}x de ${fmtBRL(Math.round(minPriceCents / maxParc))} no cartão`;
  }
  return 'à vista no PIX ou cartão';
}

/** Preço comparativo ("de R$ XX,XX") consistente com a regra de desconto da Avante. */
export function getCompareAtPriceCents(product, minPriceCents) {
  if (!(minPriceCents > 0)) return 0;
  const old = Number(product?.preco_antigo_cents) || 0;
  if (old > minPriceCents) return Math.round(old);
  const badge = Number(product?.badge_desconto) || 0;
  if (badge > 0 && badge < 95) {
    return Math.round(minPriceCents / (1 - badge / 100));
  }
  return Math.round(minPriceCents * 1.3);
}

/** Mesma regra comercial do ProductCard da Avante: usa badge_desconto, preco_antigo ou comparativo padrão (1.3x -> 23% OFF). */
export function getDiscountPct(product, minPriceCents) {
  if (!(minPriceCents > 0)) return 0;
  const badge = Number(product?.badge_desconto) || 0;
  if (badge > 0) return Math.min(90, Math.round(badge));
  const old = getCompareAtPriceCents(product, minPriceCents);
  if (old > minPriceCents) {
    const pct = Math.round((1 - minPriceCents / old) * 100);
    return pct >= 5 ? Math.min(90, pct) : 0;
  }
  return 0;
}

/** Tamanhos únicos normalizados com estoque > 0 em uma lista de produtos, ordenados. */
export function collectSizes(items) {
  const set = new Set();
  for (const p of items || []) {
    for (const v of p.variants || []) {
      if (Number(v.estoque) > 0 && v.tamanho) {
        const base = normalizeBaseSize(v.tamanho);
        if (base) set.add(base);
      }
    }
  }
  return [...set].sort((a, b) => sizeRank(a) - sizeRank(b));
}

export function hasSizeInStock(product, size) {
  const target = normalizeBaseSize(size);
  if (!target) return true;
  return (product?.variants || []).some(
    (v) => normalizeBaseSize(v.tamanho) === target && Number(v.estoque) > 0,
  );
}
