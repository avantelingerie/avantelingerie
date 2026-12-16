import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Check, Eye, EyeOff, Loader2, Lock, Send, Upload } from 'lucide-react';
import pb from '@/lib/pocketbaseClient.js';
import { portal, fmtBRL, toCents, fileToBase64 } from '@/lib/dropApi.js';
import DropPoliciesFaqTab from './DropPoliciesFaqTab.jsx';
import { WalletTab, OrdersTab } from './DropWalletAndOrdersTabs.jsx';

const IMG_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_IMG_BYTES = 5 * 1024 * 1024;

const DEFAULT_SHOWCASE = {
  display_name: '',
  slug: '',
  description: '',
  colors: { primary: '#7a1f3d', accent: '#c9a45c', background: '#ffffff', text: '#1a1a1a' },
  layout: 'grid-2',
  font: 'sans-modern',
  radius: 'md',
  whatsapp: '',
  city: '',
  state: '',
};

const COLOR_LABELS = {
  primary: 'Primária',
  accent: 'Destaque',
  background: 'Fundo',
  text: 'Texto',
};

const METHODS = [
  { value: 'markup', label: 'Acréscimo (Markup)', hint: 'Venda = Custo × (1 + %)' },
  { value: 'margin', label: 'Margem Bruta', hint: 'Venda = Custo ÷ (1 − %)' },
  { value: 'fixed_price', label: 'Preço Fixo (R$)', hint: 'Você define o valor final' },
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
  'w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-800';
const btnCls =
  'inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50';
const btnGhostCls =
  'inline-flex items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-100 disabled:opacity-50';

function Field({ label, children, hint }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-neutral-700">{label}</span>
      {children}
      {hint && <span className="block text-xs text-neutral-500">{hint}</span>}
    </label>
  );
}

