import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Crown, Eye, EyeOff, Loader2, Lock, Package, Pencil, Search, Send, ShieldCheck, SlidersHorizontal, Sparkles, Store, Tag, Truck, Upload, Wallet } from 'lucide-react';
import pb from '@/lib/pocketbaseClient.js';
import { portal, fmtBRL, toCents, fileToBase64 } from '@/lib/dropApi.js';
import { DROP_BG_PATTERNS } from '@/lib/dropBgPatterns.js';
import { DROP_FONTS, getDropFont } from '@/lib/dropFonts.js';
import DropPoliciesFaqTab from './DropPoliciesFaqTab.jsx';
import { WalletTab, OrdersTab } from './DropWalletAndOrdersTabs.jsx';

const IMG_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_IMG_BYTES = 5 * 1024 * 1024;

const DEFAULT_SHOWCASE = {
  display_name: '',
  slug: '',
  description: '',
  colors: { primary: '#7a1f3d', accent: '#c9a45c', background: '#ffffff', text: '#1a1a1a' },
  footer_bg: '#22242a',
  layout: 'grid-2',
  font: 'sans-modern',
  radius: 'md',
  bg_pattern: 'none',
  banner_layout: 'single',
  whatsapp: '',
  instagram: '',
  facebook: '',
  city: '',
  state: '',
};

const FOOTER_BG_PRESETS = [
  { hex: '#22242a', label: 'Grafite' },
  { hex: '#121212', label: 'Preto Luxo' },
  { hex: '#3a1525', label: 'Vinho' },
  { hex: '#2b2421', label: 'Café' },
  { hex: '#f5ece6', label: 'Nude Rosé' },
  { hex: '#ffffff', label: 'Branco' },
];

const BANNER_LAYOUT_OPTIONS = [
  {
    id: 'single',
    title: 'Banner Único',
    subtitle: '1 imagem em largura total no topo',
    slots: [
      { field: 'banner', label: 'Banner Principal', size: '1440 × 440 px', ratio: 'aspect-[1440/440]' },
    ],
  },
  {
    id: 'double',
    title: 'Banner Duplo',
    subtitle: '2 imagens lado a lado no topo',
    slots: [
      { field: 'banner', label: 'Banner Esquerdo', size: '720 × 440 px', ratio: 'aspect-[16/10]' },
      { field: 'banner_2', label: 'Banner Direito', size: '720 × 440 px', ratio: 'aspect-[16/10]' },
    ],
  },
  {
    id: 'mosaic',
    title: 'Mosaico Editorial',
    subtitle: '1 destaque grande + 2 laterais',
    slots: [
      { field: 'banner', label: 'Banner Principal (Esquerda)', size: '960 × 520 px', ratio: 'aspect-[16/9]' },
      { field: 'banner_2', label: 'Banner Lateral Superior', size: '480 × 250 px', ratio: 'aspect-[16/9]' },
      { field: 'banner_3', label: 'Banner Lateral Inferior', size: '480 × 250 px', ratio: 'aspect-[16/9]' },
    ],
  },
];

const showcaseMediaUrl = (media, field) =>
  media?.id && media?.[field]
    ? `/hcgi/platform/api/files/drop_showcase_settings/${media.id}/${media[field]}`
    : null;

const COLOR_LABELS = {
  primary: 'Primária',
  accent: 'Destaque',
  background: 'Fundo',
  text: 'Texto',
};

const SIMPLE_METHODS = [
  {
    key: 'markup',
    title: 'Acréscimo sobre o custo',
    hint: 'Soma % em cima do custo da fábrica (ex.: R$ 50 + 80% = R$ 90)',
    unit: '%',
  },
  {
    key: 'margin',
    title: 'Margem sobre a venda',
    hint: 'Define % de ganho no preço final (ex.: 50% = dobro do custo)',
    unit: '%',
  },
  {
    key: 'fixed_price',
    title: 'Preço fixo (R$)',
    hint: 'Você escolhe o preço exato da etiqueta (ex.: R$ 89,90)',
    unit: 'R$',
  },
];

const SCOPES = [
  { value: 'showcase', label: 'Toda a Loja (de uma única vez)' },
  { value: 'category', label: 'Por Categoria' },
  { value: 'product', label: 'Por Produto' },
  { value: 'variant', label: 'Por Variante' },
];

function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const inputCls =
  'w-full rounded-md border border-neutral-400 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-800';
const btnCls =
  'inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50';
const btnGhostCls =
  'inline-flex items-center gap-2 rounded-md border border-neutral-400 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-200 disabled:opacity-50';

function Field({ label, children, hint }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-neutral-700">{label}</span>
      {children}
      {hint && <span className="block text-xs text-neutral-600">{hint}</span>}
    </label>
  );
}

const maskCpfCnpj = (raw, type) => {
  const d = String(raw || '').replace(/\D/g, '').slice(0, type === 'PJ' ? 14 : 11);
  if (type === 'PJ') {
    if (d.length <= 2) return d;
    if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
    if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
    if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  }
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
};

const DROP_APPLY_PILLARS = [
  {
    Icon: Store,
    title: 'Sua Marca em Primeiro Lugar',
    desc: 'Vitrine própria com sua logo, banners, paleta de cores, fontes e redes sociais.',
  },
  {
    Icon: Truck,
    title: 'Zero Estoque e Zero Logística',
    desc: 'Nossa fábrica confecciona, embala de forma discreta e envia com rastreio para todo o Brasil.',
  },
  {
    Icon: Sparkles,
    title: 'Você Define Sua Margem',
    desc: 'Precifique com liberdade e acompanhe seu lucro líquido em PIX e Cartão em até 6x.',
  },
  {
    Icon: Wallet,
    title: 'Carteira Transparente & PIX',
    desc: 'Extrato completo por pedido, liberação automática pós-entrega e saque semanal via PIX.',
  },
];

