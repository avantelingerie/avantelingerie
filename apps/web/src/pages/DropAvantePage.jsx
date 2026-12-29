// Caminho: apps/web/src/pages/DropAvantePage.jsx
import React, { useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link } from 'react-router-dom';
import { motion, useScroll, useSpring, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  Loader2,
  MessageCircle,
  Play,
  ShieldCheck,
  Sparkles,
  Wallet,
  PackageCheck,
  Factory,
} from 'lucide-react';
import { toast } from 'sonner';
import pb from '@/lib/pocketbaseClient.js';
import { sendCapiEvent } from '@/lib/marketingPixels.js';
import {
  AuthorityStrip,
  BentoGrid,
  CentralTour,
  ComparisonSection,
  FAQ_ITEMS,
  FaqSection,
  LegalModal,
  ProfitSimulator,
  StepsSection,
  TestimonialsAndFactory,
  WHATSAPP_DISPLAY,
  WHATSAPP_NUMBER,
} from '@/components/drop-lp/DropLpSections.jsx';

const CANONICAL_URL = 'https://avantelingerie.com.br/drop-avante';
const POSTER_PATH = '/drop-tour-poster.webp?v=202701';
const VIDEO_PATH = '/video/tour-central-revendedoras.mp4?v=202701';
const ADS_SEND_TO = 'AW-18499593515/I3OOCNz7z6QdEKvKpfVE';

const SEO_KEYWORDS = [
  'dropshipping moda íntima nacional',
  'fornecedor de dropshipping lingerie',
  'fábrica que faz dropshipping de lingerie',
  'revender lingerie sem estoque',
  'lingerie direto da fábrica para revenda',
  'fábrica de lingerie Nova Friburgo atacado',
  'como abrir loja virtual de lingerie sem estoque',
  'fornecedor de lingerie para dropshipping Brasil',
].join(', ');

function formatPhone(value) {
  const d = String(value || '').replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function getUtmSummary() {
  if (typeof window === 'undefined') return 'LP Drop 2027';
  const sp = new URLSearchParams(window.location.search);
  const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'gclid', 'fbclid'];
  const found = keys
    .map((k) => (sp.get(k) ? `${k}=${sp.get(k)}` : null))
    .filter(Boolean);
  return found.length ? `LP Drop 2027 | ${found.join(' & ')}`.slice(0, 240) : 'LP Drop 2027 (Direto)';
}

function fireCustomEvent(eventName, data = {}) {
  try {
    if (typeof window !== 'undefined' && window.fbq) {
      window.fbq('trackCustom', eventName, data);
    }
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', eventName, data);
    }
  } catch {
    // silencioso
  }
}

