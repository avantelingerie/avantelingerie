import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { X, Sparkles, Loader2, Check, Image as ImageIcon } from 'lucide-react';
import { portal } from '@/lib/dropApi.js';

const CAMPAIGN_LABELS = {
  '': 'Todas as campanhas',
  ano_todo: 'Ano Todo',
  janeiro: 'Janeiro · Verão',
  fevereiro: 'Fevereiro · Carnaval',
  marco: 'Março · Mulher',
  maio: 'Maio · Mães',
  junho: 'Junho · Namorados',
  novembro: 'Novembro · Black Friday',
  dezembro: 'Dezembro · Natal & Ano Novo',
  outros: 'Especiais',
};

export default function DropBannerLibraryModal({ open, onClose, token, slotType, slotLabel, slotSize, field, onApplied }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [campaign, setCampaign] = useState('');
  const [applyingId, setApplyingId] = useState('');

  useEffect(() => {
    if (!open || !token || !slotType) return;
    let alive = true;
    setLoading(true);
    portal
      .bannerPresets(token, { slot_type: slotType })
      .then((d) => {
        if (alive) setItems(Array.isArray(d?.items) ? d.items : []);
      })
      .catch((e) => {
        if (alive) toast.error(e.message || 'Erro ao carregar biblioteca de banners');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, token, slotType]);

  if (!open || typeof document === 'undefined') return null;

  const availableCampaigns = ['', ...Array.from(new Set(items.map((i) => i.campaign).filter(Boolean)))];
  const visible = campaign ? items.filter((i) => i.campaign === campaign) : items;

  const handleApply = async (preset) => {
    setApplyingId(preset.id);
    try {
      const updated = await portal.applyBannerPreset(token, { presetId: preset.id, field });
      toast.success(`Banner "${preset.title}" aplicado na sua vitrine!`);
      onApplied?.(updated);
      onClose?.();
    } catch (e) {
      toast.error(e.message || 'Salve os dados da sua vitrine antes de aplicar um banner.');
    } finally {
      setApplyingId('');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-[#cbbba3] bg-[#FCF9F5] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 border-b border-[#e5d9c7] bg-white px-5 py-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8a6328]">
              <Sparkles className="w-3.5 h-3.5" /> Biblioteca Pronta White-Label
            </span>
            <h3 className="text-base sm:text-lg font-bold text-neutral-950 mt-0.5">
              Escolha um banner para {slotLabel}
            </h3>
            <p className="text-xs text-neutral-600 mt-0.5">
              Exibindo somente artes na medida exata deste espaço ({slotSize}). Clique em <strong>Usar este banner</strong> para aplicar na hora.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-300 p-1.5 text-stone-600 hover:bg-stone-100 cursor-pointer"
            aria-label="Fechar biblioteca"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filtro de Campanhas */}
        {availableCampaigns.length > 2 && (
          <div className="flex items-center gap-2 overflow-x-auto border-b border-[#e5d9c7] bg-[#FAF6F0] px-5 py-2.5">
            {availableCampaigns.map((cp) => {
              const active = campaign === cp;
              return (
                <button
                  key={cp || 'all'}
                  type="button"
                  onClick={() => setCampaign(cp)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-[#121212] border-[#121212] text-[#f0d8a8]'
                      : 'bg-white border-[#d6c8b3] text-neutral-800 hover:border-[#8a6328]'
                  }`}
                >
                  {CAMPAIGN_LABELS[cp] || cp}
                </button>
              );
            })}
          </div>
        )}

        {/* Grade de Banners */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-neutral-600">
              <Loader2 className="w-6 h-6 animate-spin text-[#a98048]" />
              <span className="text-xs font-medium">Carregando artes prontas...</span>
            </div>
          ) : visible.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center gap-2 text-neutral-600">
              <ImageIcon className="w-8 h-8 text-stone-400" />
              <p className="text-sm font-semibold text-neutral-800">Nenhum banner pronto disponível para este formato ainda.</p>
              <p className="text-xs text-neutral-600">Você pode enviar sua própria imagem ou aguardar novas campanhas.</p>
            </div>
          ) : (
            <div className={`grid gap-4 ${slotType === 'unico' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
              {visible.map((preset) => {
                const isApplying = applyingId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#d6c8b3] bg-white shadow-2xs transition hover:border-[#8a6328] hover:shadow-md"
                  >
                    <div className="relative bg-stone-100">
                      <img
                        src={preset.image_url}
                        alt={preset.title}
                        className={`w-full object-cover ${slotType === 'unico' ? 'aspect-[1440/440]' : 'aspect-[16/10]'}`}
                        loading="lazy"
                      />
                      <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-semibold text-[#f3dca8]">
                        {CAMPAIGN_LABELS[preset.campaign] || preset.campaign}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 p-3">
                      <p className="text-xs font-bold text-neutral-900 line-clamp-1">{preset.title}</p>
                      <button
                        type="button"
                        disabled={Boolean(applyingId)}
                        onClick={() => handleApply(preset)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#121212] px-3 py-1.5 text-[11px] font-bold text-[#f0d8a8] hover:bg-[#262626] transition disabled:opacity-50 cursor-pointer"
                      >
                        {isApplying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        {isApplying ? 'Aplicando...' : 'Usar este banner'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