function ApplyForm({ token, onDone }) {
  const [form, setForm] = useState({ person_type: 'PF', full_name: '', legal_name: '', document: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await portal.apply(token, form);
      toast.success('Candidatura enviada! Aguarde a análise.');
      onDone();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-lg space-y-4 rounded-xl border bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold text-neutral-900">Candidatar-se ao Drop da Avante</h1>
      <p className="text-sm text-neutral-600">
        Venda peças da Avante com sua própria vitrine, marca, logo, banner e margem de lucro.
      </p>
      <Field label="Tipo de pessoa">
        <select className={inputCls} value={form.person_type} onChange={set('person_type')}>
          <option value="PF">Pessoa Física</option>
          <option value="PJ">Pessoa Jurídica</option>
        </select>
      </Field>
      <Field label="Nome completo">
        <input className={inputCls} required value={form.full_name} onChange={set('full_name')} />
      </Field>
      {form.person_type === 'PJ' && (
        <Field label="Razão social">
          <input className={inputCls} required value={form.legal_name} onChange={set('legal_name')} />
        </Field>
      )}
      <Field label={form.person_type === 'PJ' ? 'CNPJ' : 'CPF'}>
        <input className={inputCls} required value={form.document} onChange={set('document')} />
      </Field>
      <button type="submit" className={btnCls} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        Enviar candidatura
      </button>
    </form>
  );
}

function StatusCard({ reseller }) {
  const map = {
    pending: 'Sua candidatura está em análise pela equipe da Avante.',
    rejected: 'Sua candidatura não foi aprovada neste momento.',
    suspended: 'Seu acesso ao Drop está temporariamente suspenso.',
    approved: 'Aprovada, porém o Drop ainda não foi habilitado para a sua conta.',
  };
  const reason = reseller.rejection_reason;
  return (
    <div className="mx-auto max-w-lg space-y-3 rounded-xl border bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold text-neutral-900">Status da candidatura Drop</h1>
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">{reseller.status}</p>
      <p className="text-sm text-neutral-700">{map[reseller.status] || 'Status em atualização.'}</p>
      {reason && <p className="rounded bg-neutral-100 p-3 text-sm text-neutral-800">Motivo: {reason}</p>}
      <Link to="/portal-revenda" className="inline-flex items-center gap-1 text-sm font-medium underline">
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
          layout: tj.layout || DEFAULT_SHOWCASE.layout,
          font: tj.font || DEFAULT_SHOWCASE.font,
          radius: tj.radius || DEFAULT_SHOWCASE.radius,
          whatsapp: cj.whatsapp || '',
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
    },
    contact_json: {
      whatsapp: form.whatsapp,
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
      await portal.uploadMedia(token, { field, mimeType: file.type, filename: file.name, dataBase64 });
      toast.success(field === 'logo' ? 'Logo atualizada.' : 'Banner atualizado.');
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

      <fieldset className="space-y-3 rounded-lg border p-4">
        <legend className="px-2 text-sm font-semibold">Cores da Sua Loja</legend>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Object.keys(COLOR_LABELS).map((k) => (
            <Field key={k} label={COLOR_LABELS[k]}>
              <input
                type="color"
                className="h-10 w-full cursor-pointer rounded border"
                value={form.colors[k]}
                onChange={setColor(k)}
              />
            </Field>
          ))}
        </div>
        <p className="text-xs text-neutral-600">Contraste Texto × Fundo: {badge(contrast.text, 4.5)}</p>
        <p className="text-xs text-neutral-600">Contraste Cor Primária × Fundo: {badge(contrast.primary, 3.0)}</p>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Layout">
          <select className={inputCls} value={form.layout} onChange={set('layout')}>
            <option value="grid-2">Grade 2 colunas</option>
            <option value="grid-3">Grade 3 colunas</option>
            <option value="editorial">Editorial</option>
          </select>
        </Field>
        <Field label="Fonte">
          <select className={inputCls} value={form.font} onChange={set('font')}>
            <option value="serif-classic">Serifada clássica</option>
            <option value="sans-modern">Sem serifa moderna</option>
            <option value="display">Display</option>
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

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="WhatsApp da Loja">
          <input className={inputCls} placeholder="22999999999" value={form.whatsapp} onChange={set('whatsapp')} />
        </Field>
        <Field label="Cidade">
          <input className={inputCls} value={form.city} onChange={set('city')} />
        </Field>
        <Field label="UF">
          <input className={inputCls} maxLength={2} value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value.toUpperCase() }))} />
        </Field>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {['logo', 'banner'].map((field) => (
          <label key={field} className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed p-4 hover:bg-neutral-50">
            {busy === field ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
            <span className="text-sm">
              {field === 'logo' ? 'Enviar Logo da Loja (até 2 MB)' : 'Enviar Banner da Loja (até 5 MB)'}
            </span>
            <input
              type="file"
              accept={IMG_TYPES.join(',')}
              className="hidden"
              onChange={(e) => {
                upload(field, e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        ))}
      </div>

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
        <section className="rounded-xl border border-stone-300 bg-stone-50/70 p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
              <Lock className="h-4 w-4 text-stone-500" aria-hidden="true" />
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
              <span className="mb-1 block text-xs font-medium text-stone-500">CEP de Origem</span>
              <input
                readOnly
                disabled
                value={fmtOriginCep(shippingOrigin.origin_cep)}
                className="w-full cursor-not-allowed rounded-lg border border-stone-200 bg-stone-100 px-3 py-2 text-sm text-stone-600"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-medium text-stone-500">Cidade</span>
              <input
                readOnly
                disabled
                value={shippingOrigin.origin_city || ''}
                className="w-full cursor-not-allowed rounded-lg border border-stone-200 bg-stone-100 px-3 py-2 text-sm text-stone-600"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-stone-500">UF</span>
              <input
                readOnly
                disabled
                value={shippingOrigin.origin_state || ''}
                className="w-full cursor-not-allowed rounded-lg border border-stone-200 bg-stone-100 px-3 py-2 text-sm text-stone-600"
              />
            </label>
            <label className="block sm:col-span-4">
              <span className="mb-1 block text-xs font-medium text-stone-500">Endereço da fábrica</span>
              <input
                readOnly
                disabled
                value={shippingOrigin.origin_address || ''}
                className="w-full cursor-not-allowed rounded-lg border border-stone-200 bg-stone-100 px-3 py-2 text-sm text-stone-600"
              />
            </label>
          </div>
        </section>
      )}
    </div>
  );
}

