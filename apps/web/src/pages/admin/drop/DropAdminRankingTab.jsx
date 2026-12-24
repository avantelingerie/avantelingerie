import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Trophy, Users, ShoppingBag, Wallet } from 'lucide-react';
import { adminPb } from '@/context/AdminAuthContext.jsx';
import { admin, fmtBRL } from '@/lib/dropApi.js';

const card = 'bg-white border border-stone-300 dark:bg-zinc-900 dark:border-zinc-800 rounded-xl p-4 text-stone-900 dark:text-white shadow-sm';
const select = 'rounded-lg border border-stone-400/90 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-stone-900 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#c59b5f]';

const PERIODS = [
  { value: 'today', label: 'Hoje (do dia)' },
  { value: '7d', label: 'Últimos 7 dias' },
  { value: '15d', label: 'Últimos 15 dias' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: '60d', label: 'Últimos 60 dias' },
  { value: '90d', label: 'Últimos 90 dias' },
  { value: 'all', label: 'Todos' },
];
const SORTS = [
  { value: 'revenue', label: 'Faturamento (R$)' },
  { value: 'orders', label: 'Nº de vendas' },
];

const formatScaleTick = (val, unit) => {
  if (unit === 'orders') return `${Math.round(val)}`;
  return fmtBRL(val);
};

const MEDAL = {
  1: 'bg-[#c59b5f] text-black border-[#a98048]',
  2: 'bg-stone-300 text-stone-900 border-stone-400 dark:bg-zinc-600 dark:text-white dark:border-zinc-500',
  3: 'bg-amber-700/80 text-white border-amber-800',
};

function Kpi({ icon: Icon, label, sublabel, value }) {
  return (
    <div className={`${card} flex items-center gap-3`}>
      <div className="w-10 h-10 rounded-lg bg-[#FCF9F5] border border-[#a98048]/40 text-[#8a6532] dark:bg-[#c59b5f]/15 dark:border-[#c59b5f]/40 dark:text-[#c59b5f] flex items-center justify-center shrink-0">
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wide text-stone-600 dark:text-zinc-400">
          {label}
          {sublabel && <span className="ml-1 normal-case text-stone-500 dark:text-zinc-500">· {sublabel}</span>}
        </p>
        <p className="text-lg font-bold truncate">{value}</p>
      </div>
    </div>
  );
}

