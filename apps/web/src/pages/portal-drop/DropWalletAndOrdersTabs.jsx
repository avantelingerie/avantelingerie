import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Wallet,
  Clock,
  TrendingUp,
  Banknote,
  KeyRound,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Package,
  AlertTriangle,
  X,
} from 'lucide-react';
import { portal, fmtBRL, toCents } from '@/lib/dropApi.js';

const PAYOUT_STATUS = {
  requested: { label: 'Solicitado', cls: 'border border-amber-300 bg-amber-50 text-amber-900' },
  approved: { label: 'Aprovado', cls: 'border border-blue-300 bg-blue-50 text-blue-900' },
  paid: { label: 'Pago', cls: 'border border-emerald-300 bg-emerald-50 text-emerald-900' },
  rejected: { label: 'Recusado', cls: 'border border-red-300 bg-red-50 text-red-900' },
};

const ENTRY_STATUS = {
  pending: { label: 'Pendente', cls: 'border border-amber-300 bg-amber-50 text-amber-900' },
  available: { label: 'Disponível', cls: 'border border-emerald-300 bg-emerald-50 text-emerald-900' },
  blocked: { label: 'Bloqueado', cls: 'border border-red-300 bg-red-50 text-red-900' },
  reversed: { label: 'Estornado', cls: 'border border-red-300 bg-red-50 text-red-900' },
};

const ENTRY_TYPE_LABELS = {
  sale_result: 'Lucro de venda',
  payout: 'Saque PIX',
  payout_release: 'Liberação de saque',
  reversal: 'Estorno',
  adjustment: 'Ajuste',
};

const PAYMENT_STATUS = {
  pending: 'Aguardando pagamento',
  approved: 'Pago',
  rejected: 'Recusado',
  cancelled: 'Cancelado',
  refunded: 'Reembolsado',
  charged_back: 'Estornado',
};

const LOGISTICS_STATUS = {
  pending: 'Aguardando envio',
  shipped: 'Enviado',
  delivered: 'Entregue',
};

const cardCls =
  'rounded-2xl border border-[#cbbba3] bg-white p-5 shadow-[0_4px_16px_rgba(24,20,16,0.06)] transition-all duration-200 hover:border-[#b08646] hover:shadow-[0_16px_38px_rgba(24,20,16,0.12)] focus-within:border-[#9e773a] focus-within:shadow-[0_16px_38px_rgba(24,20,16,0.13)] sm:p-6';

