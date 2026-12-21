import React from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard,
  Facebook,
  Instagram,
  Lock,
  MapPin,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';

function isLightHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.35;
}

function normalizeSocialUrl(raw, platform) {
  const value = String(raw || '').trim();
  if (!value) return '';

  if (platform === 'whatsapp') {
    const digits = value.replace(/\D/g, '');
    if (digits.length < 10) return '';
    const full = digits.length <= 11 ? `55${digits}` : digits;
    return `https://wa.me/${full}`;
  }

  if (/^https?:\/\//i.test(value)) {
    try {
      const u = new URL(value);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    } catch {
      return '';
    }
    return '';
  }

  const cleaned = value.replace(/^@+/, '').replace(/^\/+/, '');
  if (!cleaned) return '';

  if (platform === 'instagram') {
    if (/^(www\.)?instagram\.com\//i.test(cleaned)) return `https://${cleaned}`;
    return `https://www.instagram.com/${cleaned}`;
  }

  if (platform === 'facebook') {
    if (/^(www\.|m\.)?(facebook|fb)\.com\//i.test(cleaned)) return `https://${cleaned}`;
    return `https://www.facebook.com/${cleaned}`;
  }

  return '';
}

function SocialCircle({ href, label, colorClass, light, children }) {
  const baseCls =
    'w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 border';

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        title={label}
        className={`${baseCls} ${light ? 'bg-white/80' : 'bg-white/[0.04]'} shadow-sm ${colorClass}`}
      >
        {children}
      </a>
    );
  }

  return (
    <span
      aria-label={`${label} (configure no painel Drop)`}
      title={`${label} — configure o endereço no painel da loja`}
      className={`${baseCls} ${
        light
          ? 'bg-black/[0.03] border-stone-300 text-stone-400'
          : 'bg-white/[0.02] border-white/10 text-zinc-500'
      } opacity-60 cursor-default`}
    >
      {children}
    </span>
  );
}