function CatalogTab({ token }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(null);

  const load = useCallback(async () => {
    try {
      const d = await portal.catalog(token);
      setItems(d?.items || []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const toggle = async (entry) => {
    const productId = entry.product.id;
    const isActive = entry.publication?.status === 'active';
    const nextStatus = isActive ? 'hidden' : 'active';
    setPending(productId);
    try {
      const rec = await portal.setCatalog(token, { productId, status: nextStatus });
      setItems((prev) => prev.map((it) => (it.product.id === productId ? { ...it, publication: rec } : it)));
      toast.success(nextStatus === 'active' ? 'Produto publicado na sua vitrine' : 'Produto ocultado');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setPending(null);
    }
  };

  if (loading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (!items.length) return <p className="text-sm text-neutral-600">Salve sua vitrine primeiro para gerenciar o catálogo.</p>;

  return (
    <ul className="divide-y rounded-lg border bg-white">
      {items.map((entry) => {
        const active = entry.publication?.status === 'active';
        const firstVar = entry.variants?.[0];
        return (
          <li key={entry.product.id} className="flex items-center justify-between gap-4 p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-neutral-900">{entry.product.name}</p>
              <p className="text-xs text-neutral-500">
                {firstVar?.pricing
                  ? `Custo Drop: ${fmtBRL(firstVar.pricing.base_price)} · Venda atual: ${fmtBRL(firstVar.pricing.sale_price)}`
                  : `${entry.variants?.length || 0} variações`}
              </p>
            </div>
            <button
              type="button"
              className={btnGhostCls}
              disabled={pending === entry.product.id}
              onClick={() => toggle(entry)}
            >
              {active ? <Eye className="h-4 w-4 text-emerald-700" /> : <EyeOff className="h-4 w-4 text-neutral-500" />}
              {active ? 'Publicado' : 'Oculto'}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function PricingTab({ token }) {
  const [items, setItems] = useState([]);
  const [scope, setScope] = useState('showcase');
  const [method, setMethod] = useState('markup');
  const [value, setValue] = useState('');
  const [targetId, setTargetId] = useState('');
  const [simVariant, setSimVariant] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    portal.catalog(token).then((d) => setItems(d?.items || [])).catch((e) => toast.error(e.message));
  }, [token]);

  const allVariants = useMemo(
    () =>
      items.flatMap((it) =>
        (it.variants || []).map((v) => ({
          id: v.id,
          label: `${it.product.name} — ${v.cor || ''} ${v.tamanho || ''} (${v.sku})`,
        })),
      ),
    [items],
  );

  const buildRule = () => {
    const num = Number(String(value).replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) throw new Error('Informe um valor válido.');
    if (method === 'margin' && num >= 95) throw new Error('A margem bruta deve ser menor que 95%.');
    const rule = {
      scope_type: scope,
      calculation_type: method,
      value: method === 'fixed_price' ? toCents(value) : num / 100,
      activateNow: true,
    };
    if (scope !== 'showcase') {
      if (!targetId.trim()) throw new Error('Informe o alvo (categoria, produto ou variante).');
      rule.scope_ref = targetId.trim();
    }
    return rule;
  };

  const simulate = async () => {
    setBusy('sim');
    try {
      if (!simVariant) throw new Error('Escolha uma variante para simular.');
      const overrideRule = buildRule();
      setResult(await portal.simulate(token, { variantId: simVariant, overrideRule }));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };

  const save = async () => {
    setBusy('save');
    try {
      await portal.createRule(token, buildRule());
      toast.success('Regra de preço salva e ativada!');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };

  const cur = METHODS.find((m) => m.value === method);
  const isFixed = method === 'fixed_price';
  const warnings = result?.warnings || [];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Aplicar regra em">
          <select className={inputCls} value={scope} onChange={(e) => setScope(e.target.value)}>
            {SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </Field>
        {scope !== 'showcase' && (
          <Field label={scope === 'category' ? 'ID da Categoria' : scope === 'product' ? 'ID do Produto' : 'ID da Variante'}>
            <input className={inputCls} value={targetId} onChange={(e) => setTargetId(e.target.value)} />
          </Field>
        )}
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-neutral-800">Método de precificação</legend>
        <div className="grid gap-3 md:grid-cols-3">
          {METHODS.map((m) => (
            <label
              key={m.value}
              className={`cursor-pointer rounded-lg border p-3 text-sm ${method === m.value ? 'border-neutral-900 bg-neutral-50' : 'bg-white'}`}
            >
              <input type="radio" name="method" className="mr-2" checked={method === m.value} onChange={() => setMethod(m.value)} />
              <span className="font-medium">{m.label}</span>
              <span className="mt-1 block text-xs text-neutral-600">{m.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label={isFixed ? 'Preço de venda (R$)' : `${cur.label} (%)`} hint={cur.hint}>
          <input className={inputCls} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={isFixed ? '99,90' : '50'} />
        </Field>
        <Field label="Variante para simulação ao vivo">
          <select className={inputCls} value={simVariant} onChange={(e) => setSimVariant(e.target.value)}>
            <option value="">Selecione uma peça…</option>
            {allVariants.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select>
        </Field>
      </div>

      <div className="flex flex-wrap gap-3">
        <button type="button" className={btnGhostCls} onClick={simulate} disabled={!!busy}>
          {busy === 'sim' && <Loader2 className="h-4 w-4 animate-spin" />}
          Simular antes de salvar
        </button>
        <button type="button" className={btnCls} onClick={save} disabled={!!busy}>
          {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Salvar e Ativar Regra
        </button>
      </div>

      {result && (
        <div className="space-y-3 rounded-lg border bg-neutral-50 p-4">
          <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <div><dt className="text-xs text-neutral-500">Custo-base Drop</dt><dd className="font-semibold">{fmtBRL(result.base_price)}</dd></div>
            <div><dt className="text-xs text-neutral-500">Preço de Venda</dt><dd className="font-semibold text-neutral-900">{fmtBRL(result.sale_price)}</dd></div>
            <div><dt className="text-xs text-neutral-500">Lucro Est. no PIX (-1%)</dt><dd className="font-semibold text-emerald-700">{fmtBRL(result.result_amount - Math.round(result.sale_price * 0.01))}</dd></div>
            <div><dt className="text-xs text-neutral-500">Lucro Est. no Cartão (-5%)</dt><dd className="font-semibold text-emerald-700">{fmtBRL(result.result_amount - Math.round(result.sale_price * 0.05))}</dd></div>
          </dl>
          <p className="text-xs text-neutral-500">
            Piso – Teto: <strong>{fmtBRL(result.floor_price)} – {result.ceiling_price ? fmtBRL(result.ceiling_price) : 'Livre'}</strong> · Taxa do gateway (1% PIX / 5% Cartão sobre o total pago).
          </p>
          {warnings.length > 0 && (
            <p className="text-xs font-medium text-amber-800">Avisos: {warnings.join(', ')}</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function DropPortalPage() {
  const token = pb.authStore.token;
  const [state, setState] = useState({ loading: true, applied: false, reseller: null });
  const [tab, setTab] = useState('vitrine');

  const loadMe = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    try {
      const d = await portal.me(token);
      setState({ loading: false, applied: !!d?.applied, reseller: d?.reseller || null });
    } catch (e) {
      toast.error(e.message);
      setState({ loading: false, applied: false, reseller: null });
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

  if (!state.applied) {
    return (
      <div className="min-h-screen bg-[#FCF9F5]">
        <div className="h-[88px] bg-[#121212]" />
        <div className="mx-auto max-w-4xl px-4 py-12"><ApplyForm token={token} onDone={loadMe} /></div>
      </div>
    );
  }

  if (state.reseller?.status !== 'approved' || !state.reseller?.drop_enabled) {
    return (
      <div className="min-h-screen bg-[#FCF9F5]">
        <div className="h-[88px] bg-[#121212]" />
        <div className="mx-auto max-w-4xl px-4 py-12"><StatusCard reseller={state.reseller} /></div>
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
        <div className="flex flex-wrap gap-2 border-b border-stone-300 pb-3">
          {[
            { id: 'vitrine', label: 'Minha Vitrine' },
            { id: 'catalogo', label: 'Meu Catálogo' },
            { id: 'precos', label: 'Meus Preços & Simulador' },
            { id: 'vendas', label: 'Minhas Vendas' },
            { id: 'carteira', label: 'Carteira & Saques' },
            { id: 'politicas', label: 'Políticas & FAQ' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                tab === t.id
                  ? 'border-[#a98048] bg-[#121212] text-[#e5c998] shadow-sm'
                  : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-stone-300 bg-white p-6 shadow-sm">
          {tab === 'vitrine' && <ShowcaseTab token={token} />}
          {tab === 'catalogo' && <CatalogTab token={token} />}
          {tab === 'precos' && <PricingTab token={token} />}
          {tab === 'vendas' && <OrdersTab token={token} />}
          {tab === 'carteira' && <WalletTab token={token} />}
          {tab === 'politicas' && <DropPoliciesFaqTab />}
        </div>
      </div>
    </div>
  );
}