const fmtDate = (v) => {
  if (!v) return '—';
  const d = new Date(String(v).replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR');
};

const fmtDateTime = (v) => {
  if (!v) return '—';
  const d = new Date(String(v).replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR');
};

const newKey = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function Badge({ map, value }) {
  const s = map[value] || { label: value || '—', cls: 'border border-stone-300 bg-stone-100 text-neutral-800' };
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.cls}`}>{s.label}</span>;
}

function StatCard({ icon: Icon, label, value, tone = 'text-neutral-950', highlight = false }) {
  return (
    <div
      className={`rounded-2xl border p-4 shadow-[0_4px_16px_rgba(24,20,16,0.06)] transition-all duration-200 hover:border-[#b08646] hover:shadow-[0_14px_34px_rgba(24,20,16,0.12)] sm:p-5 ${
        highlight
          ? 'border-[#b08646] bg-gradient-to-br from-[#F7F1E7] via-white to-white'
          : 'border-[#cbbba3] bg-white'
      }`}
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-neutral-700">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#cbbba3] bg-[#F7F1E7] text-[#8a6328]">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span>{label}</span>
      </div>
      <div className={`mt-2.5 font-serif text-2xl font-bold tracking-tight ${tone}`}>{value}</div>
    </div>
  );
}

function Spinner() {
  return (
    <div className="flex justify-center py-10 text-neutral-600">
      <Loader2 className="h-6 w-6 animate-spin" aria-label="Carregando" />
    </div>
  );
}

function Pager({ page, totalPages, onChange, disabled }) {
  if (!totalPages || totalPages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-center gap-3 text-sm">
      <button
        type="button"
        disabled={disabled || page <= 1}
        onClick={() => onChange(page - 1)}
        className="rounded border border-neutral-400 p-1.5 disabled:opacity-40"
        aria-label="Página anterior"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <span>Página {page} de {totalPages}</span>
      <button
        type="button"
        disabled={disabled || page >= totalPages}
        onClick={() => onChange(page + 1)}
        className="rounded border border-neutral-400 p-1.5 disabled:opacity-40"
        aria-label="Próxima página"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

function PixKeyModal({ token, onClose, onSaved }) {
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const pixKey = value.trim();
    if (pixKey.length < 5) {
      toast.error('Informe uma chave PIX válida.');
      return;
    }
    setSaving(true);
    try {
      const res = await portal.savePixKey(token, pixKey);
      toast.success(`Chave PIX salva (final ${res?.pix_key_last4 || '****'}).`);
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between">
          <h3 className="text-lg font-semibold">Chave PIX para saque</h3>
          <button type="button" onClick={onClose} aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>
        <p className="mt-2 text-sm text-neutral-600">
          Por segurança, sua chave é armazenada de forma criptografada e apenas os 4 últimos dígitos ficam visíveis.
        </p>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
          autoComplete="off"
          placeholder="CPF, e-mail, telefone ou chave aleatória"
          className="mt-4 w-full rounded-md border border-neutral-400 px-3 py-2 text-sm"
        />
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-md border border-neutral-400 px-4 py-2 text-sm">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar chave
          </button>
        </div>
      </form>
    </div>
  );
}

function PayoutModal({ token, summary, minCents, onClose, onDone }) {
  const [amount, setAmount] = useState((summary.available_cents / 100).toFixed(2).replace('.', ','));
  const [saving, setSaving] = useState(false);
  const keyRef = useRef(newKey());

  const cents = toCents(amount);
  const hasMin = Number(minCents) > 0;
  const effectiveMin = hasMin ? Number(minCents) : 1;
  const invalid = cents < effectiveMin || cents > summary.available_cents;

  const submit = async (e) => {
    e.preventDefault();
    if (invalid || saving) return;
    setSaving(true);
    try {
      await portal.requestPayout(token, { amountCents: cents, idempotencyKey: keyRef.current });
      toast.success('Saque solicitado com sucesso.');
      onDone();
    } catch (err) {
      toast.error(err.message);
      if (err.status && err.status < 500) keyRef.current = newKey();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between">
          <h3 className="text-lg font-semibold">Solicitar saque</h3>
          <button type="button" onClick={onClose} aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>
        <p className="mt-2 text-sm text-neutral-600">
          Disponível: <strong>{fmtBRL(summary.available_cents)}</strong> · {hasMin ? `Mínimo: ${fmtBRL(minCents)}` : 'Sem valor mínimo'}
        </p>
        <label className="mt-4 block text-sm font-medium" htmlFor="payout-amount">Valor (R$)</label>
        <input
          id="payout-amount"
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="mt-1 w-full rounded-md border border-neutral-400 px-3 py-2 text-sm"
        />
        {invalid && (
          <p className="mt-1 text-xs text-red-600">
            {hasMin
              ? `O valor deve estar entre ${fmtBRL(minCents)} e ${fmtBRL(summary.available_cents)}.`
              : `Informe um valor maior que R$ 0,00 e até ${fmtBRL(summary.available_cents)}.`}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-md border border-neutral-400 px-4 py-2 text-sm">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || invalid}
            className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Confirmar saque
          </button>
        </div>
      </form>
    </div>
  );
}

export function WalletTab({ token }) {
  const [wallet, setWallet] = useState(null);
  const [payouts, setPayouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showPix, setShowPix] = useState(false);
  const [showPayout, setShowPayout] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [w, p] = await Promise.all([portal.wallet(token), portal.payouts(token)]);
      setWallet(w);
      setPayouts(p?.items || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  if (loading && !wallet) return <Spinner />;
  if (!wallet) return <p className="py-8 text-center text-sm text-neutral-600">Carteira indisponível.</p>;

  const { summary, entries = [], settings } = wallet;
  const hasPix = wallet.wallet?.has_pix_key;
  const canRequest = summary.can_request_payout && hasPix;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <StatCard icon={Wallet} label="Disponível para saque" value={fmtBRL(summary.available_cents)} tone="text-emerald-700" highlight />
        <StatCard icon={Clock} label="A liberar (pendente)" value={fmtBRL(summary.pending_cents)} />
        <StatCard icon={TrendingUp} label="Em trânsito (projeção)" value={fmtBRL(summary.projected_cents)} />
        <StatCard icon={Banknote} label="Total já sacado" value={fmtBRL(summary.paid_out_cents)} />
      </div>

      {summary.reserved_payout_cents > 0 && (
        <div className="rounded-xl border border-[#cbbba3] bg-[#F7F1E7] px-4 py-2.5 text-xs font-medium text-neutral-800">
          Em saque solicitado (reservado): <strong className="font-bold text-neutral-950">{fmtBRL(summary.reserved_payout_cents)}</strong>
        </div>
      )}

      {summary.negative_balance_cents > 0 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Há um saldo negativo de <strong>{fmtBRL(summary.negative_balance_cents)}</strong> referente a estornos.
            Novos saques ficam bloqueados até a compensação com suas próximas vendas.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#cbbba3] bg-gradient-to-r from-[#F7F1E7] via-[#FBF8F3] to-white p-5 shadow-[0_4px_16px_rgba(24,20,16,0.06)] transition-all duration-200 hover:border-[#b08646] hover:shadow-[0_14px_34px_rgba(24,20,16,0.12)]">
        <div className="flex-1 text-sm">
          <div className="flex items-center gap-2 font-bold text-neutral-950">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#cbbba3] bg-white text-[#8a6328]">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            Chave PIX: <span className={hasPix ? 'text-emerald-800' : 'text-amber-800'}>{hasPix ? 'cadastrada' : 'não cadastrada'}</span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-neutral-700">
            {Number(settings.min_payout_cents) > 0 ? (
              <>Saque mínimo <strong className="text-neutral-950">{fmtBRL(settings.min_payout_cents)}</strong></>
            ) : (
              <strong className="text-neutral-950">Saque sem valor mínimo</strong>
            )}{' '}
            · Ciclo semanal ({settings.payout_cycle_days}d) ·
            Taxa do gateway: {(settings.pix_fee_bps / 100).toFixed(0)}% PIX / {(settings.card_fee_bps / 100).toFixed(0)}% Cartão sobre o total pago
          </p>
          <p className="mt-0.5 text-xs font-medium text-neutral-700">
            Liberação PIX: {settings.pix_release_days_after_delivery}d após entrega · Cartão:{' '}
            {settings.card_release_days_after_paid}d após venda + mínimo {settings.card_release_days_after_delivery}d após entrega.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPix(true)}
            className="rounded-xl border border-stone-400 bg-white px-4 py-2.5 text-xs font-semibold text-neutral-900 transition hover:border-[#8a6328] hover:bg-[#FAF6F0]"
          >
            {hasPix ? 'Alterar chave PIX' : 'Cadastrar chave PIX'}
          </button>
          <button
            type="button"
            disabled={!canRequest}
            onClick={() => setShowPayout(true)}
            title={!hasPix ? 'Cadastre uma chave PIX primeiro' : !summary.can_request_payout ? (Number(settings.min_payout_cents) > 0 ? 'Saldo abaixo do mínimo ou bloqueado' : 'Sem saldo disponível ou carteira bloqueada') : ''}
            className="rounded-xl bg-[#121212] px-4 py-2.5 text-xs font-semibold text-[#f3dfb8] shadow-xs transition hover:bg-neutral-800 disabled:opacity-40"
          >
            Solicitar saque
          </button>
        </div>
      </div>

      <section className={cardCls}>
        <div className="mb-4 border-b border-stone-300 pb-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8a6328]">Movimentações</p>
          <h3 className="font-serif text-lg font-semibold text-neutral-950">Extrato Financeiro</h3>
        </div>
        {entries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-400 bg-[#FAF6F0]/60 p-6 text-center text-sm font-medium text-neutral-700">
            Nenhuma movimentação registrada ainda.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-stone-300 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-300 bg-[#F7F1E7] text-[11px] font-bold uppercase tracking-wider text-neutral-800">
                <tr>
                  <th className="px-3.5 py-2.5">Data</th>
                  <th className="px-3.5 py-2.5">Tipo</th>
                  <th className="px-3.5 py-2.5">Detalhamento</th>
                  <th className="px-3.5 py-2.5">Liberação</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-300">
                {entries.map((e) => {
                  const credit = e.direction === 'credit';
                  const b = e.breakdown;
                  return (
                    <tr key={e.id} className="transition-colors hover:bg-[#FAF6F0]/70">
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-medium text-neutral-800">{fmtDate(e.created)}</td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-semibold text-neutral-950">
                        {ENTRY_TYPE_LABELS[e.entry_type] || e.entry_type}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs font-medium text-neutral-700">
                        {b ? (
                          <>
                            Produtos {fmtBRL(b.gross_products_cents)} − Fábrica {fmtBRL(b.factory_cost_cents)} −{' '}
                            {e.gateway_fee_label || 'Taxa do gateway'} ({fmtBRL(b.gateway_fee_cents)})
                          </>
                        ) : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-medium text-neutral-800">{fmtDate(e.available_at)}</td>
                      <td className="px-3.5 py-2.5"><Badge map={ENTRY_STATUS} value={e.status} /></td>
                      <td className={`whitespace-nowrap px-3.5 py-2.5 text-right font-bold ${credit ? 'text-emerald-700' : 'text-red-700'}`}>
                        {credit ? '+' : '−'}{fmtBRL(e.amount_cents)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={cardCls}>
        <div className="mb-4 border-b border-stone-300 pb-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8a6328]">Transferências PIX</p>
          <h3 className="font-serif text-lg font-semibold text-neutral-950">Solicitações de Saque</h3>
        </div>
        {payouts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-400 bg-[#FAF6F0]/60 p-6 text-center text-sm font-medium text-neutral-700">
            Nenhum saque solicitado ainda.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-stone-300 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-300 bg-[#F7F1E7] text-[11px] font-bold uppercase tracking-wider text-neutral-800">
                <tr>
                  <th className="px-3.5 py-2.5">Solicitado em</th>
                  <th className="px-3.5 py-2.5">Chave PIX</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Pago em</th>
                  <th className="px-3.5 py-2.5 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-300">
                {payouts.map((p) => (
                  <tr key={p.id} className="transition-colors hover:bg-[#FAF6F0]/70">
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-medium text-neutral-800">{fmtDateTime(p.created)}</td>
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-neutral-800">•••• {p.pix_key_last4 || '----'}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge map={PAYOUT_STATUS} value={p.status} />
                      {p.status === 'rejected' && p.reason && (
                        <div className="mt-1 text-xs font-medium text-red-700">{p.reason}</div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-medium text-neutral-800">{fmtDate(p.paid_at)}</td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-bold text-neutral-950">{fmtBRL(p.amount_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showPix && (
        <PixKeyModal
          token={token}
          onClose={() => setShowPix(false)}
          onSaved={() => { setShowPix(false); load(); }}
        />
      )}
      {showPayout && (
        <PayoutModal
          token={token}
          summary={summary}
          minCents={settings.min_payout_cents}
          onClose={() => setShowPayout(false)}
          onDone={() => { setShowPayout(false); load(); }}
        />
      )}
    </div>
  );
}

export function OrdersTab({ token }) {
  const [data, setData] = useState({ items: [], page: 1, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await portal.orders(token, page);
      setData(res || { items: [], page: 1, totalPages: 1 });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, page]);

  useEffect(() => { load(); }, [load]);

  if (loading && !data.items.length) return <Spinner />;

  return (
    <section className={cardCls}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-stone-300 pb-3.5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8a6328]">Acompanhamento de Pedidos</p>
          <h3 className="font-serif text-lg font-semibold text-neutral-950">Histórico de Vendas da sua Vitrine</h3>
          <p className="mt-0.5 text-xs font-medium text-neutral-700">
            Dados pessoais da cliente final são protegidos conforme a LGPD (exibimos apenas primeiro nome e cidade/UF).
          </p>
        </div>
      </div>

      {data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-stone-400 bg-[#FAF6F0]/60 py-12 text-center text-sm font-medium text-neutral-700">
          <Package className="h-8 w-8 text-[#a98048]" />
          Nenhuma venda registrada ainda na sua vitrine.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-300 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-300 bg-[#F7F1E7] text-[11px] font-bold uppercase tracking-wider text-neutral-800">
              <tr>
                <th className="px-3.5 py-2.5">Pedido</th>
                <th className="px-3.5 py-2.5">Data</th>
                <th className="px-3.5 py-2.5">Cliente (LGPD)</th>
                <th className="px-3.5 py-2.5">Meio</th>
                <th className="px-3.5 py-2.5">Pagamento</th>
                <th className="px-3.5 py-2.5">Entrega</th>
                <th className="px-3.5 py-2.5 text-right">Produtos</th>
                <th className="px-3.5 py-2.5 text-right">Lucro Líquido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-300">
              {data.items.map((o) => (
                <tr key={o.id} className="transition-colors hover:bg-[#FAF6F0]/70">
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-xs font-bold text-neutral-950">{o.numero_pedido}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-medium text-neutral-800">{fmtDate(o.data_pedido)}</td>
                  <td className="px-3.5 py-2.5 font-semibold text-neutral-900">
                    {o.customer_first_name || 'Cliente'}
                    {(o.city || o.state) && (
                      <span className="ml-1 text-xs font-medium text-neutral-700">({[o.city, o.state].filter(Boolean).join('/')})</span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span className="inline-block rounded-full border border-[#d4c3aa] bg-[#F7F1E7] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#7a5620]">
                      {o.drop_payment_method === 'card' ? 'Cartão' : o.drop_payment_method || '—'}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-xs font-semibold text-neutral-800">
                    {PAYMENT_STATUS[o.drop_payment_status] || o.drop_payment_status}
                  </td>
                  <td className="px-3.5 py-2.5 text-xs font-semibold text-neutral-800">
                    {LOGISTICS_STATUS[o.drop_logistics_status] || o.drop_logistics_status}
                    {o.drop_delivered_at && <div className="text-[11px] font-medium text-neutral-600">{fmtDate(o.drop_delivered_at)}</div>}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-semibold text-neutral-900">{fmtBRL(o.profit?.gross_products_cents)}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-bold text-emerald-700">
                    {fmtBRL(o.profit?.net_result_cents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pager page={data.page || page} totalPages={data.totalPages || 1} onChange={setPage} disabled={loading} />
    </section>
  );
}