function ApplyForm({ token, onDone }) {
  const [form, setForm] = useState({ person_type: 'PF', full_name: '', legal_name: '', document: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const switchType = (nextType) => {
    setForm((f) => ({
      ...f,
      person_type: nextType,
      document: maskCpfCnpj(f.document, nextType),
      ...(nextType === 'PF' ? { legal_name: '' } : {}),
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const digits = String(form.document || '').replace(/\D/g, '');
    const expected = form.person_type === 'PJ' ? 14 : 11;
    if (digits.length !== expected) {
      toast.error(form.person_type === 'PJ' ? 'Informe um CNPJ válido com 14 dígitos.' : 'Informe um CPF válido com 11 dígitos.');
      return;
    }
    setBusy(true);
    try {
      await portal.apply(token, { ...form, document: digits });
      toast.success('Candidatura enviada com sucesso! Nossa equipe já recebeu sua solicitação.');
      onDone();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid items-start gap-8 lg:grid-cols-12">
      {/* Coluna Esquerda: Proposta de Valor Premium */}
      <div className="space-y-6 lg:col-span-7">
        <div className="space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c59b5f]/40 bg-[#c59b5f]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9b7438]">
            <Crown className="h-3.5 w-3.5" /> Programa Oficial de Parceiras
          </span>
          <h2 className="font-serif text-2xl font-semibold leading-tight text-neutral-900 sm:text-3xl">
            Sua boutique de lingerie de alta costura, com a força da nossa fábrica.
          </h2>
          <p className="text-sm leading-relaxed text-neutral-600 sm:text-[15px]">
            No <strong className="text-neutral-900">Drop da Avante</strong>, você divulga sua própria loja online e foca 100% nas vendas. Toda a produção, separação, emissão fiscal e entrega ficam por nossa conta.
          </p>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          {DROP_APPLY_PILLARS.map(({ Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-xl border border-stone-300/90 bg-white p-4 shadow-2xs transition hover:border-[#c59b5f]/60"
            >
              <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-lg bg-[#121212] text-[#e5c998]">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-neutral-600">{desc}</p>
            </div>
          ))}
        </div>

        {/* Como funciona em 3 passos */}
        <div className="rounded-xl border border-stone-300/90 bg-white/90 p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9b7438]">
            Como funciona em 3 passos
          </p>
          <ol className="mt-3 grid gap-3 sm:grid-cols-3">
            {[
              { n: '01', t: 'Envie sua candidatura', d: 'Cadastro rápido com CPF ou CNPJ para análise.' },
              { n: '02', t: 'Personalize sua loja', d: 'Escolha logo, cores, fundos, peças e margem.' },
              { n: '03', t: 'Divulgue e lucre', d: 'Compartilhe seu link e receba seus ganhos no PIX.' },
            ].map((s) => (
              <li key={s.n} className="flex flex-col gap-1">
                <span className="font-serif text-lg font-bold text-[#c59b5f]">{s.n}</span>
                <span className="text-xs font-semibold text-neutral-900">{s.t}</span>
                <span className="text-[11px] leading-snug text-neutral-600">{s.d}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Coluna Direita: Formulário de Candidatura Premium */}
      <form
        onSubmit={submit}
        className="space-y-4 rounded-2xl border border-[#c59b5f]/40 bg-white p-6 shadow-lg lg:col-span-5 sm:p-7"
      >
        <div className="border-b border-stone-200 pb-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9b7438]">
            Acesso Exclusivo
          </p>
          <h1 className="mt-1 font-serif text-xl font-semibold text-neutral-900">
            Candidatar-se ao Drop da Avante
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-neutral-600">
            Preencha seus dados abaixo para solicitar a ativação da sua vitrine oficial.
          </p>
        </div>

        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-neutral-700">Tipo de cadastro</span>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'PF', label: 'Pessoa Física (CPF)' },
              { id: 'PJ', label: 'Pessoa Jurídica (CNPJ)' },
            ].map((opt) => {
              const active = form.person_type === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => switchType(opt.id)}
                  className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#a98048] bg-[#121212] text-[#e5c998] shadow-xs'
                      : 'border-stone-300 bg-stone-50 text-neutral-700 hover:border-stone-500'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <Field label="Nome completo">
          <input
            className={inputCls}
            required
            placeholder="Seu nome completo"
            value={form.full_name}
            onChange={set('full_name')}
          />
        </Field>

        {form.person_type === 'PJ' && (
          <Field label="Razão social">
            <input
              className={inputCls}
              required
              placeholder="Razão social da empresa"
              value={form.legal_name}
              onChange={set('legal_name')}
            />
          </Field>
        )}

        <Field
          label={form.person_type === 'PJ' ? 'CNPJ' : 'CPF'}
          hint="Usado apenas para validação cadastral (armazenado com criptografia)."
        >
          <input
            className={inputCls}
            required
            inputMode="numeric"
            placeholder={form.person_type === 'PJ' ? '00.000.000/0000-00' : '000.000.000-00'}
            value={form.document}
            onChange={(e) => setForm((f) => ({ ...f, document: maskCpfCnpj(e.target.value, f.person_type) }))}
          />
        </Field>

        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#121212] px-5 py-3.5 text-sm font-semibold text-[#f3dfb8] shadow-md transition hover:bg-neutral-800 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {busy ? 'Enviando candidatura...' : 'Enviar Candidatura Agora'}
        </button>

        <p className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-neutral-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          Cadastro gratuito · Análise rápida pela equipe da fábrica
        </p>
      </form>
    </div>
  );
}

function StatusCard({ reseller }) {
  const map = {
    pending: 'Sua candidatura está em análise pela equipe da Avante. Assim que for aprovada, seu painel completo será liberado automaticamente aqui.',
    rejected: 'Sua candidatura não foi aprovada neste momento.',
    suspended: 'Seu acesso ao Drop está temporariamente suspenso.',
    approved: 'Sua candidatura foi aprovada, porém o módulo Drop ainda está sendo habilitado para a sua conta.',
  };
  const labelMap = {
    pending: 'Em análise',
    rejected: 'Não aprovada',
    suspended: 'Suspensa',
    approved: 'Aguardando ativação',
  };
  const reason = reseller.rejection_reason;
  return (
    <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-[#c59b5f]/40 bg-white p-7 shadow-lg">
      <div className="flex items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9b7438]">
            Drop da Avante
          </p>
          <h1 className="mt-1 font-serif text-xl font-semibold text-neutral-900">
            Status da sua candidatura
          </h1>
        </div>
        <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
          {labelMap[reseller.status] || reseller.status}
        </span>
      </div>
      <p className="text-sm leading-relaxed text-neutral-700">{map[reseller.status] || 'Status em atualização.'}</p>
      {reason && <p className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm text-neutral-800">Motivo: {reason}</p>}
      <Link
        to="/portal-revenda"
        className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-stone-50 px-4 py-2 text-xs font-semibold text-neutral-800 hover:bg-stone-100"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar ao Portal de Atacado
      </Link>
    </div>
  );
}

const fmtOriginCep = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

function ShowcaseTab({ token }) {
  const [form, setForm] = useState(DEFAULT_SHOWCASE);
  const [media, setMedia] = useState({ id: '', logo: '', banner: '', banner_2: '', banner_3: '' });
  const [shippingOrigin, setShippingOrigin] = useState(null);
  const [status, setStatus] = useState('draft');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let alive = true;
    portal
      .showcase(token)
      .then((d) => {
        if (!alive) return;
        if (d?.shipping_origin) setShippingOrigin(d.shipping_origin);
        if (!d?.showcase) return;
        const sc = d.showcase;
        const st = d.settings || {};
        const tj = st.theme_json || {};
        const cj = st.contact_json || {};
        setStatus(sc.status || 'draft');
        setMedia({
          id: st.id || '',
          logo: st.logo || '',
          banner: st.banner || '',
          banner_2: st.banner_2 || '',
          banner_3: st.banner_3 || '',
        });
        setForm({
          display_name: st.display_name || '',
          slug: sc.slug || '',
          description: st.description || '',
          colors: {
            primary: tj.primary || DEFAULT_SHOWCASE.colors.primary,
            accent: tj.accent || DEFAULT_SHOWCASE.colors.accent,
            background: tj.background || DEFAULT_SHOWCASE.colors.background,
            text: tj.text || DEFAULT_SHOWCASE.colors.text,
          },
          footer_bg: tj.footer_bg || DEFAULT_SHOWCASE.footer_bg,
          layout: tj.layout || DEFAULT_SHOWCASE.layout,
          font: tj.font || DEFAULT_SHOWCASE.font,
          radius: tj.radius || DEFAULT_SHOWCASE.radius,
          bg_pattern: tj.bg_pattern || DEFAULT_SHOWCASE.bg_pattern,
          banner_layout: tj.banner_layout || DEFAULT_SHOWCASE.banner_layout,
          whatsapp: cj.whatsapp || '',
          instagram: cj.instagram || '',
          facebook: cj.facebook || '',
          city: cj.city || '',
          state: cj.state || '',
        });
      })
      .catch((e) => toast.error(e.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [token]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setColor = (k) => (e) => setForm((f) => ({ ...f, colors: { ...f.colors, [k]: e.target.value } }));
  const selectedFont = useMemo(() => getDropFont(form.font), [form.font]);

  useEffect(() => {
    if (!selectedFont?.google) return undefined;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${selectedFont.google}&display=swap`;
    link.dataset.dropPreviewFont = '1';
    document.head.appendChild(link);
    return () => link.remove();
  }, [selectedFont?.google]);

  const contrast = useMemo(
    () => ({
      text: contrastRatio(form.colors.text, form.colors.background),
      primary: contrastRatio(form.colors.primary, form.colors.background),
    }),
    [form.colors],
  );

  const buildPayload = () => ({
    slug: form.slug,
    display_name: form.display_name,
    description: form.description,
    theme_json: {
      primary: form.colors.primary,
      accent: form.colors.accent,
      background: form.colors.background,
      text: form.colors.text,
      layout: form.layout,
      font: form.font,
      radius: form.radius,
      bg_pattern: form.bg_pattern || 'none',
      footer_bg: form.footer_bg || '#22242a',
      banner_layout: form.banner_layout || 'single',
    },
    contact_json: {
      whatsapp: form.whatsapp,
      instagram: form.instagram,
      facebook: form.facebook,
      city: form.city,
      state: form.state,
    },
  });

  const save = async () => {
    setBusy('save');
    try {
      const res = await portal.saveShowcase(token, buildPayload());
      setStatus(res?.showcase?.status || status);
      toast.success('Vitrine salva com sucesso.');
    } catch (e) {
      toast.error(e.details?.join(' · ') || e.message);
    } finally {
      setBusy('');
    }
  };

  const submit = async () => {
    setBusy('submit');
    try {
      await portal.saveShowcase(token, buildPayload());
      const res = await portal.submit(token);
      setStatus(res?.status || 'in_review');
      toast.success('Vitrine enviada para revisão da Avante!');
    } catch (e) {
      toast.error(e.details?.join(' · ') || e.message);
    } finally {
      setBusy('');
    }
  };

  const upload = async (field, file) => {
    if (!file) return;
    if (!IMG_TYPES.includes(file.type)) return toast.error('Use apenas PNG, JPEG ou WebP (SVG não permitido).');
    if (file.size > MAX_IMG_BYTES) return toast.error('Imagem acima do limite de 5 MB.');
    setBusy(field);
    try {
      const dataBase64 = await fileToBase64(file);
      const res = await portal.uploadMedia(token, { field, mimeType: file.type, filename: file.name, dataBase64 });
      if (res?.id) {
        setMedia((m) => ({ ...m, id: res.id, [field]: res[field] || m[field] }));
      }
      toast.success(
        field === 'logo'
          ? 'Logo atualizada.'
          : 'Imagem enviada! Clique em "Salvar alterações" para aplicar o formato escolhido na vitrine.',
      );
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };

  if (loading) return <Loader2 className="h-5 w-5 animate-spin" />;

  const badge = (ratio, min) => (
    <span className={ratio >= min ? 'font-medium text-emerald-700' : 'font-medium text-red-700'}>
      {ratio.toFixed(2)}:1 {ratio >= min ? '✓ OK (WCAG AA)' : `✗ mínimo ${min}:1`}
    </span>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between rounded-lg bg-neutral-100 px-4 py-2 text-xs text-neutral-700">
        <span>Status atual da vitrine: <strong className="uppercase">{status}</strong></span>
        <span>Link: <strong>/v/{form.slug || 'sua-loja'}</strong></span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Nome da Sua Loja">
          <input className={inputCls} value={form.display_name} onChange={set('display_name')} placeholder="Ex.: Ana Boutique Íntima" />
        </Field>
        <Field label="Link (Slug)" hint={`Endereço da sua vitrine: /v/${form.slug || 'sua-loja'}`}>
          <input
            className={inputCls}
            value={form.slug}
            onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') }))}
            placeholder="ana-boutique"
          />
        </Field>
      </div>

      <Field label="Descrição da Loja">
        <textarea className={inputCls} rows={3} value={form.description} onChange={set('description')} />
      </Field>

      <fieldset className="space-y-3 rounded-lg border border-stone-400 p-4">
        <legend className="px-2 text-sm font-semibold">Cores da Sua Loja</legend>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {Object.keys(COLOR_LABELS).map((k) => (
            <Field key={k} label={COLOR_LABELS[k]}>
              <input
                type="color"
                className="h-10 w-full cursor-pointer rounded border border-stone-400"
                value={form.colors[k]}
                onChange={setColor(k)}
              />
            </Field>
          ))}
          <Field label="Rodapé">
            <input
              type="color"
              className="h-10 w-full cursor-pointer rounded border border-stone-400"
              value={form.footer_bg || '#22242a'}
              onChange={set('footer_bg')}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-medium text-neutral-600">Sugestões para o rodapé:</span>
          {FOOTER_BG_PRESETS.map((p) => {
            const active = (form.footer_bg || '#22242a').toLowerCase() === p.hex;
            return (
              <button
                key={p.hex}
                type="button"
                onClick={() => setForm((f) => ({ ...f, footer_bg: p.hex }))}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                  active
                    ? 'border-neutral-900 bg-neutral-900 text-white font-medium'
                    : 'border-stone-300 bg-white text-neutral-700 hover:border-stone-500'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-black/20"
                  style={{ backgroundColor: p.hex }}
                />
                {p.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-neutral-600">Contraste Texto × Fundo: {badge(contrast.text, 4.5)}</p>
        <p className="text-xs text-neutral-600">Contraste Cor Primária × Fundo: {badge(contrast.primary, 3.0)}</p>
      </fieldset>

      <fieldset className="space-y-3 rounded-lg border border-stone-400 p-4">
        <legend className="px-2 text-sm font-semibold">Estilo do Fundo da Vitrine</legend>
        <p className="text-xs text-neutral-600">
          Escolha se prefere o fundo liso (na cor selecionada acima) ou uma estampa decorativa suave atrás dos produtos.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {DROP_BG_PATTERNS.map((pat) => {
            const active = (form.bg_pattern || 'none') === pat.id;
            return (
              <button
                key={pat.id}
                type="button"
                onClick={() => setForm((f) => ({ ...f, bg_pattern: pat.id }))}
                aria-pressed={active}
                className={`group flex flex-col overflow-hidden rounded-xl border text-left transition ${
                  active
                    ? 'border-neutral-900 ring-2 ring-neutral-900/15 bg-stone-50 shadow-sm'
                    : 'border-stone-300 bg-white hover:border-stone-500'
                }`}
              >
                <div
                  className="relative h-24 w-full border-b border-stone-200"
                  style={{ backgroundColor: form.colors.background || '#ffffff' }}
                >
                  {pat.image ? (
                    <div
                      className="absolute inset-0"
                      style={{
                        backgroundImage: `url('${pat.image}')`,
                        backgroundRepeat: pat.mode === 'cover' ? 'no-repeat' : 'repeat',
                        backgroundSize: pat.mode === 'cover' ? 'cover' : '180px 180px',
                        backgroundPosition: 'center',
                        opacity: pat.mode === 'cover' ? 0.88 : 0.75,
                      }}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <span className="rounded-full border border-stone-300 bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
                        Liso
                      </span>
                    </div>
                  )}
                  {active && (
                    <span className="absolute right-2 top-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-neutral-900 text-white shadow">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
                <div className="p-2.5">
                  <p className="text-xs font-semibold text-neutral-900">{pat.label}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-neutral-600">{pat.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Layout">
          <select className={inputCls} value={form.layout} onChange={set('layout')}>
            <option value="grid-2">Grade 2 colunas</option>
            <option value="grid-3">Grade 3 colunas</option>
            <option value="editorial">Editorial (4 colunas)</option>
          </select>
        </Field>
        <Field label="Fonte">
          <select className={inputCls} value={form.font} onChange={set('font')}>
            {DROP_FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Borda">
          <select className={inputCls} value={form.radius} onChange={set('radius')}>
            <option value="sm">Pequena</option>
            <option value="md">Média</option>
            <option value="lg">Grande</option>
          </select>
        </Field>
      </div>

      {/* Prévia ao vivo da fonte escolhida */}
      <div className="rounded-lg border border-stone-300 bg-stone-50/80 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
          Prévia da letra selecionada
        </p>
        <p
          className="text-lg font-semibold leading-snug"
          style={{ fontFamily: selectedFont.heading, color: form.colors.primary || '#1a1a1a' }}
        >
          {form.display_name || 'Sua Boutique Íntima'} — Lingerie de alta costura selecionada com carinho.
        </p>
        <p
          className="mt-1 text-sm text-neutral-700"
          style={{ fontFamily: selectedFont.body }}
        >
          Peças delicadas, pensadas para realçar sua essência · a partir de R$ 49,90 em até 6x no cartão.
        </p>
      </div>

      <fieldset className="space-y-4 rounded-lg border border-stone-400 p-4">
        <legend className="px-2 text-sm font-semibold">Redes Sociais, Contato &amp; Localidade</legend>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="WhatsApp da Loja" hint="DDD + número (ex.: 22999999999)">
            <input className={inputCls} placeholder="22999999999" value={form.whatsapp} onChange={set('whatsapp')} />
          </Field>
          <Field label="Instagram" hint="Informe @perfil ou link completo">
            <input
              className={inputCls}
              placeholder="@sualoja ou https://instagram.com/sualoja"
              value={form.instagram}
              onChange={set('instagram')}
            />
          </Field>
          <Field label="Facebook" hint="Informe o link ou nome da página">
            <input
              className={inputCls}
              placeholder="https://facebook.com/sualoja"
              value={form.facebook}
              onChange={set('facebook')}
            />
          </Field>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <Field label="Cidade">
              <input className={inputCls} placeholder="Ex.: Teresópolis" value={form.city} onChange={set('city')} />
            </Field>
          </div>
          <Field label="UF">
            <input className={inputCls} maxLength={2} placeholder="RJ" value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value.toUpperCase() }))} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-5 rounded-lg border border-stone-400 p-4">
        <legend className="px-2 text-sm font-semibold">Logo &amp; Banners da Vitrine</legend>

        {/* Logo da Loja */}
        <div className="flex flex-col gap-3 rounded-lg border border-stone-300 bg-stone-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {showcaseMediaUrl(media, 'logo') ? (
              <img
                src={showcaseMediaUrl(media, 'logo')}
                alt="Logo atual"
                className="h-14 w-14 rounded-full border border-stone-300 object-cover bg-white shrink-0"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-dashed border-stone-400 bg-white text-[11px] text-stone-500 shrink-0">
                Logo
              </div>
            )}
            <div>
              <p className="text-sm font-semibold text-neutral-900">Logo da Sua Loja</p>
              <p className="text-xs text-neutral-600">Medida recomendada: 400 × 400 px (PNG, JPG ou WebP · até 2 MB)</p>
            </div>
          </div>
          <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-stone-400 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-stone-100 shrink-0">
            {busy === 'logo' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            <span>{media.logo ? 'Trocar Logo' : 'Enviar Logo'}</span>
            <input
              type="file"
              accept={IMG_TYPES.join(',')}
              className="hidden"
              onChange={(e) => {
                upload('logo', e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {/* Formato dos Banners */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-700">
            Formato dos Banners no Topo
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {BANNER_LAYOUT_OPTIONS.map((opt) => {
              const active = (form.banner_layout || 'single') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, banner_layout: opt.id }))}
                  aria-pressed={active}
                  className={`flex flex-col gap-2.5 rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-neutral-900 bg-stone-100/80 ring-2 ring-neutral-900/15 shadow-xs'
                      : 'border-stone-300 bg-white hover:border-stone-500'
                  }`}
                >
                  {/* Mini esquema visual do formato */}
                  <div className="h-14 w-full rounded-md border border-stone-200 bg-stone-50 p-1.5">
                    {opt.id === 'single' && (
                      <div className="h-full w-full rounded bg-stone-300/90" />
                    )}
                    {opt.id === 'double' && (
                      <div className="grid h-full w-full grid-cols-2 gap-1.5">
                        <div className="rounded bg-stone-300/90" />
                        <div className="rounded bg-stone-300/90" />
                      </div>
                    )}
                    {opt.id === 'mosaic' && (
                      <div className="grid h-full w-full grid-cols-3 gap-1.5">
                        <div className="col-span-2 rounded bg-stone-300/90" />
                        <div className="grid grid-rows-2 gap-1.5">
                          <div className="rounded bg-stone-300/90" />
                          <div className="rounded bg-stone-300/90" />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-neutral-900">{opt.title}</p>
                      <p className="text-[11px] text-neutral-600">{opt.subtitle}</p>
                    </div>
                    {active && (
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Slots de upload conforme o formato selecionado */}
        {(() => {
          const currentLayout =
            BANNER_LAYOUT_OPTIONS.find((o) => o.id === (form.banner_layout || 'single')) ||
            BANNER_LAYOUT_OPTIONS[0];
          const missing = currentLayout.slots.filter((s) => !media[s.field]);
          return (
            <div className="space-y-3">
              <div className={`grid gap-4 ${currentLayout.slots.length === 1 ? 'grid-cols-1' : currentLayout.slots.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
                {currentLayout.slots.map((slot) => {
                  const imgUrl = showcaseMediaUrl(media, slot.field);
                  return (
                    <div key={slot.field} className="flex flex-col justify-between gap-2.5 rounded-lg border border-stone-300 bg-white p-3">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-xs font-semibold text-neutral-900">{slot.label}</span>
                          <span className="rounded bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                            {slot.size}
                          </span>
                        </div>
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={slot.label}
                            className={`w-full ${slot.ratio} max-h-36 rounded-md border border-stone-200 object-cover bg-stone-100`}
                          />
                        ) : (
                          <div className={`flex w-full ${slot.ratio} max-h-36 items-center justify-center rounded-md border border-dashed border-stone-300 bg-stone-50 text-xs text-stone-500`}>
                            Nenhuma imagem enviada
                          </div>
                        )}
                      </div>
                      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-stone-400 bg-stone-50 px-3 py-2 text-xs font-semibold text-neutral-800 hover:bg-stone-200/70">
                        {busy === slot.field ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                        <span>{imgUrl ? 'Trocar imagem' : 'Enviar imagem'} (até 5 MB)</span>
                        <input
                          type="file"
                          accept={IMG_TYPES.join(',')}
                          className="hidden"
                          onChange={(e) => {
                            upload(slot.field, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
              {currentLayout.id !== 'single' && missing.length > 0 && (
                <p className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900" role="status">
                  Para exibir o formato <strong>{currentLayout.title}</strong> na vitrine, envie também:{' '}
                  <strong>{missing.map((s) => s.label).join(', ')}</strong>. Enquanto faltarem imagens, a vitrine exibe apenas os banners já enviados.
                </p>
              )}
            </div>
          );
        })()}
        <p className="text-xs text-neutral-600">
          Dica: após escolher o formato de banner acima, clique em <strong>Salvar alterações</strong> abaixo para ativar o novo layout na sua vitrine.
        </p>
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <button type="button" className={btnGhostCls} onClick={save} disabled={!!busy}>
          {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Salvar alterações
        </button>
        <button type="button" className={btnCls} onClick={submit} disabled={!!busy}>
          {busy === 'submit' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Enviar para Revisão
        </button>
      </div>

      {shippingOrigin && (
        <section className="rounded-xl border border-stone-400 bg-stone-100/80 p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
              <Lock className="h-4 w-4 text-stone-600" aria-hidden="true" />
              Origem de Expedição &amp; Cálculo de Frete (Fábrica Avante)
            </h3>
            <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-xs font-medium text-stone-700">
              Somente leitura
            </span>
          </div>
          <p className="mb-4 text-xs text-stone-600">
            Endereço oficial da fábrica Avante usado automaticamente como ponto de partida no cálculo do frete das vendas da sua vitrine. Gerenciado exclusivamente pela administração.
          </p>
          <div className="grid gap-3 sm:grid-cols-4">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-stone-600">CEP de Origem</span>
              <input
                readOnly
                disabled
                value={fmtOriginCep(shippingOrigin.origin_cep)}
                className="w-full cursor-not-allowed rounded-lg border border-stone-300 bg-stone-100 px-3 py-2 text-sm text-stone-600"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-medium text-stone-600">Cidade</span>
              <input
                readOnly
                disabled
                value={shippingOrigin.origin_city || ''}
                className="w-full cursor-not-allowed rounded-lg border border-stone-300 bg-stone-100 px-3 py-2 text-sm text-stone-600"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-stone-600">UF</span>
              <input
                readOnly
                disabled
                value={shippingOrigin.origin_state || ''}
                className="w-full cursor-not-allowed rounded-lg border border-stone-300 bg-stone-100 px-3 py-2 text-sm text-stone-600"
              />
            </label>
            <label className="block sm:col-span-4">
              <span className="mb-1 block text-xs font-medium text-stone-600">Endereço da fábrica</span>
              <input
                readOnly
                disabled
                value={shippingOrigin.origin_address || ''}
                className="w-full cursor-not-allowed rounded-lg border border-stone-300 bg-stone-100 px-3 py-2 text-sm text-stone-600"
              />
            </label>
          </div>
        </section>
      )}
    </div>
  );
}

const SCOPE_PRIORITY = ['variant', 'product', 'category', 'showcase'];
const SCOPE_TYPE_BADGE = {
  showcase: 'Vitrine inteira',
  category: 'Categoria',
  product: 'Produto',
  variant: 'Variante',
};

const FEE_PIX = 0.01;
const FEE_CARD = 0.05;

const computeNet = (sale, base, fee) => Math.round(sale * (1 - fee) - base);

const parseDecimal = (raw) => {
  const n = Number(String(raw ?? '').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

const calcSale = (base, type, rawInput) => {
  if (!rawInput || !String(rawInput).trim()) return null;
  if (type === 'fixed_price') {
    const c = toCents(rawInput);
    return Number.isFinite(c) && c > 0 ? c : null;
  }
  const pct = parseDecimal(rawInput);
  if (!Number.isFinite(pct) || pct < 0) return null;
  if (type === 'markup') return Math.round(base * (1 + pct / 100));
  if (type === 'margin') {
    if (pct >= 95) return null;
    return Math.round(base / (1 - pct / 100));
  }
  return null;
};

const toRuleValue = (type, rawInput) =>
  type === 'fixed_price' ? toCents(rawInput) : parseDecimal(rawInput) / 100;

const ruleSummary = (version) => {
  if (!version) return null;
  const { calculation_type: t, value } = version;
  if (t === 'markup') return `+${Number((Number(value) * 100).toFixed(2))}% sobre o custo da fábrica`;
  if (t === 'margin') return `${Number((Number(value) * 100).toFixed(2))}% de margem sobre a venda`;
  if (t === 'fixed_price') return `Preço fixo de ${fmtBRL(value)}`;
  return '—';
};

const activeVersion = (rule) => rule?.versions?.find((v) => v.status === 'active') ?? null;

const centsToInput = (c) => (Number(c || 0) / 100).toFixed(2).replace('.', ',');

const CATALOG_STATUS_FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'active', label: 'Publicados' },
  { id: 'hidden', label: 'Ocultos' },
];

function MethodCards({ value, onChange }) {
  return (
    <div className="grid gap-2.5 sm:grid-cols-3">
      {SIMPLE_METHODS.map((m) => {
        const on = value === m.key;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => onChange(m.key)}
            className={`rounded-xl border p-3 text-left transition ${
              on
                ? 'border-stone-900 bg-stone-900 text-white shadow-xs'
                : 'border-stone-300 bg-white text-stone-800 hover:border-stone-500'
            }`}
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              {on && <Check className="h-3.5 w-3.5 shrink-0" />} {m.title}
            </span>
            <span className={`mt-1 block text-xs leading-snug ${on ? 'text-stone-300' : 'text-stone-600'}`}>
              {m.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function PriceDrawer({ entry, token, onClose, onSaved }) {
  const { product: p, variants } = entry;
  const pr = variants?.[0]?.pricing;

  const [mode, setMode] = useState('fixed_price');
  const [raw, setRaw] = useState(pr ? centsToInput(pr.sale_price) : '');
  const [saving, setSaving] = useState(false);

  if (!pr) {
    return (
      <div className="rounded-b-xl border-t border-stone-300 bg-stone-100/80 px-4 py-3.5 text-xs text-stone-600">
        Esta peça ainda não possui custo Drop configurado pela administração.
      </div>
    );
  }

  const base = pr.base_price;
  const sale = calcSale(base, mode, raw);
  const netPix = sale != null ? computeNet(sale, base, FEE_PIX) : null;
  const netCard = sale != null ? computeNet(sale, base, FEE_CARD) : null;
  const belowFloor = sale != null && pr.floor_price > 0 && sale < pr.floor_price;
  const negativeCard = netCard != null && netCard < 0;
  const canSave = sale != null && !saving;

  const switchMode = (next) => {
    if (next === mode) return;
    setMode(next);
    setRaw(next === 'fixed_price' ? centsToInput(pr.sale_price) : '');
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await portal.createRule(token, {
        scope_type: 'product',
        scope_ref: p.id,
        calculation_type: mode,
        value: toRuleValue(mode, raw),
        activateNow: true,
      });
      toast.success(`Preço de "${p.name}" atualizado na sua vitrine!`);
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Não foi possível salvar o preço.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-b-xl border-t border-stone-300 bg-stone-100/80 px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-stone-300 bg-white p-0.5 text-xs font-medium">
          {[
            ['fixed_price', 'Preço Fixo (R$)'],
            ['markup', 'Acréscimo (%)'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => switchMode(k)}
              className={`rounded-md px-3 py-1.5 transition ${
                mode === k ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-stone-600">
          Custo Fábrica: <strong className="text-stone-700">{fmtBRL(base)}</strong>
          {pr.floor_price > 0 && <> · Piso: <strong className="text-stone-700">{fmtBRL(pr.floor_price)}</strong></>}
        </span>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="w-44">
          <Field label={mode === 'fixed_price' ? 'Preço final (R$)' : 'Acréscimo sobre o custo (%)'}>
            <input
              className={inputCls}
              inputMode="decimal"
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              placeholder={mode === 'fixed_price' ? '89,90' : '80'}
              autoFocus
            />
          </Field>
        </div>

        <div className="grid min-w-[260px] flex-1 grid-cols-3 gap-3 rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm">
          <div>
            <p className="text-[11px] text-stone-600">Preço ao cliente</p>
            <p className="font-semibold text-stone-900">{sale != null ? fmtBRL(sale) : '—'}</p>
          </div>
          <div>
            <p className="text-[11px] text-stone-600">Seu lucro PIX (-1%)</p>
            <p className={`font-semibold ${netPix != null && netPix < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
              {netPix != null ? fmtBRL(netPix) : '—'}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-stone-600">Seu lucro Cartão (-5%)</p>
            <p className={`font-semibold ${negativeCard ? 'text-red-600' : 'text-emerald-700'}`}>
              {netCard != null ? fmtBRL(netCard) : '—'}
            </p>
          </div>
        </div>
      </div>

      {(belowFloor || negativeCard) && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {belowFloor && `Atenção: abaixo do piso permitido (${fmtBRL(pr.floor_price)}). `}
          {negativeCard && 'Neste valor o lucro no cartão ficaria negativo. '}
          O sistema aplicará automaticamente o piso mínimo de segurança.
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" className={btnGhostCls} onClick={onClose} disabled={saving}>
          Cancelar
        </button>
        <button type="button" className={btnCls} onClick={save} disabled={!canSave}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Salvar preço
        </button>
      </div>
    </div>
  );
}

function ProductRow({ entry, token, isOpen, hasCustomRule, onToggleDrawer, onToggleStatus, togglingStatus, onSaved }) {
  const { product: p, publication, variants = [] } = entry;
  const active = publication?.status === 'active';
  const pr = variants[0]?.pricing;
  const netPix = pr ? computeNet(pr.sale_price, pr.base_price, FEE_PIX) : null;
  const netCard = pr ? computeNet(pr.sale_price, pr.base_price, FEE_CARD) : null;

  return (
    <li className={`rounded-xl border border-stone-300 bg-white transition hover:border-stone-400 ${!active ? 'opacity-80' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          {p.imagem_principal ? (
            <img
              src={p.imagem_principal}
              alt={p.name || 'Peça'}
              loading="lazy"
              className="h-[72px] w-14 shrink-0 rounded-lg border border-stone-300 object-cover object-top"
            />
          ) : (
            <div className="flex h-[72px] w-14 shrink-0 items-center justify-center rounded-lg border border-stone-300 bg-stone-100 text-stone-500">
              <Package className="h-5 w-5" />
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate text-sm font-semibold text-stone-900">{p.name}</p>
              {p.categoria_nome && (
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                  {p.categoria_nome}
                </span>
              )}
              {hasCustomRule && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                  <Tag className="h-2.5 w-2.5" /> Preço personalizado
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-500">
              {variants.length} {variants.length === 1 ? 'variação' : 'variações'}
            </p>
            {pr ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-stone-600">
                <span>Custo Drop: <strong className="text-stone-800">{fmtBRL(pr.base_price)}</strong></span>
                <span>Venda: <strong className="text-stone-900">{fmtBRL(pr.sale_price)}</strong></span>
                <span className={netPix < 0 ? 'font-semibold text-red-600' : 'font-semibold text-emerald-700'}>
                  Ganho est.: {fmtBRL(netPix)} (PIX)
                </span>
                <span className="text-stone-600">
                  / {fmtBRL(netCard)} (Cartão)
                </span>
              </div>
            ) : (
              <p className="text-xs text-stone-500">Sem preço Drop configurado ainda</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleDrawer}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              isOpen
                ? 'border-stone-900 bg-stone-900 text-white'
                : 'border-stone-400 bg-white text-stone-700 hover:border-stone-600 hover:bg-stone-100'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            Ajustar preço
          </button>
          <button
            type="button"
            disabled={togglingStatus}
            onClick={onToggleStatus}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
              active
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-stone-400 bg-white text-stone-600 hover:bg-stone-100'
            }`}
          >
            {togglingStatus ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : active ? (
              <Eye className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-stone-600" />
            )}
            {active ? 'Publicado' : 'Oculto'}
          </button>
        </div>
      </div>

      {isOpen && <PriceDrawer entry={entry} token={token} onClose={onToggleDrawer} onSaved={onSaved} />}
    </li>
  );
}

function MassRulesPanel({ token, items, rules, onSaved }) {
  const [scope, setScope] = useState('showcase');
  const [ref, setRef] = useState('');
  const [method, setMethod] = useState('markup');
  const [raw, setRaw] = useState('');
  const [sim, setSim] = useState(null);
  const [simulating, setSimulating] = useState(false);
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => {
    const map = new Map();
    items.forEach(({ product: p }) => {
      if (p?.categoria_id) map.set(p.categoria_id, p.categoria_nome || p.categoria_id);
    });
    return [...map].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [items]);

  const products = useMemo(
    () => items.map(({ product: p }) => ({ id: p.id, name: p.name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [items],
  );

  const variantOptions = useMemo(
    () =>
      items.flatMap(({ product: p, variants = [] }) =>
        variants.map((v) => ({
          id: v.id,
          productId: p.id,
          categoryId: p.categoria_id,
          name: `${p.name} — ${[v.cor, v.tamanho].filter(Boolean).join(' / ') || v.sku}`,
        })),
      ),
    [items],
  );

  const refOptions = scope === 'category' ? categories : scope === 'product' ? products : scope === 'variant' ? variantOptions : [];

  const refName = useCallback(
    (scopeType, scopeRef) => {
      if (scopeType === 'showcase') return 'Todas as peças da vitrine';
      const pool = scopeType === 'category' ? categories : scopeType === 'product' ? products : variantOptions;
      return pool.find((o) => o.id === scopeRef)?.name || 'Item do catálogo';
    },
    [categories, products, variantOptions],
  );

  const autoSimVariant = useMemo(() => {
    if (!variantOptions.length) return null;
    if (scope === 'variant' && ref) {
      return variantOptions.find((v) => v.id === ref) || variantOptions[0];
    }
    if (scope === 'product' && ref) {
      return variantOptions.find((v) => v.productId === ref) || variantOptions[0];
    }
    if (scope === 'category' && ref) {
      return variantOptions.find((v) => v.categoryId === ref) || variantOptions[0];
    }
    return variantOptions[0];
  }, [variantOptions, scope, ref]);

  const needsRef = scope !== 'showcase';
  const unit = SIMPLE_METHODS.find((m) => m.key === method)?.unit || '%';
  const parsed = parseDecimal(raw);
  const valueOk =
    method === 'fixed_price'
      ? toCents(raw) > 0
      : Number.isFinite(parsed) && parsed > 0 && !(method === 'margin' && parsed >= 95);
  const formOk = valueOk && (!needsRef || !!ref);

  const overrideRule = {
    scope_type: scope,
    ...(needsRef ? { scope_ref: ref } : {}),
    calculation_type: method,
    value: valueOk ? toRuleValue(method, raw) : 0,
  };

  const runSim = async () => {
    if (!formOk) return toast.error('Preencha o alvo e um valor válido antes de simular.');
    if (!autoSimVariant?.id) return toast.error('Nenhuma peça disponível no catálogo para simular.');
    setSimulating(true);
    try {
      const data = await portal.simulate(token, { variantId: String(autoSimVariant.id), overrideRule });
      setSim({ ...data, _sampleLabel: autoSimVariant.name });
    } catch (err) {
      toast.error(err?.message || 'Falha na simulação.');
    } finally {
      setSimulating(false);
    }
  };

  const save = async () => {
    if (!formOk) return toast.error('Preencha o alvo e um valor válido para salvar.');
    setSaving(true);
    try {
      await portal.createRule(token, { ...overrideRule, activateNow: true });
      toast.success('Regra salva e aplicada na sua vitrine!');
      setRaw('');
      setSim(null);
      await onSaved();
    } catch (err) {
      toast.error(err?.message || 'Não foi possível salvar a regra.');
    } finally {
      setSaving(false);
    }
  };

  const activeRules = useMemo(
    () =>
      rules
        .map((r) => ({ rule: r, version: activeVersion(r) }))
        .filter((x) => x.version)
        .sort((a, b) => SCOPE_PRIORITY.indexOf(a.rule.scope_type) - SCOPE_PRIORITY.indexOf(b.rule.scope_type)),
    [rules],
  );

  return (
    <div className="mt-4 space-y-5 border-t border-stone-300 pt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Aplicar regra em">
          <select
            className={inputCls}
            value={scope}
            onChange={(e) => {
              setScope(e.target.value);
              setRef('');
              setSim(null);
            }}
          >
            {SCOPES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </Field>
        {needsRef ? (
          <Field label={scope === 'category' ? 'Escolha a categoria' : scope === 'product' ? 'Escolha o produto' : 'Escolha a variante'}>
            <select className={inputCls} value={ref} onChange={(e) => setRef(e.target.value)}>
              <option value="">Selecione…</option>
              {refOptions.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          </Field>
        ) : (
          <div className="flex items-end">
            <p className="rounded-lg border border-stone-300 bg-stone-100 px-3 py-2 text-xs text-stone-600">
              Vale como padrão para todas as peças da sua vitrine, exceto onde existir preço personalizado.
            </p>
          </div>
        )}
      </div>

      <MethodCards value={method} onChange={(m) => { setMethod(m); setRaw(''); setSim(null); }} />

      <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr] sm:items-end">
        <Field label={method === 'fixed_price' ? 'Preço de venda (R$)' : `Valor (${unit})`}>
          <input
            className={`${inputCls} h-[42px]`}
            inputMode="decimal"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder={method === 'fixed_price' ? '89,90' : '80'}
          />
        </Field>
        <button
          type="button"
          className={`${btnGhostCls} h-[42px] w-full justify-center`}
          onClick={runSim}
          disabled={simulating || saving}
        >
          {simulating && <Loader2 className="h-4 w-4 animate-spin" />}
          Simular antes de salvar
        </button>
        <button
          type="button"
          className={`${btnCls} h-[42px] w-full justify-center`}
          onClick={save}
          disabled={saving || simulating}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Salvar e Ativar Regra
        </button>
      </div>

      {sim && (
        <div className="space-y-2.5 rounded-xl border border-stone-300 bg-stone-100 p-4">
          {sim._sampleLabel && (
            <p className="text-xs text-stone-600">
              Simulação na peça: <strong className="text-stone-800">{sim._sampleLabel}</strong>
            </p>
          )}
          <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <div><dt className="text-xs text-stone-600">Custo-base Drop</dt><dd className="font-semibold text-stone-900">{fmtBRL(sim.base_price)}</dd></div>
            <div><dt className="text-xs text-stone-600">Preço ao Cliente</dt><dd className="font-semibold text-stone-900">{fmtBRL(sim.sale_price)}</dd></div>
            <div><dt className="text-xs text-stone-600">Seu Lucro PIX (-1%)</dt><dd className="font-semibold text-emerald-700">{fmtBRL(computeNet(sim.sale_price, sim.base_price, FEE_PIX))}</dd></div>
            <div><dt className="text-xs text-stone-600">Seu Lucro Cartão (-5%)</dt><dd className="font-semibold text-emerald-700">{fmtBRL(computeNet(sim.sale_price, sim.base_price, FEE_CARD))}</dd></div>
          </dl>
          <p className="text-xs text-stone-600">
            Piso – Teto: <strong>{fmtBRL(sim.floor_price)} – {sim.ceiling_price ? fmtBRL(sim.ceiling_price) : 'Livre'}</strong> · Taxa do gateway (1% PIX / 5% Cartão sobre o total pago).
          </p>
          {sim.warnings?.length > 0 && (
            <p className="text-xs font-medium text-amber-800">Avisos: {sim.warnings.join(', ')}</p>
          )}
        </div>
      )}

      {/* Regras ativas */}
      <div className="space-y-2 border-t border-stone-300 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-700">
            <Tag className="h-3.5 w-3.5 text-stone-600" /> Minhas regras ativas
          </h4>
          <span className="text-[11px] text-stone-600">Prioridade: Variante &gt; Produto &gt; Categoria &gt; Vitrine inteira</span>
        </div>
        {activeRules.length === 0 ? (
          <p className="text-xs text-stone-600">Nenhuma regra personalizada ainda — usando o preço padrão recomendado.</p>
        ) : (
          <ul className="space-y-1.5">
            {activeRules.map(({ rule, version }) => (
              <li key={rule.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-300 bg-stone-100/80 px-3 py-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-stone-700 border border-stone-300">
                    {SCOPE_TYPE_BADGE[rule.scope_type] || rule.scope_type}
                  </span>
                  <span className="truncate font-medium text-stone-900">{refName(rule.scope_type, rule.scope_ref)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-stone-800">{ruleSummary(version)}</span>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">Ativa</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function CatalogAndPricingTab({ token }) {
  const [items, setItems] = useState([]);
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState(null);
  const [openDrawerId, setOpenDrawerId] = useState(null);
  const [massOpen, setMassOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const reloadAll = useCallback(async () => {
    try {
      const [catRes, rulesRes] = await Promise.all([
        portal.catalog(token),
        portal.pricing(token).catch(() => ({ rules: [] })),
      ]);
      setItems(catRes?.items || []);
      setRules(Array.isArray(rulesRes) ? rulesRes : rulesRes?.rules || rulesRes?.items || []);
    } catch (e) {
      toast.error(e.message || 'Erro ao carregar catálogo e preços.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { reloadAll(); }, [reloadAll]);

  const toggleStatus = async (entry) => {
    const productId = entry.product.id;
    const isActive = entry.publication?.status === 'active';
    const nextStatus = isActive ? 'hidden' : 'active';
    setPendingId(productId);
    try {
      const rec = await portal.setCatalog(token, { productId, status: nextStatus });
      setItems((prev) => prev.map((it) => (it.product.id === productId ? { ...it, publication: rec } : it)));
      toast.success(nextStatus === 'active' ? 'Produto publicado na sua vitrine' : 'Produto ocultado');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setPendingId(null);
    }
  };

  const activeRuleCount = useMemo(() => rules.filter((r) => activeVersion(r)).length, [rules]);
  const showcaseRule = useMemo(() => {
    const r = rules.find((x) => x.scope_type === 'showcase' && activeVersion(x));
    return r ? activeVersion(r) : null;
  }, [rules]);

  const customProductIds = useMemo(() => {
    const set = new Set();
    rules.forEach((r) => {
      if (r.scope_type === 'product' && activeVersion(r) && r.scope_ref) set.add(r.scope_ref);
    });
    return set;
  }, [rules]);

  const categories = useMemo(() => {
    const set = new Set();
    items.forEach((e) => {
      if (e.product?.categoria_nome) set.add(e.product.categoria_nome);
    });
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [items]);

  const publishedCount = useMemo(
    () => items.filter((e) => e.publication?.status === 'active').length,
    [items],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((e) => {
      const p = e.product || {};
      const active = e.publication?.status === 'active';
      if (statusFilter === 'active' && !active) return false;
      if (statusFilter === 'hidden' && active) return false;
      if (category !== 'all' && p.categoria_nome !== category) return false;
      if (q) {
        const hay = `${p.name || ''} ${p.categoria_nome || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, query, category, statusFilter]);

  const hasActiveFilters = query.trim() !== '' || category !== 'all' || statusFilter !== 'all';

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-stone-500" />
      </div>
    );
  }
  if (!items.length) return <p className="text-sm text-neutral-600">Salve sua vitrine primeiro para gerenciar o catálogo e os preços.</p>;

  return (
    <div className="space-y-5">
      {/* Bloco 1: Faixa compacta de regra geral da vitrine (expansível) */}
      <section className="rounded-xl border border-stone-300 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-700">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-600">Regra geral da vitrine</p>
              <p className="text-sm font-semibold text-stone-900">
                {showcaseRule ? ruleSummary(showcaseRule) : 'Usando preço padrão recomendado'}
              </p>
              <p className="text-xs text-stone-600">
                {activeRuleCount} {activeRuleCount === 1 ? 'regra ativa' : 'regras ativas'} · Clique em <strong>Ajustar preço</strong> em qualquer peça abaixo para personalizar individualmente.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMassOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-400 bg-stone-100 px-3.5 py-2 text-xs font-semibold text-stone-800 transition hover:border-stone-600 hover:bg-stone-100"
          >
            Configurar regra geral / por categoria
            {massOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        {massOpen && <MassRulesPanel token={token} items={items} rules={rules} onSaved={reloadAll} />}
      </section>

      {/* Bloco 2: Prateleira visual com filtros + edição inline de preço */}
      <div className="space-y-3 rounded-xl border border-stone-300 bg-stone-100/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-stone-600">
            <strong className="text-stone-900">{publishedCount}</strong> de{' '}
            <strong className="text-stone-900">{items.length}</strong> peças publicadas na sua vitrine
          </p>
          <div className="flex flex-wrap gap-1.5">
            {CATALOG_STATUS_FILTERS.map((f) => {
              const active = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`h-7 rounded-full border px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-400 bg-white text-stone-600 hover:border-stone-600'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar peça ou categoria no catálogo..."
              className="h-10 w-full rounded-lg border border-stone-400 bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-500 focus:border-stone-900 focus:outline-none"
            />
          </div>
          {categories.length > 0 && (
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 rounded-lg border border-stone-400 bg-white px-3 text-sm text-stone-800 focus:border-stone-900 focus:outline-none"
            >
              <option value="all">Todas as categorias</option>
              {categories.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-stone-300 bg-white px-6 py-10 text-center">
          <Package className="mx-auto mb-2.5 h-8 w-8 text-stone-300" />
          <p className="text-sm text-stone-600">Nenhuma peça encontrada com esses filtros.</p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => { setQuery(''); setCategory('all'); setStatusFilter('all'); }}
              className="mt-3 rounded-full border border-stone-400 px-4 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
            >
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((entry) => {
            const pid = entry.product.id;
            return (
              <ProductRow
                key={pid}
                entry={entry}
                token={token}
                isOpen={openDrawerId === pid}
                hasCustomRule={customProductIds.has(pid)}
                onToggleDrawer={() => setOpenDrawerId((cur) => (cur === pid ? null : pid))}
                onToggleStatus={() => toggleStatus(entry)}
                togglingStatus={pendingId === pid}
                onSaved={reloadAll}
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function DropPortalPage() {
  const token = pb.authStore.token;
  const [state, setState] = useState({ loading: true, applied: false, reseller: null, error: '' });
  const [tab, setTab] = useState('vitrine');

  const loadMe = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const d = await portal.me(token);
      setState({ loading: false, applied: !!d?.applied, reseller: d?.reseller || null, error: '' });
    } catch (e) {
      toast.error(e.message);
      setState({ loading: false, applied: false, reseller: null, error: e.message || 'Erro de conexão.' });
    }
  }, [token]);

  useEffect(() => { loadMe(); }, [loadMe]);

  if (state.loading) {
    return (
      <div className="min-h-screen bg-[#FCF9F5]">
        <div className="h-[88px] bg-[#121212]" />
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-neutral-600" />
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="min-h-screen bg-[#FCF9F5]">
        <div className="h-[88px] bg-[#121212]" />
        <div className="mx-auto max-w-lg px-4 py-16">
          <div className="space-y-4 rounded-2xl border border-stone-300 bg-white p-7 text-center shadow-md">
            <h1 className="font-serif text-xl font-semibold text-neutral-900">
              Não foi possível carregar seu painel agora
            </h1>
            <p className="text-sm text-neutral-600">{state.error}</p>
            <button type="button" onClick={loadMe} className={btnCls}>
              Tentar novamente
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!state.applied) {
    return (
      <div className="min-h-screen bg-[#FCF9F5]">
        <div className="bg-[#121212] pt-24 pb-10 text-white border-b border-[#c59b5f]/30">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#c59b5f]">
                Drop da Avante · Programa Oficial
              </p>
              <h1 className="mt-1.5 font-serif text-3xl font-semibold text-white md:text-4xl">
                Nosso Futuro, Seu Sucesso.
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-neutral-300">
                Construa sua própria marca online de moda íntima sem estoque, com atendimento humanizado e a qualidade de fábrica da Avante Lingerie.
              </p>
            </div>
            <Link
              to="/portal-revenda"
              className="inline-flex items-center gap-2 rounded-md border border-[#c59b5f]/50 bg-white/5 px-4 py-2 text-sm font-medium text-[#e5c998] hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" /> Voltar ao Atacado
            </Link>
          </div>
        </div>
        <div className="mx-auto max-w-5xl px-4 py-10">
          <ApplyForm token={token} onDone={loadMe} />
        </div>
      </div>
    );
  }

  if (state.reseller?.status !== 'approved' || !state.reseller?.drop_enabled) {
    return (
      <div className="min-h-screen bg-[#FCF9F5]">
        <div className="bg-[#121212] pt-24 pb-8 text-white border-b border-[#c59b5f]/30">
          <div className="mx-auto max-w-5xl px-4">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#c59b5f]">
              Drop da Avante · Acompanhamento
            </p>
            <h1 className="mt-1 font-serif text-2xl font-semibold text-white md:text-3xl">
              Nosso Futuro, Seu Sucesso.
            </h1>
          </div>
        </div>
        <div className="mx-auto max-w-5xl px-4 py-12">
          <StatusCard reseller={state.reseller} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FCF9F5]">
      <div className="bg-[#121212] pt-24 pb-8 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#c59b5f]">Área Exclusiva da Parceira</p>
            <h1 className="mt-1 font-serif text-2xl font-semibold text-white md:text-3xl">Minha Vitrine — Drop da Avante</h1>
            <p className="mt-1 text-sm text-neutral-300">Personalize sua loja, escolha seu catálogo, acompanhe vendas, carteira e políticas oficiais.</p>
          </div>
          <Link to="/portal-revenda" className="inline-flex items-center gap-2 rounded-md border border-[#c59b5f]/50 bg-white/5 px-4 py-2 text-sm font-medium text-[#e5c998] hover:bg-white/10">
            <ArrowLeft className="h-4 w-4" /> Voltar ao Atacado
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <div className="grid grid-cols-2 gap-2.5 border-b border-stone-400 pb-3 sm:grid-cols-5">
          {[
            { id: 'vitrine', label: 'Minha Vitrine' },
            { id: 'catalogo', label: 'Catálogo & Preços' },
            { id: 'vendas', label: 'Minhas Vendas' },
            { id: 'carteira', label: 'Carteira & Saques' },
            { id: 'politicas', label: 'Políticas & FAQ' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`w-full rounded-lg border px-3 py-2.5 text-center text-sm font-medium transition-colors last:col-span-2 sm:last:col-span-1 ${
                tab === t.id
                  ? 'border-[#a98048] bg-[#121212] text-[#e5c998] shadow-sm'
                  : 'border-stone-400 bg-white text-stone-700 hover:bg-stone-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-stone-400 bg-white p-6 shadow-md">
          {tab === 'vitrine' && <ShowcaseTab token={token} />}
          {tab === 'catalogo' && <CatalogAndPricingTab token={token} />}
          {tab === 'vendas' && <OrdersTab token={token} />}
          {tab === 'carteira' && <WalletTab token={token} />}
          {tab === 'politicas' && <DropPoliciesFaqTab />}
        </div>
      </div>
    </div>
  );
}
