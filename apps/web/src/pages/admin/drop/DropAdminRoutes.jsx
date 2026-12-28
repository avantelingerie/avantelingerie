import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { Loader2, Users, Store, Percent, Check, X, Pause, Play, Wallet, Truck, Sliders, Shield, Trophy, Globe, Image as ImageIcon } from 'lucide-react';
import { adminPb } from '@/context/AdminAuthContext.jsx';
import { admin, fmtBRL, toCents } from '@/lib/dropApi.js';
import { FinancePayoutsTab, LogisticsOrdersTab, SettingsTab, AuditTab } from './DropAdminFinance.jsx';
import DropAdminRankingTab from './DropAdminRankingTab.jsx';
import DropAdminDomainsTab from './DropAdminDomainsTab.jsx';
import DropAdminBannersTab from './DropAdminBannersTab.jsx';

const card = 'bg-white border border-stone-300 dark:bg-zinc-900 dark:border-zinc-800 rounded-xl p-4 text-stone-900 dark:text-white shadow-sm';
const input = 'w-full rounded-lg border border-stone-400/90 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-stone-900 placeholder-stone-500 dark:text-white dark:placeholder-zinc-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#c59b5f]';
const btn = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors disabled:opacity-50';
const btnGold = `${btn} bg-[#c59b5f] border-[#c59b5f] text-black hover:opacity-90`;
const btnGhost = `${btn} border-stone-400 text-stone-800 hover:bg-stone-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800`;
const th = 'text-left text-xs uppercase tracking-wide font-semibold text-stone-700 bg-stone-100 border-b border-stone-300 dark:bg-transparent dark:border-transparent dark:font-normal dark:text-zinc-400 px-3 py-2';
const td = 'px-3 py-2 text-sm border-t border-stone-200/90 dark:border-zinc-800 group-hover:bg-[#FCF9F5] dark:group-hover:bg-transparent';

const adminToken = () => adminPb.authStore.token;

