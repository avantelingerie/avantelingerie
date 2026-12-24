import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from 'react';
import { CreditCard, Lock, ShieldCheck } from 'lucide-react';
import apiServerClient from '@/lib/apiServerClient.js';
import { fmtBRL } from '@/lib/dropApi.js';

function detectCardBrand(number) {
  const clean = String(number || '').replace(/\D/g, '');
  if (!clean) return { id: '', name: '' };
  if (/^4/.test(clean)) return { id: 'visa', name: 'Visa' };
  if (/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/.test(clean)) return { id: 'master', name: 'Mastercard' };
  if (/^(4011|4389|4514|4576|5041|5066|5067|509|6277|6362|6363|650|6516|6550)/.test(clean)) return { id: 'elo', name: 'Elo' };
  if (/^(34|37)/.test(clean)) return { id: 'amex', name: 'Amex' };
  if (/^(606282|3841)/.test(clean)) return { id: 'hipercard', name: 'Hipercard' };
  return { id: 'other', name: 'Cartão' };
}

function formatCardNumber(val) {
  const digits = String(val || '').replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

function formatExpiration(val) {
  const digits = String(val || '').replace(/\D/g, '').slice(0, 4);
  return digits.length >= 3 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

function formatCPF(val) {
  const digits = String(val || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

const DropCreditCardForm = forwardRef(function DropCreditCardForm(
  { totalCents = 0, defaultCpf = '', defaultName = '' },
  ref,
) {
  const [publicKey, setPublicKey] = useState('');
  const [isConfigured, setIsConfigured] = useState(true);
  const [maxInstallmentsCfg, setMaxInstallmentsCfg] = useState(6);
  const [minInstallmentReais, setMinInstallmentReais] = useState(9.9);
  const [sdkReady, setSdkReady] = useState(false);

  const [cardNumber, setCardNumber] = useState('');
  const [cardholderName, setCardholderName] = useState(defaultName || '');
  const [expiration, setExpiration] = useState('');
  const [cvv, setCvv] = useState('');
  const [cpf, setCpf] = useState(defaultCpf ? formatCPF(defaultCpf) : '');
  const [installments, setInstallments] = useState(1);
  const [cardError, setCardError] = useState('');

  useEffect(() => {
    if (defaultName && !cardholderName) setCardholderName(defaultName);
  }, [defaultName, cardholderName]);

  useEffect(() => {
    if (defaultCpf && !cpf) setCpf(formatCPF(defaultCpf));
  }, [defaultCpf, cpf]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await apiServerClient.fetch('/drop/payment/public-key');
        if (res.ok) {
          const data = await res.json();
          if (alive) {
            setPublicKey(data.publicKey || '');
            setIsConfigured(Boolean(data.isConfigured));
            if (data.maxInstallments) setMaxInstallmentsCfg(Math.min(6, Number(data.maxInstallments) || 6));
            if (data.minInstallmentAmount) setMinInstallmentReais(Number(data.minInstallmentAmount) || 9.9);
          }
        }
      } catch {
        if (alive) setIsConfigured(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (window.MercadoPago) {
      setSdkReady(true);
      return undefined;
    }
    const existing = document.querySelector('script[src="https://sdk.mercadopago.com/js/v2"]');
    if (existing) {
      const onLoad = () => setSdkReady(true);
      existing.addEventListener('load', onLoad);
      return () => existing.removeEventListener('load', onLoad);
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.mercadopago.com/js/v2';
    script.async = true;
    script.onload = () => setSdkReady(true);
    document.body.appendChild(script);
    return undefined;
  }, []);

  const brand = useMemo(() => detectCardBrand(cardNumber), [cardNumber]);

  const installmentOptions = useMemo(() => {
    const minCents = Math.max(100, Math.round(minInstallmentReais * 100));
    const maxByTotal = totalCents > 0 ? Math.max(1, Math.floor(totalCents / minCents)) : 1;
    const maxParc = Math.min(maxInstallmentsCfg, maxByTotal);
    const list = [];
    for (let i = 1; i <= maxParc; i += 1) {
      list.push({
        count: i,
        label:
          i === 1
            ? `1x de ${fmtBRL(totalCents)} à vista`
            : `${i}x de ${fmtBRL(Math.round(totalCents / i))} sem juros`,
      });
    }
    return list;
  }, [totalCents, maxInstallmentsCfg, minInstallmentReais]);

  useEffect(() => {
    const maxCount = installmentOptions[installmentOptions.length - 1]?.count || 1;
    if (installments > maxCount) setInstallments(maxCount);
  }, [installmentOptions, installments]);

  useImperativeHandle(ref, () => ({
    async createToken() {
      setCardError('');
      const cleanNumber = cardNumber.replace(/\D/g, '');
      const cleanExp = expiration.replace(/\D/g, '');
      const cleanCvv = cvv.replace(/\D/g, '');
      const cleanCpf = cpf.replace(/\D/g, '');
      const trimmedName = cardholderName.trim();

      if (cleanNumber.length < 13 || cleanNumber.length > 19) {
        const msg = 'Informe um número de cartão de crédito válido.';
        setCardError(msg);
        return { error: msg };
      }
      if (!trimmedName || trimmedName.split(/\s+/).length < 2) {
        const msg = 'Informe o nome completo como impresso no cartão.';
        setCardError(msg);
        return { error: msg };
      }
      if (cleanExp.length !== 4) {
        const msg = 'Informe a validade completa do cartão (MM/AA).';
        setCardError(msg);
        return { error: msg };
      }
      const expMonth = parseInt(cleanExp.slice(0, 2), 10);
      const expYear = parseInt(`20${cleanExp.slice(2, 4)}`, 10);
      const now = new Date();
      if (expMonth < 1 || expMonth > 12) {
        const msg = 'Mês de validade do cartão inválido (01 a 12).';
        setCardError(msg);
        return { error: msg };
      }
      if (expYear < now.getFullYear() || (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)) {
        const msg = 'Este cartão está com a validade vencida.';
        setCardError(msg);
        return { error: msg };
      }
      if (cleanCvv.length < 3 || cleanCvv.length > 4) {
        const msg = 'Informe o código de segurança (CVV) com 3 ou 4 dígitos.';
        setCardError(msg);
        return { error: msg };
      }
      if (cleanCpf.length !== 11) {
        const msg = 'Informe o CPF do titular do cartão (11 dígitos).';
        setCardError(msg);
        return { error: msg };
      }
      if (!publicKey || !isConfigured) {
        const msg = 'Pagamento com cartão ainda não configurado neste ambiente. Tente via PIX ou fale com o atendimento.';
        setCardError(msg);
        return { error: msg };
      }
      if (!window.MercadoPago || !sdkReady) {
        const msg = 'Carregando ambiente seguro do cartão. Aguarde 2 segundos e tente novamente.';
        setCardError(msg);
        return { error: msg };
      }

      try {
        const mp = new window.MercadoPago(publicKey, { locale: 'pt-BR' });
        let resolvedMethodId = brand.id && brand.id !== 'other' ? brand.id : undefined;
        try {
          if (typeof mp.getPaymentMethods === 'function') {
            const pm = await mp.getPaymentMethods({ bin: cleanNumber.slice(0, 8) });
            const sdkMethod = pm?.results?.[0]?.id;
            if (sdkMethod) resolvedMethodId = sdkMethod;
          }
        } catch {
          /* fallback para detectCardBrand */
        }
        const result = await mp.createCardToken({
          cardNumber: cleanNumber,
          cardholderName: trimmedName,
          cardExpirationMonth: String(expMonth).padStart(2, '0'),
          cardExpirationYear: String(expYear),
          securityCode: cleanCvv,
          identification: { type: 'CPF', number: cleanCpf },
        });
        if (!result?.id) {
          throw new Error('Tokenização não retornou ID.');
        }
        // Limpa dados sensíveis da memória React imediatamente após tokenizar
        setCardNumber('');
        setCvv('');
        return {
          token: result.id,
          installments: Number(installments) || 1,
          payment_method_id: resolvedMethodId,
          payerIdentification: { type: 'CPF', number: cleanCpf },
        };
      } catch (sdkErr) {
        const causeMsg = sdkErr?.cause?.[0]?.description;
        const msg = causeMsg || 'Não foi possível validar os dados do cartão. Confira número, validade e CVV.';
        setCardError(msg);
        return { error: msg };
      }
    },
  }));

  const fieldCls =
    'w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[color:var(--drop-primary)] transition';

  return (
    <div
      className="mt-3 rounded-xl border border-stone-200/90 bg-stone-50/70 p-4 sm:p-5 space-y-3.5"
      style={{ borderRadius: 'var(--drop-radius)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-200/80">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-800">
          <CreditCard size={15} style={{ color: 'var(--drop-primary)' }} aria-hidden="true" />
          Dados do Cartão de Crédito
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
          <Lock size={12} aria-hidden="true" />
          Pagamento 100% na loja · PCI-DSS
        </span>
      </div>

      {!isConfigured && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Chave pública do gateway ainda não configurada neste ambiente local. Em produção o cartão é processado instantaneamente aqui mesmo.
        </p>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Número do cartão <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="cc-number"
              className={`${fieldCls} pr-24`}
              placeholder="0000 0000 0000 0000"
              value={cardNumber}
              onChange={(e) => {
                setCardNumber(formatCardNumber(e.target.value));
                if (cardError) setCardError('');
              }}
            />
            {brand.name && (
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md bg-stone-100 border border-stone-200 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                {brand.name}
              </span>
            )}
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Nome impresso no cartão <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            autoComplete="cc-name"
            className={fieldCls}
            placeholder="COMO ESTÁ NO CARTÃO"
            value={cardholderName}
            onChange={(e) => {
              setCardholderName(e.target.value.toUpperCase());
              if (cardError) setCardError('');
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Validade (MM/AA) <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="cc-exp"
            className={fieldCls}
            placeholder="08/29"
            value={expiration}
            onChange={(e) => {
              setExpiration(formatExpiration(e.target.value));
              if (cardError) setCardError('');
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            CVV <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="cc-csc"
            maxLength={4}
            className={fieldCls}
            placeholder="123"
            value={cvv}
            onChange={(e) => {
              setCvv(e.target.value.replace(/\D/g, '').slice(0, 4));
              if (cardError) setCardError('');
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            CPF do titular <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            inputMode="numeric"
            className={fieldCls}
            placeholder="000.000.000-00"
            value={cpf}
            onChange={(e) => {
              setCpf(formatCPF(e.target.value));
              if (cardError) setCardError('');
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Parcelas <span className="text-red-600">*</span>
          </label>
          <select
            className={fieldCls}
            value={installments}
            onChange={(e) => setInstallments(Number(e.target.value) || 1)}
          >
            {installmentOptions.map((opt) => (
              <option key={opt.count} value={opt.count}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {cardError && (
        <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
          {cardError}
        </p>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-stone-500">
        <ShieldCheck size={13} className="text-emerald-700 shrink-0" aria-hidden="true" />
        Seus dados são criptografados direto no navegador. Você conclui tudo aqui sem sair da loja.
      </p>
    </div>
  );
});

export default DropCreditCardForm;
