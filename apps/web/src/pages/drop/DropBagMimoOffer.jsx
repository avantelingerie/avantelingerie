import React from 'react';
import { Check, Gift, Sparkles, ShieldCheck } from 'lucide-react';
import { fmtBRL } from '@/lib/dropApi.js';
import { DROP_MIMO_APPS, DROP_MIMO_COMBO_CENTS } from '@/hooks/useDropCart.js';

export default function DropBagMimoOffer({ mimoChoice, onSelectFree, onSelectCombo, embedded = false }) {
  const isCombo = mimoChoice?.type === 'combo';
  const activeFreeId = mimoChoice?.appId || DROP_MIMO_APPS[0].id;

  return (
    <section
      aria-labelledby="drop-mimo-offer-title"
      className={
        embedded
          ? 'mt-6 pt-6 border-t border-stone-200/70'
          : 'mt-5 border border-white/75 bg-white/55 p-4 sm:p-6 shadow-sm'
      }
      style={embedded ? undefined : { borderRadius: 'var(--drop-radius)' }}
    >
      {/* Cabeçalho persuasivo */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/90 border border-amber-300/70 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-amber-900 mb-2">
            <Gift size={13} aria-hidden="true" />
            Presente VIP Desbloqueado
          </div>
          <h2
            id="drop-mimo-offer-title"
            className="text-lg sm:text-xl font-bold tracking-tight text-stone-900"
          >
            Escolha 1 Aplicativo VIP <span className="text-emerald-700">GRÁTIS</span> no seu pedido
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 mt-1">
            Toque no presente que deseja ganhar hoje ou leve os <strong>3 Apps completos</strong> com desconto exclusivo.
          </p>
        </div>
      </div>

      {/* 3 Cards com as artes PNG 3D transparentes (sem caixa preta) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {DROP_MIMO_APPS.map((app) => {
          const selected = isCombo || activeFreeId === app.id;
          return (
            <button
              key={app.id}
              type="button"
              onClick={() => onSelectFree(app.id)}
              aria-pressed={selected}
              className={`group relative flex flex-col items-center text-center rounded-xl border-2 p-3.5 transition-all cursor-pointer ${
                selected
                  ? 'bg-white shadow-md scale-[1.01]'
                  : 'bg-white/75 border-stone-200/90 hover:bg-white hover:border-stone-300'
              }`}
              style={selected ? { borderColor: 'var(--drop-primary)' } : undefined}
            >
              {/* Indicador de selecionado */}
              <span
                className={`absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full border transition ${
                  selected ? 'text-white border-transparent shadow-xs' : 'border-stone-300 bg-white/90 text-transparent'
                }`}
                style={selected ? { background: 'var(--drop-primary)' } : undefined}
                aria-hidden="true"
              >
                <Check size={13} strokeWidth={2.75} />
              </span>

              {/* Capa 3D PNG transparente flutuando limpa */}
              <div className="w-full h-36 sm:h-40 flex items-center justify-center p-1">
                <img
                  src={app.coverImage}
                  alt={app.name}
                  loading="lazy"
                  className="max-h-full max-w-full object-contain drop-shadow-md transition-transform duration-300 group-hover:scale-105"
                />
              </div>

              <span className="mt-1 inline-block rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                {app.badge}
              </span>

              <h3 className="mt-2 text-sm font-bold text-stone-900 leading-snug">
                {app.name}
              </h3>
              <p className="mt-1 text-[11px] text-stone-600 leading-relaxed line-clamp-2">
                {app.subtitle}
              </p>

              <div className="mt-auto pt-3 w-full flex items-baseline justify-between gap-2 border-t border-stone-100">
                <span className="text-[11px] text-stone-400 line-through">
                  De {fmtBRL(app.originalPriceCents)}
                </span>
                <span className="text-xs font-extrabold text-emerald-700">
                  {isCombo ? 'INCLUSO NO COMBO' : 'GRÁTIS HOJE'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Super Oferta Combo dos 3 Apps VIP (+R$ 9,90) */}
      <div
        className={`mt-4 rounded-xl border-2 p-4 transition-all ${
          isCombo
            ? 'bg-amber-50/90 shadow-md'
            : 'bg-gradient-to-r from-amber-50/85 via-white/90 to-amber-50/85 border-amber-300/80'
        }`}
        style={isCombo ? { borderColor: 'var(--drop-primary)' } : undefined}
      >
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <img
            src="/assets/mimos/caixa-presente-ganhouu.png"
            alt="Combo 3 Aplicativos VIP"
            loading="lazy"
            className="w-20 h-20 sm:w-24 sm:h-24 object-contain shrink-0 drop-shadow-md"
          />

          <div className="flex-1 min-w-0 text-center sm:text-left">
            <div className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
              <Sparkles size={12} aria-hidden="true" />
              Oferta Única no Carrinho · Economize 96%
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-stone-900 mt-0.5">
              Leve os 3 Aplicativos VIP completos juntos!
            </h3>
            <p className="text-xs text-stone-600 mt-0.5">
              Em vez de escolher apenas 1, desbloqueie os 3 apps digitais de <span className="line-through text-stone-400">R$ 261,00</span> por apenas{' '}
              <strong className="text-stone-900">+{fmtBRL(DROP_MIMO_COMBO_CENTS)}</strong>.
            </p>
          </div>

          <button
            type="button"
            onClick={() => (isCombo ? onSelectFree(activeFreeId) : onSelectCombo())}
            className={`w-full sm:w-auto shrink-0 px-4 py-2.5 text-xs font-bold transition shadow-xs cursor-pointer ${
              isCombo
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'text-white hover:opacity-95'
            }`}
            style={{
              borderRadius: 'var(--drop-radius)',
              ...(isCombo ? {} : { background: 'var(--drop-primary)' }),
            }}
          >
            {isCombo ? 'Combo 3 Apps Ativo ✓ (Trocar para 1 grátis)' : `Quero os 3 Apps (+${fmtBRL(DROP_MIMO_COMBO_CENTS)})`}
          </button>
        </div>
      </div>

      <p className="mt-3 flex items-center justify-center sm:justify-start gap-1.5 text-[11px] text-stone-500">
        <ShieldCheck size={13} className="text-emerald-700 shrink-0" aria-hidden="true" />
        Acesso 100% digital liberado após a confirmação do pagamento. Não altera o valor do frete.
      </p>
    </section>
  );
}