export default function ShowcaseFooter({
  slug,
  settings,
  logo,
  legalName,
  place,
  cartCount = 0,
  onResetSearch,
}) {
  const contact = settings?.contact_json || {};
  const footerBg = /^#[0-9a-f]{6}$/i.test(settings?.theme_json?.footer_bg || '')
    ? settings.theme_json.footer_bg
    : '#22242a';
  const light = isLightHex(footerBg);

  const subFooterBg = light
    ? `color-mix(in srgb, ${footerBg} 93%, #000000)`
    : `color-mix(in srgb, ${footerBg} 76%, #000000)`;

  const instagramUrl = normalizeSocialUrl(contact.instagram, 'instagram');
  const facebookUrl = normalizeSocialUrl(contact.facebook, 'facebook');
  const whatsappUrl = normalizeSocialUrl(contact.whatsapp, 'whatsapp');

  const description =
    settings?.description?.trim() ||
    'Peças selecionadas com carinho, acabamento delicado e conforto para valorizar a sua beleza em todos os momentos.';

  const headingStyle = { color: light ? 'var(--drop-primary)' : 'var(--drop-accent)' };
  const iconStyle = { color: light ? 'var(--drop-primary)' : 'var(--drop-accent)' };

  const textMain = light ? 'text-stone-900' : 'text-white';
  const textBody = light ? 'text-stone-700' : 'text-zinc-300';
  const textMuted = light ? 'text-stone-600' : 'text-zinc-400';
  const linkHover = light ? 'hover:text-stone-950' : 'hover:text-white';
  const cardCls = light
    ? 'bg-white/80 border-stone-300/80 shadow-xs'
    : 'bg-white/[0.03] border-white/10';
  const badgeCls = light
    ? 'bg-white border-stone-300 text-stone-800 shadow-xs'
    : 'bg-white/[0.04] border-white/10 text-white';
  const subBorderCls = light ? 'border-stone-300/70' : 'border-white/10';
  const svgFillBg = light ? '#ffffff' : '#191B20';

  return (
    <footer
      className={`mt-14 border-t-2 ${textBody}`}
      style={{ backgroundColor: footerBg, borderTopColor: 'var(--drop-accent)' }}
    >
      {/* Corpo principal em 4 colunas */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8">
          {/* Coluna 1: Marca, Bio e Redes Sociais */}
          <div className="space-y-4">
            <Link
              to={`/v/${slug}`}
              onClick={onResetSearch}
              className="inline-flex items-center gap-3 group"
            >
              {logo && (
                <img
                  src={logo}
                  alt={settings?.display_name || 'Logo da loja'}
                  className={`h-12 w-12 object-cover rounded-full border shadow-sm shrink-0 ${
                    light ? 'border-stone-300' : 'border-white/15'
                  }`}
                />
              )}
              <div className="min-w-0">
                <p className={`font-serif text-lg font-semibold tracking-wide leading-tight group-hover:opacity-90 transition ${textMain}`}>
                  {settings?.display_name}
                </p>
                {place && (
                  <p className={`mt-0.5 inline-flex items-center gap-1 text-xs ${textMuted}`}>
                    <MapPin size={12} className="shrink-0" style={iconStyle} />
                    <span>{place}</span>
                  </p>
                )}
              </div>
            </Link>

            <p className={`text-sm leading-relaxed font-light ${textMuted}`}>
              {description}
            </p>

            {/* Ícones sociais (Instagram, Facebook, WhatsApp) */}
            <div className="pt-1">
              <p className={`text-[11px] uppercase tracking-widest font-medium mb-2.5 ${textMuted}`}>
                Nossas redes
              </p>
              <div className="flex items-center gap-3">
                <SocialCircle
                  href={instagramUrl}
                  label="Instagram da loja"
                  light={light}
                  colorClass="border-[#E1306C]/40 text-[#E1306C] hover:bg-[#E1306C] hover:text-white hover:border-[#E1306C]"
                >
                  <Instagram className="w-[18px] h-[18px]" />
                </SocialCircle>

                <SocialCircle
                  href={facebookUrl}
                  label="Facebook da loja"
                  light={light}
                  colorClass="border-[#1877F2]/40 text-[#1877F2] hover:bg-[#1877F2] hover:text-white hover:border-[#1877F2]"
                >
                  <Facebook className="w-[18px] h-[18px]" />
                </SocialCircle>

                <SocialCircle
                  href={whatsappUrl}
                  label="WhatsApp da loja"
                  light={light}
                  colorClass="border-[#25D366]/40 text-[#25D366] hover:bg-[#25D366] hover:text-white hover:border-[#25D366]"
                >
                  <MessageCircle className="w-[18px] h-[18px]" />
                </SocialCircle>
              </div>
            </div>
          </div>

          {/* Coluna 2: Navegação & Atendimento */}
          <div className="space-y-4">
            <h4 className="font-serif font-semibold text-base tracking-wide" style={headingStyle}>
              Atendimento
            </h4>
            <ul className={`space-y-2.5 text-sm ${textBody}`}>
              <li>
                <Link
                  to={`/v/${slug}`}
                  onClick={onResetSearch}
                  className={`${linkHover} transition-colors`}
                >
                  Início da Vitrine
                </Link>
              </li>
              <li>
                <Link
                  to={`/v/${slug}/sacola`}
                  className={`${linkHover} transition-colors inline-flex items-center gap-1.5`}
                >
                  <span>Minha Sacola</span>
                  {cartCount > 0 && (
                    <span
                      className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full text-white"
                      style={{ background: 'var(--drop-primary)' }}
                    >
                      {cartCount}
                    </span>
                  )}
                </Link>
              </li>
              {cartCount > 0 && (
                <li>
                  <Link
                    to={`/v/${slug}/checkout`}
                    className={`${linkHover} transition-colors`}
                  >
                    Finalizar Compra
                  </Link>
                </li>
              )}
              {whatsappUrl && (
                <li>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 font-medium transition-colors ${
                      light
                        ? 'text-emerald-700 hover:text-emerald-800'
                        : 'text-emerald-400 hover:text-emerald-300'
                    }`}
                  >
                    <MessageCircle size={15} /> Falar no WhatsApp
                  </a>
                </li>
              )}
            </ul>
            <p className={`text-xs leading-relaxed pt-1 ${textMuted}`}>
              Dúvidas sobre tamanhos, cores ou modelagem? Nossa equipe está pronta para ajudar você.
            </p>
          </div>

          {/* Coluna 3: Informações Úteis & Garantia */}
          <div className="space-y-4">
            <h4 className="font-serif font-semibold text-base tracking-wide" style={headingStyle}>
              Compra &amp; Garantia
            </h4>
            <ul className={`space-y-3 text-xs ${textBody}`}>
              <li className="flex items-start gap-2.5">
                <Truck size={15} className="mt-0.5 shrink-0" style={iconStyle} />
                <span>
                  <strong className={`font-medium block ${textMain}`}>Envio com Rastreio</strong>
                  <span className={textMuted}>Entrega para todo o Brasil com código de acompanhamento.</span>
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <RefreshCw size={15} className="mt-0.5 shrink-0" style={iconStyle} />
                <span>
                  <strong className={`font-medium block ${textMain}`}>Troca Garantida (7 dias)</strong>
                  <span className={textMuted}>Direito de arrependimento assegurado pelo CDC.</span>
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CreditCard size={15} className="mt-0.5 shrink-0" style={iconStyle} />
                <span>
                  <strong className={`font-medium block ${textMain}`}>Pagamento Facilitado</strong>
                  <span className={textMuted}>PIX imediato ou Cartão de Crédito em até 6x.</span>
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck size={15} className="mt-0.5 shrink-0" style={iconStyle} />
                <span>
                  <strong className={`font-medium block ${textMain}`}>Privacidade (LGPD)</strong>
                  <span className={textMuted}>Dados criptografados e protegidos do pedido à entrega.</span>
                </span>
              </li>
            </ul>
          </div>

          {/* Coluna 4: Segurança & Selos */}
          <div className="space-y-4">
            <h4 className="font-serif font-semibold text-base tracking-wide" style={headingStyle}>
              Segurança &amp; Selos
            </h4>
            <div className="grid grid-cols-1 gap-3">
              {/* Google Safe Browsing */}
              <div className={`flex items-center gap-3 border hover:border-emerald-500/40 rounded-xl p-2.5 transition-all duration-200 ${cardCls}`}>
                <svg className="w-9 h-9 shrink-0" viewBox="0 0 40 40" fill="none" aria-hidden="true">
                  <path d="M9 20 C9 12, 13 10, 13 10 M31 20 C31 12, 27 10, 27 10" stroke="#3d8b45" strokeWidth="1.5" strokeLinecap="round" />
                  <path d="M9 20 C9 28, 15 31, 20 32 M31 20 C31 28, 25 31, 20 32" stroke="#3d8b45" strokeWidth="1.5" strokeLinecap="round" />
                  <circle cx="10" cy="14" r="1.5" fill="#3d8b45" />
                  <circle cx="8" cy="19" r="1.5" fill="#3d8b45" />
                  <circle cx="10" cy="24" r="1.5" fill="#3d8b45" />
                  <circle cx="12" cy="28" r="1.5" fill="#3d8b45" />
                  <circle cx="30" cy="14" r="1.5" fill="#3d8b45" />
                  <circle cx="32" cy="19" r="1.5" fill="#3d8b45" />
                  <circle cx="30" cy="24" r="1.5" fill="#3d8b45" />
                  <circle cx="28" cy="28" r="1.5" fill="#3d8b45" />
                  <path d="M20 12 L14 14 V20 C14 24.5 20 28 20 28 C20 28 26 24.5 26 20 V14 L20 12 Z" fill="#2d6e35" stroke="#3d8b45" strokeWidth="1.5" />
                  <path d="M17 20 L19 22 L23 18" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div className="text-xs leading-tight">
                  <p className={`font-semibold ${textMain}`}>Safe Browsing</p>
                  <p className={`${light ? 'text-emerald-700' : 'text-emerald-400'} font-semibold text-[10px] uppercase tracking-wider`}>Google</p>
                </div>
              </div>

              {/* Certificado SSL */}
              <div className={`flex items-center gap-3 border hover:border-[#c59b5f]/50 rounded-xl p-2.5 transition-all duration-200 ${cardCls}`}>
                <svg className="w-9 h-9 shrink-0" viewBox="0 0 40 40" fill="none" aria-hidden="true">
                  <circle cx="20" cy="20" r="17" fill={svgFillBg} stroke="#c59b5f" strokeWidth="2" />
                  <circle cx="20" cy="20" r="14.5" fill="none" stroke="#d4af37" strokeWidth="0.8" strokeDasharray="3,2" />
                  <rect x="15" y="20" width="10" height="8" rx="1.2" fill="#c59b5f" />
                  <path d="M17 20 V17 C17 15.3 18.3 14 20 14 C21.7 14 23 15.3 23 17 V20" stroke="#c59b5f" strokeWidth="2" strokeLinecap="round" />
                  <circle cx="20" cy="23.5" r="1" fill={svgFillBg} />
                  <line x1="20" y1="24.5" x2="20" y2="26.5" stroke={svgFillBg} strokeWidth="1" />
                </svg>
                <div className="text-xs leading-tight">
                  <p className={`font-semibold ${textMain}`}>Certificado SSL</p>
                  <p className={`${light ? 'text-[#9e7738]' : 'text-[#c59b5f]'} font-semibold text-[10px] uppercase tracking-wider`}>Criptografia 256-bit</p>
                </div>
              </div>

              {/* Compra Protegida */}
              <div className={`flex items-center gap-3 border hover:border-[#c59b5f]/50 rounded-xl p-2.5 transition-all duration-200 ${cardCls}`}>
                <svg className="w-9 h-9 shrink-0" viewBox="0 0 40 40" fill="none" aria-hidden="true">
                  <circle cx="20" cy="20" r="17" fill={svgFillBg} stroke="#c59b5f" strokeWidth="2" />
                  <circle cx="20" cy="20" r="14" fill="none" stroke="#d4af37" strokeWidth="0.8" />
                  <path d="M20 13 L15 15 V20 C15 23.5 20 26 20 26 C20 26 25 23.5 25 20 V15 L20 13 Z" fill="none" stroke="#c59b5f" strokeWidth="1.5" strokeLinejoin="round" />
                  <path d="M18 20 L19.5 21.5 L22 19" stroke="#c59b5f" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div className="text-xs leading-tight">
                  <p className={`font-semibold ${textMain}`}>Compra Protegida</p>
                  <p className={`${light ? 'text-[#9e7738]' : 'text-[#c59b5f]'} font-semibold text-[10px] uppercase tracking-wider`}>Ambiente Seguro</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-rodapé: Pagamentos, Bandeiras e Direitos */}
      <div className={`border-t py-7 px-4 sm:px-6 ${subBorderCls}`} style={{ backgroundColor: subFooterBg }}>
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row justify-between items-center gap-6">
          {/* Direitos & Selo Operacional Discreto (D8) */}
          <div className="text-center lg:text-left space-y-1 max-w-md">
            <p className={`text-xs font-medium ${textBody}`}>
              © {new Date().getFullYear()} {legalName}. Todos os direitos reservados.
            </p>
            <p className={`text-[11px] leading-relaxed ${textMuted}`}>
              Pagamento processado com segurança via Mercado Pago · Logística e garantia operadas por parceiro oficial.
            </p>
          </div>

          {/* Gateway Mercado Pago + Bandeiras */}
          <div className="flex flex-col sm:flex-row items-center gap-4 shrink-0">
            {/* Selo Mercado Pago */}
            <div className={`flex items-center gap-3 border rounded-xl px-3.5 py-2 shadow-xs ${cardCls}`}>
              <img
                src="/icons/mercadopago.png"
                alt="Mercado Pago"
                className="h-6 w-auto object-contain select-none"
                loading="lazy"
              />
              <div className={`h-6 w-px ${light ? 'bg-stone-300' : 'bg-white/10'}`} aria-hidden="true" />
              <div className="flex flex-col leading-tight">
                <span className={`font-semibold tracking-tight text-xs ${textMain}`}>Mercado Pago</span>
                <span className={`flex items-center gap-1 text-[10px] ${textMuted}`}>
                  <Lock className={`w-2.5 h-2.5 shrink-0 ${light ? 'text-emerald-600' : 'text-emerald-400'}`} /> Infraestrutura Criptografada
                </span>
              </div>
            </div>

            {/* Bandeiras & PIX */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div
                className={`border rounded-lg px-2.5 h-9 min-w-[46px] flex items-center justify-center ${badgeCls}`}
                title="Visa"
              >
                <span className="text-[10px] font-black italic tracking-tighter select-none">VISA</span>
              </div>

              <div
                className={`border rounded-lg px-2.5 h-9 min-w-[46px] flex items-center justify-center ${badgeCls}`}
                title="Mastercard"
              >
                <svg className="w-7 h-4" viewBox="0 0 24 16" fill="none" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.5" fill="#EB001B" />
                  <circle cx="16" cy="8" r="6.5" fill="#F79E1B" />
                  <path d="M12 2.4a6.45 6.45 0 0 1 2 5.6 6.45 6.45 0 0 1-2 5.6 6.45 6.45 0 0 1-2-5.6 6.45 6.45 0 0 1 2-5.6" fill="#FF5F00" />
                </svg>
              </div>

              <div
                className={`border rounded-lg px-2.5 h-9 min-w-[44px] flex items-center justify-center ${badgeCls}`}
                title="Elo"
              >
                <span className="text-[10px] font-black italic tracking-tight select-none">elo</span>
              </div>

              <div
                className={`border rounded-lg px-2.5 h-9 min-w-[46px] flex items-center justify-center ${badgeCls}`}
                title="American Express"
              >
                <span className="text-[9px] font-bold tracking-tighter select-none">AMEX</span>
              </div>

              <div
                className={`border rounded-lg px-3 h-9 flex items-center justify-center ${
                  light
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                    : 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300'
                }`}
                title="PIX — Aprovação imediata"
              >
                <span className="text-[10px] font-extrabold tracking-wider select-none">PIX</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