function useList(loader, deps) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    try {
      const d = await loader(adminToken());
      if (my !== seq.current) return;
      setRows(d?.items || d?.resellers || d?.showcases || d?.rules || (Array.isArray(d) ? d : []));
      setMeta(d && !Array.isArray(d) ? d : null);
    } catch (e) {
      if (my === seq.current) toast.error(e.message);
    } finally {
      if (my === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { rows, meta, loading, reload };
}

const STATUS_LABEL = {
  pending: 'Pendente',
  approved: 'Aprovada',
  rejected: 'Rejeitada',
  suspended: 'Suspensa',
  published: 'Publicada',
  in_review: 'Em revisão',
  paused: 'Pausada',
  active: 'Ativa',
  cancelled: 'Cancelada',
  draft: 'Rascunho',
};

const StatusBadge = ({ value }) => {
  const tone = {
    approved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    published: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    active: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    pending: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    in_review: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    rejected: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
    suspended: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
    cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  }[value] || 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300';
  return <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${tone}`}>{STATUS_LABEL[value] || value || '—'}</span>;
};

const askReason = (label) => {
  const r = window.prompt(`${label} — informe o motivo:`);
  return r && r.trim() ? r.trim() : null;
};

function StoreHistoryBadge({ hasPaidOrder, count }) {
  if (hasPaidOrder === null) {
    return (
      <span
        className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
        title="Não foi possível consultar o histórico de pedidos"
      >
        Histórico indisponível
      </span>
    );
  }
  if (hasPaidOrder) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
        title="Possui compras pagas na loja Avante"
      >
        <span aria-hidden="true">✓</span>
        Já comprou na Avante ({count} pedido{count === 1 ? '' : 's'})
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs font-medium text-stone-600 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-400">
      Sem compra anterior
    </span>
  );
}

function Resellers() {
  const [status, setStatus] = useState('');
  const [buyerFilter, setBuyerFilter] = useState('');
  const [search, setSearch] = useState('');
  const [syncingB2b, setSyncingB2b] = useState(false);
  const { rows, meta, loading, reload } = useList(
    (t) => admin.resellers(t, status, { buyer: buyerFilter, perPage: 500 }),
    [status, buyerFilter],
  );

  const summary = meta?.summary || {
    total: rows.length,
    paid: rows.filter((r) => r.has_paid_order === true).length,
    unpaid: rows.filter((r) => r.has_paid_order === false).length,
    unavailable: rows.filter((r) => r.has_paid_order === null).length,
  };

  const q = search.trim().toLowerCase();
  const filteredRows = rows
    .filter((r) => {
      if (!q) return true;
      const hay = `${r.full_name || ''} ${r.legal_name || ''} ${r.document_last4 || ''}`.toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => Number(b.has_paid_order === true) - Number(a.has_paid_order === true) || (b.paid_orders_count || 0) - (a.paid_orders_count || 0));

  const hasActiveFilter = !!(status || buyerFilter || q);
  const clearFilters = () => { setStatus(''); setBuyerFilter(''); setSearch(''); };

  const handleSyncB2b = async () => {
    setSyncingB2b(true);
    try {
      const r = await admin.syncB2b(adminToken());
      const failNote = r.failed?.length ? ` (${r.failed.length} com erro)` : '';
      toast.success(`Sincronizado: ${r.created} atacadista(s) adicionada(s) à fila (${r.alreadyExists} já estavam na lista)${failNote}.`);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSyncingB2b(false);
    }
  };

  const decide = async (r, decision) => {
    const reason = askReason(decision);
    if (!reason) return;
    try {
      await admin.decide(adminToken(), r.id, { decision, reason, drop_enabled: decision === 'approve' });
      toast.success('Decisão registrada na auditoria');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const unlockTerms = async (r) => {
    const reason = askReason('Desbloquear Termos');
    if (!reason) return;
    try {
      await admin.unlockTerms(adminToken(), r.id, { reason });
      toast.success('Termos desbloqueados! A parceira precisará ler e aceitar novamente.');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Revendedoras ({summary.total})</h2>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            ✓ {summary.paid} já compraram
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border border-zinc-500/25">
            {summary.unpaid} sem compra
          </span>
          {summary.unavailable > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              {summary.unavailable} histórico indisponível
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            className={`${input} !w-56`}
            placeholder="Buscar nome ou final do documento..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            disabled={syncingB2b}
            onClick={handleSyncB2b}
            className={btnGhost}
            title="Importa todas as clientes já aprovadas no Atacado B2B para a fila de pendentes do Drop"
          >
            {syncingB2b ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            Importar Atacadistas B2B
          </button>
          <select className={`${input} !w-auto`} value={buyerFilter} onChange={(e) => setBuyerFilter(e.target.value)}>
            <option value="">Histórico: Todos ({summary.total})</option>
            <option value="paid">Somente quem já comprou na Avante ({summary.paid})</option>
            <option value="unpaid">Somente sem compra anterior ({summary.unpaid})</option>
          </select>
          <select className={`${input} !w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Status: Todos</option>
            <option value="pending">Pendentes</option>
            <option value="approved">Aprovadas</option>
            <option value="rejected">Rejeitadas</option>
            <option value="suspended">Suspensas</option>
          </select>
        </div>
      </div>
      {loading ? <Loader2 className="w-5 h-5 animate-spin text-[#c59b5f]" /> : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Nome</th>
                <th className={th}>Doc (final)</th>
                <th className={th}>Tipo</th>
                <th className={th}>Histórico na Loja (compradoras primeiro)</th>
                <th className={th}>Termos</th>
                <th className={th}>Status</th>
                <th className={th}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 && (
                <tr>
                  <td className={td} colSpan={7}>
                    {hasActiveFilter ? (
                      <span>
                        Nenhuma revendedora encontrada para esses filtros.{' '}
                        <button type="button" className="underline font-medium text-[#c59b5f] hover:opacity-80" onClick={clearFilters}>
                          Limpar filtros
                        </button>
                      </span>
                    ) : (
                      'Nenhuma revendedora cadastrada.'
                    )}
                  </td>
                </tr>
              )}
              {filteredRows.map((r) => (
                <tr key={r.id} className="group hover:bg-[#FCF9F5] dark:hover:bg-transparent">
                  <td className={td}>{r.full_name || r.legal_name}</td>
                  <td className={td}>{r.document_last4 ? `••••${r.document_last4}` : '—'}</td>
                  <td className={td}>{r.person_type}</td>
                  <td className={td}><StoreHistoryBadge hasPaidOrder={r.has_paid_order} count={r.paid_orders_count || 0} /></td>
                  <td className={td}>
                    {r.terms_locked && r.terms_accepted_version ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        title={r.terms_accepted_at ? `Aceito em ${new Date(r.terms_accepted_at).toLocaleString('pt-BR')}` : 'Termos aceitos'}
                      >
                        ✓ Aceito ({r.terms_accepted_version})
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                        Pendente
                      </span>
                    )}
                  </td>
                  <td className={td}><StatusBadge value={r.status} /></td>
                  <td className={`${td} flex gap-1.5 flex-wrap`}>
                    <button className={btnGold} onClick={() => decide(r, 'approve')}><Check className="w-3 h-3" />Aprovar</button>
                    <button className={btnGhost} onClick={() => decide(r, 'reject')}><X className="w-3 h-3" />Rejeitar</button>
                    <button className={btnGhost} onClick={() => decide(r, 'suspend')}><Pause className="w-3 h-3" />Suspender</button>
                    {r.terms_locked && (
                      <button className={btnGhost} onClick={() => unlockTerms(r)} title="Desbloqueia os Termos para exigir novo aceite">
                        Desbloquear Termos
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Showcases() {
  const [status, setStatus] = useState('');
  const { rows, loading, reload } = useList((t) => admin.showcases(t, status), [status]);

  const moderate = async (s, action) => {
    const reason = action === 'publish' ? 'Aprovada na moderação' : askReason(action);
    if (!reason) return;
    try {
      await admin.moderate(adminToken(), s.id, { action, reason });
      toast.success('Vitrine atualizada');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <div className={card}>
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold">Vitrines</h2>
        <select className={`${input} !w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todas</option>
          <option value="in_review">Em revisão</option>
          <option value="published">Publicadas</option>
          <option value="paused">Pausadas</option>
          <option value="suspended">Suspensas</option>
        </select>
      </div>
      {loading ? <Loader2 className="w-5 h-5 animate-spin text-[#c59b5f]" /> : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Revendedora</th>
                <th className={th}>Slug</th>
                <th className={th}>Status</th>
                <th className={th}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td className={td} colSpan={4}>Nenhuma vitrine.</td></tr>}
              {rows.map((s) => (
                <tr key={s.id} className="group hover:bg-[#FCF9F5] dark:hover:bg-transparent">
                  <td className={td}>{s.expand?.reseller?.full_name || s.reseller}</td>
                  <td className={td}>/v/{s.slug}</td>
                  <td className={td}><StatusBadge value={s.status} /></td>
                  <td className={`${td} flex gap-1.5 flex-wrap`}>
                    <button className={btnGold} onClick={() => moderate(s, 'publish')}><Play className="w-3 h-3" />Publicar</button>
                    <button className={btnGhost} onClick={() => moderate(s, 'pause')}><Pause className="w-3 h-3" />Pausar</button>
                    <button className={btnGhost} onClick={() => moderate(s, 'suspend')}><X className="w-3 h-3" />Suspender</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const emptyRule = { calculation_type: 'markup', value: '', min_price: '', max_price: '', valid_from: '', valid_until: '', reason: '' };

function PriceRules() {
  const { rows, loading, reload } = useList((t) => admin.rules(t), []);
  const [f, setF] = useState(emptyRule);
  const [saving, setSaving] = useState(false);
  const [variantId, setVariantId] = useState('');
  const [dropPrice, setDropPrice] = useState('');

  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const isPct = f.calculation_type === 'markup' || f.calculation_type === 'margin';

  const flatVersions = rows.flatMap((r) =>
    (r.versions || []).map((v) => ({ ...v, scope_type: r.scope_type, scope_ref: r.scope_ref })),
  );

  const save = async (e) => {
    e.preventDefault();
    if (!f.reason.trim()) return toast.error('Informe o motivo');
    setSaving(true);
    try {
      const numericValue = isPct
        ? Number(String(f.value).replace(',', '.')) / 100
        : toCents(f.value);
      await admin.createRule(adminToken(), {
        scope_type: 'platform',
        calculation_type: f.calculation_type,
        value: numericValue,
        min_price: f.min_price ? toCents(f.min_price) : 0,
        max_price: f.max_price ? toCents(f.max_price) : 0,
        valid_from: f.valid_from ? `${f.valid_from} 00:00:00.000Z` : undefined,
        valid_until: f.valid_until ? `${f.valid_until} 23:59:59.000Z` : undefined,
        activateNow: true,
        reason: f.reason.trim(),
      });
      toast.success('Regra criada e ativada');
      setF(emptyRule);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (v, status) => {
    const reason = askReason(status);
    if (!reason) return;
    try {
      await admin.ruleStatus(adminToken(), v.id, { status, reason });
      toast.success('Status atualizado');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const saveDropPrice = async (e) => {
    e.preventDefault();
    const reais = Number(String(dropPrice).replace(',', '.'));
    if (!variantId.trim() || !(reais >= 0)) return toast.error('Informe ID da variante e preço válidos');
    try {
      await admin.setDropPrice(adminToken(), variantId.trim(), reais);
      toast.success('Custo-base Drop atualizado');
      setVariantId('');
      setDropPrice('');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={save} className={`${card} grid gap-3 md:grid-cols-3`}>
        <h2 className="font-semibold md:col-span-3">Nova regra de plataforma (piso/teto ou campanha)</h2>
        <label className="text-xs">Tipo
          <select className={input} value={f.calculation_type} onChange={set('calculation_type')}>
            <option value="markup">Acréscimo (Markup %)</option>
            <option value="margin">Margem Bruta (%)</option>
            <option value="fixed_price">Preço Fixo (R$)</option>
            <option value="campaign">Campanha Global (R$)</option>
          </select>
        </label>
        <label className="text-xs">{isPct ? 'Valor (%)' : 'Valor (R$)'}
          <input className={input} value={f.value} onChange={set('value')} inputMode="decimal" required />
        </label>
        <label className="text-xs">Motivo<input className={input} value={f.reason} onChange={set('reason')} required /></label>
        <label className="text-xs">Piso mínimo (R$)<input className={input} value={f.min_price} onChange={set('min_price')} inputMode="decimal" /></label>
        <label className="text-xs">Teto máximo (R$)<input className={input} value={f.max_price} onChange={set('max_price')} inputMode="decimal" /></label>
        <span />
        <label className="text-xs">Válida de<input type="date" className={input} value={f.valid_from} onChange={set('valid_from')} /></label>
        <label className="text-xs">Válida até<input type="date" className={input} value={f.valid_until} onChange={set('valid_until')} /></label>
        <div className="flex items-end"><button className={btnGold} disabled={saving}>{saving ? 'Salvando…' : 'Criar e ativar'}</button></div>
      </form>

      <div className={card}>
        <h2 className="font-semibold mb-3">Versões de regras da plataforma</h2>
        {loading ? <Loader2 className="w-5 h-5 animate-spin text-[#c59b5f]" /> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Versão</th>
                  <th className={th}>Tipo</th>
                  <th className={th}>Valor</th>
                  <th className={th}>Piso – Teto</th>
                  <th className={th}>Status</th>
                  <th className={th}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {flatVersions.length === 0 && <tr><td className={td} colSpan={6}>Nenhuma regra cadastrada.</td></tr>}
                {flatVersions.map((v) => (
                  <tr key={v.id} className="group hover:bg-[#FCF9F5] dark:hover:bg-transparent">
                    <td className={td}>v{v.version}</td>
                    <td className={td}>{v.calculation_type}</td>
                    <td className={td}>
                      {['fixed_price', 'campaign'].includes(v.calculation_type)
                        ? fmtBRL(v.value)
                        : `${(Number(v.value) * 100).toFixed(1)}%`}
                    </td>
                    <td className={td}>{v.min_price ? fmtBRL(v.min_price) : '—'} – {v.max_price ? fmtBRL(v.max_price) : '—'}</td>
                    <td className={td}><StatusBadge value={v.status} /></td>
                    <td className={`${td} flex gap-1.5`}>
                      {v.status === 'draft' && <button className={btnGhost} onClick={() => changeStatus(v, 'active')}>Ativar</button>}
                      {['draft', 'scheduled', 'active'].includes(v.status) && (
                        <button className={btnGhost} onClick={() => changeStatus(v, 'cancelled')}>Cancelar</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <form onSubmit={saveDropPrice} className={`${card} grid gap-3 md:grid-cols-3`}>
        <h2 className="font-semibold md:col-span-3">Custo-base Drop por variante (preco_drop)</h2>
        <label className="text-xs">ID da variante<input className={input} value={variantId} onChange={(e) => setVariantId(e.target.value)} required /></label>
        <label className="text-xs">Preço Drop (R$)<input className={input} value={dropPrice} onChange={(e) => setDropPrice(e.target.value)} inputMode="decimal" required /></label>
        <div className="flex items-end"><button className={btnGold}>Salvar custo-base</button></div>
      </form>
    </div>
  );
}

const tabs = [
  { to: 'revendedoras', label: 'Revendedoras', icon: Users },
  { to: 'ranking', label: 'Ranking', icon: Trophy },
  { to: 'vitrines', label: 'Vitrines', icon: Store },
  { to: 'banners', label: 'Banners', icon: ImageIcon },
  { to: 'dominios', label: 'Domínios', icon: Globe },
  { to: 'precos', label: 'Regras de Preço', icon: Percent },
  { to: 'financeiro', label: 'Financeiro & Saques', icon: Wallet },
  { to: 'entregas', label: 'Entregas & Alertas', icon: Truck },
  { to: 'configuracoes', label: 'Configurações', icon: Sliders },
  { to: 'auditoria', label: 'Auditoria', icon: Shield },
];

export default function DropAdminRoutes() {
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-stone-900 dark:text-white">Drop da Avante</h1>
      <nav className="flex gap-2 flex-wrap">
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={`/admin/drop/${to}`}
            className={({ isActive }) =>
              `inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                isActive
                  ? 'bg-[#FCF9F5] border-[#a98048] text-[#8a6532] font-semibold shadow-sm dark:bg-[#c59b5f]/15 dark:border-[#c59b5f] dark:text-[#c59b5f]'
                  : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`
            }
          >
            <Icon className="w-4 h-4" />
            {label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Navigate to="revendedoras" replace />} />
        <Route path="revendedoras" element={<Resellers />} />
        <Route path="ranking" element={<DropAdminRankingTab />} />
        <Route path="vitrines" element={<Showcases />} />
        <Route path="banners" element={<DropAdminBannersTab />} />
        <Route path="dominios" element={<DropAdminDomainsTab />} />
        <Route path="precos" element={<PriceRules />} />
        <Route path="financeiro" element={<FinancePayoutsTab />} />
        <Route path="entregas" element={<LogisticsOrdersTab />} />
        <Route path="configuracoes" element={<SettingsTab />} />
        <Route path="auditoria" element={<AuditTab />} />
        <Route path="*" element={<Navigate to="revendedoras" replace />} />
      </Routes>
    </div>
  );
}
