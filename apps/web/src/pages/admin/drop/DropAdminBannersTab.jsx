import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Image as ImageIcon, Loader2, Plus, Trash2, Eye, EyeOff, Upload } from 'lucide-react';
import { adminPb } from '@/context/AdminAuthContext.jsx';
import { admin, fileToBase64 } from '@/lib/dropApi.js';

const card = 'bg-white border border-stone-300 dark:bg-zinc-900 dark:border-zinc-800 rounded-xl p-4 text-stone-900 dark:text-white shadow-sm';
const input = 'w-full rounded-lg border border-stone-400/90 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-stone-900 placeholder-stone-500 dark:text-white dark:placeholder-zinc-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#c59b5f]';
const btn = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors disabled:opacity-50 cursor-pointer';
const btnGold = `${btn} bg-[#c59b5f] border-[#c59b5f] text-black hover:opacity-90`;
const btnGhost = `${btn} border-stone-400 text-stone-800 hover:bg-stone-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800`;

export const SLOT_OPTIONS = [
  { value: 'unico', label: 'Banner Único (1440 × 440 px)' },
  { value: 'duplo', label: 'Banner Duplo (720 × 440 px)' },
  { value: 'mosaico_principal', label: 'Mosaico Principal (960 × 520 px)' },
  { value: 'mosaico_lateral', label: 'Mosaico Lateral (480 × 250 px)' },
];

export const CAMPAIGN_OPTIONS = [
  { value: 'ano_todo', label: 'Coringa · Ano Todo' },
  { value: 'janeiro', label: 'Janeiro · Verão' },
  { value: 'fevereiro', label: 'Fevereiro · Carnaval' },
  { value: 'marco', label: 'Março · Mês da Mulher' },
  { value: 'maio', label: 'Maio · Dia das Mães' },
  { value: 'junho', label: 'Junho · Dia dos Namorados' },
  { value: 'novembro', label: 'Novembro · Black Friday' },
  { value: 'dezembro', label: 'Dezembro · Natal & Ano Novo' },
  { value: 'outros', label: 'Outros / Especial' },
];

const slotLabel = (v) => SLOT_OPTIONS.find((s) => s.value === v)?.label || v;
const campaignLabel = (v) => CAMPAIGN_OPTIONS.find((c) => c.value === v)?.label || v;

export default function DropAdminBannersTab() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterSlot, setFilterSlot] = useState('');
  const [filterCampaign, setFilterCampaign] = useState('');
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [slotType, setSlotType] = useState('unico');
  const [campaign, setCampaign] = useState('ano_todo');
  const [file, setFile] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await admin.bannerPresets(adminPb.authStore.token, {
        slot_type: filterSlot,
        campaign: filterCampaign,
      });
      setItems(Array.isArray(d?.items) ? d.items : []);
    } catch (e) {
      toast.error(e.message || 'Erro ao carregar biblioteca de banners');
    } finally {
      setLoading(false);
    }
  }, [filterSlot, filterCampaign]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!title.trim() || !file) {
      toast.error('Informe o título e selecione uma imagem (PNG, JPG ou WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Arquivo excede 5 MB.');
      return;
    }
    setBusy(true);
    try {
      const dataBase64 = await fileToBase64(file);
      await admin.createBannerPreset(adminPb.authStore.token, {
        title: title.trim(),
        slot_type: slotType,
        campaign,
        filename: file.name,
        mimeType: file.type || 'image/webp',
        dataBase64,
        active: true,
      });
      toast.success('Banner adicionado à Biblioteca das Revendedoras!');
      setTitle('');
      setFile(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Falha ao enviar banner');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (item) => {
    try {
      await admin.updateBannerPreset(adminPb.authStore.token, item.id, { active: !item.active });
      toast.success(item.active ? 'Banner ocultado das revendedoras' : 'Banner ativado na biblioteca');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Excluir o banner "${item.title}" da biblioteca? (Vitrines que já aplicaram não quebram.)`)) return;
    try {
      await admin.deleteBannerPreset(adminPb.authStore.token, item.id);
      toast.success('Banner removido da biblioteca');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleUpload} className={`${card} space-y-3`}>
        <div className="flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-[#a98048]" />
          <h2 className="font-semibold">Adicionar Novo Banner à Biblioteca Pronta</h2>
        </div>
        <p className="text-xs text-stone-600 dark:text-zinc-400">
          Os banners ativos aqui ficam disponíveis em 1 clique para todas as revendedoras aprovadas na aba <strong>Minha Vitrine</strong>, filtrados automaticamente pelo tamanho escolhido.
        </p>
        <div className="grid gap-3 md:grid-cols-4">
          <input
            className={input}
            placeholder="Título (ex.: Liquida Verão em Renda)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <select className={input} value={slotType} onChange={(e) => setSlotType(e.target.value)}>
            {SLOT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <select className={input} value={campaign} onChange={(e) => setCampaign(e.target.value)}>
            {CAMPAIGN_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <label className={`${input} flex items-center gap-2 cursor-pointer`}>
            <Upload className="w-4 h-4 text-[#a98048] shrink-0" />
            <span className="truncate text-xs">{file ? file.name : 'Escolher imagem (até 5 MB)'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={busy} className={btnGold}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Publicar na Biblioteca
          </button>
        </div>
      </form>

      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-sm">
            Banners Cadastrados ({items.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            <select className={`${input} !w-auto`} value={filterSlot} onChange={(e) => setFilterSlot(e.target.value)}>
              <option value="">Todos os tamanhos</option>
              {SLOT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <select className={`${input} !w-auto`} value={filterCampaign} onChange={(e) => setFilterCampaign(e.target.value)}>
              <option value="">Todas as campanhas</option>
              {CAMPAIGN_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-[#c59b5f]" />
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-stone-500 dark:text-zinc-400 py-8 text-center">
            Nenhum banner encontrado para o filtro selecionado.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border overflow-hidden flex flex-col justify-between transition ${
                  item.active
                    ? 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950'
                    : 'border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/50 opacity-70'
                }`}
              >
                <div className="relative bg-stone-100 dark:bg-zinc-900">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.title}
                      className="w-full h-36 object-cover"
                      loading="lazy"
                    />
                  ) : null}
                  <span
                    className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      item.active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-stone-600 text-white'
                    }`}
                  >
                    {item.active ? 'Ativo' : 'Oculto'}
                  </span>
                </div>
                <div className="p-3 space-y-2">
                  <p className="text-xs font-bold line-clamp-1">{item.title}</p>
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <span className="px-2 py-0.5 rounded-full bg-[#FAF6F0] border border-[#e5d7c1] text-[#8a6328] dark:bg-[#c59b5f]/15 dark:border-[#c59b5f]/30 dark:text-[#e5c998]">
                      {slotLabel(item.slot_type)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {campaignLabel(item.campaign)}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-stone-200 dark:border-zinc-800">
                    <button type="button" onClick={() => toggleActive(item)} className={btnGhost}>
                      {item.active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {item.active ? 'Ocultar' : 'Ativar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className={`${btn} border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40`}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Excluir
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
