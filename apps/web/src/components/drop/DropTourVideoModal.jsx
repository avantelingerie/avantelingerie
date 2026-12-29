import React, { useEffect, useRef, useState } from 'react';
import { Film, Play, X } from 'lucide-react';

export const DROP_TOUR_VIDEO_SRC = '/video/tour-central-revendedoras.mp4?v=202701';
export const DROP_TOUR_POSTER_SRC = '/drop-tour-poster.webp?v=202701';

export default function DropTourVideoModal({ open, onClose }) {
  const videoRef = useRef(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setLoadError(false);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (videoRef.current) {
        try {
          videoRef.current.pause();
        } catch {
          /* ignore */
        }
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drop-tour-video-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-[#c59b5f]/45 bg-[#12100E] text-white shadow-[0_28px_90px_rgba(0,0,0,0.75)]">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-4 border-b border-[#c59b5f]/25 px-5 py-4">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-[#e5c998]">
              <Film className="h-3.5 w-3.5 text-[#c59b5f]" /> Tour Oficial · Central das Revendedoras
            </p>
            <h2 id="drop-tour-video-title" className="mt-0.5 truncate font-serif text-lg font-semibold text-white sm:text-xl">
              Conheça sua Central em 3m36s
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar vídeo"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#c59b5f]/35 bg-white/5 text-neutral-200 transition hover:border-[#c59b5f] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Player 100% marca própria (carrega só ao dar Play) */}
        <div className="relative aspect-video w-full bg-black">
          {loadError ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#c59b5f]/40 bg-[#c59b5f]/10 text-[#e5c998]">
                <Play className="h-5 w-5" />
              </div>
              <p className="font-serif text-lg font-semibold text-white">Vídeo em preparação no servidor</p>
              <p className="max-w-md text-xs leading-relaxed text-neutral-300">
                Não foi possível carregar o arquivo do tour agora. Tente novamente em instantes ou consulte o guia passo a passo na aba Políticas &amp; FAQ.
              </p>
            </div>
          ) : (
            <video
              ref={videoRef}
              controls
              playsInline
              preload="none"
              controlsList="nodownload"
              poster={DROP_TOUR_POSTER_SRC}
              src={DROP_TOUR_VIDEO_SRC}
              onError={() => setLoadError(true)}
              className="h-full w-full bg-black object-contain"
            />
          )}
        </div>

        {/* Rodapé */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#c59b5f]/20 bg-[#181410] px-5 py-3 text-xs text-neutral-300">
          <span>Vitrine · Catálogo &amp; Preços · Domínio Próprio · Vendas · Carteira PIX · Políticas</span>
          <span className="font-medium text-[#e5c998]">Drop da Avante · Nova Friburgo/RJ</span>
        </div>
      </div>
    </div>
  );
}
