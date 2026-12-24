import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ruler, X, Sparkles } from 'lucide-react';

const TABS = [
  {
    key: 'tops',
    label: 'Sutiãs, Tops & Croppeds',
    shortLabel: 'Sutiãs & Tops',
    cols: ['Tamanho', 'Manequim', 'Tórax / Sub-busto', 'Busto'],
    rows: [
      ['PP', '36', '64 – 67 cm', '82 – 85 cm'],
      ['P', '38 / 40', '68 – 76 cm', '86 – 91 cm'],
      ['M', '42', '73 – 81 cm', '92 – 96 cm'],
      ['G', '44', '78 – 88 cm', '97 – 101 cm'],
      ['GG', '46', '83 – 93 cm', '102 – 106 cm'],
      ['XG', '48 – 50', '94 – 103 cm', '107 – 113 cm'],
    ],
  },
  {
    key: 'bottoms',
    label: 'Calcinhas & Conjuntos',
    shortLabel: 'Calcinhas & Conjuntos',
    cols: ['Tamanho', 'Manequim', 'Cintura', 'Quadril'],
    rows: [
      ['PP', '36', '64 – 67 cm', '90 – 93 cm'],
      ['P', '38 – 40', '68 – 75 cm', '88 – 96 cm'],
      ['M', '42', '72 – 79 cm', '97 – 101 cm'],
      ['G', '44', '80 – 85 cm', '102 – 109 cm'],
      ['GG', '46', '86 – 94 cm', '110 – 114 cm'],
      ['XG', '48 – 50', '95 – 103 cm', '115 – 124 cm'],
    ],
  },
  {
    key: 'sleep',
    label: 'Pijamas, Short Dolls & Camisolas',
    shortLabel: 'Pijamas & Camisolas',
    cols: ['Tamanho', 'Manequim', 'Busto', 'Cintura', 'Quadril'],
    rows: [
      ['PP', '34 – 36', '82 – 85 cm', '64 – 67 cm', '90 – 93 cm'],
      ['P', '38 – 40', '86 – 91 cm', '68 – 75 cm', '94 – 98 cm'],
      ['M', '40 – 42', '92 – 96 cm', '76 – 83 cm', '99 – 104 cm'],
      ['G', '44 – 46', '97 – 103 cm', '84 – 91 cm', '105 – 112 cm'],
      ['GG', '48 – 50', '104 – 111 cm', '92 – 99 cm', '113 – 120 cm'],
    ],
  },
];

const TIPS = [
  {
    step: '1',
    title: 'Busto & Tórax',
    text: 'Passe a fita na horizontal sobre a parte mais cheia do busto e logo abaixo dele para o tórax, sem apertar.',
  },
  {
    step: '2',
    title: 'Cintura',
    text: 'Contorne a parte mais estreita do tronco, na altura do umbigo, mantendo a fita nivelada e confortável.',
  },
  {
    step: '3',
    title: 'Quadril',
    text: 'Meça a parte mais larga dos glúteos com os pés juntos, deixando uma folga sutil para melhor caimento.',
  },
];

export default function ShowcaseSizeGuideModal({ open, onClose }) {
  const [tabKey, setTabKey] = useState(TABS[0].key);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;
  const tab = TABS.find((t) => t.key === tabKey) || TABS[0];

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-5"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drop-size-guide-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto bg-white shadow-2xl border border-stone-200/80"
        style={{
          borderRadius: 'var(--drop-radius)',
          borderTopWidth: '4px',
          borderTopColor: 'var(--drop-primary)',
        }}
      >
        {/* Cabeçalho editorial */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-white/95 backdrop-blur-md border-b border-stone-200/80 px-6 py-4">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200/80"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--drop-primary) 10%, white)',
                color: 'var(--drop-primary)',
              }}
            >
              <Ruler size={18} aria-hidden="true" />
            </span>
            <div>
              <p
                className="text-[10px] font-semibold uppercase tracking-[0.2em]"
                style={{ color: 'var(--drop-accent)' }}
              >
                Referência Nacional · Padrão BR
              </p>
              <h2
                id="drop-size-guide-title"
                className="text-xl font-semibold text-stone-900 leading-tight"
                style={{ fontFamily: 'var(--drop-font-heading)' }}
              >
                Guia de Medidas
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar guia de medidas"
            className="rounded-full border border-stone-200 p-2 text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Abas em Segmented Control */}
          <div
            role="tablist"
            className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 rounded-xl bg-stone-100/90 p-1.5 border border-stone-200/70"
          >
            {TABS.map((t) => {
              const selected = t.key === tab.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTabKey(t.key)}
                  className={`rounded-lg px-3 py-2.5 text-xs font-semibold transition-all text-center ${
                    selected
                      ? 'bg-white shadow-sm ring-1 ring-stone-200/80'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-white/50'
                  }`}
                  style={selected ? { color: 'var(--drop-primary)' } : undefined}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Tabela limpa e bem distribuída */}
          <div className="overflow-x-auto rounded-xl border border-stone-200/90 bg-white shadow-xs">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/90">
                  {tab.cols.map((c, idx) => (
                    <th
                      key={c}
                      className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-stone-600 ${
                        idx === 0 ? 'text-left' : 'text-center'
                      }`}
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {tab.rows.map((row) => (
                  <tr key={row[0]} className="even:bg-stone-50/50 hover:bg-stone-50 transition-colors">
                    {row.map((cell, i) => (
                      <td
                        key={i}
                        className={`px-4 py-3 tabular-nums ${
                          i === 0 ? 'text-left' : 'text-center text-stone-700'
                        }`}
                      >
                        {i === 0 ? (
                          <span
                            className="inline-flex min-w-[2.5rem] items-center justify-center rounded-md px-2.5 py-1 text-xs font-bold"
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--drop-primary) 12%, white)',
                              color: 'var(--drop-primary)',
                            }}
                          >
                            {cell}
                          </span>
                        ) : i === 1 ? (
                          <span className="font-semibold text-stone-800">{cell}</span>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Como tirar suas medidas */}
          <div className="rounded-xl border border-stone-200/80 bg-stone-50/70 p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3.5">
              <Sparkles size={14} style={{ color: 'var(--drop-primary)' }} aria-hidden="true" />
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-700">
                Como tirar suas medidas com fita métrica
              </p>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              {TIPS.map(({ step, title, text }) => (
                <div key={step} className="rounded-lg border border-stone-200/70 bg-white p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white"
                      style={{ background: 'var(--drop-primary)' }}
                    >
                      {step}
                    </span>
                    <p className="text-xs font-semibold text-stone-900">{title}</p>
                  </div>
                  <p className="text-xs leading-relaxed text-stone-600">{text}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-stone-500 text-center">
              Na dúvida entre dois tamanhos? Escolha o maior para máximo conforto ou chame no WhatsApp.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
