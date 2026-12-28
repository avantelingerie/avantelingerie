import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, FileCheck2, Lock, Loader2, ScrollText } from 'lucide-react';
import { portal } from '@/lib/dropApi.js';

function formatDateTimeBr(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

/**
 * Componente de Termos de Parceria (Drop da Avante):
 * - Antes do aceite: caixa rolável obrigatória; o checkbox só libera após rolar até o final;
 *   o botão SALVAR ACEITE grava o aceite imutável (versão, hash SHA-256, data/hora, IP, user-agent).
 * - Após o aceite: o texto e o aceite permanecem visíveis em tom cinza-claro (somente leitura),
 *   totalmente bloqueados para edição/exclusão pela parceira — somente o Admin Avante pode desbloquear.
 */
export default function DropTermsCard({ token, onAccepted }) {
  const [terms, setTerms] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scrolledToEnd, setScrolledToEnd] = useState(false);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const scrollBoxRef = useRef(null);

  useEffect(() => {
    let alive = true;
    portal.terms(token)
      .then((data) => {
        if (!alive) return;
        setTerms(data);
        if (data?.accepted && data?.locked) {
          setScrolledToEnd(true);
          setChecked(true);
        }
      })
      .catch((err) => {
        if (alive) toast.error(err?.message || 'Erro ao carregar os Termos de Parceria.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, [token]);

  const handleScroll = (e) => {
    if (scrolledToEnd) return;
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 16) {
      setScrolledToEnd(true);
    }
  };

  const handleSaveAcceptance = async () => {
    if (!terms || !scrolledToEnd || !checked) return;
    setSaving(true);
    try {
      const updated = await portal.acceptTerms(token, {
        version: terms.version,
        scrolledToEnd: true,
      });
      setTerms(updated);
      toast.success('Termos de Parceria aceitos e registrados com sucesso! Sua Central foi liberada.');
      onAccepted?.(updated);
    } catch (err) {
      toast.error(err?.message || 'Não foi possível salvar o aceite dos Termos.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#cbbba3] bg-white p-10 text-sm text-stone-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#c59b5f]" />
        Carregando Termos de Parceria...
      </div>
    );
  }

  if (!terms) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Não foi possível carregar os Termos de Parceria. Recarregue a página e tente novamente.
      </div>
    );
  }

  const isLocked = Boolean(terms.accepted && terms.locked);

  return (
    <section
      className={`rounded-2xl border p-6 shadow-sm space-y-5 ${
        isLocked
          ? 'border-stone-200 bg-stone-50/80'
          : 'border-[#c59b5f]/60 bg-white shadow-[0_12px_36px_rgba(18,18,18,0.08)]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {isLocked ? (
              <Lock className="h-5 w-5 text-stone-400" />
            ) : (
              <ScrollText className="h-5 w-5 text-[#9A743E]" />
            )}
            <h2 className={`font-serif text-xl font-bold ${isLocked ? 'text-stone-400' : 'text-neutral-900'}`}>
              {terms.title}
            </h2>
          </div>
          <p className={`text-xs ${isLocked ? 'text-stone-400' : 'text-stone-600'}`}>
            Versão vigente: <strong>{terms.version}</strong>
            {isLocked && terms.accepted_at
              ? ` · Aceito e bloqueado em ${formatDateTimeBr(terms.accepted_at)}`
              : ' · Leitura obrigatória até o final para liberar o acesso à Central'}
          </p>
        </div>

        {isLocked ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-500">
            <Lock className="h-3.5 w-3.5" />
            Aceito e Bloqueado
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
            Aceite Obrigatório
          </span>
        )}
      </div>

      {/* Caixa Rolável com o Texto Integral do Termo */}
      <div className="relative">
        <div
          ref={scrollBoxRef}
          onScroll={handleScroll}
          className={`max-h-[400px] overflow-y-auto rounded-xl border p-5 text-sm leading-relaxed whitespace-pre-wrap font-sans ${
            isLocked
              ? 'border-stone-200 bg-stone-100/70 text-stone-400 select-none'
              : 'border-stone-300 bg-[#FDFCFA] text-neutral-800'
          }`}
        >
          {terms.content}
        </div>
        {!isLocked && !scrolledToEnd && (
          <p className="mt-2 text-xs font-medium text-amber-800">
            ↓ Role a barra do documento acima até a última linha para habilitar a caixa de aceite.
          </p>
        )}
        {!isLocked && scrolledToEnd && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Leitura integral concluída — agora você pode marcar o aceite e clicar em SALVAR.
          </p>
        )}
      </div>

      {/* Checkbox + Ação (Bloqueado em cinza claro após salvar) */}
      <div
        className={`rounded-xl border p-4 space-y-4 ${
          isLocked ? 'border-stone-200 bg-stone-100/60' : 'border-[#c59b5f]/40 bg-[#FAF6F0]/70'
        }`}
      >
        <label
          className={`flex items-start gap-3 text-sm ${
            isLocked
              ? 'cursor-not-allowed text-stone-400'
              : scrolledToEnd
                ? 'cursor-pointer text-neutral-900'
                : 'cursor-not-allowed text-stone-400'
          }`}
        >
          <input
            type="checkbox"
            checked={checked}
            disabled={isLocked || !scrolledToEnd || saving}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#121212] disabled:opacity-50"
          />
          <span>
            Declaro que li integralmente todas as cláusulas acima (versão <strong>{terms.version}</strong>) e aceito as condições de Licença de Uso da Vitrine Digital Parceira da Avante Lingerie.
          </span>
        </label>

        {isLocked ? (
          <div className="flex items-center gap-2 rounded-lg border border-stone-200 bg-white/70 px-3.5 py-2.5 text-xs text-stone-400">
            <FileCheck2 className="h-4 w-4 shrink-0 text-stone-400" />
            <span>
              Termo salvo e bloqueado permanentemente ({formatDateTimeBr(terms.accepted_at)}). Não é possível alterar ou excluir este registro — somente o Administrador da Avante Lingerie pode desbloqueá-lo.
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-stone-500">
              Ao salvar, registramos versão, hash criptográfico, data/hora e IP para sua segurança jurídica.
            </span>
            <button
              type="button"
              disabled={!scrolledToEnd || !checked || saving}
              onClick={handleSaveAcceptance}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#121212] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-[#f3dfb8] shadow-md transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Salvar Aceite e Liberar Central
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
