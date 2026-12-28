import React, { useCallback, useEffect, useRef, useState } from 'react';
import { adminPb } from '@/context/AdminAuthContext.jsx';
import { admin, fmtBRL, toCents } from '@/lib/dropApi.js';

const getToken = (override) => override || adminPb.authStore.token;

const extractList = (data) => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  const candidate =
    data.items ?? data.data ?? data.payouts ?? data.orders ?? data.logs ?? data.audit ?? data.results;
  return Array.isArray(candidate) ? candidate : [];
};

const hasMorePages = (data, list, perPage = 50) => {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    if (typeof data.hasMore === 'boolean') return data.hasMore;
    if (typeof data.totalPages === 'number' && typeof data.page === 'number') {
      return data.page < data.totalPages;
    }
  }
  return list.length >= perPage;
};

const fmtDateTime = (v) => {
  if (!v) return '—';
  const d = new Date(String(v).replace(' ', 'T'));
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
};

const fmtDate = (v) => {
  if (!v) return '—';
  const d = new Date(String(v).replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR');
};

const bpsToPercentStr = (bps) => ((Number(bps) || 0) / 100).toFixed(2);
const percentStrToBps = (str) => {
  const n = Number(String(str ?? '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
const intOrZero = (v) => {
  const n = parseInt(String(v ?? '').trim(), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const centsToReaisStr = (cents) => ((Number(cents) || 0) / 100).toFixed(2).replace('.', ',');

const PAYOUT_STATUS = {
  requested: { label: 'Solicitado', tone: 'amber' },
  approved: { label: 'Aprovado', tone: 'blue' },
  paid: { label: 'Pago', tone: 'green' },
  rejected: { label: 'Rejeitado', tone: 'red' },
};

const LOGISTICS_STATUS = {
  pending: { label: 'Pendente', tone: 'zinc' },
  shipped: { label: 'Enviado', tone: 'blue' },
  delivered: { label: 'Entregue', tone: 'green' },
};

const PAYMENT_STATUS = {
  pending: { label: 'Aguardando pagamento', tone: 'zinc' },
  approved: { label: 'Pago', tone: 'green' },
  rejected: { label: 'Recusado', tone: 'red' },
  cancelled: { label: 'Cancelado', tone: 'red' },
  refunded: { label: 'Reembolsado', tone: 'amber' },
  charged_back: { label: 'Chargeback', tone: 'red' },
};

const TONES = {
  zinc: 'bg-stone-200 text-stone-800 dark:bg-zinc-800 dark:text-zinc-300',
  amber: 'bg-amber-100 text-amber-900 ring-1 ring-amber-300/70 dark:ring-0 dark:bg-amber-500/15 dark:text-amber-300',
  blue: 'bg-blue-100 text-blue-900 ring-1 ring-blue-300/70 dark:ring-0 dark:bg-blue-500/15 dark:text-blue-300',
  green: 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300/70 dark:ring-0 dark:bg-emerald-500/15 dark:text-emerald-300',
  red: 'bg-red-100 text-red-900 ring-1 ring-red-300/70 dark:ring-0 dark:bg-red-500/15 dark:text-red-300',
};

const Card = ({ className = '', children }) => (
  <div className={`rounded-xl border border-stone-300 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${className}`}>
    {children}
  </div>
);

const Badge = ({ tone = 'zinc', children }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${TONES[tone] || TONES.zinc}`}>
    {children}
  </span>
);

const BTN_VARIANTS = {
  primary: 'bg-[#c59b5f] text-black hover:opacity-90',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  outline: 'border border-stone-400 bg-white text-stone-800 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800',
};

const Btn = ({ variant = 'outline', className = '', type = 'button', ...props }) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${BTN_VARIANTS[variant]} ${className}`}
    {...props}
  />
);

const INPUT_CLS =
  'w-full rounded-lg border border-stone-400/90 bg-white px-3 py-2 text-sm text-stone-900 placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-[#c59b5f] dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder-zinc-500';

const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="mb-1 block text-xs font-semibold text-stone-700 dark:text-zinc-300">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-xs text-stone-600 dark:text-zinc-400">{hint}</span>}
  </label>
);

const ErrorBox = ({ error }) =>
  error ? (
    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
      {error}
    </div>
  ) : null;

const SuccessBox = ({ message }) =>
  message ? (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
      {message}
    </div>
  ) : null;

const Empty = ({ children }) => (
  <p className="py-8 text-center text-sm text-stone-600 dark:text-zinc-400">{children}</p>
);

const Pager = ({ page, hasMore, onChange, disabled }) => (
  <div className="flex items-center justify-between pt-2">
    <Btn disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}>← Anterior</Btn>
    <span className="text-xs text-stone-600 dark:text-zinc-400">Página {page}</span>
    <Btn disabled={disabled || !hasMore} onClick={() => onChange(page + 1)}>Próxima →</Btn>
  </div>
);

const errMsg = (e) => e?.message || 'Erro inesperado.';

/* 1. FinancePayoutsTab */
const PAYOUT_FILTERS = [
  { value: '', label: 'Todos' },
  { value: 'requested', label: 'Solicitados' },
  { value: 'approved', label: 'Aprovados' },
  { value: 'paid', label: 'Pagos' },
  { value: 'rejected', label: 'Rejeitados' },
];

export function FinancePayoutsTab({ token: tokenProp }) {
  const [status, setStatus] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [revealed, setRevealed] = useState(null);
  const revealTimer = useRef(null);

  const clearReveal = useCallback(() => {
    if (revealTimer.current) clearTimeout(revealTimer.current);
    revealTimer.current = null;
    setRevealed(null);
  }, []);

  useEffect(() => () => revealTimer.current && clearTimeout(revealTimer.current), []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await admin.payouts(getToken(tokenProp), status);
      setItems(extractList(data));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [tokenProp, status]);

  useEffect(() => { load(); }, [load]);

  const decide = async (p, action) => {
    const body = { action };
    if (action === 'reject') {
      const reason = window.prompt('Motivo da rejeição:');
      if (reason === null) return;
      if (!reason.trim()) {
        setError('Informe um motivo para rejeitar o saque.');
        return;
      }
      body.reason = reason.trim();
    }
    setBusyId(p.id);
    setError('');
    try {
      await admin.decidePayout(getToken(tokenProp), p.id, body);
      if (revealed?.id === p.id) clearReveal();
      await load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusyId(null);
    }
  };

  const reveal = async (p) => {
    setBusyId(p.id);
    setError('');
    try {
      const data = await admin.revealPixKey(getToken(tokenProp), p.id);
      const key = data?.pix_key ?? data?.pixKey ?? '';
      if (revealTimer.current) clearTimeout(revealTimer.current);
      setRevealed({ id: p.id, key: key || '(chave vazia)' });
      revealTimer.current = setTimeout(() => {
        revealTimer.current = null;
        setRevealed(null);
      }, 30000);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusyId(null);
    }
  };

  const copyKey = async () => {
    try { await navigator.clipboard.writeText(revealed.key); } catch { /* ignore */ }
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:w-64">
          <Field label="Filtrar por status">
            <select className={INPUT_CLS} value={status} onChange={(e) => setStatus(e.target.value)}>
              {PAYOUT_FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </Field>
        </div>
        <Btn onClick={load} disabled={loading}>{loading ? 'Carregando…' : 'Atualizar'}</Btn>
      </Card>

      <ErrorBox error={error} />

      <Card className="overflow-x-auto p-0">
        {loading && items.length === 0 ? (
          <Empty>Carregando saques…</Empty>
        ) : items.length === 0 ? (
          <Empty>Nenhum saque encontrado.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-300 bg-stone-100 text-xs font-semibold uppercase text-stone-700 dark:border-zinc-800 dark:bg-transparent dark:font-normal dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3">Solicitado em</th>
                <th className="px-4 py-3">Revendedora</th>
                <th className="px-4 py-3">Valor</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-300/80 dark:divide-zinc-800">
              {items.map((p) => {
                const st = PAYOUT_STATUS[p.status] || { label: p.status || '—', tone: 'zinc' };
                const busy = busyId === p.id;
                const isRevealed = revealed?.id === p.id;
                return (
                  <tr key={p.id} className="align-top text-stone-900 hover:bg-[#FCF9F5] dark:text-zinc-200 dark:hover:bg-transparent">
                    <td className="whitespace-nowrap px-4 py-3">{fmtDateTime(p.created)}</td>
                    <td className="px-4 py-3">{p.reseller_name || p.reseller_id || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium">{fmtBRL(p.amount_cents ?? p.amount)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      {p.status === 'rejected' && p.reason && (
                        <p className="mt-1 max-w-xs text-xs text-stone-600 dark:text-zinc-400">{p.reason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {p.status === 'requested' && (
                          <Btn variant="primary" disabled={busy} onClick={() => decide(p, 'approve')}>Aprovar</Btn>
                        )}
                        {p.status === 'approved' && (
                          <Btn variant="success" disabled={busy} onClick={() => decide(p, 'mark_paid')}>Marcar Pago</Btn>
                        )}
                        {(p.status === 'requested' || p.status === 'approved') && (
                          <Btn variant="danger" disabled={busy} onClick={() => decide(p, 'reject')}>Rejeitar</Btn>
                        )}
                        <Btn disabled={busy} onClick={() => reveal(p)}>Revelar Pix</Btn>
                      </div>
                      {isRevealed && (
                        <div className="mt-2 flex items-center justify-end gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs dark:border-amber-900 dark:bg-amber-950/40">
                          <code className="break-all font-mono text-amber-900 dark:text-amber-200">{revealed.key}</code>
                          <button type="button" onClick={copyKey} className="font-medium text-amber-800 underline dark:text-amber-300">Copiar</button>
                          <button type="button" onClick={clearReveal} className="font-medium text-amber-800 underline dark:text-amber-300">Ocultar</button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

/* 2. LogisticsOrdersTab */
const ORDER_FILTERS = [
  { value: '', label: 'Todos' },
  { value: 'pending', label: 'Pendentes' },
  { value: 'shipped', label: 'Enviados' },
  { value: 'delivered', label: 'Entregues' },
];

function OrderRow({ o, busy, onShip, onDeliver }) {
  const [mode, setMode] = useState(null);
  const [trackingCode, setTrackingCode] = useState('');
  const [carrier, setCarrier] = useState('');
  const [deliveredAt, setDeliveredAt] = useState('');
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState('');

  const canShip = o.drop_payment_status === 'approved' && o.drop_logistics_status === 'pending';
  const canDeliver = o.drop_logistics_status !== 'delivered' && o.status !== 'cancelado';
  const stale = o.is_stale === true;
  const pay = PAYMENT_STATUS[o.drop_payment_status] || { label: o.drop_payment_status || '—', tone: 'zinc' };
  const log = LOGISTICS_STATUS[o.drop_logistics_status] || { label: o.drop_logistics_status || '—', tone: 'zinc' };

  const submitShip = async () => {
    if (!trackingCode.trim()) return setLocalError('Informe o código de rastreio.');
    setLocalError('');
    const ok = await onShip(o, { trackingCode: trackingCode.trim(), carrier: carrier.trim() });
    if (ok) { setMode(null); setTrackingCode(''); setCarrier(''); }
  };

  const submitDeliver = async () => {
    setLocalError('');
    const payload = {
      deliveredAt: deliveredAt ? new Date(deliveredAt).toISOString() : new Date().toISOString(),
      reason: reason.trim(),
    };
    const ok = await onDeliver(o, payload);
    if (ok) { setMode(null); setDeliveredAt(''); setReason(''); }
  };

  return (
    <tr className={`align-top text-stone-900 dark:text-zinc-200 ${stale ? 'bg-amber-50/70 dark:bg-amber-500/5' : 'hover:bg-[#FCF9F5] dark:hover:bg-transparent'}`}>
      <td className="whitespace-nowrap px-4 py-3">
        <div className="font-mono text-xs font-semibold">{o.numero_pedido || o.id}</div>
        <div className="text-xs text-stone-600 dark:text-zinc-400">{o.customer_first_name} ({[o.city, o.state].filter(Boolean).join('/')})</div>
      </td>
      <td className="px-4 py-3">{o.reseller_name || o.drop_reseller || '—'}</td>
      <td className="whitespace-nowrap px-4 py-3">
        <div className="flex flex-col items-start gap-1">
          <Badge tone={pay.tone}>{pay.label}</Badge>
          <Badge tone={log.tone}>{log.label}</Badge>
          {stale && <Badge tone="amber">Rastreio parado</Badge>}
        </div>
      </td>
      <td className="px-4 py-3">
        {o.tracking_code ? (
          <div className="text-xs">
            <div className="font-mono">{o.tracking_code}</div>
            {o.carrier && <div className="text-stone-600 dark:text-zinc-400">{o.carrier}</div>}
          </div>
        ) : <span className="text-xs text-zinc-400">—</span>}
        {o.carrier_url && (
          <a href={o.carrier_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs font-medium text-blue-600 underline dark:text-blue-400">
            Ver na transportadora
          </a>
        )}
        {o.drop_delivered_at && (
          <div className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">Entregue: {fmtDate(o.drop_delivered_at)}</div>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap justify-end gap-1.5">
          {canShip && (
            <Btn variant="primary" disabled={busy} onClick={() => setMode(mode === 'ship' ? null : 'ship')}>Registrar Envio</Btn>
          )}
          {canDeliver && (
            <Btn variant="success" disabled={busy} onClick={() => setMode(mode === 'deliver' ? null : 'deliver')}>Confirmar Entrega</Btn>
          )}
        </div>
        {mode === 'ship' && (
          <div className="mt-3 space-y-2 rounded-lg border border-stone-300 bg-stone-50/60 p-3 dark:border-zinc-800 dark:bg-transparent">
            <Field label="Código de rastreio">
              <input className={INPUT_CLS} value={trackingCode} onChange={(e) => setTrackingCode(e.target.value)} placeholder="TXAQ670364439TX" />
            </Field>
            <Field label="Transportadora">
              <input className={INPUT_CLS} value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="Correios / Jadlog / Total Express" />
            </Field>
            <ErrorBox error={localError} />
            <div className="flex justify-end gap-2">
              <Btn onClick={() => setMode(null)}>Cancelar</Btn>
              <Btn variant="primary" disabled={busy} onClick={submitShip}>Salvar Envio</Btn>
            </div>
          </div>
        )}
        {mode === 'deliver' && (
          <div className="mt-3 space-y-2 rounded-lg border border-stone-300 bg-stone-50/60 p-3 dark:border-zinc-800 dark:bg-transparent">
            <Field label="Data real da entrega (vazio = agora)">
              <input type="datetime-local" className={INPUT_CLS} value={deliveredAt} onChange={(e) => setDeliveredAt(e.target.value)} />
            </Field>
            <Field label="Observação (opcional)">
              <input className={INPUT_CLS} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Confirmado no site da transportadora" />
            </Field>
            <ErrorBox error={localError} />
            <div className="flex justify-end gap-2">
              <Btn onClick={() => setMode(null)}>Cancelar</Btn>
              <Btn variant="success" disabled={busy} onClick={submitDeliver}>Confirmar</Btn>
            </div>
          </div>
        )}
      </td>
    </tr>
  );
}

export function LogisticsOrdersTab({ token: tokenProp }) {
  const [status, setStatus] = useState('');
  const [staleOnly, setStaleOnly] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await admin.orders(getToken(tokenProp), { status, staleOnly: staleOnly ? 'true' : '' });
      setItems(extractList(data));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [tokenProp, status, staleOnly]);

  useEffect(() => { load(); }, [load]);

  const syncAll = async () => {
    setSyncing(true);
    setError('');
    setMsg('');
    try {
      const res = await admin.syncTracking(getToken(tokenProp));
      setMsg(`Rastreio sincronizado: ${res.checked} verificados, ${res.delivered} entregas confirmadas, ${res.errors} erros.`);
      await load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSyncing(false);
    }
  };

  const handleShip = async (o, payload) => {
    setBusyId(o.id);
    setError('');
    try {
      await admin.shipOrder(getToken(tokenProp), o.id, payload);
      await load();
      return true;
    } catch (e) {
      setError(errMsg(e));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleDeliver = async (o, payload) => {
    setBusyId(o.id);
    setError('');
    try {
      await admin.deliverOrder(getToken(tokenProp), o.id, payload);
      await load();
      return true;
    } catch (e) {
      setError(errMsg(e));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-48">
            <Field label="Status logístico">
              <select className={INPUT_CLS} value={status} onChange={(e) => setStatus(e.target.value)}>
                {ORDER_FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </Field>
          </div>
          <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm text-zinc-700 dark:text-zinc-300">
            <input type="checkbox" checked={staleOnly} onChange={(e) => setStaleOnly(e.target.checked)} />
            Apenas rastreios parados
          </label>
        </div>
        <div className="flex gap-2">
          <Btn variant="primary" onClick={syncAll} disabled={syncing}>
            {syncing ? 'Sincronizando…' : 'Sincronizar Rastreios'}
          </Btn>
          <Btn onClick={load} disabled={loading}>Atualizar</Btn>
        </div>
      </Card>

      <ErrorBox error={error} />
      <SuccessBox message={msg} />

      <Card className="overflow-x-auto p-0">
        {loading && items.length === 0 ? (
          <Empty>Carregando pedidos Drop…</Empty>
        ) : items.length === 0 ? (
          <Empty>Nenhum pedido encontrado.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-300 bg-stone-100 text-xs font-semibold uppercase text-stone-700 dark:border-zinc-800 dark:bg-transparent dark:font-normal dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3">Pedido</th>
                <th className="px-4 py-3">Revendedora</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Rastreio</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-300/80 dark:divide-zinc-800">
              {items.map((o) => (
                <OrderRow key={o.id} o={o} busy={busyId === o.id} onShip={handleShip} onDeliver={handleDeliver} />
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

const maskOriginCep = (v) => {
  const d = String(v ?? '').replace(/\D/g, '').slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

/* 3. SettingsTab */
export function SettingsTab({ token: tokenProp }) {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let alive = true;
    admin.settings(getToken(tokenProp))
      .then((d) => {
        if (!alive) return;
        setForm({
          pix_fee_pct: bpsToPercentStr(d.pix_fee_bps),
          card_fee_pct: bpsToPercentStr(d.card_fee_bps),
          pix_release_days_after_delivery: String(d.pix_release_days_after_delivery ?? 9),
          card_release_days_after_paid: String(d.card_release_days_after_paid ?? 30),
          card_release_days_after_delivery: String(d.card_release_days_after_delivery ?? 9),
          min_payout_reais: centsToReaisStr(d.min_payout_cents ?? 0),
          tax_reserve_pct: bpsToPercentStr(d.tax_reserve_bps ?? 0),
          pf_annual_cap_reais: centsToReaisStr(d.pf_annual_cap_cents ?? 0),
          payout_cycle_days: String(d.payout_cycle_days ?? 7),
          tracking_stale_days: String(d.tracking_stale_days ?? 5),
          origin_cep: maskOriginCep(d.origin_cep ?? '28623620'),
          origin_address: d.origin_address ?? '',
          origin_city: d.origin_city ?? '',
          origin_state: (d.origin_state ?? '').toUpperCase(),
        });
      })
      .catch((e) => alive && setError(errMsg(e)))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [tokenProp]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const lookupOriginCep = async () => {
    const cep = String(form?.origin_cep || '').replace(/\D/g, '');
    if (cep.length !== 8) return;
    setCepLoading(true);
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const j = await r.json().catch(() => null);
      if (j && !j.erro) {
        setForm((f) => ({
          ...f,
          origin_city: j.localidade || f.origin_city,
          origin_state: (j.uf || f.origin_state || '').toUpperCase(),
          origin_address: [j.logradouro, j.bairro].filter(Boolean).join(', ') || f.origin_address,
        }));
      }
    } catch {
      /* ViaCEP opcional: ignora */
    } finally {
      setCepLoading(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMsg('');
    try {
      await admin.saveSettings(getToken(tokenProp), {
        pix_fee_bps: percentStrToBps(form.pix_fee_pct),
        card_fee_bps: percentStrToBps(form.card_fee_pct),
        pix_release_days_after_delivery: intOrZero(form.pix_release_days_after_delivery),
        card_release_days_after_paid: intOrZero(form.card_release_days_after_paid),
        card_release_days_after_delivery: intOrZero(form.card_release_days_after_delivery),
        min_payout_cents: toCents(form.min_payout_reais),
        tax_reserve_bps: percentStrToBps(form.tax_reserve_pct),
        pf_annual_cap_cents: toCents(form.pf_annual_cap_reais),
        payout_cycle_days: intOrZero(form.payout_cycle_days),
        tracking_stale_days: intOrZero(form.tracking_stale_days),
        origin_cep: String(form.origin_cep || '').replace(/\D/g, ''),
        origin_address: String(form.origin_address || '').trim(),
        origin_city: String(form.origin_city || '').trim(),
        origin_state: String(form.origin_state || '').trim().toUpperCase(),
      });
      setMsg('Configurações financeiras e endereço de origem salvos e registrados na auditoria.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !form) return <Card><Empty>Carregando configurações…</Empty></Card>;

  return (
    <form onSubmit={save} className="space-y-4">
      <ErrorBox error={error} />
      <SuccessBox message={msg} />
      <Card className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="md:col-span-2 lg:col-span-4 border-b border-stone-200 pb-2 dark:border-zinc-800">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">Regras Financeiras &amp; Prazos</h3>
          <p className="text-xs text-stone-600 dark:text-zinc-400">Taxas de repasse, prazos de liberação (D3-rev2 / D4-rev2) e saques (D5).</p>
        </div>
        <Field label="Taxa Gateway PIX (%)" hint="Padrão D3-rev2: 1.00%">
          <input className={INPUT_CLS} value={form.pix_fee_pct} onChange={set('pix_fee_pct')} />
        </Field>
        <Field label="Reserva Tributária NF-e (%)" hint="Alíquota definida com contador (0 = desativado)">
          <input className={INPUT_CLS} value={form.tax_reserve_pct} onChange={set('tax_reserve_pct')} />
        </Field>
        <Field label="Teto Anual Saque PF/CPF (R$)" hint="D7: 0 = sem limite até contador definir">
          <input className={INPUT_CLS} value={form.pf_annual_cap_reais} onChange={set('pf_annual_cap_reais')} />
        </Field>
        <Field label="Taxa Gateway Cartão (%)" hint="Padrão D3-rev2: 5.00%">
          <input className={INPUT_CLS} value={form.card_fee_pct} onChange={set('card_fee_pct')} />
        </Field>
        <Field label="Liberação PIX (dias pós-entrega)" hint="7 CDC + 2 segurança = 9">
          <input type="number" className={INPUT_CLS} value={form.pix_release_days_after_delivery} onChange={set('pix_release_days_after_delivery')} />
        </Field>
        <Field label="Liberação Cartão (dias da venda)" hint="Padrão D4-rev2: 30">
          <input type="number" className={INPUT_CLS} value={form.card_release_days_after_paid} onChange={set('card_release_days_after_paid')} />
        </Field>
        <Field label="Liberação Cartão (dias pós-entrega)" hint="7 CDC + 2 segurança = 9">
          <input type="number" className={INPUT_CLS} value={form.card_release_days_after_delivery} onChange={set('card_release_days_after_delivery')} />
        </Field>
        <Field label="Saque Mínimo (R$)" hint="Padrão D5-rev2: 0,00 (sem mínimo)">
          <input className={INPUT_CLS} value={form.min_payout_reais} onChange={set('min_payout_reais')} />
        </Field>
        <Field label="Ciclo de Saques (dias)" hint="Padrão D5: 7 (semanal)">
          <input type="number" className={INPUT_CLS} value={form.payout_cycle_days} onChange={set('payout_cycle_days')} />
        </Field>
        <Field label="Alerta Rastreio Parado (dias)" hint="Destaca pedidos sem atualização">
          <input type="number" className={INPUT_CLS} value={form.tracking_stale_days} onChange={set('tracking_stale_days')} />
        </Field>
      </Card>

      <Card className="grid gap-4 md:grid-cols-4">
        <div className="md:col-span-4 border-b border-stone-200 pb-2 dark:border-zinc-800">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">Endereço de Origem da Fábrica (Ponto de Partida do Frete)</h3>
          <p className="text-xs text-stone-600 dark:text-zinc-400">
            Usado automaticamente como CEP de origem no cálculo de frete (Melhor Envio) de todas as vitrines Drop e exibido em modo somente leitura na Central da Revendedora.
          </p>
        </div>
        <Field label="CEP de Origem" hint={cepLoading ? 'Buscando endereço pelo CEP…' : 'Ao sair do campo, preenche Cidade/UF automaticamente'}>
          <input
            className={INPUT_CLS}
            inputMode="numeric"
            placeholder="00000-000"
            maxLength={9}
            value={form.origin_cep}
            onChange={(e) => setForm((f) => ({ ...f, origin_cep: maskOriginCep(e.target.value) }))}
            onBlur={lookupOriginCep}
          />
        </Field>
        <div className="md:col-span-2">
          <Field label="Cidade">
            <input className={INPUT_CLS} maxLength={100} value={form.origin_city} onChange={set('origin_city')} />
          </Field>
        </div>
        <Field label="UF">
          <input
            className={INPUT_CLS}
            maxLength={2}
            placeholder="RJ"
            value={form.origin_state}
            onChange={(e) => setForm((f) => ({ ...f, origin_state: e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2) }))}
          />
        </Field>
        <div className="md:col-span-4">
          <Field label="Endereço completo da fábrica">
            <input className={INPUT_CLS} maxLength={240} value={form.origin_address} onChange={set('origin_address')} />
          </Field>
        </div>
        <div className="flex items-end md:col-span-4 pt-1">
          <Btn type="submit" variant="primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar Configurações'}</Btn>
        </div>
      </Card>
    </form>
  );
}

/* 4. AuditTab */
const ACTOR_LABELS = {
  admin: { label: 'Admin', tone: 'gold' },
  reseller: { label: 'Revendedora', tone: 'blue' },
  customer: { label: 'Cliente', tone: 'green' },
  system: { label: 'Sistema', tone: 'zinc' },
};

const AUDIT_ACTION_INFO = {
  'reseller.apply': {
    title: 'Candidatura enviada',
    desc: 'Revendedora solicitou entrada no programa Drop da Avante.',
  },
  'reseller.approve': {
    title: 'Revendedora aprovada',
    desc: 'Cadastro liberado pelo Admin para montar vitrine e vender.',
  },
  'reseller.reject': {
    title: 'Candidatura recusada',
    desc: 'Solicitação de entrada reprovada pelo Admin.',
  },
  'reseller.suspend': {
    title: 'Revendedora suspensa',
    desc: 'Conta da revendedora pausada por decisão administrativa.',
  },
  'showcase.update': {
    title: 'Vitrine personalizada',
    desc: 'Alteração de nome, cores, fundo, fonte, layout ou textos da vitrine.',
  },
  'showcase.submit': {
    title: 'Vitrine enviada para aprovação',
    desc: 'Revendedora concluiu a vitrine e pediu publicação ao Admin.',
  },
  'showcase.publish': {
    title: 'Vitrine publicada',
    desc: 'Vitrine aprovada e liberada para receber pedidos de clientes.',
  },
  'showcase.pause': {
    title: 'Vitrine pausada',
    desc: 'Vitrine tirada temporariamente do ar.',
  },
  'showcase.suspend': {
    title: 'Vitrine suspensa',
    desc: 'Vitrine bloqueada pelo Admin.',
  },
  'catalog.update': {
    title: 'Catálogo atualizado',
    desc: 'Produto ativado, ocultado ou reordenado na vitrine.',
  },
  'price_rule.create': {
    title: 'Regra de preço criada',
    desc: 'Nova margem, acréscimo ou faixa de preço cadastrada.',
  },
  'price_rule.activate': {
    title: 'Regra de preço ativada',
    desc: 'Regra entrou em vigor para cálculo dos preços na vitrine.',
  },
  'price_rule.cancel': {
    title: 'Regra de preço cancelada',
    desc: 'Regra desativada e retirada de vigor.',
  },
  'drop_order.create': {
    title: 'Pedido Drop criado',
    desc: 'Cliente finalizou o checkout e reservou estoque na vitrine.',
  },
  'drop_payment.approved': {
    title: 'Pagamento aprovado',
    desc: 'Confirmação financeira recebida do Mercado Pago / gateway.',
  },
  'drop_payment.refunded': {
    title: 'Pagamento estornado',
    desc: 'Valor devolvido ao cliente e resultado revertido na carteira.',
  },
  'drop_payment.charged_back': {
    title: 'Chargeback registrado',
    desc: 'Contestação no cartão; valor debitado da carteira da revendedora.',
  },
  'drop_payment.cancelled': {
    title: 'Pagamento cancelado',
    desc: 'Pedido cancelado antes da confirmação do pagamento.',
  },
  'drop_payment.amount_mismatch': {
    title: 'Alerta de valor divergente',
    desc: 'Valor recebido no gateway diferiu do total do pedido (bloqueado por segurança).',
  },
  'drop_order.stock_restored': {
    title: 'Estoque devolvido',
    desc: 'Peças retornaram automaticamente ao estoque após cancelamento.',
  },
  'drop_order.bling_synced': {
    title: 'Pedido enviado ao Bling ERP',
    desc: 'Venda sincronizada com o Bling para emissão de NF-e.',
  },
  'drop_order.bling_failed': {
    title: 'Falha ao enviar ao Bling',
    desc: 'Erro não-bloqueante na sincronização; verificar integração Bling.',
  },
  'drop_order.notified': {
    title: 'E-mails pós-venda enviados',
    desc: 'Confirmação enviada ao cliente e aviso de venda à revendedora.',
  },
  'drop_order.notify_failed': {
    title: 'Falha no envio de e-mail',
    desc: 'Erro não-bloqueante ao disparar notificação via Resend.',
  },
  'custom_domain.request': {
    title: 'Domínio próprio solicitado',
    desc: 'Revendedora pediu conexão de domínio próprio para sua vitrine.',
  },
  'custom_domain.purchase_request': {
    title: 'Registro de domínio solicitado (Avante)',
    desc: 'Revendedora escolheu domínio disponível validado na Hostinger para registro pela Avante.',
  },
  'custom_domain.payment_paid': {
    title: 'Pagamento de domínio confirmado',
    desc: 'Admin confirmou o recebimento do PIX para registro do domínio.',
  },
  'custom_domain.check_dns': {
    title: 'Verificação de DNS (revendedora)',
    desc: 'Revendedora testou a propagação DNS do domínio próprio.',
  },
  'custom_domain.verify_dns': {
    title: 'Verificação de DNS (Admin)',
    desc: 'Admin verificou o apontamento DNS do domínio.',
  },
  'custom_domain.auto_configure_failed': {
    title: 'Hostinger 1-Clique indisponível',
    desc: 'Domínio fora da conta Hostinger ou sem token; orientação gerada para WhatsApp.',
  },
  'custom_domain.dns_pending': {
    title: 'DNS aguardando propagação',
    desc: 'Domínio marcado como pendente até o DNS apontar para a VPS.',
  },
  'custom_domain.activate': {
    title: 'Domínio próprio ativado',
    desc: 'Domínio liberado para a vitrine e autorizado no HTTPS automático (Caddy).',
  },
  'custom_domain.reject': {
    title: 'Domínio próprio rejeitado',
    desc: 'Solicitação de domínio rejeitada pelo Admin.',
  },
  'custom_domain.disable': {
    title: 'Domínio próprio desativado',
    desc: 'Domínio desvinculado pelo Admin.',
  },
  'payout.request': {
    title: 'Saque PIX solicitado',
    desc: 'Revendedora pediu transferência do saldo disponível.',
  },
  'payout.approve': {
    title: 'Saque PIX aprovado',
    desc: 'Solicitação de saque aprovada pelo Admin para pagamento.',
  },
  'payout.pay': {
    title: 'Saque PIX pago',
    desc: 'Pagamento confirmado e baixado na carteira da revendedora.',
  },
  'payout.reject': {
    title: 'Saque PIX rejeitado',
    desc: 'Solicitação recusada e saldo devolvido à carteira da revendedora.',
  },
  'payout.pix_key_revealed': {
    title: 'Chave PIX revelada (LGPD)',
    desc: 'Admin visualizou a chave PIX criptografada para efetuar o pagamento.',
  },
  'settings.update': {
    title: 'Configurações atualizadas',
    desc: 'Taxas, prazos de liberação ou endereço da fábrica alterados.',
  },
};

function describeAuditAction(action) {
  const raw = String(action || '');
  if (AUDIT_ACTION_INFO[raw]) return AUDIT_ACTION_INFO[raw];
  if (raw.startsWith('showcase.media.')) {
    const slot = raw.replace('showcase.media.', '');
    return {
      title: `Mídia da vitrine alterada (${slot})`,
      desc: 'Upload ou troca de logo/banner exibido na vitrine da revendedora.',
    };
  }
  return {
    title: raw || 'Evento registrado',
    desc: 'Registro técnico imutável do módulo Drop da Avante.',
  };
}

export function AuditTab({ token: tokenProp } = {}) {
  const [page, setPage] = useState(1);
  const [actorFilter, setActorFilter] = useState('');
  const [data, setData] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await admin.audit(getToken(tokenProp), page, actorFilter);
      setData(res);
      setItems(extractList(res));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [tokenProp, page, actorFilter]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-stone-900 dark:text-white">
            Histórico Imutável de Auditoria
          </h2>
          <p className="text-xs text-stone-600 dark:text-zinc-400">
            Registro permanente de segurança: mostra quem executou cada ação, qual revendedora foi envolvida e o que mudou.
          </p>
        </div>
        <select
          className={`${INPUT_CLS} !w-auto`}
          value={actorFilter}
          onChange={(e) => { setActorFilter(e.target.value); setPage(1); }}
          aria-label="Filtrar por responsável"
        >
          <option value="">Todos os responsáveis</option>
          <option value="reseller">Somente Revendedoras</option>
          <option value="admin">Somente Admin</option>
          <option value="customer">Somente Clientes</option>
          <option value="system">Somente Sistema</option>
        </select>
      </Card>

      <ErrorBox error={error} />
      <Card className="overflow-x-auto p-0">
        {loading && items.length === 0 ? (
          <Empty>Carregando auditoria…</Empty>
        ) : items.length === 0 ? (
          <Empty>Nenhum evento de auditoria registrado.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-300 bg-stone-100 text-xs font-semibold uppercase text-stone-700 dark:border-zinc-800 dark:bg-transparent dark:font-normal dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Quem fez</th>
                <th className="px-4 py-3">O que aconteceu (e para que serve)</th>
                <th className="px-4 py-3">Vitrine / Registro envolvido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-300/80 dark:divide-zinc-800">
              {items.map((l) => {
                const actorInfo = ACTOR_LABELS[l.actor_type] || ACTOR_LABELS.system;
                const act = describeAuditAction(l.action);
                return (
                  <tr key={l.id} className="text-stone-900 hover:bg-[#FCF9F5] dark:text-zinc-200 dark:hover:bg-transparent">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-stone-700 dark:text-zinc-300">
                      {fmtDateTime(l.created)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge tone={actorInfo.tone}>{actorInfo.label}</Badge>
                        <span className="font-semibold text-stone-900 dark:text-white">
                          {l.actor_name || l.actor}
                        </span>
                      </div>
                      {l.actor && l.actor_name && l.actor_name !== l.actor && (
                        <p className="mt-0.5 font-mono text-[10px] text-stone-500 dark:text-zinc-500">
                          ID: {l.actor}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-stone-900 dark:text-white">{act.title}</p>
                      <p className="mt-0.5 text-[11px] text-stone-600 dark:text-zinc-400">{act.desc}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-stone-400 dark:text-zinc-500">{l.action}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-stone-900 dark:text-zinc-200">
                        {l.entity_label || `${l.entity_type}:${l.entity_id}`}
                      </p>
                      {l.reseller_name && !String(l.entity_label || '').includes(l.reseller_name) && (
                        <p className="mt-0.5 text-[11px] text-stone-600 dark:text-zinc-400">
                          Revendedora: <strong>{l.reseller_name}</strong>
                        </p>
                      )}
                      <p className="mt-0.5 font-mono text-[10px] text-stone-400 dark:text-zinc-500">
                        {l.entity_type}:{l.entity_id}
                      </p>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
      <Pager page={page} hasMore={hasMorePages(data, items)} onChange={setPage} disabled={loading} />
    </div>
  );
}