function RankRow({ item, animated, isOrdersSort }) {
  const medal = MEDAL[item.position] || 'bg-stone-100 text-stone-700 border-stone-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700';
  const targetPct = item.bar_pct > 0 ? Math.min(100, Math.max(1.5, item.bar_pct)) : 0;
  const pct = animated ? targetPct : 0;
  const sales = `${item.orders_count} ${item.orders_count === 1 ? 'venda' : 'vendas'}`;

  return (
    <li className="group rounded-lg px-3 py-3 hover:bg-[#FCF9F5] dark:hover:bg-zinc-800/40 transition-colors">
      <div className="flex items-center gap-3">
        <span className={`w-7 h-7 shrink-0 rounded-full border text-xs font-bold flex items-center justify-center ${medal}`}>
          {item.position}º
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm font-semibold text-stone-900 dark:text-white">
              <span className="truncate max-w-full">{item.name}</span>
              {item.showcase_name && (
                <span className="text-xs font-normal text-stone-600 dark:text-zinc-400">
                  · {item.showcase_name}
                </span>
              )}
              {item.showcase_slug && (
                <a
                  href={`/v/${item.showcase_slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-normal text-[#8a6532] hover:underline dark:text-[#c59b5f] break-all"
                >
                  /v/{item.showcase_slug}
                </a>
              )}
            </div>
            <p className="text-sm font-bold text-[#8a6532] dark:text-[#c59b5f] whitespace-nowrap">
              {fmtBRL(item.revenue_cents)}
              <span className="ml-2 text-xs font-medium text-stone-600 dark:text-zinc-400">
                ({sales})
              </span>
            </p>
          </div>

          <div
            className="mt-1.5 h-2.5 w-full rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(item.bar_pct)}
            aria-label={`${item.name}: ${isOrdersSort ? sales : fmtBRL(item.revenue_cents)}`}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#a98048] to-[#c59b5f] transition-[width] duration-700 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>

          <p className="mt-1 text-xs text-stone-600 dark:text-zinc-400">
            {item.share_pct.toLocaleString('pt-BR')}% do faturamento Drop
          </p>
        </div>
      </div>
    </li>
  );
}

export default function DropAdminRankingTab() {
  const [period, setPeriod] = useState('all');
  const [sortBy, setSortBy] = useState('revenue');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [animated, setAnimated] = useState(false);
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const current = ++reqId.current;
    setLoading(true);
    setAnimated(false);
    try {
      const d = await admin.ranking(adminPb.authStore.token, { period, sortBy });
      if (current !== reqId.current) return;
      setData(d);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (current === reqId.current) setAnimated(true);
      }));
    } catch (e) {
      if (current === reqId.current) toast.error(e.message);
    } finally {
      if (current === reqId.current) setLoading(false);
    }
  }, [period, sortBy]);

  useEffect(() => { load(); }, [load]);

  const kpis = data?.kpis;
  const items = data?.items || [];
  const scale = data?.scale || { max: sortBy === 'orders' ? 20 : 100_000, unit: sortBy === 'orders' ? 'orders' : 'cents' };
  const periodLabel = PERIODS.find((p) => p.value === period)?.label || 'Todos';

  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-3">
        <Kpi icon={Users} label="Revendedoras com vendas" sublabel={periodLabel} value={kpis ? kpis.resellers_with_sales : '—'} />
        <Kpi icon={ShoppingBag} label="Pedidos aprovados" sublabel={periodLabel} value={kpis ? kpis.total_orders : '—'} />
        <Kpi icon={Wallet} label="Faturamento Drop" sublabel={periodLabel} value={kpis ? fmtBRL(kpis.total_revenue_cents) : '—'} />
      </div>

      <div className={card}>
        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <h2 className="font-semibold flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#c59b5f]" /> Ranking de Revendedoras
          </h2>
          <div className="flex gap-2 flex-wrap">
            <select className={select} value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Período">
              {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
            <select className={select} value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Ordenação">
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
        </div>

        {loading && !data ? (
          <Loader2 className="w-5 h-5 animate-spin text-[#c59b5f]" />
        ) : items.length === 0 ? (
          <div className="py-10 text-center text-sm text-stone-600 dark:text-zinc-400">
            <Trophy className="w-8 h-8 mx-auto mb-2 text-stone-400 dark:text-zinc-600" />
            Nenhuma venda aprovada neste período ainda.
            <br />O ranking começa a partir da primeira venda aprovada.
          </div>
        ) : (
          <>
            <ul className={`divide-y divide-stone-200/80 dark:divide-zinc-800 ${loading ? 'opacity-60' : ''}`}>
              {items.map((it) => (
                <RankRow key={it.reseller_id} item={it} animated={animated} isOrdersSort={sortBy === 'orders'} />
              ))}
            </ul>
            <div className="mt-3 pt-2 border-t border-stone-200 dark:border-zinc-800 pl-0 sm:pl-10 flex items-center justify-between text-[11px] text-stone-500 dark:text-zinc-500 select-none">
              <span>{formatScaleTick(0, scale.unit)}</span>
              <span className="hidden sm:inline">{formatScaleTick(scale.max * 0.25, scale.unit)}</span>
              <span>{formatScaleTick(scale.max * 0.5, scale.unit)}</span>
              <span className="hidden sm:inline">{formatScaleTick(scale.max * 0.75, scale.unit)}</span>
              <span>{formatScaleTick(scale.max, scale.unit)}</span>
            </div>
            {data?.truncated && (
              <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
                Volume muito alto: o ranking considerou apenas os pedidos mais recentes do período.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
