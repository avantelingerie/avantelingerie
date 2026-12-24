import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Gift,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  QrCode,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { fmtBRL } from '@/lib/dropApi.js';
import apiServerClient from '@/lib/apiServerClient';

const CONFETTI_COLORS = [
  '#deb881',
  '#c59b5f',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#3b82f6',
  '#ef4444',
  '#ffffff',
];

function ConfettiRain({ durationMs = 7000 }) {
  const canvasRef = useRef(null);
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setVisible(false);
      return undefined;
    }

    const fadeTimer = setTimeout(() => setFading(true), Math.max(1500, durationMs - 900));
    const endTimer = setTimeout(() => setVisible(false), durationMs);

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => {
        clearTimeout(fadeTimer);
        clearTimeout(endTimer);
      };
    }

    const ctx = canvas.getContext('2d');
    let rafId = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 165 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height * 1.15 - canvas.height * 0.35,
      w: Math.random() * 10 + 6,
      h: Math.random() * 6 + 4,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      rotation: Math.random() * 360,
      rotationSpeed: (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 2.2,
      vy: Math.random() * 3.2 + 2.1,
      opacity: Math.random() * 0.3 + 0.7,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.opacity;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();

        if (p.y > canvas.height + 24) {
          p.y = -18;
          p.x = Math.random() * canvas.width;
          p.vy = Math.random() * 3.2 + 2.1;
        }
        if (p.x < -20) p.x = canvas.width + 10;
        if (p.x > canvas.width + 20) p.x = -10;
      }
      rafId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      clearTimeout(fadeTimer);
      clearTimeout(endTimer);
    };
  }, [durationMs]);

  if (!visible || typeof document === 'undefined') return null;

  return createPortal(
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[9998] transition-opacity duration-700 ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
    />,
    document.body,
  );
}

