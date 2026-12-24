import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Globe, Loader2, Zap, RefreshCw, Check, X, Ban, Copy, MessageCircle, ExternalLink, AlertTriangle, BadgeDollarSign,
} from 'lucide-react';
import { adminPb } from '@/context/AdminAuthContext.jsx';
import { admin, fmtBRL, toCents } from '@/lib/dropApi.js';

const card = 'bg-white border border-stone-300 dark:bg-zinc-900 dark:border-zinc-800 rounded-xl p-4 text-stone-900 dark:text-white shadow-sm';
const input = 'rounded-lg border border-stone-400/90 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-stone-900 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#c59b5f]';
const btn = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors disabled:opacity-50';
const btnGold = `${btn} bg-[#c59b5f] border-[#c59b5f] text-black hover:opacity-90`;
const btnGhost = `${btn} border-stone-400 text-stone-800 hover:bg-stone-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800`;
const th = 'text-left text-xs uppercase tracking-wide font-semibold text-stone-700 bg-stone-100 border-b border-stone-300 dark:bg-transparent dark:border-zinc-800 dark:font-normal dark:text-zinc-400 px-3 py-2';
const td = 'px-3 py-2.5 text-sm border-t border-stone-200/90 dark:border-zinc-800 align-top';

const STATUS_BADGE = {
  requested: ['Solicitado', 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'],
  dns_pending: ['Aguardando DNS', 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300'],
  active: ['Ativo', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'],
  rejected: ['Rejeitado', 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'],
  disabled: ['Desativado', 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'],
};

const PROVIDER_LABEL = {
  hostinger: 'Hostinger',
  registro_br: 'Registro.br',
  outro: 'Outro',
};

const adminToken = () => adminPb.authStore.token;

function buildWaLink(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '');
  const full = digits.length >= 10 && !digits.startsWith('55') ? `55${digits}` : digits;
  const base = full ? `https://wa.me/${full}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text || '')}`;
}

export default function DropAdminDomainsTab() {
  const [status, setStatus] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [waAlert, setWaAlert] = useState(null);

  const [cfg, setCfg] = useState(null);
  const [cfgSaving, setCfgSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const d = await admin.settings(adminToken());
      setCfg({
        custom_domain_enabled: !!d.custom_domain_enabled,
        hostinger_affiliate_url: d.hostinger_affiliate_url ?? '',
        custom_domain_min_orders: String(d.custom_domain_min_orders ?? 0),
        custom_domain_dns_target: d.custom_domain_dns_target ?? '',
        custom_domain_support_whatsapp: d.custom_domain_support_whatsapp ?? '',
        domain_sale_enabled: !!d.domain_sale_enabled,
        domain_sale_price_reais: ((Number(d.domain_sale_price_cents) || 12990) / 100).toFixed(2).replace('.', ','),
        domain_sale_tlds: d.domain_sale_tlds ?? 'com.br,com',
      });
    } catch (e) {
      toast.error(e.message || 'Erro ao carregar configurações de domínio.');
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await admin.domains(adminToken(), status);
      setRows(data?.items || []);
    } catch (e) {
      toast.error(e.message || 'Erro ao carregar domínios.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    load();
  }, [load]);

  const saveDomainSettings = async (e) => {
    e.preventDefault();
    if (!cfg) return;
    setCfgSaving(true);
    try {
      const minOrders = Math.max(0, Number.parseInt(String(cfg.custom_domain_min_orders ?? '0'), 10) || 0);
      await admin.saveSettings(adminToken(), {
        custom_domain_enabled: !!cfg.custom_domain_enabled,
        hostinger_affiliate_url: String(cfg.hostinger_affiliate_url || '').trim(),
        custom_domain_min_orders: minOrders,
        custom_domain_dns_target: String(cfg.custom_domain_dns_target || '').trim(),
        custom_domain_support_whatsapp: String(cfg.custom_domain_support_whatsapp || '').replace(/\D/g, ''),
        domain_sale_enabled: !!cfg.domain_sale_enabled,
        domain_sale_price_cents: toCents(cfg.domain_sale_price_reais),
        domain_sale_tlds: String(cfg.domain_sale_tlds || 'com.br,com').trim(),
      });
      toast.success('Configurações de domínio salvas e registradas na auditoria.');
    } catch (err) {
      toast.error(err.message || 'Erro ao salvar configurações de domínio.');
    } finally {
      setCfgSaving(false);
    }
  };

  const handleAutoConfigure = async (row) => {
    setBusyId(row.id);
    setWaAlert(null);
    try {
      const res = await admin.autoConfigureDomain(adminToken(), row.id, {});
      if (res?.ok) {
        toast.success(`Domínio ${row.domain} configurado e ativado!`);
      } else {
        toast.warning(res?.message || 'Não foi possível configurar automaticamente na Hostinger.');
        if (res?.whatsapp_text) {
          setWaAlert({
            domain: row.domain,
            reseller: row.reseller_name || 'Revendedora',
            phone: row.contact_phone || '',
            message: res.message || '',
            whatsapp_text: res.whatsapp_text,
          });
        }
      }
      await load();
    } catch (e) {
      toast.error(e.message || 'Erro ao configurar domínio.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecision = async (row, action) => {
    let reason = '';
    if (action !== 'verify_dns' && action !== 'mark_paid') {
      const promptLabel = {
        activate: 'Ativar domínio manualmente',
        reject: 'Rejeitar solicitação de domínio',
        disable: 'Desativar domínio',
      }[action];
      const typed = window.prompt(`${promptLabel} (${row.domain}) — informe o motivo:`);
      if (!typed || !typed.trim()) return;
      reason = typed.trim();
    }

    setBusyId(row.id);
    try {
      const res = await admin.decideDomain(adminToken(), row.id, { action, reason });
      if (action === 'verify_dns') {
        if (res?.dns?.ok) toast.success(res.dns.message || 'DNS OK!');
        else toast.info(res?.dns?.message || 'DNS ainda não propagado.');
      } else {
        toast.success('Ação registrada na auditoria.');
      }
      await load();
    } catch (e) {
      toast.error(e.message || 'Erro ao atualizar domínio.');
    } finally {
      setBusyId(null);
    }
  };

  const copyWaText = async () => {
    if (!waAlert?.whatsapp_text) return;
    try {
      await navigator.clipboard.writeText(waAlert.whatsapp_text);
      toast.success('Mensagem copiada para a área de transferência!');
    } catch {
      toast.error('Não foi possível copiar automaticamente.');
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Configurações de Domínio Próprio & Parceria Hostinger */}
      <form onSubmit={saveDomainSettings} className={`${card} grid gap-4 md:grid-cols-2 lg:grid-cols-4`}>
        <div className="md:col-span-2 lg:col-span-4 border-b border-stone-200 pb-2 dark:border-zinc-800">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">Domínio Próprio &amp; Parceria Hostinger</h2>
          <p className="text-xs text-stone-600 dark:text-zinc-400">
            Ative o card de domínio próprio no Portal da Parceira, configure seu link de indicação Hostinger para gerar caixa e defina o alvo DNS da VPS.
          </p>
        </div>
        {!cfg ? (
          <div className="md:col-span-2 lg:col-span-4 flex items-center gap-2 py-2 text-xs text-stone-600 dark:text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#c59b5f]" />
            Carregando configurações…
          </div>
        ) : (
          <>
            <div className="md:col-span-2 lg:col-span-4">
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-stone-900 dark:text-zinc-100">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-stone-400 accent-[#c59b5f]"
                  checked={!!cfg.custom_domain_enabled}
                  onChange={(e) => setCfg((f) => ({ ...f, custom_domain_enabled: e.target.checked }))}
                />
                Habilitar Domínio Próprio para revendedoras no Portal da Parceira
              </label>
            </div>
            <div className="md:col-span-2">
              <label className="block space-y-1">
                <span className="block text-xs font-medium text-stone-700 dark:text-zinc-300">Link de indicação Hostinger (gera caixa)</span>
                <input
                  type="url"
                  className={`${input} w-full`}
                  placeholder="https://www.hostinger.com/br?REFERRALCODE=..."
                  value={cfg.hostinger_affiliate_url}
                  onChange={(e) => setCfg((f) => ({ ...f, hostinger_affiliate_url: e.target.value }))}
                />
                <span className="block text-[11px] text-stone-500 dark:text-zinc-400">Exibido no botão &apos;Ainda não tenho domínio (comprar na Hostinger)&apos;</span>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-stone-700 dark:text-zinc-300">Alvo DNS da VPS (IPv4 ou CNAME)</span>
              <input
                className={`${input} w-full`}
                placeholder="Ex: 179.198.100.7"
                value={cfg.custom_domain_dns_target}
                onChange={(e) => setCfg((f) => ({ ...f, custom_domain_dns_target: e.target.value }))}
              />
              <span className="block text-[11px] text-stone-500 dark:text-zinc-400">Ex: IP da VPS ou avantelingerie.com.br</span>
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-stone-700 dark:text-zinc-300">Meta mínima de vendas aprovadas</span>
              <input
                type="number"
                min={0}
                className={`${input} w-full`}
                value={cfg.custom_domain_min_orders}
                onChange={(e) => setCfg((f) => ({ ...f, custom_domain_min_orders: e.target.value }))}
              />
              <span className="block text-[11px] text-stone-500 dark:text-zinc-400">0 = liberado para todas as revendedoras</span>
            </label>
            <div className="md:col-span-2">
              <label className="block space-y-1">
                <span className="block text-xs font-medium text-stone-700 dark:text-zinc-300">WhatsApp de suporte para domínios (opcional)</span>
                <input
                  className={`${input} w-full`}
                  placeholder="5522981124281"
                  value={cfg.custom_domain_support_whatsapp}
                  onChange={(e) => setCfg((f) => ({ ...f, custom_domain_support_whatsapp: e.target.value }))}
                />
                <span className="block text-[11px] text-stone-500 dark:text-zinc-400">Apenas dígitos com DDD (ex: 5522981124281)</span>
              </label>
            </div>

            <div className="md:col-span-2 lg:col-span-4 border-t border-stone-200 pt-4 dark:border-zinc-800 space-y-3">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-800 dark:text-zinc-200">
                  Venda Direta de Domínio pela Avante (Disponibilidade em Tempo Real + Anti-Premium)
                </h3>
                <p className="text-xs text-stone-600 dark:text-zinc-400">
                  A revendedora pesquisa se o domínio está livre direto no Portal (via API Hostinger), domínios caros/premium são bloqueados automaticamente e você cobra um valor fixo anual com margem garantida.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-stone-900 dark:text-zinc-100">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-stone-400 accent-[#c59b5f]"
                  checked={!!cfg.domain_sale_enabled}
                  onChange={(e) => setCfg((f) => ({ ...f, domain_sale_enabled: e.target.checked }))}
                />
                Ativar buscador e venda direta de domínio pela Avante no Portal da Parceira
              </label>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block space-y-1">
                  <span className="block text-xs font-medium text-stone-700 dark:text-zinc-300">Preço anual cobrado (R$)</span>
                  <input
                    className={`${input} w-full`}
                    inputMode="decimal"
                    placeholder="129,90"
                    value={cfg.domain_sale_price_reais}
                    onChange={(e) => setCfg((f) => ({ ...f, domain_sale_price_reais: e.target.value }))}
                  />
                  <span className="block text-[11px] text-stone-500 dark:text-zinc-400">Ex.: 129,90 (custo médio Hostinger ~R$ 45/ano)</span>
                </label>
                <div className="sm:col-span-2">
                  <label className="block space-y-1">
                    <span className="block text-xs font-medium text-stone-700 dark:text-zinc-300">Extensões tabeladas permitidas</span>
                    <input
                      className={`${input} w-full`}
                      placeholder="com.br,com"
                      value={cfg.domain_sale_tlds}
                      onChange={(e) => setCfg((f) => ({ ...f, domain_sale_tlds: e.target.value }))}
                    />
                    <span className="block text-[11px] text-stone-500 dark:text-zinc-400">Separadas por vírgula. Só extensões de custo fixo previsível.</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-end md:col-span-2 lg:col-span-4 pt-1">
              <button type="submit" disabled={cfgSaving} className={`${btnGold} px-4 py-2 text-sm`}>
                {cfgSaving ? 'Salvando…' : 'Salvar Configurações de Domínio'}
              </button>
            </div>
          </>
        )}
      </form>

      {/* 2. Domínios Próprios das Revendedoras */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-stone-900 dark:text-white">
              <Globe className="h-4 w-4 text-[#c59b5f]" />
              Domínios Próprios das Revendedoras
            </h2>
            <p className="text-xs text-stone-600 dark:text-zinc-400">
              Use <strong>Configurar na Hostinger &amp; Ativar</strong> para apontar o DNS em 1 clique e liberar o HTTPS automático via Caddy.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select className={input} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Todos os status</option>
              <option value="requested">Solicitados</option>
              <option value="dns_pending">Aguardando DNS</option>
              <option value="active">Ativos</option>
              <option value="rejected">Rejeitados</option>
              <option value="disabled">Desativados</option>
            </select>
            <button type="button" className={btnGhost} onClick={load} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>
        </div>
      </div>

      {/* Alerta com texto pronto de WhatsApp quando o domínio não está na Hostinger */}
      {waAlert && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-stone-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-sm font-semibold">
                  Domínio {waAlert.domain} ({waAlert.reseller}) — ação necessária
                </p>
                <p className="text-xs text-stone-700 dark:text-amber-200/90">{waAlert.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setWaAlert(null)}
              className="text-xs font-semibold underline opacity-75 hover:opacity-100"
            >
              Fechar
            </button>
          </div>
          <pre className="whitespace-pre-wrap rounded-lg border border-amber-200 bg-white/90 p-3 text-xs text-stone-800 dark:border-amber-900 dark:bg-zinc-950/70 dark:text-zinc-200 font-sans">
            {waAlert.whatsapp_text}
          </pre>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copyWaText} className={btnGhost}>
              <Copy className="h-3.5 w-3.5" />
              Copiar mensagem
            </button>
            <a
              href={buildWaLink(waAlert.phone, waAlert.whatsapp_text)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Abrir WhatsApp para {waAlert.reseller}
            </a>
          </div>
        </div>
      )}

      <div className={card}>
        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-stone-600 dark:text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#c59b5f]" />
            Carregando solicitações de domínio…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Domínio</th>
                  <th className={th}>Revendedora / Vitrine</th>
                  <th className={th}>Origem / Modo</th>
                  <th className={th}>Status &amp; DNS</th>
                  <th className={th}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td className={td} colSpan={5}>Nenhuma solicitação de domínio próprio encontrada.</td>
                  </tr>
                )}
                {rows.map((r) => {
                  const [stLabel, stCls] = STATUS_BADGE[r.status] || [r.status, 'bg-zinc-100 text-zinc-700'];
                  const busy = busyId === r.id;
                  return (
                    <tr key={r.id} className="hover:bg-[#FCF9F5] dark:hover:bg-zinc-800/40">
                      <td className={td}>
                        <div className="font-semibold text-stone-900 dark:text-white flex items-center gap-1.5">
                          {r.domain}
                          {r.status === 'active' && (
                            <a
                              href={`https://${r.domain}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#a98048] hover:opacity-80"
                              title="Abrir domínio"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                        {r.notes && (
                          <p className="mt-1 max-w-xs text-xs text-stone-600 dark:text-zinc-400">{r.notes}</p>
                        )}
                      </td>
                      <td className={td}>
                        <div className="font-medium">{r.reseller_name || r.reseller_id}</div>
                        <div className="text-xs text-stone-600 dark:text-zinc-400">
                          {r.showcase_slug ? `/v/${r.showcase_slug}` : '—'}
                        </div>
                      </td>
                      <td className={td}>
                        <div className="text-xs font-medium">{PROVIDER_LABEL[r.provider_hint] || r.provider_hint || '—'}</div>
                        <div className="text-xs text-stone-500 dark:text-zinc-400">
                          {r.purchase_requested
                            ? `Registro pela Avante (${fmtBRL(r.quoted_price_cents)})`
                            : (r.mode === 'self_service' ? 'Avançado (DNS próprio)' : 'Assistido (equipe)')}
                        </div>
                        {r.purchase_requested && (
                          <span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            r.payment_status === 'paid'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                          }`}>
                            {r.payment_status === 'paid' ? 'PIX Pago' : 'Aguardando PIX'}
                          </span>
                        )}
                        {r.hostinger_auto_configured && (
                          <span className="mt-1 ml-1 inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                            Hostinger 1-Clique
                          </span>
                        )}
                      </td>
                      <td className={td}>
                        <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${stCls}`}>
                          {stLabel}
                        </span>
                        {r.last_check_message && (
                          <p className="mt-1 max-w-xs text-xs text-stone-600 dark:text-zinc-400">{r.last_check_message}</p>
                        )}
                      </td>
                      <td className={td}>
                        <div className="flex flex-wrap gap-1.5">
                          {r.purchase_requested && r.payment_status !== 'paid' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDecision(r, 'mark_paid')}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors disabled:opacity-50"
                            >
                              <BadgeDollarSign className="h-3.5 w-3.5" />
                              Marcar Pago
                            </button>
                          )}
                          {r.status !== 'active' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleAutoConfigure(r)}
                              className={btnGold}
                            >
                              <Zap className="h-3 w-3" />
                              {busy ? 'Processando…' : 'Configurar na Hostinger & Ativar'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDecision(r, 'verify_dns')}
                            className={btnGhost}
                          >
                            <RefreshCw className="h-3 w-3" />
                            Verificar DNS
                          </button>
                          {r.status !== 'active' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDecision(r, 'activate')}
                              className={btnGhost}
                            >
                              <Check className="h-3 w-3" />
                              Ativar manual
                            </button>
                          )}
                          {r.status !== 'rejected' && r.status !== 'active' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDecision(r, 'reject')}
                              className={btnGhost}
                            >
                              <X className="h-3 w-3" />
                              Rejeitar
                            </button>
                          )}
                          {r.status === 'active' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDecision(r, 'disable')}
                              className={btnGhost}
                            >
                              <Ban className="h-3 w-3" />
                              Desativar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
