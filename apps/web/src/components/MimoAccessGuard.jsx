import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Sparkles, ShoppingBag, CheckCircle2, AlertCircle, KeyRound } from 'lucide-react';
import apiServerClient from '@/lib/apiServerClient';
import pb from '@/lib/pocketbaseClient';

const APP_TITLES = {
  'espelho-secreto': 'O Espelho Secreto',
  'cintura-esculpida': 'Método Cintura Esculpida',
  'maquina-de-vendas': 'Máquina de Vendas WhatsApp',
};

const STORAGE_KEY = (slug) => `avante_mimo_access_v1_${slug}`;

export default function MimoAccessGuard({ appSlug, children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [status, setStatus] = useState('checking'); // checking | granted | locked
  const [numeroPedido, setNumeroPedido] = useState('');
  const [email, setEmail] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState('');

  useEffect(() => {
    let alive = true;

    async function verify() {
      // Admin autenticado da Avante sempre pode visualizar os Apps VIP
      const rec = pb?.authStore?.record || pb?.authStore?.model;
      if (pb?.authStore?.isValid && rec?.collectionName === 'usuarios') {
        if (alive) setStatus('granted');
        return;
      }

      const params = new URLSearchParams(location.search);
      const urlToken = (params.get('t') || '').trim();
      let cachedToken = '';
      try {
        cachedToken = localStorage.getItem(STORAGE_KEY(appSlug)) || '';
      } catch {
        /* ignore */
      }

      const candidate = urlToken || cachedToken;
      if (!candidate) {
        if (alive) setStatus('locked');
        return;
      }

      try {
        const res = await apiServerClient.fetch(
          `/payment/mimo-access/verify?t=${encodeURIComponent(candidate)}&app=${encodeURIComponent(appSlug)}`,
        );
        const data = await res.json().catch(() => ({}));
        if (!alive) return;

        if (res.ok && data?.valid) {
          try {
            localStorage.setItem(STORAGE_KEY(appSlug), candidate);
          } catch {
            /* ignore */
          }
          // Remove o token da barra de endereço após validar para evitar compartilhamento acidental
          if (urlToken) {
            navigate(location.pathname, { replace: true });
          }
          setStatus('granted');
        } else {
          if (!urlToken && cachedToken) {
            try {
              localStorage.removeItem(STORAGE_KEY(appSlug));
            } catch {
              /* ignore */
            }
          }
          setStatus('locked');
        }
      } catch {
        if (alive) setStatus('locked');
      }
    }

    verify();
    return () => {
      alive = false;
    };
  }, [appSlug, location.pathname, location.search, navigate]);

  const handleClaim = async (e) => {
    e.preventDefault();
    setClaimError('');
    if (!numeroPedido.trim() || !email.trim()) {
      setClaimError('Informe o número do seu pedido e o e-mail usado na compra.');
      return;
    }
    setClaimBusy(true);
    try {
      const res = await apiServerClient.fetch('/payment/mimo-access/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero_pedido: numeroPedido.trim(),
          email: email.trim(),
          app: appSlug,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.token) {
        throw new Error(data?.error || 'Não encontramos um pedido pago com acesso a este aplicativo.');
      }
      try {
        localStorage.setItem(STORAGE_KEY(appSlug), data.token);
      } catch {
        /* ignore */
      }
      setStatus('granted');
    } catch (err) {
      setClaimError(err.message || 'Não foi possível validar seu pedido.');
    } finally {
      setClaimBusy(false);
    }
  };

  if (status === 'checking') {
    return (
      <div className="min-h-screen bg-[#0c0a09] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-full border-2 border-[#D4AF37]/30 border-t-[#D4AF37] animate-spin" />
          <p className="text-xs tracking-widest uppercase text-[#D4AF37]/80">Validando acesso exclusivo...</p>
        </div>
      </div>
    );
  }

  if (status === 'granted') {
    return children;
  }

  const title = APP_TITLES[appSlug] || 'Aplicativo VIP Avante';

  return (
    <div className="min-h-screen bg-[#0c0a09] text-stone-100 flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-b from-[#171412] to-[#0f0d0c] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center">
            <Lock className="w-6 h-6 text-[#D4AF37]" />
          </div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#D4AF37] bg-[#D4AF37]/10 border border-[#D4AF37]/30 px-3 py-1 rounded-full">
            <Sparkles className="w-3 h-3" /> Acesso Exclusivo para Clientes
          </span>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">{title}</h1>
          <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
            Este aplicativo VIP é exclusivo para clientes com pedido confirmado na loja. Acesse pelo link exclusivo enviado na confirmação do seu pedido ou libere abaixo:
          </p>
        </div>

        <form onSubmit={handleClaim} className="space-y-3 pt-2 border-t border-stone-800">
          <p className="text-xs font-semibold text-[#D4AF37] flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" /> Já comprou? Libere com seu pedido:
          </p>
          <input
            type="text"
            value={numeroPedido}
            onChange={(e) => setNumeroPedido(e.target.value)}
            placeholder="Número do pedido (ex: PED-021 ou DRP-...)"
            className="w-full rounded-xl bg-stone-900/90 border border-stone-700 px-3.5 py-2.5 text-sm text-white placeholder:text-stone-500 focus:outline-none focus:border-[#D4AF37]"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="E-mail usado na compra"
            className="w-full rounded-xl bg-stone-900/90 border border-stone-700 px-3.5 py-2.5 text-sm text-white placeholder:text-stone-500 focus:outline-none focus:border-[#D4AF37]"
          />
          {claimError && (
            <div className="flex items-start gap-2 rounded-xl bg-red-950/60 border border-red-800/70 p-3 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{claimError}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={claimBusy}
            className="w-full rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F59E0B] to-[#D4AF37] text-black font-extrabold text-xs uppercase tracking-wider py-3 hover:brightness-110 transition disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            {claimBusy ? 'Verificando pedido...' : 'Liberar Meu Acesso VIP'}
          </button>
        </form>

        <div className="pt-2 border-t border-stone-800 text-center">
          <Link
            to="/categoria/todas"
            className="inline-flex items-center gap-2 text-xs font-semibold text-stone-300 hover:text-[#D4AF37] transition"
          >
            <ShoppingBag className="w-3.5 h-3.5" /> Conhecer a Loja e Ganhar Acesso VIP
          </Link>
        </div>
      </div>
    </div>
  );
}
