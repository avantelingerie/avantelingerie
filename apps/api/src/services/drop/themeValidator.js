export const RESERVED_SLUGS = new Set([
  'admin', 'api', 'loja', 'www', 'drop', 'checkout', 'carrinho', 'portal-revenda',
  'mimos', 'v', 'auth', 'login', 'cadastro', 'avante', 'suporte', 'ajuda',
  'contato', 'politica', 'privacidade', 'termos',
]);

export const LAYOUTS = ['grid-2', 'grid-3', 'editorial'];
export const FONTS = [
  'serif-classic',
  'sans-modern',
  'display',
  'boutique-paris',
  'romantic-editorial',
  'elegant-modern',
  'delicate-soft',
  'haute-couture',
];
export const RADII = ['sm', 'md', 'lg'];
export const BG_PATTERNS = [
  'none',
  'floral',
  'botanical-silk',
  'white-flowers-3d',
  'watercolor-gold-leaves',
  'rose-mist-petals',
  'vintage-rose-watercolor',
  'boutique-gold',
  'showroom-minimal',
  'frame-marsala-blossom',
  'frame-garden-watercolor',
  'frame-golden-lavender',
  'frame-hummingbird-floral',
  'frame-autumn-leaves',
  'frame-jesus-pastoral',
  'frame-jesus-garden',
  'frame-boho-nude',
  'frame-peach-sketch',
  'frame-eucalyptus-butterflies',
];
export const BANNER_LAYOUTS = ['single', 'double', 'mosaic'];
const COLOR_KEYS = ['primary', 'accent', 'background', 'text'];
const THEME_KEYS = [...COLOR_KEYS, 'layout', 'font', 'radius', 'bg_pattern', 'footer_bg', 'banner_layout'];
const HEX = /^#[0-9a-fA-F]{6}$/;
const SLUG_RE = /^[a-z0-9-]{3,30}$/;

export function validateSlug(slug) {
  const normalized = String(slug ?? '').trim().toLowerCase();
  if (!SLUG_RE.test(normalized)) {
    return { valid: false, normalized, error: 'Slug deve ter 3-30 caracteres: a-z, 0-9 e hífen' };
  }
  if (normalized.includes('--') || normalized.startsWith('-') || normalized.endsWith('-')) {
    return { valid: false, normalized, error: 'Slug não pode ter hífen duplo nem começar/terminar com hífen' };
  }
  if (RESERVED_SLUGS.has(normalized)) {
    return { valid: false, normalized, error: 'Este slug é reservado' };
  }
  return { valid: true, normalized, error: null };
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hex1, hex2) {
  const [a, b] = [luminance(hex1), luminance(hex2)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

export function validateTheme(input) {
  const errors = [];
  const suggestions = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, theme: null, errors: ['theme_json deve ser um objeto'], suggestions };
  }

  for (const k of Object.keys(input)) {
    if (!THEME_KEYS.includes(k)) errors.push(`Campo não permitido em theme_json: ${k}`);
  }
  for (const k of COLOR_KEYS) {
    if (typeof input[k] !== 'string' || !HEX.test(input[k])) errors.push(`${k} deve ser hex #RRGGBB`);
  }
  if (!LAYOUTS.includes(input.layout)) errors.push(`layout inválido (${LAYOUTS.join(', ')})`);
  if (!FONTS.includes(input.font)) errors.push(`font inválida (${FONTS.join(', ')})`);
  if (!RADII.includes(input.radius)) errors.push(`radius inválido (${RADII.join(', ')})`);
  const bgPattern = input.bg_pattern === undefined || input.bg_pattern === '' ? 'none' : input.bg_pattern;
  if (!BG_PATTERNS.includes(bgPattern)) errors.push(`bg_pattern inválido (${BG_PATTERNS.join(', ')})`);
  const footerBgRaw = input.footer_bg === undefined || input.footer_bg === '' ? '#22242a' : input.footer_bg;
  if (typeof footerBgRaw !== 'string' || !HEX.test(footerBgRaw)) {
    errors.push('footer_bg deve ser hex #RRGGBB');
  }
  const bannerLayout = input.banner_layout === undefined || input.banner_layout === '' ? 'single' : input.banner_layout;
  if (!BANNER_LAYOUTS.includes(bannerLayout)) {
    errors.push(`banner_layout inválido (${BANNER_LAYOUTS.join(', ')})`);
  }
  if (errors.length) return { valid: false, theme: null, errors, suggestions };

  const theme = {
    primary: input.primary.toLowerCase(),
    accent: input.accent.toLowerCase(),
    background: input.background.toLowerCase(),
    text: input.text.toLowerCase(),
    layout: input.layout,
    font: input.font,
    radius: input.radius,
    bg_pattern: bgPattern,
    footer_bg: footerBgRaw.toLowerCase(),
    banner_layout: bannerLayout,
  };

  const textRatio = contrastRatio(theme.text, theme.background);
  if (textRatio < 4.5) {
    errors.push(`Contraste texto/fundo ${textRatio.toFixed(2)}:1 abaixo do mínimo WCAG AA (4.5:1)`);
    suggestions.push('Escureça o texto ou clareie o fundo (ex.: texto #1a1a1a sobre fundo claro)');
  }
  const primaryRatio = contrastRatio(theme.primary, theme.background);
  if (primaryRatio < 3.0) {
    errors.push(`Contraste cor primária/fundo ${primaryRatio.toFixed(2)}:1 abaixo do mínimo (3.0:1)`);
    suggestions.push('Use uma cor primária mais escura/saturada em relação ao fundo');
  }
  return { valid: errors.length === 0, theme: errors.length ? null : theme, errors, suggestions };
}

const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/webp'];

export function validateImageUpload({ mimeType, sizeBytes, maxBytes, fieldName = 'image' }) {
  const mt = String(mimeType || '').toLowerCase();
  if (mt.includes('svg')) return { valid: false, error: `${fieldName}: SVG não é permitido` };
  if (!ALLOWED_MIME.includes(mt)) return { valid: false, error: `${fieldName}: use PNG, JPEG ou WebP` };
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return { valid: false, error: `${fieldName}: arquivo vazio` };
  if (sizeBytes > maxBytes) {
    return { valid: false, error: `${fieldName}: máximo ${(maxBytes / 1048576).toFixed(0)}MB` };
  }
  return { valid: true, error: null };
}