export default function DropAvantePage() {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 24, restDelta: 0.001 });

  // Video VSL state
  const videoRef = useRef(null);
  const [videoPreload, setVideoPreload] = useState('none');
  const [isPlaying, setIsPlaying] = useState(false);
  const milestonesRef = useRef(new Set());

  // Sticky Mobile CTA visibility
  const [showStickyBar, setShowStickyBar] = useState(false);
  const formSectionRef = useRef(null);
  const [formInView, setFormInView] = useState(false);

  // Lead Form state
  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [experiencia, setExperiencia] = useState('ja_revendo');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [legalModal, setLegalModal] = useState(null);

  // ViewContent on mount
  useEffect(() => {
    try {
      if (window.fbq) window.fbq('track', 'ViewContent', { content_name: 'LP Drop da Avante 2027', content_category: 'Dropshipping' });
      if (window.gtag) window.gtag('event', 'page_view', { page_title: 'Drop da Avante 2027', page_path: '/drop-avante' });
    } catch {
      // silencioso
    }
  }, []);

  // Show sticky bar after hero scroll & hide when form is visible
  useEffect(() => {
    const onScroll = () => setShowStickyBar(window.scrollY > 520);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    let observer;
    if (formSectionRef.current && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        ([entry]) => setFormInView(entry.isIntersecting),
        { threshold: 0.2 },
      );
      observer.observe(formSectionRef.current);
    }
    return () => {
      window.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, []);

  const scrollToForm = () => {
    formSectionRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  const handlePlayVideo = () => {
    setVideoPreload('metadata');
    setIsPlaying(true);
    setTimeout(() => {
      videoRef.current?.play().catch(() => {});
    }, 60);
    if (!milestonesRef.current.has('play')) {
      milestonesRef.current.add('play');
      fireCustomEvent('VideoPlay', { video: 'tour-central-revendedoras' });
    }
  };

  const handleVideoTimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !el.duration) return;
    const pct = (el.currentTime / el.duration) * 100;
    [25, 50, 75].forEach((m) => {
      if (pct >= m && !milestonesRef.current.has(m)) {
        milestonesRef.current.add(m);
        fireCustomEvent('VideoProgress', { video: 'tour-central-revendedoras', percent: m });
      }
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = nome.trim();
    const digits = whatsapp.replace(/\D/g, '');

    if (cleanName.length < 3) {
      toast.error('Digite seu nome completo para garantirmos sua vaga.');
      return;
    }
    if (digits.length < 10 || digits.length > 11) {
      toast.error('Informe um WhatsApp válido com DDD (ex: 22 99999-9999).');
      return;
    }
    if (!consentAccepted) {
      toast.error('Marque a autorização de privacidade (LGPD) para enviar seu interesse.');
      return;
    }

    setSubmitting(true);
    const eventId = `drop_lead_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    try {
      const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const utmObj = {};
      if (sp) {
        ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'gclid', 'fbclid'].forEach((k) => {
          if (sp.get(k)) utmObj[k] = sp.get(k);
        });
      }

      let persisted = false;
      try {
        const res = await fetch('/hcgi/api/drop/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nome: cleanName,
            whatsapp: digits,
            experiencia,
            utm: utmObj,
            consentAccepted: true,
            consentVersion: 'privacidade-2027-01',
            hp: honeypot,
          }),
        });
        persisted = res.ok;
      } catch {
        persisted = false;
      }

      if (!persisted) {
        await pb.collection('solicitacoes_revendedor').create({
          nome: cleanName,
          whatsapp: digits,
          cpf_cnpj: '',
          cidade_estado: getUtmSummary(),
          ja_revende: experiencia === 'ja_revendo' ? 'sim' : 'nao',
          status: 'pendente',
        }, { $autoCancel: false });
        persisted = true;
      }

      if (!persisted) {
        toast.error('Não foi possível registrar seu interesse agora. Tente novamente ou chame no WhatsApp.');
        return;
      }

      // Dispara pixels somente após persistência confirmada (zero conversões falsas)
      try {
        if (window.fbq) {
          window.fbq('track', 'Lead', {
            content_name: 'Lista Parceiras Drop da Avante 2027',
            content_category: experiencia,
          }, { eventID: eventId });
        }
        sendCapiEvent(
          'Lead',
          { content_name: 'Lista Parceiras Drop da Avante 2027', content_category: experiencia },
          { phone: `55${digits}`, first_name: cleanName.split(' ')[0] },
          eventId,
        );
        if (window.gtag) {
          window.gtag('event', 'conversion', { send_to: ADS_SEND_TO });
          window.gtag('event', 'generate_lead', { event_category: 'drop_avante_2027', event_label: experiencia });
        }
      } catch {
        // silencioso
      }

      setSubmitted(true);
      toast.success('Interesse registrado! Fale agora com nossa equipe no WhatsApp.');
    } catch {
      toast.error('Não foi possível enviar agora. Tente novamente ou fale direto no WhatsApp.');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappConfirmUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Olá! Me chamo ${nome.trim() || 'Nova Parceira'} e acabei de fazer minha pré-inscrição na página do Drop da Avante 2027 (${experiencia === 'ja_revendo' ? 'já revendo lingerie' : 'quero começar do zero'}). Quero garantir minha vaga para 03/01!`,
  )}`;

  // JSON-LD Schemas (Organization + VideoObject + FAQPage)
  const schemaOrganization = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Avante Lingerie',
    url: 'https://avantelingerie.com.br',
    logo: 'https://avantelingerie.com.br/logo-oficial-nova.png',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Nova Friburgo',
      addressRegion: 'RJ',
      addressCountry: 'BR',
    },
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: '+55-22-98112-4281',
      contactType: 'sales',
      areaServed: 'BR',
      availableLanguage: 'Portuguese',
    },
  };

  const schemaVideo = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: 'Tour Oficial da Central das Revendedoras — Drop da Avante 2027',
    description: 'Veja por dentro como montar sua loja virtual de lingerie sem estoque direto da fábrica em Nova Friburgo, escolher entre 34 banners prontos e sacar no PIX sem valor mínimo.',
    thumbnailUrl: `https://avantelingerie.com.br${POSTER_PATH}`,
    uploadDate: '2026-12-27T00:00:00-03:00',
    duration: 'PT3M37S',
    contentUrl: `https://avantelingerie.com.br${VIDEO_PATH}`,
  };

  const schemaFaq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#090807] text-[#FAF6F0] font-sans selection:bg-[#C59B5F] selection:text-[#090807]">
      <Helmet>
        <html lang="pt-BR" />
        <title>Drop da Avante | Vitrine Parceira de Lingerie Sem Estoque</title>
        <meta
          name="description"
          content="Divulgue sua Vitrine Parceira de moda íntima disponibilizada pela fábrica em Nova Friburgo. Zero estoque, entrega pela Avante e saque PIX sem mínimo."
        />
        <meta name="keywords" content={SEO_KEYWORDS} />
        <link rel="canonical" href={CANONICAL_URL} />
        <link rel="preload" as="image" href={POSTER_PATH} fetchPriority="high" />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={CANONICAL_URL} />
        <meta property="og:title" content="Drop da Avante 2027 | Vitrine Parceira de Lingerie Sem Estoque" />
        <meta
          property="og:description"
          content="Zero estoque, fábrica própria em Nova Friburgo/RJ, 34 banners prontos e saque PIX sem valor mínimo. Abertura em 03 de Janeiro de 2027."
        />
        <meta property="og:image" content={`https://avantelingerie.com.br${POSTER_PATH}`} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Drop da Avante 2027 | Loja Virtual de Lingerie Sem Estoque" />
        <meta name="twitter:description" content="Venda lingerie direto da fábrica sem comprar estoque e saque seu lucro no PIX sem mínimo." />
        <meta name="twitter:image" content={`https://avantelingerie.com.br${POSTER_PATH}`} />
        <script type="application/ld+json">{JSON.stringify(schemaOrganization)}</script>
        <script type="application/ld+json">{JSON.stringify(schemaVideo)}</script>
        <script type="application/ld+json">{JSON.stringify(schemaFaq)}</script>
      </Helmet>

      {/* Gold Scroll Progress Bar */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#C59B5F] via-[#E6C78F] to-[#C59B5F] origin-left z-50"
        aria-hidden="true"
      />

      {/* Minimal Dedicated Glass Header (Zero Retail Navigation Leakage) */}
      <header className="drop-lp-header sticky top-0 z-40 bg-[#090807]/95 backdrop-blur-md border-b border-[#C59B5F]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 md:h-20 flex items-center justify-between gap-4">
          <a href="#topo" className="flex items-center gap-3 shrink-0" aria-label="Avante Lingerie — Drop 2027">
            <img
              src="/logo-oficial-nova.png"
              alt="Avante Lingerie"
              className="h-9 md:h-11 w-auto object-contain"
              width="140"
              height="44"
            />
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#C59B5F]/40 bg-[#C59B5F]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#E6C78F]">
              DROP 2027
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-7 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF6F0]/75" aria-label="Navegação da página">
            <a href="#beneficios" className="hover:text-[#E6C78F] transition-colors">Benefícios</a>
            <a href="#simulador" className="hover:text-[#E6C78F] transition-colors">Simulador</a>
            <a href="#central" className="hover:text-[#E6C78F] transition-colors">Central</a>
            <a href="#depoimentos" className="hover:text-[#E6C78F] transition-colors">Fábrica</a>
            <a href="#faq" className="hover:text-[#E6C78F] transition-colors">Dúvidas</a>
          </nav>

          <button
            type="button"
            onClick={scrollToForm}
            className="bg-gradient-to-r from-[#C59B5F] to-[#E6C78F] hover:brightness-110 text-[#090807] font-extrabold text-[11px] sm:text-xs uppercase tracking-wider px-4 sm:px-6 py-2.5 sm:py-3 rounded-full shadow-lg transition-transform active:scale-95"
          >
            Quero Ser Parceira
          </button>
        </div>
      </header>

      {/* SECTION 1: HERO EDITORIAL + VSL OFICIAL (Immediate Render — Zero LCP Delay) */}
      <section id="topo" className="relative overflow-hidden pt-10 pb-16 md:pt-16 md:pb-24">
        {/* Ambient GPU Glows */}
        <div
          className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#C59B5F]/12 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute bottom-0 right-0 w-[420px] h-[420px] rounded-full bg-[#E6C78F]/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center relative z-10">
          {/* Left Column: Editorial Headline + CTAs */}
          <div className="lg:col-span-6 space-y-6 text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C59B5F]/45 bg-[#C59B5F]/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-[#E6C78F]">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Lançamento 03 de Janeiro de 2027 · Nova Friburgo/RJ
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[56px] font-bold leading-[1.06] tracking-tight text-[#FAF6F0]">
              Sua{' '}
              <span className="bg-gradient-to-r from-[#C59B5F] via-[#F2DCB1] to-[#C59B5F] bg-clip-text text-transparent">
                Vitrine Parceira
              </span>{' '}
              de Lingerie Sem Estoque — Direto da Fábrica.
            </h1>

            <p className="text-base sm:text-lg font-light text-[#FAF6F0]/75 leading-relaxed max-w-xl">
              A <strong className="text-white font-semibold">Avante Lingerie</strong> disponibiliza gratuitamente a vitrine, o catálogo e os banners para você divulgar e receber comissão sem investir em estoque — nossa fábrica em Nova Friburgo cuida do pagamento, da Nota Fiscal, da embalagem, do envio e das trocas.
            </p>

            <div className="flex flex-col sm:flex-row gap-3.5 pt-2">
              <button
                type="button"
                onClick={scrollToForm}
                className="w-full sm:w-auto px-8 py-4 min-h-[54px] rounded-full bg-gradient-to-r from-[#C59B5F] to-[#E6C78F] hover:brightness-110 text-[#090807] font-extrabold text-xs sm:text-sm uppercase tracking-wider shadow-[0_12px_40px_rgba(197,155,95,0.3)] flex items-center justify-center gap-2.5 transition-transform active:scale-95"
              >
                Quero Ser Parceira Avante
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handlePlayVideo}
                className="w-full sm:w-auto px-6 py-4 min-h-[54px] rounded-full border border-[#C59B5F]/40 hover:border-[#E6C78F] bg-white/5 hover:bg-white/10 text-[#FAF6F0] font-bold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4 text-[#E6C78F] fill-[#E6C78F]" />
                Assistir Tour (3m36s)
              </button>
            </div>

            {/* 3 Immediate CRO Trust Anchors */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-white/10">
              {[
                { icon: PackageCheck, title: 'Zero Estoque', sub: 'Sem investir em peças' },
                { icon: Wallet, title: 'Saque PIX Sem Mínimo', sub: 'R$ 0,00 de mínimo' },
                { icon: Factory, title: 'Fábrica Própria', sub: 'Nova Friburgo · RJ' },
              ].map((pill) => {
                const Icon = pill.icon;
                return (
                  <div key={pill.title} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] border border-white/10 px-3.5 py-3">
                    <Icon className="w-5 h-5 text-[#E6C78F] shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-white leading-tight">{pill.title}</div>
                      <div className="text-[11px] text-[#FAF6F0]/55">{pill.sub}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Official VSL Video Player with HD Poster */}
          <div className="lg:col-span-6">
            <div
              className="relative rounded-3xl overflow-hidden border border-[#C59B5F]/40 bg-[#14110E] shadow-[0_24px_80px_rgba(0,0,0,0.65)] aspect-video"
              onMouseEnter={() => setVideoPreload('metadata')}
              onTouchStart={() => setVideoPreload('metadata')}
            >
              <video
                ref={videoRef}
                src={VIDEO_PATH}
                poster={POSTER_PATH}
                controls={isPlaying}
                playsInline
                preload={videoPreload}
                onPlay={() => setIsPlaying(true)}
                onTimeUpdate={handleVideoTimeUpdate}
                className="w-full h-full object-cover"
              />
              {!isPlaying && (
                <button
                  type="button"
                  onClick={handlePlayVideo}
                  aria-label="Assistir ao vídeo oficial do Drop da Avante"
                  className="group absolute inset-0 flex flex-col items-center justify-center bg-black/25 hover:bg-black/15 transition-colors cursor-pointer"
                >
                  <span className="w-20 h-20 rounded-full bg-gradient-to-br from-[#C59B5F] to-[#E6C78F] text-[#090807] flex items-center justify-center shadow-[0_0_50px_rgba(197,155,95,0.65)] group-hover:scale-105 transition-transform">
                    <Play className="w-8 h-8 fill-[#090807] ml-1" />
                  </span>
                  <span className="mt-4 rounded-full bg-[#090807]/85 border border-[#C59B5F]/50 px-4 py-1.5 text-xs font-bold text-[#E6C78F] tracking-wide">
                    Clique para ver a Central por dentro (4m33s)
                  </span>
                </button>
              )}
            </div>
            <p className="text-center text-xs text-[#FAF6F0]/55 mt-3">
              Vídeo oficial da Central das Revendedoras · Veja como funciona na prática antes de se inscrever
            </p>
          </div>
        </div>
      </section>

      {/* SECTIONS 2–8 (Modular, GPU-Animated, Pure Presentation) */}
      <AuthorityStrip />
      <BentoGrid />
      <StepsSection />
      <ProfitSimulator
        onInteract={() => fireCustomEvent('CalculatorInteract', { source: 'drop_lp_2027' })}
        onCta={scrollToForm}
      />
      <CentralTour />
      <ComparisonSection />
      <TestimonialsAndFactory />
      <FaqSection />

      {/* SECTION 9: ULTRA-SHORT 3-FIELD LEAD CAPTURE FORM */}
      <section
        id="inscricao"
        ref={formSectionRef}
        className="bg-[#090807] py-20 md:py-28 relative overflow-hidden border-t border-[#C59B5F]/20"
      >
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[540px] rounded-full bg-[#C59B5F]/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="max-w-2xl mx-auto px-4 relative z-10">
          <div className="text-center space-y-4 mb-10">
            <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.26em] text-[#E6C78F]">
              <Crown className="w-4 h-4" />
              Pré-Inscrição Gratuita · Abertura 03/01/2027
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl md:text-5xl font-bold text-[#FAF6F0] leading-tight">
              Garanta sua vaga na lista prioritária do Drop da Avante
            </h2>
            <p className="text-sm sm:text-base font-light text-[#FAF6F0]/70">
              Leva menos de 30 segundos. Preencha abaixo e receba atendimento direto da equipe da fábrica no WhatsApp.
            </p>
          </div>

          <div className="rounded-3xl bg-[#14110E] border border-[#C59B5F]/35 p-6 sm:p-10 shadow-2xl">
            {submitted ? (
              <div className="text-center py-6 space-y-6">
                <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 flex items-center justify-center">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-serif text-2xl sm:text-3xl font-bold text-white">
                    Pré-inscrição garantida, {nome.trim().split(' ')[0]}!
                  </h3>
                  <p className="text-sm text-[#FAF6F0]/75 max-w-md mx-auto leading-relaxed">
                    Recebemos seus dados. Clique abaixo para falar agora no WhatsApp oficial da fábrica e acelerar sua liberação para o lançamento de <strong className="text-[#E6C78F]">03/01/2027</strong>.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                  <a
                    href={whatsappConfirmUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto px-7 py-4 min-h-[52px] rounded-full bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Falar no WhatsApp Agora ({WHATSAPP_DISPLAY})
                  </a>
                  <Link
                    to="/quero-revender"
                    className="w-full sm:w-auto px-6 py-4 min-h-[52px] rounded-full border border-[#C59B5F]/40 hover:border-[#E6C78F] text-[#E6C78F] font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                  >
                    Completar Cadastro B2B
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <div className="space-y-1.5">
                  <label htmlFor="drop-nome" className="text-xs font-bold uppercase tracking-wider text-[#FAF6F0]/70">
                    Seu nome completo *
                  </label>
                  <input
                    id="drop-nome"
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: Maria Clara Oliveira"
                    className="w-full px-4 py-3.5 min-h-[50px] rounded-xl bg-[#1F1B16] border border-white/15 focus:border-[#C59B5F] outline-none text-white placeholder:text-white/35 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="drop-wa" className="text-xs font-bold uppercase tracking-wider text-[#FAF6F0]/70">
                    WhatsApp com DDD *
                  </label>
                  <input
                    id="drop-wa"
                    type="tel"
                    inputMode="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(formatPhone(e.target.value))}
                    placeholder="(22) 99999-9999"
                    className="w-full px-4 py-3.5 min-h-[50px] rounded-xl bg-[#1F1B16] border border-white/15 focus:border-[#C59B5F] outline-none text-white placeholder:text-white/35 transition-colors"
                  />
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-bold uppercase tracking-wider text-[#FAF6F0]/70">
                    Você já revende lingerie? *
                  </span>
                  <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Experiência com revenda">
                    {[
                      { k: 'ja_revendo', label: 'Sim, já revendo' },
                      { k: 'comecar_zero', label: 'Quero começar do zero' },
                    ].map((opt) => (
                      <button
                        key={opt.k}
                        type="button"
                        role="radio"
                        aria-checked={experiencia === opt.k}
                        onClick={() => setExperiencia(opt.k)}
                        className={`py-3.5 px-3 rounded-xl text-xs sm:text-sm font-bold border transition-all min-h-[48px] ${
                          experiencia === opt.k
                            ? 'bg-[#C59B5F]/20 border-[#C59B5F] text-[#E6C78F]'
                            : 'bg-[#1F1B16] border-white/10 text-[#FAF6F0]/75 hover:border-white/30'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Honeypot antispam invisível */}
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                <label className="flex items-start gap-2.5 text-xs text-[#FAF6F0]/70 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#C59B5F]"
                  />
                  <span>
                    Autorizo a Avante Lingerie a entrar em contato pelo WhatsApp sobre o Programa de Parceiras Digitais, conforme a{' '}
                    <button type="button" onClick={() => setLegalModal('privacy')} className="underline text-[#E6C78F]">
                      Política de Privacidade (LGPD)
                    </button>
                    . Liberação sujeita a análise e aceite dos Termos na Central.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-4 min-h-[56px] rounded-full bg-gradient-to-r from-[#C59B5F] to-[#E6C78F] hover:brightness-110 text-[#090807] font-extrabold text-xs sm:text-sm uppercase tracking-wider shadow-[0_12px_40px_rgba(197,155,95,0.3)] flex items-center justify-center gap-2.5 disabled:opacity-60 transition-transform active:scale-[0.99]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Registrando interesse...
                    </>
                  ) : (
                    <>
                      Entrar na Lista de Parceiras
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <p className="text-[11px] text-center text-[#FAF6F0]/50 flex items-center justify-center gap-1.5 pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#C59B5F] shrink-0" />
                  100% gratuito · Sem compromisso de compra · Seus dados protegidos pela LGPD
                </p>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Dedicated Minimal Footer (E-E-A-T + Legal Modals without leaving page) */}
      <footer className="bg-[#060504] border-t border-white/10 py-10 pb-24 md:pb-10">
        <div className="max-w-6xl mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-[#FAF6F0]/55">
          <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
            <img src="/logo-oficial-nova.png" alt="Avante Lingerie" className="h-8 w-auto opacity-85" width="110" height="32" />
            <span>Avante Lingerie · Nova Friburgo/RJ · WhatsApp {WHATSAPP_DISPLAY}</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => setLegalModal('privacy')} className="hover:text-[#E6C78F] underline">
              Privacidade (LGPD)
            </button>
            <button type="button" onClick={() => setLegalModal('terms')} className="hover:text-[#E6C78F] underline">
              Termos do Drop
            </button>
          </div>
        </div>
      </footer>

      {/* Sticky Mobile Bottom CTA (Appears after hero, hides when form is visible) */}
      {showStickyBar && !formInView && !submitted && (
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 p-3 bg-[#090807]/95 backdrop-blur-md border-t border-[#C59B5F]/30">
          <button
            type="button"
            onClick={scrollToForm}
            className="w-full py-3.5 min-h-[48px] rounded-full bg-gradient-to-r from-[#C59B5F] to-[#E6C78F] text-[#090807] font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg"
          >
            Quero Ser Parceira Avante
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <LegalModal type={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  );
}
