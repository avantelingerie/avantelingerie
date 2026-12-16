import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { ShoppingBag, MessageCircle, Truck, QrCode, CreditCard, ArrowLeft, Loader2, ShieldCheck, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';
import apiServerClient from '@/lib/apiServerClient.js';
import { fmtBRL } from '@/lib/dropApi.js';
import { isValidCPF } from '@/utils/documentValidators.js';
import useDropCart from '@/hooks/useDropCart.js';
import ShowcaseProductView from './ShowcaseProductView.jsx';

const Ctx = createContext(null);
const useShowcase = () => useContext(Ctx);

const RADIUS_MAP = { sm: '6px', md: '12px', lg: '20px' };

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

const Notice = ({ children }) => (
  <div className="max-w-xl mx-auto my-16 p-6 text-center">{children}</div>
);

function ShowcaseLayout({ children }) {
  const { settings, slug, cart } = useShowcase();
  const t = settings?.theme_json || {};
  const legal = settings?.legal_display_json || {};
  const contact = settings?.contact_json || {};
  const logo = fileUrl(settings, settings?.logo);
  const style = {
    '--drop-primary': t.primary || '#3A2E2A',
    '--drop-accent': t.accent || '#c59b5f',
    '--drop-bg': t.background || t.bg || '#FFFBF8',
    '--drop-text': t.text || '#1f1f1f',
    '--drop-radius': RADIUS_MAP[t.radius] || t.radius || '12px',
    background: 'var(--drop-bg)',
    color: 'var(--drop-text)',
  };
  const legalName = legal.legal_name || legal.razao_social || legal.nome || settings?.display_name || '';
  const place = [contact.city || legal.cidade, contact.state || legal.uf].filter(Boolean).join('/');
  const wa = contact.whatsapp ? String(contact.whatsapp).replace(/\D/g, '') : '';

  return (
    <div className="min-h-screen flex flex-col" style={style}>
      <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-white/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 h-20 flex items-center justify-between">
          <Link to={`/v/${slug}`} className="flex items-center gap-3">
            {logo && <img src={logo} alt="" className="h-10 w-10 object-cover rounded-full border border-stone-200" />}
            <span className="text-lg font-semibold tracking-wide" style={{ color: 'var(--drop-primary)' }}>
              {settings?.display_name}
            </span>
          </Link>
          <div className="flex items-center gap-4">
            {wa && (
              <a
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-900"
              >
                <MessageCircle size={15} /> Atendimento
              </a>
            )}
            <Link
              to={`/v/${slug}/sacola`}
              className="relative inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition"
              style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
            >
              <ShoppingBag size={16} /> Sacola
              {cart.count > 0 && (
                <span
                  className="absolute -top-2 -right-2 min-w-[1.25rem] h-5 px-1 rounded-full text-[11px] font-bold flex items-center justify-center text-white shadow"
                  style={{ background: 'var(--drop-accent)' }}
                >
                  {cart.count}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-8">{children}</main>

      <footer className="border-t border-stone-200 bg-white mt-10">
        <div className="max-w-6xl mx-auto px-4 py-10 flex flex-col items-center text-center gap-3.5">
          {logo && (
            <img src={logo} alt="" className="h-14 w-14 object-cover rounded-full border border-stone-200 shadow-xs" />
          )}
          <p
            className="font-serif text-xl font-semibold tracking-tight"
            style={{ color: 'var(--drop-primary)' }}
          >
            {settings?.display_name}
          </p>
          {place && <p className="text-sm text-stone-500">{place}</p>}
          {wa && (
            <a
              href={`https://wa.me/${wa}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95 transition shadow-xs"
              style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
            >
              <MessageCircle size={16} /> Falar no WhatsApp
            </a>
          )}
          <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-stone-600 pt-2">
            <li className="inline-flex items-center gap-1.5">
              <ShieldCheck size={14} style={{ color: 'var(--drop-accent)' }} /> Compra 100% segura
            </li>
            <li className="inline-flex items-center gap-1.5">
              <CreditCard size={14} style={{ color: 'var(--drop-accent)' }} /> PIX e Cartão em até 6x
            </li>
            <li className="inline-flex items-center gap-1.5">
              <RefreshCw size={14} style={{ color: 'var(--drop-accent)' }} /> Troca garantida 7 dias
            </li>
          </ul>
        </div>
        <div className="border-t border-stone-100 py-4 px-4">
          <p className="max-w-6xl mx-auto text-center text-[11px] text-stone-400">
            © {new Date().getFullYear()} {legalName} · Pagamento seguro via Mercado Pago · Logística e garantia operadas por parceiro oficial.
          </p>
        </div>
      </footer>
    </div>
  );
}

function Home() {
  const { settings, items, slug } = useShowcase();
  const banner = fileUrl(settings, settings?.banner);
  const [activeCat, setActiveCat] = useState('Todas');

  const categories = useMemo(() => {
    const names = items.map((p) => p.categoria_nome || 'Destaques');
    return ['Todas', ...Array.from(new Set(names))];
  }, [items]);

  const visibleItems = useMemo(
    () =>
      activeCat === 'Todas'
        ? items
        : items.filter((p) => (p.categoria_nome || 'Destaques') === activeCat),
    [items, activeCat],
  );

  return (
    <>
      {banner && (
        <img
          src={banner}
          alt=""
          className="w-full max-h-80 object-cover mb-8 border border-stone-200/80 shadow-sm"
          style={{ borderRadius: 'var(--drop-radius)' }}
        />
      )}

      <h1
        className="font-serif text-3xl md:text-4xl font-semibold tracking-tight text-center mb-6"
        style={{ color: 'var(--drop-primary)' }}
      >
        {settings?.description || 'Coleção Exclusiva'}
      </h1>

      {items.length > 0 && (
        <nav
          aria-label="Categorias"
          className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2 mb-10"
        >
          {categories.map((cat) => {
            const selected = cat === activeCat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCat(cat)}
                aria-current={selected ? 'true' : undefined}
                className={`pb-1.5 text-sm tracking-wide border-b-2 transition ${
                  selected
                    ? 'text-stone-500 font-semibold'
                    : 'border-transparent hover:opacity-70'
                }`}
                style={
                  selected
                    ? { borderBottomColor: 'var(--drop-primary)' }
                    : { color: 'var(--drop-primary)' }
                }
              >
                {cat}
              </button>
            );
          })}
        </nav>
      )}

      {items.length === 0 ? (
        <Notice>Nenhum produto disponível no momento.</Notice>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
          {visibleItems.map((p) => {
            const prices = (p.variants || []).map((v) => Number(v.sale_price) || 0);
            const min = prices.length ? Math.min(...prices) : 0;
            const colorCount = new Set((p.variants || []).map((v) => v.cor).filter(Boolean)).size;
            return (
              <Link
                key={p.product_id}
                to={`/v/${slug}/p/${p.product_id}`}
                className="group bg-white border border-stone-200/90 overflow-hidden hover:shadow-lg transition flex flex-col"
                style={{ borderRadius: 'var(--drop-radius)' }}
              >
                <div className="relative aspect-[3/4] overflow-hidden bg-stone-100">
                  {p.imagem_principal ? (
                    <img
                      src={p.imagem_principal}
                      alt={p.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-stone-100 to-stone-200" />
                  )}
                  {colorCount > 1 && (
                    <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-stone-800 shadow-sm backdrop-blur-sm">
                      {colorCount} cores
                    </span>
                  )}
                </div>
                <div className="p-3.5 flex-1 flex flex-col justify-between">
                  <p className="text-sm font-medium text-stone-800 line-clamp-2 leading-snug">{p.name}</p>
                  <div className="mt-2.5">
                    <p className="text-base font-bold" style={{ color: 'var(--drop-primary)' }}>
                      a partir de {fmtBRL(min)}
                    </p>
                    <p className="text-[11px] text-stone-500">em até 6x no cartão</p>
                    <span
                      className="mt-2.5 block text-center text-xs font-semibold py-1.5 border border-stone-300 text-stone-700 group-hover:text-white group-hover:border-transparent transition"
                      style={{ borderRadius: 'var(--drop-radius)' }}
                    >
                      Ver peça
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}

function ProductRoute() {
  const { productId } = useParams();
  const { items, cart, slug } = useShowcase();
  const nav = useNavigate();
  const product = items.find((p) => p.product_id === productId);
  if (!product) return <Notice>Produto não encontrado nesta vitrine.</Notice>;
  return (
    <ShowcaseProductView
      product={product}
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
        <div className="lg:col-span-2 space-y-3">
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
        </div>

        <div className="bg-white border border-stone-200 p-5 shadow-sm space-y-4" style={{ borderRadius: 'var(--drop-radius)' }}>
          <h2 className="text-base font-semibold text-stone-900">Resumo</h2>
          <div className="flex justify-between text-sm text-stone-600">
            <span>Subtotal ({cart.count} {cart.count === 1 ? 'peça' : 'peças'})</span>
            <span className="font-semibold text-stone-900">{fmtBRL(cart.subtotal)}</span>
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
  const { cart, slug, reload, items } = useShowcase();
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
          .filter((o) => o && o.id !== 'retirada_local')
          .map((o) => ({
            id: String(o.id),
            label: `${o.company || ''} ${o.name || 'Envio'}`.trim(),
            days: o.delivery_time || '',
            cents: o.isFree ? 0 : Math.round(Number(o.price || 0) * 100),
            isFree: Boolean(o.isFree),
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
    const pay = done.payment || {};
    const pix = pay.pix_copy_paste || pay.qr_code;
    return (
      <Notice>
        <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-600" />
        <h1 className="text-2xl font-bold text-stone-900 mb-2">Pedido confirmado!</h1>
        <p className="text-sm text-stone-600 mb-4">
          Pedido <strong>{done.order?.numero_pedido || done.order?.id || ''}</strong> · Total <strong>{fmtBRL(done.totals?.total_cents)}</strong>
        </p>
        {pix && (
          <textarea
            readOnly
            className="w-full text-xs border border-stone-300 p-2 rounded-lg"
            rows={4}
            value={pix}
            onFocus={(ev) => ev.target.select()}
          />
        )}
        {pay.qr_code_base64 && (
          <img className="mx-auto mt-3 w-48" alt="QR Code PIX" src={`data:image/png;base64,${pay.qr_code_base64}`} />
        )}
        <Link className="underline block mt-5 text-sm font-medium" to={`/v/${slug}`}>Voltar à vitrine</Link>
      </Notice>
    );
  }

  if (cart.lines.length === 0) {
    return <Notice><Link className="underline" to={`/v/${slug}`}>Sua sacola está vazia. Ver produtos</Link></Notice>;
  }

  const shippingCents = selectedShip ? selectedShip.cents : 0;
  const totalCents = cart.subtotal + shippingCents;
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
    if (busy) return;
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

    setBusy(true);
    try {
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
          paymentMethod: f.paymentMethod,
          consentAccepted: true,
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
      cart.clear();
      setDone(data);
    } catch (err) {
      setError(err.message || 'Não foi possível concluir o pedido. Tente novamente.');
    } finally {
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
        <div className="lg:col-span-2 bg-white border border-stone-200 p-6 shadow-sm space-y-5" style={{ borderRadius: 'var(--drop-radius)' }}>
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
                        {opt.days && <span className="ml-1.5 text-xs text-stone-500">({opt.days} dias úteis)</span>}
                      </span>
                    </span>
                    <span className="font-semibold text-stone-900">
                      {opt.isFree || opt.cents === 0 ? <span className="text-emerald-700">Grátis</span> : fmtBRL(opt.cents)}
                    </span>
                  </label>
                ))}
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

          <div className="grid grid-cols-3 gap-3">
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

export default function ShowcaseApp() {
  const { slug } = useParams();
  const [state, setState] = useState({ status: 'loading', showcase: null, settings: null, items: [] });
  const cart = useDropCart(state.showcase?.id);

  const loadCatalog = useCallback(async () => {
    const res = await apiServerClient.fetch(`/drop/catalog?slug=${encodeURIComponent(slug || '')}`, {
      credentials: 'include',
    });
    const data = await readJson(res);
    const items = data?.items || [];
    setState((s) => ({ ...s, items }));
    return items;
  }, [slug]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await apiServerClient.fetch(`/drop/showcases/resolve?slug=${encodeURIComponent(slug || '')}`, {
          credentials: 'include',
        });
        if (!res.ok) {
          if (alive) setState({ status: 'not_found', showcase: null, settings: null, items: [] });
          return;
        }
        const resolved = await readJson(res);
        apiServerClient.fetch('/drop/attribution', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, utm: utmFromUrl() }),
        }).catch(() => {});

        const catRes = await apiServerClient.fetch(`/drop/catalog?slug=${encodeURIComponent(slug || '')}`, {
          credentials: 'include',
        });
        const catData = await readJson(catRes);
        if (alive) {
          setState({
            status: 'ready',
            showcase: resolved.showcase,
            settings: resolved.settings,
            items: catData?.items || [],
          });
        }
      } catch {
        if (alive) setState({ status: 'error', showcase: null, settings: null, items: [] });
      }
    })();
    return () => { alive = false; };
  }, [slug]);

  if (state.status === 'loading') return <Notice>Carregando vitrine…</Notice>;
  if (state.status === 'not_found') return <Notice>Vitrine não encontrada ou indisponível.</Notice>;
  if (state.status === 'error') return <Notice>Não foi possível carregar esta vitrine. Tente novamente.</Notice>;

  return (
    <Ctx.Provider value={{ ...state, slug, cart, reload: loadCatalog }}>
      <ShowcaseLayout>
        <Routes>
          <Route index element={<Home />} />
          <Route path="p/:productId" element={<ProductRoute />} />
          <Route path="sacola" element={<Bag />} />
          <Route path="checkout" element={<CheckoutView />} />
        </Routes>
      </ShowcaseLayout>
    </Ctx.Provider>
  );
}
