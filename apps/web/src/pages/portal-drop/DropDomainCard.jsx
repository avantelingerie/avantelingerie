import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Globe, Loader2, ExternalLink, CheckCircle2, Clock, Sparkles, RefreshCw, ChevronDown,
  Search, ShieldCheck, MessageCircle, XCircle,
} from 'lucide-react';
import { portal, fmtBRL } from '@/lib/dropApi.js';

const cardCls =
  'rounded-2xl border border-[#cbbba3] bg-white p-5 sm:p-6 shadow-sm text-neutral-950 transition-all duration-200 hover:shadow-[0_10px_28px_-12px_rgba(138,99,40,0.22)] focus-within:border-[#8a6328]';
const inputCls =
  'w-full rounded-xl border border-[#cbbba3] bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder-neutral-500 focus:border-[#8a6328] focus:outline-none focus:ring-2 focus:ring-[#8a6328]/25';
const btnGold =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#8a6328] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#73511f] disabled:opacity-50';
const btnOutline =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-[#8a6328] bg-[#FCF9F5] px-4 py-2.5 text-sm font-semibold text-[#73511f] transition-colors hover:bg-[#f3e9d8] disabled:opacity-50';
const btnDark =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-neutral-700 disabled:opacity-50';

const STATUS_META = {
  requested: { label: 'Em configuração pela equipe', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  dns_pending: { label: 'Aguardando propagação DNS', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  active: { label: 'Domínio Ativo (HTTPS)', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  rejected: { label: 'Ajuste necessário', cls: 'bg-red-100 text-red-900 border-red-300' },
  disabled: { label: 'Desativado', cls: 'bg-neutral-200 text-neutral-800 border-neutral-300' },
};

const isIpTarget = (v) => /^\d+(\.\d+){3}$/.test(String(v || '').trim());

export default function DropDomainCard({ token, standalone = false }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [checkingDns, setCheckingDns] = useState(false);
  const [activePanel, setActivePanel] = useState(null); // null | 'assisted' | 'purchase'
  const [form, setForm] = useState({ domain: '', provider_hint: 'hostinger', notes: '' });
  const [selfDomain, setSelfDomain] = useState('');

  // Estado do buscador de disponibilidade (Fase 2.1)
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState(null);
  const [buyingDomain, setBuyingDomain] = useState('');
  const [purchaseConfirmation, setPurchaseConfirmation] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await portal.domain(token);
      setInfo(data);
      if (data?.domain?.domain) {
        setSelfDomain((prev) => prev || data.domain.domain);
      }
    } catch {
      setInfo(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <section className={cardCls}>
        <div className="flex items-center gap-2 text-sm text-neutral-600">
          <Loader2 className="h-4 w-4 animate-spin text-[#8a6328]" />
          Carregando opções de domínio próprio…
        </div>
      </section>
    );
  }

  if (!info || info.enabled === false) {
    if (!standalone) return null;
    return (
      <section className={cardCls}>
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCF9F5] border border-[#cbbba3] text-[#8a6328]">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-950">Seu Domínio Próprio (.com.br)</h3>
            <p className="mt-1 text-sm text-neutral-700">
              O recurso de domínio próprio ainda não está habilitado no momento. Assim que a equipe liberar, você poderá conectar ou adquirir seu endereço exclusivo por aqui.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const {
    eligible = true,
    approved_orders_count = 0,
    min_orders = 0,
    missing_orders = 0,
    hostinger_affiliate_url = '',
    dns_target = '',
    domain_sale_enabled = false,
    domain_sale_price_cents = 12990,
    domain_sale_tlds = ['com.br', 'com'],
    has_showcase = false,
    domain: current = null,
  } = info;

  const pct = min_orders > 0 ? Math.min(100, Math.round((approved_orders_count / min_orders) * 100)) : 100;
  const statusMeta = current ? (STATUS_META[current.status] || STATUS_META.requested) : null;

  const submitAssisted = async (e) => {
    e.preventDefault();
    if (!form.domain.trim()) {
      toast.error('Informe o domínio que você deseja conectar (ex: minhaloja.com.br).');
      return;
    }
    setBusy(true);
    try {
      await portal.requestDomain(token, {
        domain: form.domain.trim(),
        mode: 'assisted',
        provider_hint: form.provider_hint,
        notes: form.notes.trim(),
      });
      toast.success('Solicitação enviada! Nossa equipe vai configurar seu domínio.');
      setActivePanel(null);
      setForm({ domain: '', provider_hint: 'hostinger', notes: '' });
      await load();
    } catch (err) {
      toast.error(err.message || 'Não foi possível enviar a solicitação.');
    } finally {
      setBusy(false);
    }
  };

  const handleSearchAvailability = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      toast.error('Digite o nome que você gostaria para a sua loja (ex: lojadaana).');
      return;
    }
    setSearching(true);
    setSearchResult(null);
    setPurchaseConfirmation(null);
    try {
      const res = await portal.checkDomainAvailability(token, searchQuery.trim());
      if (!res?.ok) {
        toast.error(res?.message || 'Não foi possível consultar disponibilidade agora.');
      }
      setSearchResult(res);
    } catch (err) {
      toast.error(err.message || 'Erro ao consultar disponibilidade.');
    } finally {
      setSearching(false);
    }
  };

  const handleRequestPurchase = async (domainName) => {
    setBuyingDomain(domainName);
    try {
      const res = await portal.requestDomainPurchase(token, { domain: domainName });
      toast.success(`Domínio ${domainName} reservado! Confirme o pagamento com nossa equipe.`);
      setPurchaseConfirmation({
        domain: domainName,
        price_cents: res?.domain?.quoted_price_cents ?? domain_sale_price_cents,
        whatsapp_url: res?.whatsapp_url || '',
      });
      setSearchResult(null);
      await load();
    } catch (err) {
      toast.error(err.message || 'Não foi possível solicitar o registro deste domínio.');
    } finally {
      setBuyingDomain('');
    }
  };

  const submitSelfService = async (e) => {
    e.preventDefault();
    if (!selfDomain.trim()) {
      toast.error('Informe o domínio para salvar e verificar o DNS.');
      return;
    }
    setBusy(true);
    try {
      await portal.requestDomain(token, {
        domain: selfDomain.trim(),
        mode: 'self_service',
        provider_hint: 'outro',
      });
      const check = await portal.checkDomainDns(token);
      if (check?.ok) {
        toast.success('DNS verificado com sucesso! Seu domínio está pronto.');
      } else {
        toast.info(check?.dns?.message || 'Domínio salvo. Aguardando propagação do DNS.');
      }
      await load();
    } catch (err) {
      toast.error(err.message || 'Erro ao salvar domínio.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecheckDns = async () => {
    setCheckingDns(true);
    try {
      const res = await portal.checkDomainDns(token);
      if (res?.ok) {
        toast.success('DNS apontado corretamente!');
      } else {
        toast.info(res?.dns?.message || 'DNS ainda propagando. Tente novamente em alguns minutos.');
      }
      await load();
    } catch (err) {
      toast.error(err.message || 'Não foi possível verificar o DNS agora.');
    } finally {
      setCheckingDns(false);
    }
  };

  return (
    <section className={cardCls}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e5dac8] pb-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCF9F5] border border-[#cbbba3] text-[#8a6328]">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-950">Seu Domínio Próprio (.com.br)</h3>
            <p className="mt-0.5 text-xs sm:text-sm text-neutral-700">
              Tenha um endereço exclusivo para a sua loja (ex: <span className="font-medium text-neutral-900">suamarca.com.br</span>) com cadeado de segurança HTTPS automático.
            </p>
          </div>
        </div>
        {statusMeta && (
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.cls}`}>
            {current.status === 'active' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
            {statusMeta.label}
          </span>
        )}
      </div>

      {/* Status do domínio atual */}
      {current && (
        <div className="mt-4 rounded-xl border border-[#e5dac8] bg-[#FCF9F5] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Domínio vinculado</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {current.status === 'active' ? (
                  <a
                    href={`https://${current.domain}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-base font-bold text-[#73511f] hover:underline"
                  >
                    https://{current.domain}
                    <ExternalLink className="h-4 w-4" />
                  </a>
                ) : (
                  <span className="text-base font-bold text-neutral-900">{current.domain}</span>
                )}
                {current.purchase_requested && (
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    current.payment_status === 'paid'
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-amber-100 text-amber-900'
                  }`}>
                    {current.payment_status === 'paid'
                      ? `Registro pela Avante · Pago (${fmtBRL(current.quoted_price_cents)})`
                      : `Registro pela Avante · Aguardando PIX (${fmtBRL(current.quoted_price_cents)})`}
                  </span>
                )}
              </div>
              {current.last_check_message && (
                <p className="mt-1 text-xs text-neutral-600">{current.last_check_message}</p>
              )}
              {current.status === 'rejected' && current.notes && (
                <p className="mt-1 text-xs font-medium text-red-700">Observação da equipe: {current.notes}</p>
              )}
            </div>
            {current.status === 'dns_pending' && (
              <button
                type="button"
                onClick={handleRecheckDns}
                disabled={checkingDns}
                className={btnDark}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingDns ? 'animate-spin' : ''}`} />
                {checkingDns ? 'Verificando…' : 'Verificar DNS novamente'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Confirmação de pedido de compra pela Avante */}
      {purchaseConfirmation && (
        <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950 space-y-2.5">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <p className="text-sm font-bold">
                Domínio {purchaseConfirmation.domain} confirmado como disponível!
              </p>
              <p className="text-xs text-emerald-900">
                Valor anual fechado: <strong>{fmtBRL(purchaseConfirmation.price_cents)}/ano</strong> (inclui registro + DNS + HTTPS automático). Assim que o PIX for confirmado, nossa equipe registra e ativa na sua vitrine.
              </p>
            </div>
          </div>
          {purchaseConfirmation.whatsapp_url && (
            <a
              href={purchaseConfirmation.whatsapp_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              Confirmar PIX no WhatsApp da Avante
            </a>
          )}
        </div>
      )}

      {/* Meta mínima de vendas */}
      {!eligible ? (
        <div className="mt-4 rounded-xl border border-[#cbbba3] bg-[#FCF9F5] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
            <Sparkles className="h-4 w-4 text-[#8a6328]" />
            Faltam {missing_orders} {missing_orders === 1 ? 'venda aprovada' : 'vendas aprovadas'} para liberar seu domínio próprio
          </div>
          <p className="mt-1 text-xs text-neutral-700">
            Você já tem <strong>{approved_orders_count}</strong> de <strong>{min_orders}</strong> vendas aprovadas. Assim que atingir a meta, os botões de conexão serão liberados automaticamente aqui.
          </p>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#e8dcc9]">
            <div className="h-full rounded-full bg-[#8a6328] transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      ) : !has_showcase ? (
        <p className="mt-4 text-xs text-neutral-700">
          Salve primeiro os dados da sua vitrine na aba Minha Vitrine para liberar a conexão do seu domínio próprio.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {/* 2 botões humanos principais */}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setActivePanel((p) => (p === 'assisted' ? null : 'assisted'))}
              className={btnGold}
            >
              <Globe className="h-4 w-4" />
              Já tenho domínio (nós configuramos para você)
            </button>

            {domain_sale_enabled ? (
              <button
                type="button"
                onClick={() => setActivePanel((p) => (p === 'purchase' ? null : 'purchase'))}
                className={btnOutline}
              >
                <Search className="h-4 w-4" />
                Ainda não tenho domínio (registrar com a Avante · {fmtBRL(domain_sale_price_cents)}/ano)
              </button>
            ) : hostinger_affiliate_url ? (
              <a
                href={hostinger_affiliate_url}
                target="_blank"
                rel="noopener noreferrer"
                className={btnOutline}
              >
                <ExternalLink className="h-4 w-4" />
                Ainda não tenho domínio (comprar na Hostinger)
              </a>
            ) : null}
          </div>

          {/* Painel 1: Formulário humano assistido (já tem domínio) */}
          {activePanel === 'assisted' && (
            <form onSubmit={submitAssisted} className="rounded-xl border border-[#cbbba3] bg-[#FCF9F5] p-4 space-y-3">
              <p className="text-xs text-neutral-700">
                Informe o endereço que você já comprou. Nossa equipe cuida da configuração técnica e ativa o HTTPS da sua vitrine para você.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-neutral-800">Seu domínio *</span>
                  <input
                    type="text"
                    className={inputCls}
                    placeholder="ex: minhaloja.com.br"
                    value={form.domain}
                    onChange={(e) => setForm((p) => ({ ...p, domain: e.target.value }))}
                    required
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-neutral-800">Onde você comprou?</span>
                  <select
                    className={inputCls}
                    value={form.provider_hint}
                    onChange={(e) => setForm((p) => ({ ...p, provider_hint: e.target.value }))}
                  >
                    <option value="hostinger">Hostinger (configuração mais rápida)</option>
                    <option value="registro_br">Registro.br</option>
                    <option value="outro">Outro provedor</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-neutral-800">Observação (opcional)</span>
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Ex: Já compartilhei o acesso na Hostinger / Meu WhatsApp para suporte"
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  maxLength={500}
                />
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="submit" disabled={busy} className={btnGold}>
                  {busy ? 'Enviando…' : 'Enviar para nossa equipe configurar'}
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="rounded-xl border border-[#cbbba3] bg-white px-4 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {/* Painel 2: Buscador em tempo real + Venda direta pela Avante (Fase 2.1) */}
          {activePanel === 'purchase' && domain_sale_enabled && (
            <div className="rounded-xl border border-[#cbbba3] bg-[#FCF9F5] p-4 space-y-4">
              <div>
                <p className="text-sm font-bold text-neutral-950">Pesquise o nome ideal para a sua loja</p>
                <p className="mt-0.5 text-xs text-neutral-700">
                  Verificamos na hora se o endereço está livre ({domain_sale_tlds.map((t) => `.${t}`).join(', ')}). Preço fixo de <strong>{fmtBRL(domain_sale_price_cents)}/ano</strong> com registro, DNS e cadeado HTTPS configurados pela nossa equipe.
                </p>
              </div>

              <form onSubmit={handleSearchAvailability} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Digite o nome da sua marca (ex: lojadaana)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  required
                />
                <button type="submit" disabled={searching} className={`${btnGold} shrink-0`}>
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  {searching ? 'Consultando…' : 'Verificar disponibilidade'}
                </button>
              </form>

              {searchResult && searchResult.ok && (
                <div className="space-y-2">
                  {searchResult.results?.length === 0 ? (
                    <p className="text-xs text-neutral-600">Nenhuma opção encontrada para este termo. Tente outro nome.</p>
                  ) : (
                    searchResult.results.map((item) => (
                      <div
                        key={item.domain}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5dac8] bg-white px-3.5 py-3"
                      >
                        <div className="flex items-center gap-2.5">
                          {item.sellable ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-neutral-400" />
                          )}
                          <div>
                            <p className="text-sm font-bold text-neutral-950">{item.domain}</p>
                            {item.sellable ? (
                              <p className="text-xs font-medium text-emerald-700">
                                Disponível · {fmtBRL(searchResult.price_cents)}/ano
                              </p>
                            ) : item.blocked_reason === 'premium_not_supported' ? (
                              <p className="text-xs text-neutral-600">Domínio Premium (indisponível neste plano fixo)</p>
                            ) : (
                              <p className="text-xs text-red-700">Indisponível (já está em uso)</p>
                            )}
                          </div>
                        </div>

                        {item.sellable && (
                          <button
                            type="button"
                            disabled={buyingDomain === item.domain}
                            onClick={() => handleRequestPurchase(item.domain)}
                            className={btnGold}
                          >
                            {buyingDomain === item.domain ? 'Reservando…' : 'Quero este domínio'}
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {hostinger_affiliate_url && (
                <p className="text-xs text-neutral-600 pt-1">
                  Prefere registrar por conta própria?{' '}
                  <a
                    href={hostinger_affiliate_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#8a6328] underline hover:opacity-80"
                  >
                    Comprar direto na Hostinger
                  </a>
                </p>
              )}
            </div>
          )}

          {/* Link discreto colapsável para modo avançado */}
          <details className="group rounded-xl border border-transparent open:border-[#e5dac8] open:bg-[#FCF9F5]/70 open:p-4 transition-all">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-[#8a6328] select-none">
              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
              Já sei configurar DNS sozinha (avançado)
            </summary>

            <div className="mt-3 space-y-3">
              {dns_target ? (
                <div className="rounded-lg border border-[#cbbba3] bg-white p-3 text-xs text-neutral-800">
                  <p className="font-semibold text-neutral-900">Aponte o DNS no seu provedor para:</p>
                  <p className="mt-1 font-mono text-neutral-900">
                    Tipo: <strong>{isIpTarget(dns_target) ? 'A' : 'CNAME'}</strong> &nbsp;|&nbsp; Host: <strong>@</strong> e <strong>www</strong> &nbsp;|&nbsp; Valor: <strong>{dns_target}</strong>
                  </p>
                </div>
              ) : (
                <p className="text-xs text-neutral-600">
                  O endereço DNS da plataforma ainda está sendo configurado pelo administrador. Use o botão acima para configuração assistida.
                </p>
              )}

              <form onSubmit={submitSelfService} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  className={inputCls}
                  placeholder="ex: minhaloja.com.br"
                  value={selfDomain}
                  onChange={(e) => setSelfDomain(e.target.value)}
                  required
                />
                <button type="submit" disabled={busy} className={`${btnDark} shrink-0 px-4 py-2.5 text-xs`}>
                  {busy ? 'Verificando…' : 'Salvar e verificar DNS'}
                </button>
              </form>
            </div>
          </details>
        </div>
      )}
    </section>
  );
}
