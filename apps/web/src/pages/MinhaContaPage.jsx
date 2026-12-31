// Caminho do arquivo: páginas/MinhaContaPage.jsx
import React, { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User, ShoppingBag, Download, Crown, Award, Shield,
  Settings, Phone, ArrowLeft, LogOut, Heart, Sparkles,
  MapPin, CheckCircle2, ChevronRight, ChevronDown, Lock, Play, Image, FileText, Send, HelpCircle,
  AlertCircle, Truck, ExternalLink, Gift, Search, Loader2
} from 'lucide-react';
import { toast } from 'sonner';
import pb from '@/lib/pocketbaseClient.js';
import { useAuth } from '@/context/AuthContext.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs.jsx';
import { Skeleton } from '@/components/ui/skeleton.jsx';
import { getGenderTerms } from '@/utils/genderHelper.js';
import {
  onlyDigits,
  formatDocument,
  normalizeInscricaoEstadual,
  isValidInscricaoEstadual,
  isPaidOrderStatus
} from '@/lib/documentUtils.js';

export default function MinhaContaPage() {
  const navigate = useNavigate();
  const { currentUser, logout, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState('painel');
  const [pedidos, setPedidos] = useState([]);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [loadingPedidos, setLoadingPedidos] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  // Sync tab state from router state (e.g. from redirect)
  const location = useLocation();
  useEffect(() => {
    if (location.state?.tab) {
      setActiveTab(location.state.tab);
    }
  }, [location.state]);

  const [formData, setFormData] = useState({
    name: currentUser?.name || currentUser?.nome_completo || '',
    whatsapp: currentUser?.whatsapp || currentUser?.telefone || '',
    cpf: currentUser?.cpf || '',
    inscricao_estadual: currentUser?.inscricao_estadual || '',
    email: currentUser?.email || ''
  });

  // Sync form data once user loaded
  useEffect(() => {
    if (currentUser) {
      setFormData({
        name: currentUser.name || currentUser.nome_completo || '',
        whatsapp: currentUser.whatsapp || currentUser.telefone || '',
        cpf: currentUser.cpf || '',
        inscricao_estadual: currentUser.inscricao_estadual || '',
        email: currentUser.email || ''
      });
    }
  }, [currentUser]);

  const isReseller = currentUser?.commercial_profile === 'reseller' || currentUser?.tipo_cliente === 'revendedor';
  const genderTerms = getGenderTerms(currentUser?.name || currentUser?.nome_completo || formData.name);

  // Real product media catalog state (unlocked only for resellers with at least 1 paid/confirmed purchase)
  const [mediaProducts, setMediaProducts] = useState([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaScope, setMediaScope] = useState('todos'); // 'todos' | 'comprados'
  const [downloadingMediaId, setDownloadingMediaId] = useState(null);

  const paidOrders = pedidos.filter((p) => isPaidOrderStatus(p.status));
  const hasCompletedFirstPurchase = paidOrders.length > 0;
  const isAdminPreview = currentUser?.email === 'admin@avantelingerie.com.br';
  const canDownloadMedia = isReseller && (hasCompletedFirstPurchase || isAdminPreview);

  // Calculate dynamic accountLevel
  let accountLevel = 'basic';
  if (isReseller && currentUser) {
    const isGold = currentUser.account_level === 'gold' || currentUser.is_gold || (Number(currentUser.total_compras) >= 3000) || (Number(currentUser.faturamento_acumulado) >= 3000);
    const isSilver = currentUser.account_level === 'verified' || currentUser.is_verified || currentUser.cadastro_completo;
    if (isGold) {
      accountLevel = 'gold';
    } else if (isSilver) {
      accountLevel = 'verified';
    }
  }

  // Fetch orders from Pocketbase (Query by cliente_id, cliente_email and CPF/CNPJ)
  useEffect(() => {
    if (!currentUser?.id && !currentUser?.email) return;
    setLoadingPedidos(true);

    const fetchOrders = async () => {
      try {
        const filterParts = [];
        if (currentUser.id) filterParts.push(`cliente_id = "${currentUser.id}"`);
        if (currentUser.email) filterParts.push(`cliente_email = "${currentUser.email}"`);
        const userDocDigits = onlyDigits(currentUser.cpf || currentUser.cnpj || '');
        if (userDocDigits.length === 11 || userDocDigits.length === 14) {
          filterParts.push(`cpf ~ "${userDocDigits}"`);
          filterParts.push(`cliente_cpf ~ "${userDocDigits}"`);
        }
        const filterStr = filterParts.join(' || ');

        const res = await pb.collection('pedidos').getList(1, 50, {
          filter: filterStr,
          sort: '-created',
          $autoCancel: false
        });
        setPedidos(res.items || []);
      } catch (err1) {
        console.warn('[MinhaConta] Erro ao buscar pedidos por cliente_id/email:', err1);
        try {
          const res = await pb.collection('pedidos').getList(1, 50, {
            filter: `user_id = "${currentUser.id}"`,
            sort: '-created',
            $autoCancel: false
          });
          setPedidos(res.items || []);
        } catch (err2) {
          console.warn('[MinhaConta] Consulta de pedidos falhou:', err2);
          setPedidos([]);
        }
      } finally {
        setLoadingPedidos(false);
      }
    };

    fetchOrders();
  }, [currentUser]);

  // Helper: extrai URLs reais de fotos de um registro da coleção products
  const getProductPhotoUrls = (prod) => {
    if (!prod) return [];
    const getUrlFn = pb.files?.getURL ? pb.files.getURL.bind(pb.files) : pb.files?.getUrl?.bind(pb.files);
    const resolve = (file) => {
      if (!file || typeof file !== 'string') return null;
      if (file.startsWith('http://') || file.startsWith('https://') || file.startsWith('/')) return file;
      return getUrlFn ? getUrlFn(prod, file) : null;
    };
    const seen = new Set();
    const urls = [];
    const pushUrl = (f) => {
      const u = resolve(f);
      if (u && !seen.has(u)) {
        seen.add(u);
        urls.push(u);
      }
    };
    pushUrl(prod.imagem_principal);
    if (Array.isArray(prod.gallery)) {
      prod.gallery.forEach(pushUrl);
    }
    pushUrl(prod.image);
    pushUrl(prod.imagem_produto);
    return urls;
  };

  // Carrega fotos reais dos produtos quando a aba de divulgação está liberada
  useEffect(() => {
    if (activeTab !== 'downloads' || !canDownloadMedia) return;
    if (mediaProducts.length > 0) return;

    let cancelled = false;
    setLoadingMedia(true);
    pb.collection('products')
      .getFullList({
        filter: 'status = true',
        sort: '-created',
        $autoCancel: false
      })
      .then((items) => {
        if (cancelled) return;
        const withPhotos = (items || [])
          .map((prod) => ({
            ...prod,
            _photoUrls: getProductPhotoUrls(prod)
          }))
          .filter((prod) => prod._photoUrls.length > 0);
        setMediaProducts(withPhotos);
      })
      .catch((err) => {
        console.warn('[MinhaConta] Erro ao carregar mídias de produtos:', err);
        if (!cancelled) toast.error('Não foi possível carregar as fotos dos produtos agora.');
      })
      .finally(() => {
        if (!cancelled) setLoadingMedia(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, canDownloadMedia, mediaProducts.length]);

  // Download real de arquivo de imagem (Blob -> <a download> com fallback de nova aba)
  const triggerRealImageDownload = async (url, filename) => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const extMatch = (blob.type || '').match(/image\/(jpeg|jpg|png|webp)/i);
      const ext = extMatch ? (extMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : extMatch[1].toLowerCase()) : 'jpg';
      const safeName = `${filename.replace(/[^a-zA-Z0-9_-]+/g, '_')}.${ext}`;
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = safeName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2500);
      return true;
    } catch (err) {
      console.warn('[MinhaConta] Fallback de abertura direta para imagem:', err);
      window.open(url, '_blank', 'noopener,noreferrer');
      return false;
    }
  };

  const handleDownloadProductPhotos = async (prod, onlyMain = false) => {
    const urls = onlyMain ? prod._photoUrls.slice(0, 1) : prod._photoUrls;
    if (!urls.length) return;
    setDownloadingMediaId(prod.id);
    try {
      const baseSlug = (prod.reference || prod.name || 'avante-lingerie').slice(0, 45);
      for (let i = 0; i < urls.length; i += 1) {
        await triggerRealImageDownload(urls[i], urls.length === 1 ? baseSlug : `${baseSlug}_foto_${i + 1}`);
        if (i < urls.length - 1) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }
      toast.success(
        urls.length === 1
          ? `Foto de "${prod.name}" baixada com sucesso!`
          : `${urls.length} fotos de "${prod.name}" baixadas com sucesso!`
      );
    } finally {
      setDownloadingMediaId(null);
    }
  };

  const handleLogout = () => {
    logout();
    toast.success('Logout realizado com sucesso.');
    navigate('/');
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();

    const docDigits = onlyDigits(formData.cpf);
    const cleanIe = docDigits.length === 14 ? normalizeInscricaoEstadual(formData.inscricao_estadual) : normalizeInscricaoEstadual(formData.inscricao_estadual);
    if (docDigits.length === 14 && cleanIe && !isValidInscricaoEstadual(cleanIe)) {
      toast.error('Inscrição Estadual inválida. Informe somente números (8 a 14 dígitos) ou clique em "Sou Isenta de IE".');
      return;
    }

    setIsUpdating(true);

    try {
      const isResellerProfile = currentUser?.commercial_profile === 'reseller' || currentUser?.tipo_cliente === 'revendedor';
      const shouldComplete = isResellerProfile && formData.cpf && formData.cpf.trim() !== '';

      // Attempt 1: Update using standard fields (name, whatsapp)
      try {
        const payload = {
          name: formData.name,
          whatsapp: formData.whatsapp,
          cpf: formData.cpf,
          inscricao_estadual: cleanIe,
          emailVisibility: true
        };

        const updated = await pb.collection('users').update(currentUser.id, payload, { $autoCancel: false });

        if (shouldComplete && !currentUser?.cadastro_completo) {
          try {
            await pb.collection('solicitacoes_revendedor').create({
              user_id: currentUser.id,
              nome: formData.name,
              whatsapp: formData.whatsapp,
              cpf_cnpj: formData.cpf,
              inscricao_estadual: cleanIe,
              cidade_estado: 'Atualizado em Minha Conta',
              ja_revende: 'sim',
              status: 'pendente'
            }, { $autoCancel: false });
            toast.success('Dados cadastrais enviados para análise da diretoria!');
          } catch (createErr) {
            console.error('Erro ao criar solicitação:', createErr);
            toast.success('Dados cadastrais salvos. Aguarde a análise da diretoria!');
          }
        } else {
          toast.success('Dados cadastrais atualizados com sucesso!');
        }

        updateUser(updated);
      } catch (err1) {
        console.log('[MinhaConta] Falha no update de campos padrão, tentando esquema alternativo (nome_completo, telefone)...', err1);
        // Attempt 2: Update using alternate schema fields (nome_completo, telefone)
        const payload = {
          nome_completo: formData.name,
          telefone: formData.whatsapp,
          cpf: formData.cpf,
          inscricao_estadual: cleanIe,
          emailVisibility: true
        };

        const updated = await pb.collection('users').update(currentUser.id, payload, { $autoCancel: false });

        if (shouldComplete && !currentUser?.cadastro_completo) {
          try {
            await pb.collection('solicitacoes_revendedor').create({
              user_id: currentUser.id,
              nome: formData.name,
              whatsapp: formData.whatsapp,
              cpf_cnpj: formData.cpf,
              inscricao_estadual: cleanIe,
              cidade_estado: 'Atualizado em Minha Conta',
              ja_revende: 'sim',
              status: 'pendente'
            }, { $autoCancel: false });
            toast.success('Dados cadastrais enviados para análise da diretoria!');
          } catch (createErr) {
            console.error('Erro ao criar solicitação:', createErr);
            toast.success('Dados cadastrais salvos. Aguarde a análise da diretoria!');
          }
        } else {
          toast.success('Dados cadastrais atualizados com sucesso!');
        }

        updateUser(updated);
      }
    } catch (err) {
      console.error('Erro de salvamento cadastral completo:', err);
      toast.error('Erro ao atualizar cadastro. Tente novamente.');
    } finally {
      setIsUpdating(false);
    }
  };

  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

  // Reseller Perks Config - Calculate real accumulated purchase value from actual orders
  const totalPurchases = pedidos.length > 0
    ? pedidos.reduce((acc, p) => acc + (Number(p.valor_total) || Number(p.total) || 0), 0)
    : (Number(currentUser?.faturamento_acumulado) || Number(currentUser?.total_gasto) || 0);
  const nextLevelProgress = totalPurchases >= 3000 ? 100 : Math.min(100, (totalPurchases / 3000) * 100);
  const remainingForGold = Math.max(0, 3000 - totalPurchases);

  const renderLevelBadge = () => {
    switch (accountLevel) {
      case 'gold':
        return (
          <span className="bg-gradient-to-r from-yellow-500 to-amber-600 text-black font-extrabold text-[9px] sm:text-xs uppercase tracking-widest px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5 border border-yellow-400/20">
            <Crown className="w-3.5 h-3.5" /> Gold Reseller Elite
          </span>
        );
      case 'verified':
        return (
          <span className="bg-gradient-to-r from-gray-300 to-slate-400 text-black font-extrabold text-[9px] sm:text-xs uppercase tracking-widest px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5 border border-gray-200/20">
            <Shield className="w-3.5 h-3.5" /> Silver Verified
          </span>
        );
      case 'basic':
      default:
        return (
          <span className="bg-gradient-to-r from-[#CD7F32] to-[#b36319] text-white font-extrabold text-[9px] sm:text-xs uppercase tracking-widest px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5 border border-[#CD7F32]/20">
            <Award className="w-3.5 h-3.5" /> Bronze Partner
          </span>
        );
    }
  };

  const renderResellerTracker = () => {
    if (!isReseller) return null;

    let trackerTitle = '';
    let trackerDescription = '';
    let currentTierName = '';
    let nextTierName = '';

    if (accountLevel === 'gold') {
      trackerTitle = 'Parabéns! Você é Gold Elite 👑';
      trackerDescription = `Você atingiu o topo do nosso programa de fidelidade! Agora você desfruta de +5% de desconto extra fixo em todas as compras de atacado, frete grátis/subsídio em campanhas e acesso VIP a todos os materiais e suporte.`;
      currentTierName = 'Gold Reseller Elite';
      nextTierName = 'Nível Máximo';
    } else if (accountLevel === 'verified') {
      trackerTitle = 'Rumo ao Nível Gold Elite! 🚀';
      trackerDescription = `Você já possui o status de Silver Verified com +2% de desconto extra fixo na sacola. Falta apenas ${formatCurrency(remainingForGold)} em compras acumuladas para você alcançar o Nível Gold Reseller Elite e liberar +5% de desconto extra fixo!`;
      currentTierName = 'Silver Verified';
      nextTierName = 'Gold Reseller Elite';
    } else {
      trackerTitle = 'Suba para Silver Verified! ✨';
      trackerDescription = `Você está no nível Bronze Partner. Desbloqueie o Nível Silver Verified para ganhar +2% de desconto extra fixo na sacola completando e enviando seu cadastro comercial (MEI/CNPJ) para análise! Além disso, acumule ${formatCurrency(remainingForGold)} em compras para atingir o Nível Gold Reseller Elite (+5% de desconto extra fixo).`;
      currentTierName = 'Bronze Partner';
      nextTierName = 'Silver Verified / Gold';
    }

    return (
      <div className="bg-gradient-to-br from-[#121212] via-[#1d1d1d] to-[#2b2114] border border-[#c59b5f]/30 rounded-[1.5rem] p-6 text-white relative overflow-hidden shadow-premium">
        <div className="absolute inset-0 bg-[url('https://horizons-cdn.hostinger.com/2863a2ab-708d-40c9-b019-44d46f1b8bc1/32a1bb1a0ab84a2ba361f1c75c87c712.png')] opacity-[0.03] mix-blend-overlay pointer-events-none"></div>
        <div className="absolute -top-32 -right-32 w-64 h-64 bg-[#c59b5f]/10 rounded-full blur-[60px] pointer-events-none"></div>

        <div className="relative z-10 space-y-5">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <div>
              <span className="text-[9px] uppercase tracking-widest text-[#c59b5f] font-bold block mb-1">Tracker de Descontos & Vantagens</span>
              <h3 className="font-serif text-lg md:text-xl font-bold flex items-center gap-1.5 text-white">
                {trackerTitle}
              </h3>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 flex items-center gap-2">
              <span className="text-[9px] text-white/50 uppercase tracking-widest">Total Compras Acumulado:</span>
              <span className="text-sm font-bold text-[#c59b5f] tracking-tight">{formatCurrency(totalPurchases)}</span>
            </div>
          </div>

          {/* Progress line */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-white/60">
              <span>{currentTierName}</span>
              <span>{nextTierName} {accountLevel !== 'gold' && '(R$ 3.000,00)'}</span>
            </div>
            <div className="relative h-2.5 bg-black/40 rounded-full border border-white/5 shadow-inner">
              <div
                className="absolute top-0 left-0 h-full bg-gradient-to-r from-[#c59b5f] to-[#e5c595] rounded-full shadow-[0_0_8px_rgba(197,155,95,0.4)]"
                style={{ width: `${nextLevelProgress}%` }}
              />
            </div>
          </div>

          <p className="text-xs text-white/70 font-light leading-relaxed">
            {trackerDescription}
          </p>

          {accountLevel === 'basic' && (
            <div className="pt-2">
              <button
                onClick={() => setActiveTab('dados')}
                className="text-xs font-bold text-[#c59b5f] hover:underline flex items-center gap-1 cursor-pointer"
              >
                Completar meu cadastro de revenda agora <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#FFFBF8] pb-24 text-gray-800 font-sans">
      <Helmet>
        <title>Minha Conta | Avante Lingerie</title>
        <meta name="description" content="Gerencie seus pedidos, dados cadastrais, vantagens de revendedora e materiais de divulgação no seu portal exclusivo Avante." />
      </Helmet>

      {/* LUXURY HEADER BANNER */}
      <div className="bg-gradient-to-br from-[#121212] via-[#1a1a1a] to-[#251e15] pt-28 md:pt-32 pb-24 md:pb-28 px-4 sm:px-6 lg:px-8 rounded-b-[2.5rem] md:rounded-b-[3rem] shadow-premium relative overflow-hidden border-b border-[#c59b5f]/15 text-white text-center">
        <div className="absolute inset-0 bg-[url('https://horizons-cdn.hostinger.com/2863a2ab-708d-40c9-b019-44d46f1b8bc1/32a1bb1a0ab84a2ba361f1c75c87c712.png')] opacity-[0.04] mix-blend-overlay"></div>
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-[#c59b5f]/5 rounded-full blur-[100px] pointer-events-none"></div>

        <div className="max-w-4xl mx-auto relative z-10 flex flex-col items-center">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#c59b5f] to-[#e5c595] text-black flex items-center justify-center shadow-[0_0_20px_rgba(197,155,95,0.3)] mb-4 font-bold text-3xl">
            {(currentUser?.name?.charAt(0) || currentUser?.email?.charAt(0)?.toUpperCase() || 'U')}
          </div>

          <h1 className="text-3xl md:text-5xl font-serif font-bold text-white tracking-tight flex items-center gap-3">
            Olá, {formData.name.split(' ')[0] || 'Membro'}!
          </h1>

          <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
            {isReseller ? (
              <>
                <span className="bg-[#c59b5f] text-black font-extrabold text-[9px] sm:text-xs uppercase tracking-widest px-3 py-1 rounded-full shadow-md flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5" /> {genderTerms.badgeRevenda}
                </span>
                {renderLevelBadge()}
              </>
            ) : (
              <span className="bg-white/10 border border-white/20 text-white font-extrabold text-[9px] sm:text-xs uppercase tracking-widest px-3 py-1 rounded-full flex items-center gap-1">
                <User className="w-3.5 h-3.5" /> Cliente Premium
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10 relative z-20">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">

          {/* SIDE NAVIGATION BAR */}
          <aside className="lg:col-span-1 bg-white border border-[#c59b5f]/15 rounded-3xl p-6 shadow-premium-sm self-start">
            <nav className="flex flex-col gap-2">
              {[
                { id: 'painel', label: 'Painel Geral', icon: Sparkles },
                { id: 'pedidos', label: 'Meus Pedidos', icon: ShoppingBag },
                isReseller && { id: 'downloads', label: 'Arquivos de Divulgação', icon: Download },
                isReseller && { id: 'lia', label: 'Assistente Lia AI', icon: Sparkles },
                { id: 'dados', label: 'Meus Dados', icon: Settings }
              ].filter(Boolean).map(tab => {
                const IconComponent = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full text-left px-4 py-3 text-xs font-bold uppercase tracking-wider rounded-xl transition-all duration-300 flex items-center gap-3 cursor-pointer ${activeTab === tab.id
                      ? 'bg-[#121212] text-white border-l-4 border-[#c59b5f]'
                      : 'text-gray-500 hover:text-gray-900 hover:bg-[#FFFBF8]'
                      }`}
                  >
                    <IconComponent className={`w-4.5 h-4.5 ${activeTab === tab.id ? 'text-[#c59b5f]' : 'text-gray-400'}`} />
                    {tab.label}
                  </button>
                );
              })}

              <button
                onClick={handleLogout}
                className="w-full text-left px-4 py-3 text-xs font-bold uppercase tracking-wider text-red-500 hover:bg-red-50 rounded-xl transition-colors mt-4 flex items-center gap-3 cursor-pointer"
              >
                <LogOut className="w-4.5 h-4.5 text-red-400" />
                Sair da Conta
              </button>
            </nav>
          </aside>

          {/* ACTIVE TAB CONTENT */}
          <main className="lg:col-span-3 bg-white border border-[#c59b5f]/15 rounded-3xl p-6 md:p-8 shadow-premium-sm min-h-[500px]">
            <AnimatePresence mode="wait">

              {/* TAB 1: PAINEL GERAL */}
              {activeTab === 'painel' && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  className="space-y-8 text-left"
                >
                  <div>
                    <h2 className="text-2xl font-serif font-bold text-gray-900 mb-1 flex items-center gap-2">
                      {genderTerms.bemVindo} à sua área exclusiva
                    </h2>
                    <p className="text-gray-400 text-xs font-light">
                      Acompanhe o andamento de suas compras e aproveite as ferramentas do nosso ateliê.
                    </p>
                  </div>

                  {/* Reseller exclusive metrics / tracker */}
                  {isReseller ? renderResellerTracker() : (
                    // B2C conversion banner to B2B
                    <div className="bg-gradient-to-br from-[#FFFBF8] to-[#FCF9F5] border border-[#c59b5f]/30 rounded-[1.5rem] p-6 flex flex-col md:flex-row items-center justify-between gap-6 shadow-premium-sm">
                      <div className="space-y-2">
                        <h3 className="font-serif text-lg md:text-xl font-bold text-gray-900 flex items-center gap-2">
                          Quer ter sua própria marca de Lingerie? <Sparkles className="w-4 h-4 text-[#c59b5f]" />
                        </h3>
                        <p className="text-gray-500 font-light text-xs leading-relaxed max-w-xl">
                          Sabia que você pode comprar direto da fábrica com até 40% de desconto e revender com mais de 100% de lucro?
                          Ative seu cadastro de revenda gratuitamente adicionando R$ 400 em produtos na sua sacola de compras!
                        </p>
                      </div>
                      <Button
                        onClick={() => navigate('/cart')}
                        className="bg-[#121212] hover:bg-[#c59b5f] text-white hover:text-black font-bold uppercase tracking-wider text-xs border border-[#c59b5f]/30 rounded-xl px-6 py-4 transition-all duration-300"
                      >
                        IR PARA O CARRINHO
                      </Button>
                    </div>
                  )}

                  {/* Summary Grid info cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                    <div className="border border-gray-100 rounded-2xl p-5 flex items-start gap-4">
                      <div className="w-10 h-10 rounded-full bg-[#c59b5f]/10 text-[#c59b5f] flex items-center justify-center shrink-0">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-serif font-bold text-gray-900 text-sm">Último Pedido</h4>
                        {pedidos.length > 0 ? (
                          <div className="text-xs text-gray-500 font-light space-y-1">
                            <p>Pedido <strong>{pedidos[0].numero_pedido || pedidos[0].id}</strong> - <span className="font-semibold text-[#c59b5f] capitalize">{pedidos[0].status || 'Pendente'}</span></p>
                            <p>Valor total: <strong>{formatCurrency(pedidos[0].valor_total ?? pedidos[0].total ?? 0)}</strong></p>
                          </div>
                        ) : (
                          <p className="text-xs text-gray-400 font-light">Nenhum pedido efetuado ainda.</p>
                        )}
                      </div>
                    </div>

                    <div className="border border-gray-100 rounded-2xl p-5 flex items-start gap-4">
                      <div className="w-10 h-10 rounded-full bg-[#c59b5f]/10 text-[#c59b5f] flex items-center justify-center shrink-0">
                        <Phone className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-serif font-bold text-gray-900 text-sm">Suporte Exclusivo</h4>
                        <p className="text-xs text-gray-500 font-light leading-relaxed">
                          Fale diretamente com nossa gerente do Ateliê pelo WhatsApp: <strong className="text-gray-800 font-bold block mt-0.5">(22) 98122-5010</strong>
                        </p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 2: MEUS PEDIDOS */}
              {activeTab === 'pedidos' && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  className="space-y-6 text-left"
                >
                  <div>
                    <h2 className="text-2xl font-serif font-bold text-gray-900 mb-1 flex items-center gap-2">
                      Histórico de Pedidos
                    </h2>
                    <p className="text-gray-400 text-xs font-light">
                      Confira todos os seus pacotes e rastreie os envios em trânsito.
                    </p>
                  </div>

                  {loadingPedidos ? (
                    <div className="space-y-4 pt-4">
                      <div className="h-16 w-full bg-gray-100 rounded-2xl animate-pulse" />
                      <div className="h-16 w-full bg-gray-100 rounded-2xl animate-pulse" />
                    </div>
                  ) : pedidos.length > 0 ? (
                    <div className="space-y-4">
                      {pedidos.map(p => {
                        const orderNum = p.numero_pedido || p.id;
                        const orderDate = p.created || p.data_pedido;
                        const orderTotal = p.valor_total ?? p.total ?? 0;
                        const rawItens = Array.isArray(p.itens)
                          ? p.itens
                          : (typeof p.itens === 'string' ? (() => { try { return JSON.parse(p.itens); } catch { return []; } })() : []);
                        const itemCount = rawItens.length > 0
                          ? rawItens.reduce((acc, it) => acc + (Number(it.quantidade) || 1), 0)
                          : (p.items_count || 0);
                        const paymentMethodStr = p.metodo_pagamento
                          ? (p.metodo_pagamento === 'credito' ? 'Cartão de Crédito' : (p.metodo_pagamento === 'pix' ? 'PIX' : p.metodo_pagamento))
                          : 'Online';
                        const trackCode = (p.codigo_rastreio || p.rastreamento || '').trim();
                        const isExpanded = expandedOrderId === p.id;
                        const subtotalItens = rawItens.reduce((sum, it) => {
                          if (it.is_mimo || it.is_digital) return sum;
                          const unit = Number(it.preco_unitario ?? it.preco ?? 0);
                          return sum + unit * (Number(it.quantidade) || 1);
                        }, 0);

                        return (
                          <div key={p.id} className="border border-gray-200/90 rounded-2xl overflow-hidden hover:border-[#c59b5f]/50 transition-all duration-300 bg-white">
                            <button
                              type="button"
                              onClick={() => setExpandedOrderId(isExpanded ? null : p.id)}
                              aria-expanded={isExpanded}
                              className="w-full text-left p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#FFFBF8]/70 transition-colors"
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-3 flex-wrap">
                                  <span className="text-xs font-bold text-white bg-[#121212] px-2.5 py-1 rounded-md tracking-wider">{orderNum}</span>
                                  {orderDate && (
                                    <span className="text-[10px] text-gray-400 font-semibold uppercase">{new Date(orderDate).toLocaleDateString('pt-BR')}</span>
                                  )}
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9a743e]">
                                    {isExpanded ? 'Ocultar relação' : 'Ver itens do pedido'}
                                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                                  </span>
                                </div>
                                <p className="text-xs text-gray-500 font-light">
                                  Pagamento via: <strong>{paymentMethodStr}</strong> {itemCount > 0 && <>| Quantidade de itens: <strong>{itemCount} pçs</strong></>}
                                </p>
                                {p.observacoes && (
                                  <p className="text-[11px] text-[#c59b5f] font-medium">{p.observacoes}</p>
                                )}
                              </div>

                              <div className="flex md:flex-col items-start md:items-end justify-between gap-2 border-t md:border-none border-gray-100 pt-2.5 md:pt-0 shrink-0">
                                <span className="text-xs text-white bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-1 rounded-full font-bold uppercase tracking-wider capitalize">
                                  {p.status || 'Pendente'}
                                </span>
                                <span className="text-base font-bold text-gray-900 mt-1">{formatCurrency(orderTotal)}</span>
                              </div>
                            </button>

                            <AnimatePresence initial={false}>
                              {isExpanded && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.22 }}
                                  className="overflow-hidden border-t border-gray-100 bg-[#FFFBF8]/60"
                                >
                                  <div className="p-5 space-y-4">
                                    <div className="text-xs font-bold uppercase tracking-wider text-gray-500">
                                      Relação de Itens do Pedido
                                    </div>

                                    {rawItens.length > 0 ? (
                                      <ul className="divide-y divide-gray-100 bg-white rounded-xl border border-gray-100 px-4">
                                        {rawItens.map((it, idx) => {
                                          const isMimo = Boolean(it.is_mimo || it.is_digital);
                                          const qty = Number(it.quantidade) || 1;
                                          const unitPrice = isMimo ? 0 : Number(it.preco_unitario ?? it.preco ?? 0);
                                          const imgSrc = it.image || it.imagem || '';
                                          return (
                                            <li key={`${it.variacao_id || it.sku || idx}`} className="py-3 flex items-center justify-between gap-3">
                                              <div className="flex items-center gap-3 min-w-0">
                                                {imgSrc && (
                                                  <img
                                                    src={imgSrc}
                                                    alt={it.nome || 'Produto'}
                                                    loading="lazy"
                                                    className={`w-12 h-12 rounded-lg shrink-0 ${isMimo ? 'object-contain bg-transparent' : 'object-cover border border-gray-100'}`}
                                                  />
                                                )}
                                                <div className="min-w-0">
                                                  <p className="text-xs sm:text-sm font-semibold text-gray-900 truncate">
                                                    {it.nome || 'Peça Avante Lingerie'}
                                                  </p>
                                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-gray-500">
                                                    <span>Qtd: <strong>{qty}</strong></span>
                                                    {it.cor && <span>• Cor: <strong>{it.cor}</strong></span>}
                                                    {it.tamanho && <span>• Tam: <strong>{it.tamanho}</strong></span>}
                                                    {isMimo && (
                                                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">
                                                        <Gift className="w-3 h-3" /> Brinde VIP
                                                      </span>
                                                    )}
                                                  </div>
                                                </div>
                                              </div>
                                              <div className="text-right shrink-0">
                                                {isMimo ? (
                                                  <span className="text-xs font-bold text-emerald-700">Grátis</span>
                                                ) : (
                                                  <>
                                                    <p className="text-xs sm:text-sm font-bold text-gray-900">{formatCurrency(unitPrice * qty)}</p>
                                                    {qty > 1 && <p className="text-[10px] text-gray-400">{formatCurrency(unitPrice)} un.</p>}
                                                  </>
                                                )}
                                              </div>
                                            </li>
                                          );
                                        })}
                                      </ul>
                                    ) : (
                                      <p className="text-xs text-gray-500">Detalhes dos itens não disponíveis para este pedido.</p>
                                    )}

                                    <div className="grid sm:grid-cols-2 gap-4 text-xs">
                                      <div className="bg-white rounded-xl border border-gray-100 p-3.5 space-y-1">
                                        <p className="font-bold text-gray-700 uppercase tracking-wider text-[10px]">Entrega</p>
                                        <p className="text-gray-600">
                                          {p.endereco_entrega || [p.cidade, p.estado].filter(Boolean).join(' - ') || 'Endereço cadastrado no pedido'}
                                        </p>
                                        {trackCode && (
                                          <p className="text-gray-500 pt-1">
                                            Rastreio: <strong className="font-mono text-gray-900">{trackCode}</strong>
                                          </p>
                                        )}
                                      </div>

                                      <div className="bg-white rounded-xl border border-gray-100 p-3.5 space-y-1">
                                        <p className="font-bold text-gray-700 uppercase tracking-wider text-[10px]">Resumo Financeiro</p>
                                        {subtotalItens > 0 && (
                                          <div className="flex justify-between text-gray-600">
                                            <span>Subtotal peças</span>
                                            <span>{formatCurrency(subtotalItens)}</span>
                                          </div>
                                        )}
                                        {Number(p.valor_desconto) > 0 && (
                                          <div className="flex justify-between text-emerald-700">
                                            <span>Desconto</span>
                                            <span>- {formatCurrency(Number(p.valor_desconto))}</span>
                                          </div>
                                        )}
                                        <div className="flex justify-between text-gray-600">
                                          <span>Frete</span>
                                          <span>{Number(p.valor_frete) > 0 ? formatCurrency(Number(p.valor_frete)) : 'Grátis'}</span>
                                        </div>
                                        <div className="flex justify-between font-bold text-gray-900 border-t border-gray-100 pt-1 mt-1">
                                          <span>Total</span>
                                          <span>{formatCurrency(orderTotal)}</span>
                                        </div>
                                      </div>
                                    </div>

                                    {trackCode && (
                                      <div className="flex flex-wrap gap-2 pt-1">
                                        <Link
                                          to={`/rastreio?codigo=${encodeURIComponent(trackCode)}`}
                                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#121212] hover:bg-[#c59b5f] text-[#f3dfb8] hover:text-black text-xs font-bold transition-colors"
                                        >
                                          <Truck className="w-3.5 h-3.5" />
                                          Rastrear na Loja
                                        </Link>
                                        <a
                                          href={`https://melhorrastreio.com.br/rastreio/${encodeURIComponent(trackCode)}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-300 hover:border-[#c59b5f] text-gray-800 text-xs font-semibold transition-colors bg-white"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                          Ver na Transportadora
                                        </a>
                                      </div>
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-16 bg-[#FFFBF8] border border-dashed border-[#c59b5f]/30 rounded-3xl p-8 max-w-xl mx-auto">
                      <ShoppingBag className="w-12 h-12 text-[#c59b5f]/40 mx-auto mb-4" />
                      <h4 className="font-serif font-bold text-gray-900 text-lg mb-2">Seu primeiro pacote de amor te espera!</h4>
                      <p className="text-gray-500 font-light text-xs leading-relaxed max-w-xs mx-auto mb-6">
                        Você ainda não realizou compras. Acesse nossas coleções do ateliê e descubra lingeries de alta costura espetaculares.
                      </p>
                      <Button onClick={() => navigate('/')} className="bg-[#121212] hover:bg-[#c59b5f] text-white hover:text-black font-bold uppercase tracking-wider text-xs border border-[#c59b5f]/20 rounded-xl px-8 py-5">
                        EXPLORAR PRODUTOS
                      </Button>
                    </div>
                  )}
                </motion.div>
              )}

              {/* TAB 3: DOWNLOADS DE ATACADO (FOTOS REAIS DOS PRODUTOS — LIBERADAS APÓS 1ª COMPRA PAGA) */}
              {(activeTab === 'downloads' && isReseller) && (() => {
                // Identifica produtos presentes nos pedidos pagos da cliente
                const purchasedNames = new Set();
                const purchasedIds = new Set();
                paidOrders.forEach((order) => {
                  let list = order.itens;
                  if (typeof list === 'string') {
                    try { list = JSON.parse(list); } catch { list = []; }
                  }
                  if (Array.isArray(list)) {
                    list.forEach((it) => {
                      if (it.produto_id || it.product_id || it.id) purchasedIds.add(String(it.produto_id || it.product_id || it.id));
                      const nm = String(it.nome || it.name || '').trim().toLowerCase();
                      if (nm) purchasedNames.add(nm);
                    });
                  }
                });

                const isPurchasedProduct = (prod) => {
                  if (purchasedIds.has(String(prod.id))) return true;
                  const pName = String(prod.name || '').trim().toLowerCase();
                  return pName && Array.from(purchasedNames).some((n) => n === pName || n.includes(pName) || pName.includes(n));
                };

                const searchLower = mediaSearch.trim().toLowerCase();
                const filteredMedia = mediaProducts.filter((prod) => {
                  if (mediaScope === 'comprados' && !isPurchasedProduct(prod)) return false;
                  if (!searchLower) return true;
                  return (
                    String(prod.name || '').toLowerCase().includes(searchLower) ||
                    String(prod.reference || '').toLowerCase().includes(searchLower)
                  );
                });

                return (
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -15 }}
                    className="space-y-6 text-left"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="text-2xl font-serif font-bold text-gray-900 mb-1 flex items-center gap-2">
                          Fotos dos Produtos para Divulgação
                        </h2>
                        <p className="text-gray-400 text-xs font-light">
                          Baixe as fotos oficiais em alta resolução dos produtos da Avante Lingerie para vender no WhatsApp e Instagram.
                        </p>
                      </div>
                      {canDownloadMedia && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold shrink-0 self-start">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mídias Liberadas ({paidOrders.length} {paidOrders.length === 1 ? 'compra confirmada' : 'compras confirmadas'})
                        </span>
                      )}
                    </div>

                    {loadingPedidos ? (
                      <div className="space-y-3">
                        <Skeleton className="h-24 w-full rounded-2xl" />
                        <Skeleton className="h-24 w-full rounded-2xl" />
                      </div>
                    ) : !canDownloadMedia ? (
                      <div className="border border-amber-500/25 bg-amber-50/40 p-6 md:p-8 rounded-3xl text-left space-y-4 max-w-xl">
                        <div className="flex items-center gap-3">
                          <Lock className="w-6 h-6 text-amber-600 shrink-0" />
                          <h4 className="font-serif font-bold text-gray-900 text-lg">Mídias Liberadas Após a 1ª Compra</h4>
                        </div>
                        <p className="text-xs text-gray-600 leading-relaxed font-light">
                          O download das fotos profissionais dos produtos é exclusivo para revendedoras atacadistas que já realizaram e tiveram a <strong>primeira compra confirmada</strong> na loja.
                          Assim que o pagamento do seu primeiro pedido for aprovado, o sistema reconhece automaticamente e libera o download aqui nesta aba!
                        </p>
                        <Button
                          onClick={() => navigate('/')}
                          className="bg-[#121212] hover:bg-[#c59b5f] text-white hover:text-black font-bold uppercase tracking-wider text-xs border border-[#c59b5f]/30 rounded-xl px-6 py-4 transition-all duration-300"
                        >
                          FAZER MINHA PRIMEIRA COMPRA
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {/* Barra de Busca e Filtro */}
                        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-[#FFFBF8] border border-[#c59b5f]/15 rounded-2xl p-3">
                          <div className="relative flex-1">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={mediaSearch}
                              onChange={(e) => setMediaSearch(e.target.value)}
                              placeholder="Buscar produto por nome ou referência..."
                              className="w-full h-10 pl-10 pr-4 text-xs bg-white border border-gray-200 rounded-xl focus:border-[#c59b5f] focus:outline-none"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setMediaScope('todos')}
                              className={`px-3.5 py-2 rounded-xl text-[11px] font-bold transition-colors ${
                                mediaScope === 'todos'
                                  ? 'bg-[#121212] text-[#c59b5f]'
                                  : 'bg-white border border-gray-200 text-gray-600 hover:border-[#c59b5f]/40'
                              }`}
                            >
                              Todos ({mediaProducts.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setMediaScope('comprados')}
                              className={`px-3.5 py-2 rounded-xl text-[11px] font-bold transition-colors ${
                                mediaScope === 'comprados'
                                  ? 'bg-[#121212] text-[#c59b5f]'
                                  : 'bg-white border border-gray-200 text-gray-600 hover:border-[#c59b5f]/40'
                              }`}
                            >
                              Que Comprei
                            </button>
                          </div>
                        </div>

                        {loadingMedia ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Skeleton className="h-44 w-full rounded-2xl" />
                            <Skeleton className="h-44 w-full rounded-2xl" />
                          </div>
                        ) : filteredMedia.length === 0 ? (
                          <div className="text-center py-12 bg-[#FFFBF8] border border-dashed border-[#c59b5f]/30 rounded-2xl px-6">
                            <Image className="w-10 h-10 text-[#c59b5f]/40 mx-auto mb-3" />
                            <p className="text-sm font-serif font-bold text-gray-800">Nenhum produto encontrado com esse filtro</p>
                            <p className="text-xs text-gray-500 mt-1">Tente limpar a busca ou alternar para "Todos".</p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {filteredMedia.map((prod) => {
                              const isDownloading = downloadingMediaId === prod.id;
                              const photoCount = prod._photoUrls.length;
                              return (
                                <div
                                  key={prod.id}
                                  className="border border-[#c59b5f]/15 bg-[#FFFBF8] hover:border-[#c59b5f]/60 rounded-2xl p-4 transition-all duration-300 flex gap-4 items-center"
                                >
                                  <img
                                    src={prod._photoUrls[0]}
                                    alt={prod.name}
                                    loading="lazy"
                                    className="w-20 h-24 object-cover rounded-xl border border-[#c59b5f]/20 shrink-0 bg-white"
                                  />
                                  <div className="flex-1 min-w-0 space-y-2">
                                    <div>
                                      <h4 className="font-serif font-bold text-gray-900 text-sm truncate" title={prod.name}>
                                        {prod.name}
                                      </h4>
                                      <p className="text-[11px] text-gray-500">
                                        {prod.reference ? `Ref: ${prod.reference} • ` : ''}
                                        {photoCount} {photoCount === 1 ? 'foto disponível' : 'fotos disponíveis'}
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      <Button
                                        type="button"
                                        size="sm"
                                        disabled={isDownloading}
                                        onClick={() => handleDownloadProductPhotos(prod, true)}
                                        className="bg-[#121212] hover:bg-[#c59b5f] text-white hover:text-black font-bold uppercase tracking-wider text-[10px] rounded-xl h-8 px-3"
                                      >
                                        {isDownloading ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Download className="w-3.5 h-3.5 mr-1" />}
                                        Baixar Foto
                                      </Button>
                                      {photoCount > 1 && (
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          disabled={isDownloading}
                                          onClick={() => handleDownloadProductPhotos(prod, false)}
                                          className="border-[#c59b5f]/40 text-gray-800 hover:bg-[#c59b5f]/15 font-bold uppercase tracking-wider text-[10px] rounded-xl h-8 px-3"
                                        >
                                          Baixar Todas ({photoCount})
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })()}

              {/* TAB 4: LIA AI ASSISTANT INFO */}
              {(activeTab === 'lia' && isReseller) && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  className="space-y-6 text-left"
                >
                  <div>
                    <h2 className="text-2xl font-serif font-bold text-gray-900 mb-1 flex items-center gap-2">
                      Sua Lia - Assistente de Vendas AI Multicanal 🤖✨
                    </h2>
                    <p className="text-gray-400 text-xs font-light">
                      Prepare-se para delegar o seu suporte de vendas e automação de pedidos para a nossa inteligência artificial oficial.
                    </p>
                  </div>

                  <div className="border border-[#c59b5f]/20 rounded-3xl bg-gradient-to-br from-[#FFFBF8] to-[#FCF9F5] p-6 md:p-8 space-y-6">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#c59b5f] to-[#e5c595] text-black flex items-center justify-center font-bold text-lg shadow-[0_0_15px_rgba(197,155,95,0.35)] animate-pulse">
                        ✨
                      </div>
                      <div>
                        <h4 className="font-serif font-bold text-[#c59b5f] text-lg">A Lia está sendo configurada!</h4>
                        <span className="text-[9px] uppercase tracking-widest text-gray-400 font-bold">Automação de WhatsApp e Site</span>
                      </div>
                    </div>

                    <p className="text-gray-500 font-light text-xs leading-relaxed">
                      A **Lia** é um motor de IA criado especificamente para a Avante Lingerie que atuará como sua secretária e agente comercial multicanal.
                      Ela poderá ser integrada de forma transparente e controlada tanto no seu site quanto no seu **WhatsApp pessoal/comercial**!
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                      <div className="bg-white border border-gray-100 rounded-2xl p-4 space-y-2">
                        <h5 className="font-serif font-bold text-gray-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" /> WhatsApp Control
                        </h5>
                        <p className="text-gray-400 text-[11px] font-light leading-relaxed">
                          A Lia poderá receber mensagens de suas clientes, mostrar as lingeries disponíveis em tempo real, cotar fretes e fechar a venda de forma 100% autônoma!
                        </p>
                      </div>

                      <div className="bg-white border border-gray-100 rounded-2xl p-4 space-y-2">
                        <h5 className="font-serif font-bold text-gray-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Site Integration
                        </h5>
                        <p className="text-gray-400 text-[11px] font-light leading-relaxed">
                          Os pedidos gerados pela Lia no WhatsApp serão lançados diretamente no e-commerce da Avante sob o seu perfil de revendedora de forma automática!
                        </p>
                      </div>
                    </div>

                    <div className="bg-[#121212] border border-[#c59b5f]/30 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-white">
                      <div className="text-left space-y-1">
                        <span className="text-[8px] uppercase tracking-widest text-[#c59b5f] font-bold">Inscrição de Acesso Antecipado</span>
                        <h5 className="font-serif font-bold text-white text-xs">Seja a primeira a testar a Lia AI no seu WhatsApp</h5>
                      </div>
                      <Button
                        onClick={() => {
                          toast.success('Inscrição confirmada na lista da Lia AI!', { description: 'Nossa equipe entrará em contato pelo seu WhatsApp cadastrado em breve.' });
                        }}
                        className="bg-gradient-to-r from-[#c59b5f] to-[#e5c595] text-black font-bold uppercase tracking-wider text-[10px] px-6 py-4.5 rounded-xl transition-all duration-300 shadow-md flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-4 h-4" /> QUERO ACESSO ANTECIPADO
                      </Button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 5: MEUS DADOS */}
              {activeTab === 'dados' && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  className="space-y-6 text-left"
                >
                  <div>
                    <h2 className="text-2xl font-serif font-bold text-gray-900 mb-1 flex items-center gap-2">
                      Meus Dados Cadastrais
                    </h2>
                    <p className="text-gray-400 text-xs font-light">
                      Mantenha suas informações sempre atualizadas para faturamento correto das notas e envios sem erros.
                    </p>
                  </div>

                  <form onSubmit={handleUpdateProfile} className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="form-group text-left">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">Nome Completo</label>
                        <input
                          type="text"
                          required
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          className="w-full text-sm h-11 px-4 border border-gray-200 rounded-xl focus:border-[#c59b5f] focus:outline-none transition-colors"
                        />
                      </div>

                      <div className="form-group text-left">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">WhatsApp / Telefone</label>
                        <input
                          type="text"
                          required
                          value={formData.whatsapp}
                          onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })}
                          className="w-full text-sm h-11 px-4 border border-gray-200 rounded-xl focus:border-[#c59b5f] focus:outline-none transition-colors"
                        />
                      </div>

                      <div className="form-group text-left">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">CPF ou CNPJ</label>
                        <input
                          type="text"
                          required
                          value={formData.cpf}
                          onChange={(e) => setFormData({ ...formData, cpf: formatDocument(e.target.value) })}
                          placeholder="000.000.000-00 ou 00.000.000/0000-00"
                          maxLength={18}
                          className="w-full text-sm h-11 px-4 border border-gray-200 rounded-xl focus:border-[#c59b5f] focus:outline-none transition-colors"
                        />
                      </div>

                      {(onlyDigits(formData.cpf).length > 11 || formData.inscricao_estadual) && (
                        <div className="form-group text-left">
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                              Inscrição Estadual (IE)
                            </label>
                            <button
                              type="button"
                              onClick={() => setFormData({ ...formData, inscricao_estadual: formData.inscricao_estadual === 'ISENTO' ? '' : 'ISENTO' })}
                              className="text-[10px] font-bold text-[#c59b5f] hover:underline"
                            >
                              {formData.inscricao_estadual === 'ISENTO' ? 'Digitar número' : 'Sou Isenta de IE'}
                            </button>
                          </div>
                          <input
                            type="text"
                            value={formData.inscricao_estadual}
                            onChange={(e) => setFormData({ ...formData, inscricao_estadual: normalizeInscricaoEstadual(e.target.value) })}
                            placeholder="Somente números ou ISENTO (para NF-e PJ)"
                            maxLength={14}
                            className="w-full text-sm h-11 px-4 border border-[#c59b5f]/40 rounded-xl focus:border-[#c59b5f] focus:outline-none transition-colors"
                          />
                        </div>
                      )}

                      <div className="form-group text-left opacity-75">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">E-mail Cadastrado</label>
                        <input
                          type="email"
                          disabled
                          value={formData.email}
                          className="w-full text-sm h-11 px-4 border border-gray-200 rounded-xl bg-gray-50 text-gray-400 cursor-not-allowed focus:outline-none"
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      disabled={isUpdating}
                      className="bg-[#121212] hover:bg-[#c59b5f] text-white hover:text-black font-bold uppercase tracking-wider text-xs border border-[#c59b5f]/30 rounded-xl px-8 py-5 transition-all duration-300 shadow-md active:scale-95 cursor-pointer mt-4"
                    >
                      {isUpdating ? 'Salvando Alterações...' : 'SALVAR ALTERAÇÕES'}
                    </Button>
                  </form>
                </motion.div>
              )}

            </AnimatePresence>
          </main>

        </div>
      </div>
    </div>
  );
}