export default function DropOrderConfirmation({ data, slug, settings, forceApproved = false }) {
  const [copied, setCopied] = useState(false);
  const [mimoTokens, setMimoTokens] = useState({});

  const order = data?.order || {};
  const pay = data?.payment || {};
  const totals = data?.totals || {};
  const mimoApps = Array.isArray(data?.mimo_apps) ? data.mimo_apps : [];
  const physicalItems = Array.isArray(order?.itens)
    ? order.itens.filter((it) => !it?.is_mimo && !it?.is_digital)
    : [];

  const pix = pay.pix_copy_paste || pay.qr_code || '';
  const isApproved =
    forceApproved ||
    order.drop_payment_status === 'approved' ||
    pay.status === 'approved';

  useEffect(() => {
    if (!isApproved || !order?.id || mimoApps.length === 0) return;
    let alive = true;
    apiServerClient
      .fetch('/payment/mimo-access/order-tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: order.id }),
      })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.tokens) setMimoTokens(d.tokens);
      })
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, [isApproved, order?.id, mimoApps.length]);

  const buildMimoUrl = (appUrl) => {
    if (!appUrl) return '#';
    const slugKey = String(appUrl).split('/').filter(Boolean).pop() || '';
    const tok = mimoTokens[slugKey];
    return tok ? `${appUrl}?t=${encodeURIComponent(tok)}` : appUrl;
  };

  const orderNumber = order.numero_pedido || order.id || '';
  const totalCents =
    typeof totals.total_cents === 'number'
      ? totals.total_cents
      : Math.round((Number(order.valor_total) || 0) * 100);
  const subtotalCents =
    typeof totals.subtotal_cents === 'number' ? totals.subtotal_cents : null;
  const shippingCents =
    typeof totals.shipping_cents === 'number'
      ? totals.shipping_cents
      : Math.round((Number(order.valor_frete) || 0) * 100);
  const mimoCents =
    typeof totals.mimo_cents === 'number'
      ? totals.mimo_cents
      : Number(order.drop_mimo_cents) || 0;

  const wa = settings?.contact_json?.whatsapp
    ? String(settings.contact_json.whatsapp).replace(/\D/g, '')
    : '';
  const waHref = wa
    ? `https://wa.me/${wa}?text=${encodeURIComponent(
        `Olá! Acabei de fazer o pedido ${orderNumber} na loja ${settings?.display_name || ''} e gostaria de acompanhar.`,
      )}`
    : '';

  const copyPix = async () => {
    if (!pix) return;
    try {
      await navigator.clipboard.writeText(pix);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      /* fallback silencioso */
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <ConfettiRain durationMs={7000} />

      <div
        className="border border-white/75 bg-white/55 shadow-sm p-3.5 sm:p-6 md:p-8"
        style={{ borderRadius: 'var(--drop-radius)' }}
      >
        <div
          className="bg-white border border-stone-200/90 shadow-xs p-5 sm:p-8 space-y-6"
          style={{ borderRadius: 'var(--drop-radius)' }}
        >
          {/* Cabeçalho celebrativo */}
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 ring-8 ring-emerald-50">
              <CheckCircle2 size={36} strokeWidth={2.2} aria-hidden="true" />
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-800 mb-2">
              <Sparkles size={13} aria-hidden="true" />
              {isApproved ? 'Pagamento Aprovado' : 'Pedido Confirmado com Sucesso'}
            </div>

            <h1
              className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900"
              style={{ fontFamily: 'var(--drop-font-heading)' }}
            >
              Obrigada pela sua compra!
            </h1>

            <p className="mt-2 text-sm text-stone-600">
              {orderNumber ? (
                <>
                  Pedido <strong className="text-stone-900">{orderNumber}</strong>
                  {' · '}
                </>
              ) : null}
              Total{' '}
              <strong className="text-base" style={{ color: 'var(--drop-primary)' }}>
                {fmtBRL(totalCents)}
              </strong>
            </p>
          </div>

          {/* Linha de progresso */}
          <ol className="grid grid-cols-3 gap-2 sm:gap-4 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3 sm:p-4 text-center">
            <li className="flex flex-col items-center gap-1">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white">
                <Check size={14} strokeWidth={2.8} />
              </span>
              <span className="text-[11px] sm:text-xs font-semibold text-stone-900">Pedido registrado</span>
            </li>
            <li className="flex flex-col items-center gap-1">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full ${
                  isApproved ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-800 border border-amber-300'
                }`}
              >
                {isApproved ? <Check size={14} strokeWidth={2.8} /> : <CreditCard size={14} />}
              </span>
              <span className="text-[11px] sm:text-xs font-semibold text-stone-800">
                {isApproved ? 'Pagamento aprovado' : 'Aguardando pagamento'}
              </span>
            </li>
            <li className="flex flex-col items-center gap-1">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-stone-200 text-stone-600">
                <Truck size={14} />
              </span>
              <span className="text-[11px] sm:text-xs font-medium text-stone-600">Envio com rastreio</span>
            </li>
          </ol>

          {/* Bloco PIX (quando pagamento via PIX pendente) */}
          {!isApproved && pix && (
            <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-4 sm:p-5 space-y-3 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-800">
                <QrCode size={15} style={{ color: 'var(--drop-primary)' }} aria-hidden="true" />
                Conclua seu PIX (aprovação imediata)
              </div>
              {pay.qr_code_base64 && (
                <img
                  className="mx-auto w-48 h-48 rounded-xl border border-stone-200 p-2 bg-white shadow-xs"
                  alt="QR Code PIX"
                  src={`data:image/png;base64,${pay.qr_code_base64}`}
                />
              )}
              <p className="text-xs text-stone-600">
                Escaneie o QR Code acima ou copie o código PIX Copia e Cola abaixo (expira em 30 minutos):
              </p>
              <textarea
                readOnly
                className="w-full text-xs border border-stone-300 p-2.5 rounded-lg bg-white text-stone-700 font-mono"
                rows={3}
                value={pix}
                onFocus={(ev) => ev.target.select()}
              />
              <button
                type="button"
                onClick={copyPix}
                className="w-full sm:w-auto sm:min-w-[240px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white hover:opacity-95 transition cursor-pointer"
                style={{ background: copied ? '#15803d' : 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? 'Código PIX copiado!' : 'Copiar código PIX'}
              </button>
            </div>
          )}

          {/* Bloco Cartão em análise (sem sair da loja) */}
          {!isApproved && !pix && pay.method === 'card' && pay.status && pay.status !== 'error' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-center text-xs text-amber-900">
              <p className="font-semibold text-sm mb-1">Pagamento no cartão em análise</p>
              <p>
                {pay.human_message ||
                  'Seu pagamento está sendo validado pela operadora do cartão. Assim que aprovado, enviaremos a confirmação no seu e-mail.'}
              </p>
            </div>
          )}

          {!isApproved && !pix && !(pay.method === 'card' && pay.status && pay.status !== 'error') && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-center">
              Seu pedido foi salvo com sucesso. Caso precise concluir o pagamento, fale conosco pelo WhatsApp informando o número <strong>{orderNumber}</strong>.
            </p>
          )}

          {/* Bloco Apps VIP (Presente ou Combo 3 Apps) */}
          {mimoApps.length > 0 && (
            <div className="rounded-xl border-2 border-amber-200/90 bg-gradient-to-br from-amber-50/80 via-white to-amber-50/60 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-900">
                  <Gift size={15} aria-hidden="true" />
                  {mimoApps.length > 1 ? 'Combo 3 Aplicativos VIP' : 'Seu Presente VIP'}
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    isApproved
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {isApproved ? <Check size={12} /> : <Lock size={11} />}
                  {isApproved ? 'Liberado agora' : 'Reservado · Libera após o pagamento'}
                </span>
              </div>

              <div className={`grid gap-3 ${mimoApps.length > 1 ? 'sm:grid-cols-3' : 'sm:grid-cols-1 max-w-sm mx-auto'}`}>
                {mimoApps.map((app) => (
                  <div
                    key={app.id}
                    className="flex flex-col items-center text-center rounded-xl border border-amber-200/70 bg-white/95 p-3 shadow-2xs"
                  >
                    <img
                      src={app.coverImage}
                      alt={app.name}
                      className="w-24 h-24 object-contain drop-shadow-sm"
                    />
                    <p className="mt-2 text-xs font-bold text-stone-900">{app.name}</p>
                    {isApproved && app.appUrl ? (
                      <Link
                        to={buildMimoUrl(app.appUrl)}
                        className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-white hover:opacity-95 transition"
                        style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
                      >
                        Acessar App <ExternalLink size={12} />
                      </Link>
                    ) : (
                      <span className="mt-1.5 text-[11px] text-stone-500">
                        Link enviado no e-mail após aprovação
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Resumo dos itens + entrega */}
          {(physicalItems.length > 0 || order.endereco_entrega) && (
            <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-stone-200/80">
              {physicalItems.length > 0 && (
                <div className="rounded-xl border border-stone-200/80 bg-stone-50/50 p-4 space-y-2">
                  <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-700">
                    <Package size={14} aria-hidden="true" /> Resumo das peças
                  </h2>
                  <ul className="space-y-1.5 text-xs text-stone-700">
                    {physicalItems.map((it, idx) => (
                      <li key={it.variacao_id || idx} className="flex justify-between gap-2">
                        <span className="truncate">
                          {it.quantidade}x {it.nome}
                        </span>
                        <span className="font-semibold text-stone-900 whitespace-nowrap">
                          {fmtBRL(Math.round((Number(it.preco) || 0) * (Number(it.quantidade) || 1) * 100))}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="border-t border-stone-200/80 pt-2 space-y-1 text-xs text-stone-600">
                    {subtotalCents !== null && (
                      <div className="flex justify-between">
                        <span>Produtos</span>
                        <span>{fmtBRL(subtotalCents)}</span>
                      </div>
                    )}
                    {mimoApps.length > 0 && (
                      <div className="flex justify-between">
                        <span>{mimoApps.length > 1 ? 'Combo 3 Apps VIP' : 'App VIP'}</span>
                        <span className={mimoCents > 0 ? 'font-medium text-stone-900' : 'font-semibold text-emerald-700'}>
                          {mimoCents > 0 ? `+${fmtBRL(mimoCents)}` : 'Grátis'}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Frete</span>
                      <span>{shippingCents > 0 ? fmtBRL(shippingCents) : 'Grátis'}</span>
                    </div>
                    <div className="flex justify-between font-bold text-sm text-stone-900 pt-1">
                      <span>Total</span>
                      <span style={{ color: 'var(--drop-primary)' }}>{fmtBRL(totalCents)}</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-stone-200/80 bg-stone-50/50 p-4 space-y-2.5 text-xs text-stone-600">
                <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-700">
                  <MapPin size={14} aria-hidden="true" /> Entrega &amp; Confirmação
                </h2>
                {order.cliente_nome && (
                  <p className="font-semibold text-stone-900">{order.cliente_nome}</p>
                )}
                {order.endereco_entrega && (
                  <p>
                    {order.endereco_entrega}
                    {order.cidade ? ` — ${order.cidade}/${order.estado || ''}` : ''}
                    {order.cep ? ` · CEP ${order.cep}` : ''}
                  </p>
                )}
                {order.cliente_email && (
                  <p className="flex items-center gap-1.5 text-stone-600">
                    <Mail size={13} className="shrink-0" aria-hidden="true" />
                    Atualizações e rastreio enviados para <strong className="text-stone-800">{order.cliente_email}</strong>
                  </p>
                )}
                <p className="flex items-center gap-1.5 text-emerald-700 pt-1">
                  <ShieldCheck size={14} className="shrink-0" aria-hidden="true" />
                  Compra 100% protegida com troca facilitada em 7 dias.
                </p>
              </div>
            </div>
          )}

          {/* Botões finais */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              to={`/v/${slug}`}
              className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-3 text-sm font-semibold text-white hover:opacity-95 transition"
              style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
            >
              Voltar para a vitrine
            </Link>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition"
                style={{ borderRadius: 'var(--drop-radius)' }}
              >
                <MessageCircle size={16} aria-hidden="true" />
                Acompanhar no WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
