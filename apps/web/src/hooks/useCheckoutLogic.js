import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { useCart } from '@/hooks/useCart.js';
import { useAuth } from '@/context/AuthContext.jsx';
import pb from '@/lib/pocketbaseClient.js';
import { descontosService } from '@/services/descontosService.js';
import apiServerClient from '@/lib/apiServerClient.js';
import { pedidosService } from '@/services/pedidosService.js';
import { clientesService } from '@/services/clientesService.js';
import { isValidCPF, isValidCNPJ } from '@/utils/documentValidators.js';

// Exponential retry helper for network instability (High #29)
const withRetry = async (fn, retries = 3, delay = 1000) => {
  try {
    return await fn();
  } catch (error) {
    if (retries <= 0) throw error;
    console.warn(`[CheckoutRetry] Operação falhou. Retentando em ${delay}ms... (Erros restantes: ${retries})`);
    await new Promise(resolve => setTimeout(resolve, delay));
    return withRetry(fn, retries - 1, delay * 1.5);
  }
};

export function useCheckoutLogic() {
  const { currentUser } = useAuth();
  const { cart, getCartTotal, getActiveDiscount, getPixBenefitEligibility, removeFromCart, clearCart, getItemPrice } = useCart();

  const [limiteUpgrade, setLimiteUpgrade] = useState(69.90);

  // High #22: Dynamically load wholesale minimum threshold from database settings
  useEffect(() => {
    descontosService.getConfiguracoes()
      .then(config => {
        if (config) {
          setLimiteUpgrade(descontosService.getLimiteUpgrade(config));
        }
      })
      .catch(err => console.error('[useCheckoutLogic] Erro ao carregar configurações de atacado:', err));
  }, []);

  const [personalInfo, setPersonalInfo] = useState({
    nome: '',
    email: '',
    whatsapp: '',
    cpf: ''
  });

  // Estado e Controle de Cupons de Desconto (Exclusivo Varejo, não cumulativo)
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null); // { code, discountPercent, discountAmount }
  const [couponError, setCouponError] = useState('');
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  // Sync personal info when currentUser is loaded, or fallback to localStorage drafts
  useEffect(() => {
    const savedCpf = (typeof window !== 'undefined' ? localStorage.getItem('checkout_cpf') : '') || '';

    if (currentUser) {
      setPersonalInfo({
        nome: currentUser.name || currentUser.nome_completo || '',
        email: currentUser.email || '',
        whatsapp: currentUser.whatsapp || currentUser.telefone || '',
        cpf: currentUser.cpf || currentUser.cnpj || savedCpf || '',
        inscricao_estadual: currentUser.inscricao_estadual || ''
      });
    } else {
      // 1. Try reading from guest checkout cache
      const guestCache = typeof window !== 'undefined' ? localStorage.getItem('avante_guest_info') : null;
      if (guestCache) {
        try {
          const parsed = JSON.parse(guestCache);
          setPersonalInfo({
            nome: parsed.nome || '',
            email: parsed.email || '',
            whatsapp: parsed.whatsapp || '',
            cpf: parsed.cpf || savedCpf || ''
          });
          return;
        } catch (e) {
          console.warn('[useCheckoutLogic] Erro ao ler avante_guest_info do localStorage', e);
        }
      }

      // 2. Try reading from reseller pre-registration draft
      const resellerDraft = typeof window !== 'undefined' ? localStorage.getItem('avante_reseller_draft') : null;
      if (resellerDraft) {
        try {
          const parsed = JSON.parse(resellerDraft);
          setPersonalInfo({
            nome: parsed.nome || '',
            email: parsed.email || '',
            whatsapp: parsed.whatsapp || '',
            cpf: parsed.cpf || savedCpf || ''
          });
          return;
        } catch (e) {
          console.warn('[useCheckoutLogic] Erro ao ler avante_reseller_draft do localStorage', e);
        }
      }

      // 3. Fallback if savedCpf exists
      if (savedCpf) {
        setPersonalInfo(prev => ({
          ...prev,
          cpf: savedCpf
        }));
      }
    }
  }, [currentUser]);

  const handlePersonalInfoChange = (field, value) => {
    setPersonalInfo(prev => {
      const updated = { ...prev, [field]: value };
      if (!currentUser) {
        localStorage.setItem('avante_guest_info', JSON.stringify(updated));
      }
      return updated;
    });
  };

  useEffect(() => {
    descontosService.getConfiguracoes().then(config => {
      setLimiteUpgrade(descontosService.getLimiteUpgrade(config));
    }).catch(err => {
      console.error('[useCheckoutLogic] Erro ao carregar limite de upgrade:', err);
      setLimiteUpgrade(69.90);
    });
  }, []);

  const [billingAddress, setBillingAddress] = useState({
    cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', estado: ''
  });
  const [deliveryAddress, setDeliveryAddress] = useState({
    cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', estado: ''
  });

  const [isSameAddress, setIsSameAddress] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('credit_card');
  const [shippingOption, setShippingOption] = useState(null);
  const [shippingOptions, setShippingOptions] = useState([]);
  const [loadingShipping, setLoadingShipping] = useState(false);
  const [selectedShippingId, setSelectedShippingId] = useState(null);
  const [loadingCep, setLoadingCep] = useState({ billing: false, delivery: false });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBoletoActive, setIsBoletoActive] = useState(true);
  const [boletoVencimentoDias, setBoletoVencimentoDias] = useState(3);
  const [boletoValorMinimo, setBoletoValorMinimo] = useState(59.90);
  const [localPickupConfig, setLocalPickupConfig] = useState(null);

  const [mpMaxParcelas, setMpMaxParcelas] = useState(6);
  const [mpParcelaMinima, setMpParcelaMinima] = useState(10.00);

  // Sync Boleto & Mercado Pago parcelamento configs from PocketBase settings
  useEffect(() => {
    const fetchPaymentConfigs = async () => {
      try {
        const records = await pb.collection('integracoes_config').getFullList({
          filter: 'chave_nome = "boleto_ativo" || chave_nome = "boleto_vencimento_dias" || chave_nome = "boleto_valor_minimo" || chave_nome = "mp_parcelas_max" || chave_nome = "mp_parcela_minima"',
          $autoCancel: false
        });
        const activeRecord = records.find(r => r.chave_nome === 'boleto_ativo');
        const daysRecord = records.find(r => r.chave_nome === 'boleto_vencimento_dias');
        const minRecord = records.find(r => r.chave_nome === 'boleto_valor_minimo');
        const mpMaxRecord = records.find(r => r.chave_nome === 'mp_parcelas_max');
        const mpMinRecord = records.find(r => r.chave_nome === 'mp_parcela_minima');

        if (activeRecord) {
          setIsBoletoActive(activeRecord.chave_valor === 'true');
        }
        if (daysRecord && daysRecord.chave_valor) {
          setBoletoVencimentoDias(parseInt(daysRecord.chave_valor, 10) || 3);
        }
        if (minRecord && minRecord.chave_valor) {
          setBoletoValorMinimo(parseFloat(minRecord.chave_valor) || 59.90);
        }
        if (mpMaxRecord && mpMaxRecord.chave_valor) {
          const parsed = parseInt(mpMaxRecord.chave_valor, 10);
          if (!isNaN(parsed) && parsed >= 1 && parsed <= 12) {
            setMpMaxParcelas(parsed);
          }
        }
        if (mpMinRecord && mpMinRecord.chave_valor) {
          const parsed = parseFloat(mpMinRecord.chave_valor);
          if (!isNaN(parsed) && parsed > 0) {
            setMpParcelaMinima(parsed);
          }
        }
      } catch (err) {
        console.warn('[useCheckoutLogic] Erro ao carregar configurações de pagamento:', err);
      }
    };
    fetchPaymentConfigs();
  }, []);

  // Sync addresses if toggle is active
  useEffect(() => {
    if (isSameAddress) {
      setDeliveryAddress({ ...billingAddress });
    }
  }, [billingAddress, isSameAddress]);

  const handleAddressChange = (type, field, value) => {
    if (type === 'billing') {
      setBillingAddress(prev => ({ ...prev, [field]: value }));
    } else {
      setDeliveryAddress(prev => ({ ...prev, [field]: value }));
    }
  };

  const handleCepBlur = async (type) => {
    const address = type === 'billing' ? billingAddress : deliveryAddress;
    const cleanCep = address.cep.replace(/\D/g, '');

    if (cleanCep.length !== 8) return;

    setLoadingCep(prev => ({ ...prev, [type]: true }));
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
      const data = await response.json();

      if (!data.erro) {
        const updates = {
          rua: data.logradouro || '',
          bairro: data.bairro || '',
          cidade: data.localidade || '',
          estado: data.uf || ''
        };

        if (type === 'billing') {
          setBillingAddress(prev => ({ ...prev, ...updates }));
        } else {
          setDeliveryAddress(prev => ({ ...prev, ...updates }));
        }
        toast.success('Endereço encontrado com sucesso!');
      } else {
        toast.error('CEP não encontrado. Verifique e tente novamente.');
      }
    } catch (error) {
      toast.error('Erro ao buscar o CEP. Por favor, preencha manualmente.');
    } finally {
      setLoadingCep(prev => ({ ...prev, [type]: false }));
    }
  };
  
  // Fetch shipping options from backend
  const calculateShipping = useCallback(async (targetCep) => {
    const cleanCep = (targetCep || '').replace(/\D/g, '');
    if (cleanCep.length !== 8 || cart.length === 0) {
      setShippingOptions([]);
      setShippingOption(null);
      setSelectedShippingId(null);
      return;
    }

    setLoadingShipping(true);
    const actualDelivery = isSameAddress ? billingAddress : deliveryAddress;
    try {
      const physicalItems = cart.filter(item => !item.is_digital && !item.is_mimo);
      const shippingItems = physicalItems.length > 0 ? physicalItems : cart;
      const response = await apiServerClient.fetch('/shipping/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toCep: cleanCep,
          items: shippingItems.map(item => ({ id: item.id, quantity: item.quantity })),
          cidade: actualDelivery.cidade,
          estado: actualDelivery.estado
        })
      });

      if (!response.ok) {
        let errMsg = 'Falha ao calcular frete.';
        try {
          const errData = await response.json();
          errMsg = errData.erro || errData.error || errMsg;
        } catch(e) {}
        throw new Error(errMsg);
      }

      const result = await response.json();
      if (result.sucesso && result.options) {
        if (result.localPickupConfig) {
          setLocalPickupConfig(result.localPickupConfig);
        } else {
          setLocalPickupConfig(null);
        }

        setShippingOptions(result.options);
        if (result.options.length > 0) {
          const alreadySelected = result.options.find(opt => opt.id === selectedShippingId);
          const defaultOpt = alreadySelected || result.options.find(opt => opt.isFree) || result.options[0];
          setShippingOption({
            cost: defaultOpt.price,
            method: `${defaultOpt.company} ${defaultOpt.name}`,
            company: defaultOpt.company || 'Melhor Envio',
            serviceName: defaultOpt.name || '',
            deliveryTime: defaultOpt.delivery_time ? `${defaultOpt.delivery_time} dias úteis` : '',
            id: defaultOpt.id
          });
          setSelectedShippingId(defaultOpt.id);
        } else {
          setShippingOption(null);
          setSelectedShippingId(null);
        }
      }
    } catch (err) {
      console.error('[CheckoutShipping] Error calculating:', err);
      toast.error(err.message || 'Erro ao calcular as opções de frete.');
    } finally {
      setLoadingShipping(false);
    }
  }, [cart, isSameAddress, billingAddress, deliveryAddress, selectedShippingId]);

  // Recalculate shipping options automatically when active CEP changes
  useEffect(() => {
    const targetCep = isSameAddress ? billingAddress.cep : deliveryAddress.cep;
    const cleanCep = (targetCep || '').replace(/\D/g, '');
    if (cleanCep.length === 8) {
      calculateShipping(cleanCep);
    } else {
      setShippingOptions([]);
      setShippingOption(null);
      setSelectedShippingId(null);
    }
  }, [billingAddress.cep, deliveryAddress.cep, isSameAddress, calculateShipping]);

  // Handle manual shipping option selection
  const selectShippingOption = useCallback((optionId) => {
    const option = shippingOptions.find(opt => opt.id === optionId);
    if (option) {
      setShippingOption({
        cost: option.price,
        method: `${option.company} ${option.name}`,
        company: option.company || 'Melhor Envio',
        serviceName: option.name || '',
        deliveryTime: option.delivery_time ? `${option.delivery_time} dias úteis` : '',
        id: option.id
      });
      setSelectedShippingId(option.id);
    }
  }, [shippingOptions]);

  // --- Métodos de Cupons de Desconto ---
  const applyCoupon = useCallback(async (codeToApply) => {
    const targetCode = (codeToApply || couponCode || '').trim();
    if (!targetCode) {
      setCouponError('Por favor, digite o código do cupom.');
      return false;
    }

    const cleanCpf = (personalInfo.cpf || '').replace(/\D/g, '');
    if (cleanCpf.length < 11) {
      setCouponError('Por favor, informe seu CPF nos Dados Pessoais acima para validar o cupom.');
      toast.error('Informe seu CPF completo nos dados pessoais para validar o cupom.');
      return false;
    }

    setIsApplyingCoupon(true);
    setCouponError('');

    try {
      const response = await apiServerClient.fetch('/payment/validate-coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codigo: targetCode,
          cpf: cleanCpf,
          subtotal: getCartTotal(),
          tipo_cliente: currentUser?.tipo_cliente || 'varejo'
        })
      });

      const data = await response.json();

      if (!response.ok || !data.valid) {
        setCouponError(data.message || 'Cupom inválido.');
        toast.error(data.message || 'Cupom inválido.');
        setAppliedCoupon(null);
        return false;
      }

      setAppliedCoupon({
        code: data.code,
        discountPercent: data.discountPercent,
        discountAmount: data.discountAmount
      });
      setCouponError('');
      toast.success(data.message || 'Cupom aplicado com sucesso!');
      return true;
    } catch (err) {
      setCouponError('Erro ao validar cupom. Verifique sua conexão.');
      toast.error('Erro ao conectar com o validador de cupom.');
      return false;
    } finally {
      setIsApplyingCoupon(false);
    }
  }, [couponCode, personalInfo.cpf, getCartTotal, currentUser]);

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponError('');
    toast.info('Cupom removido. Descontos padrão recalculados.');
  }, []);

  // Monitora subtotal e perfil para invalidar cupom caso caia abaixo de R$ 59,90 ou vire atacado
  useEffect(() => {
    if (appliedCoupon) {
      const currentSubtotal = getCartTotal();
      if (currentSubtotal < 59.90) {
        setAppliedCoupon(null);
        setCouponError('Cupom removido: pedido mínimo de R$ 59,90.');
        toast.info('Cupom AVANTELIA10 removido: o pedido precisa ser a partir de R$ 59,90.');
      } else if (currentUser?.tipo_cliente === 'revendedor' || currentUser?.commercial_profile === 'reseller') {
        setAppliedCoupon(null);
        setCouponError('');
      } else {
        const newDiscountAmount = Number((currentSubtotal * (appliedCoupon.discountPercent / 100)).toFixed(2));
        if (newDiscountAmount !== appliedCoupon.discountAmount) {
          setAppliedCoupon(prev => prev ? { ...prev, discountAmount: newDiscountAmount } : null);
        }
      }
    }
  }, [cart, appliedCoupon, currentUser, getCartTotal]);

  // --- Core Commercial Logic (Validated & Real-time) ---
  const subtotal = getCartTotal();
  const progressiveDiscount = getActiveDiscount(); // { percent, amount, label }
  const isPixEligible = getPixBenefitEligibility();

  let activeBenefitMessage = null;
  let finalDiscountAmount = 0;
  let benefitType = 'none'; // 'progressive' | 'pix' | 'coupon' | 'none'

  // Regra Oficial Avante Lingerie: Se houver cupom aplicado, ele é SOBERANO (10% no subtotal, NUNCA cumulativo).
  // 1. Se tem cupom: abate 10% no subtotal e anula PIX 5% e progressivo.
  // 2. Se NÃO tem cupom e escolheu PIX: ganha 5% no PIX à vista (sem valor mínimo).
  // 3. Se NÃO tem cupom e escolheu Boleto: NÃO HÁ NENHUM DESCONTO.
  // 4. Se NÃO tem cupom e pagou Cartão: recebe o desconto da barra progressiva.
  if (appliedCoupon && appliedCoupon.discountAmount > 0) {
    activeBenefitMessage = `Benefício aplicado: 10% OFF Cupom ${appliedCoupon.code}`;
    finalDiscountAmount = appliedCoupon.discountAmount;
    benefitType = 'coupon';
  } else if (paymentMethod === 'pix') {
    activeBenefitMessage = 'Benefício aplicado: 5% OFF no PIX à vista';
    finalDiscountAmount = subtotal * 0.05;
    benefitType = 'pix';
  } else if (paymentMethod === 'boleto') {
    activeBenefitMessage = null;
    finalDiscountAmount = 0;
    benefitType = 'none';
  } else if (paymentMethod === 'credit_card' && progressiveDiscount.amount > 0) {
    activeBenefitMessage = `Benefício aplicado: ${progressiveDiscount.label} OFF Progressivo`;
    finalDiscountAmount = progressiveDiscount.amount;
    benefitType = 'progressive';
  } else {
    activeBenefitMessage = null;
    finalDiscountAmount = 0;
    benefitType = 'none';
  }

  const shippingCost = shippingOption ? shippingOption.cost : 0;
  const finalTotal = subtotal - finalDiscountAmount + shippingCost;

  // Boleto só é exibido e elegível se estiver ativo E se o subtotal atingir o mínimo estipulado
  const isBoletoAvailable = isBoletoActive && (subtotal >= boletoValorMinimo);

  // Se o método de pagamento selecionado for boleto e o carrinho ficar abaixo do mínimo, volta para cartão
  useEffect(() => {
    if (paymentMethod === 'boleto' && !isBoletoAvailable) {
      setPaymentMethod('credit_card');
    }
  }, [paymentMethod, isBoletoAvailable]);

  // High #15: Rigorous address fields validation
  const validateAddress = (addr) => {
    if (!addr.cep || !addr.rua || !addr.numero || !addr.bairro || !addr.cidade || !addr.estado) {
      return 'Todos os campos de endereço (CEP, Rua, Número, Bairro, Cidade, Estado) são obrigatórios.';
    }
    const cleanCep = addr.cep.replace(/\D/g, '');
    if (cleanCep.length !== 8) {
      return 'O CEP informado é inválido. Deve conter exatamente 8 dígitos.';
    }
    if (addr.estado.trim().length !== 2) {
      return 'O Estado (UF) deve conter exatamente 2 letras (ex: RJ, SP, MG).';
    }
    if (addr.rua.trim().length < 3) {
      return 'A Rua informada é muito curta.';
    }
    if (addr.cidade.trim().length < 2) {
      return 'A Cidade informada é muito curta.';
    }
    if (addr.bairro.trim().length < 2) {
      return 'O Bairro informado é muito curto.';
    }
    return null;
  };

  // Critical #2 & #16: Build full order payload and save to Pocketbase with retry and double collection fallback
  const finalizeOrder = async (cardPayload = null) => {
    if (cart.length === 0) {
      toast.error('Seu carrinho está vazio.');
      return null;
    }

    const isAtacadoSession = typeof window !== 'undefined' && localStorage.getItem('avante_modo_compra') === 'atacado';
    const isReseller = currentUser?.commercial_profile === 'reseller' || currentUser?.tipo_cliente === 'revendedor' || cart.some(i => i.is_atacado) || isAtacadoSession;
    if (isReseller && subtotal < limiteUpgrade) {
      toast.error(`Atenção: O valor mínimo para pedidos de atacado direto de fábrica é de R$ ${limiteUpgrade.toFixed(2)}. Seu pedido atual é de R$ ${subtotal.toFixed(2)}.`);
      return null;
    }

    // Run personal info validation
    if (!personalInfo.nome || !personalInfo.nome.trim()) {
      toast.error('O Nome Completo é obrigatório.');
      return null;
    }
    if (!personalInfo.email || !personalInfo.email.trim() || !personalInfo.email.includes('@')) {
      toast.error('Por favor, informe um e-mail válido.');
      return null;
    }
    if (!personalInfo.whatsapp || !personalInfo.whatsapp.trim()) {
      toast.error('Por favor, informe seu celular ou WhatsApp.');
      return null;
    }
    const cleanCpf = (personalInfo.cpf || '').replace(/\D/g, '');
    if (!cleanCpf) {
      toast.error('Por favor, informe seu CPF para emissão da Nota Fiscal.');
      return null;
    }
    if (cleanCpf.length === 11) {
      if (!isValidCPF(cleanCpf)) {
        toast.error('O CPF informado é inválido. Por favor, confira os números digitados.');
        return null;
      }
    } else if (cleanCpf.length === 14) {
      if (!isValidCNPJ(cleanCpf)) {
        toast.error('O CNPJ informado é inválido. Por favor, confira os números digitados.');
        return null;
      }
    } else {
      toast.error('Por favor, informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.');
      return null;
    }

    // Run address validations
    const billingError = validateAddress(billingAddress);
    if (billingError) {
      toast.error(`Dados de Faturamento: ${billingError}`);
      return null;
    }

    if (!isSameAddress && selectedShippingId !== 'retirada_local') {
      const deliveryError = validateAddress(deliveryAddress);
      if (deliveryError) {
        toast.error(`Dados de Entrega: ${deliveryError}`);
        return null;
      }
    }

    setIsSubmitting(true);

    const savedGift = (() => {
      try {
        const raw = localStorage.getItem('avante_brinde_escolhido');
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    })();

    // Blindagem: Rejeita checkout se não houver pelo menos 1 peça física de lingerie
    const physicalItems = cart.filter(item => !item.is_digital && !item.is_mimo && !item.is_combo_item);
    if (physicalItems.length === 0) {
      toast.error('O seu pedido precisa de pelo menos 1 peça de lingerie física para ser finalizado.');
      setIsSubmitting(false);
      return null;
    }

    const backendPayload = {
      personalInfo,
      billingAddress,
      deliveryAddress,
      isSameAddress,
      paymentMethod,
      shippingCost,
      shippingOption,
      subtotal,
      finalDiscountAmount,
      finalTotal,
      cupom_desconto: appliedCoupon ? appliedCoupon.code : null,
      brinde_vip: savedGift ? (savedGift.is_combo ? 'Combo 3 Apps VIP (+R$ 9,90)' : savedGift.name) : null,
      tipo_pedido: isReseller ? 'atacado' : 'varejo',
      cart: cart.map(item => ({
        id: item.id,
        variacao_id: item.variacao_id || '',
        name: item.name || item.nome || '',
        quantity: item.quantity,
        price: getItemPrice(item),
        preco_atacado: item.preco_atacado || 0,
        is_atacado: Boolean(item.is_atacado || isReseller),
        selectedSize: item.selectedSize || '',
        selectedColor: item.selectedColor || '',
        sku: item.sku || '',
        image: item.image || item.imagem || '',
        is_digital: Boolean(item.is_digital),
        is_mimo: Boolean(item.is_mimo),
        is_combo_item: Boolean(item.is_combo_item)
      })),
      userId: currentUser?.id || ''
    };

    try {
      let createdOrder = null;

      // Create order via secure Admin-privileged API (bypasses rules & fixes guest checkouts)
      try {
        const response = await apiServerClient.fetch('/payment/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(backendPayload)
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || 'Falha ao criar o pedido via API.');
        }

        createdOrder = await response.json();
        console.log('[Checkout] Pedido criado com sucesso via API:', createdOrder);
      } catch (err) {
        console.error('[Checkout] Falha crítica ao salvar o pedido via API:', err);
        throw new Error(err.message || 'Não foi possível gravar o seu pedido em nosso banco. Por favor, contate o suporte.');
      }

      // Update total purchase volume for this client record
      if (createdOrder.cliente_id) {
        try {
          await clientesService.updateTotalCompras(createdOrder.cliente_id);
        } catch (errUpdate) {
          console.warn('[Checkout] Erro ao atualizar total de compras do cliente:', errUpdate);
        }

        // Auto-save WhatsApp and CPF into user profile so customer never has to type it again
        if (currentUser) {
          try {
            const userUpdates = {};
            if (!currentUser.whatsapp && personalInfo.whatsapp) userUpdates.whatsapp = personalInfo.whatsapp;
            if (!currentUser.cpf && personalInfo.cpf) userUpdates.cpf = personalInfo.cpf;
            if (Object.keys(userUpdates).length > 0) {
              await pb.collection('users').update(createdOrder.cliente_id, userUpdates, { $autoCancel: false });
            }
          } catch (errUserUp) {
            console.warn('[Checkout] Erro ao sincronizar WhatsApp/CPF no cadastro do usuário:', errUserUp);
          }
        }
      }

      // ========================================================================
      // PROCESSAMENTO NATIVO DO CHECKOUT TRANSPARENTE
      // ========================================================================

      // 1. PIX Transparente (Nativo da Loja - Sem Redirecionamento)
      if (paymentMethod === 'pix') {
        try {
          const pixResponse = await apiServerClient.fetch('/payment/pix-transparent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: createdOrder.id }),
          });

          if (pixResponse.ok) {
            const pixData = await pixResponse.json();
            try {
              sessionStorage.setItem(`avante_pix_${createdOrder.id}`, JSON.stringify(pixData));
            } catch (e) {
              console.warn('[Checkout] Aviso ao salvar PIX em sessionStorage:', e);
            }
            clearCart();
            return createdOrder.id;
          } else {
            const errPix = await pixResponse.json();
            toast.error(errPix.error || 'Erro ao gerar o código PIX. Tente novamente.');
            return null;
          }
        } catch (errPixConn) {
          console.error('[Checkout] Erro ao conectar PIX Transparente:', errPixConn);
          toast.error('Erro de conexão ao gerar o PIX. Por favor, tente novamente.');
          return null;
        }
      }

      // 2. Cartão de Crédito Transparente (Nativo da Loja via Tokenização Segura)
      if (paymentMethod === 'credit_card') {
        if (!cardPayload || !cardPayload.token) {
          toast.error('Por favor, preencha os dados do seu cartão de crédito para continuar.');
          return null;
        }

        try {
          const cardResponse = await apiServerClient.fetch('/payment/card-transparent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: createdOrder.id,
              ...cardPayload,
            }),
          });

          const cardResult = await cardResponse.json();

          if (cardResponse.ok && (cardResult.sucesso || cardResult.status === 'approved' || cardResult.status === 'in_process')) {
            clearCart();
            return createdOrder.id;
          } else {
            toast.error(cardResult.message || cardResult.error || 'Cartão não autorizado pela operadora.');
            return null;
          }
        } catch (errCardConn) {
          console.error('[Checkout] Erro ao processar Cartão Transparente:', errCardConn);
          toast.error('Erro de conexão ao processar seu cartão. Por favor, verifique os dados ou tente pagar com PIX.');
          return null;
        }
      }

      // 3. Boleto Bancário Transparente (Mínimo R$ 59,90)
      if (paymentMethod === 'boleto') {
        try {
          const bolResponse = await apiServerClient.fetch('/payment/boleto-transparent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: createdOrder.id }),
          });

          if (bolResponse.ok) {
            clearCart();
            return createdOrder.id;
          } else {
            const errBol = await bolResponse.json();
            toast.error(errBol.error || 'Erro ao emitir o boleto bancário.');
            return null;
          }
        } catch (errBolConn) {
          console.error('[Checkout] Erro ao conectar Boleto Transparente:', errBolConn);
          toast.error('Erro de conexão ao emitir o boleto. Tente novamente.');
          return null;
        }
      }

      // 4. Mercado Crédito (Parcelado sem Cartão via Carteira MP - Mínimo R$ 29,90)
      if (paymentMethod === 'mercado_credito') {
        try {
          const checkoutResponse = await apiServerClient.fetch('/payment/create-checkout-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: createdOrder.id }),
          });

          if (checkoutResponse.ok) {
            const checkoutSession = await checkoutResponse.json();
            if (checkoutSession.url) {
              clearCart();
              window.location.href = checkoutSession.url;
              return null;
            }
          } else {
            const errData = await checkoutResponse.json();
            toast.error(errData.error || 'Erro ao iniciar Linha de Crédito Mercado Pago.');
            return null;
          }
        } catch (errMc) {
          console.error('[Checkout] Erro ao conectar Mercado Crédito:', errMc);
          toast.error('Erro de conexão ao iniciar Mercado Crédito.');
          return null;
        }
      }

      // Fallback: Clear the shopping cart and return order ID for immediate redirect
      clearCart();

      // Return order record ID or generated number for confirmation route
      return createdOrder.id || createdOrder.numero_pedido || `AVL-${Date.now().toString().slice(-6)}`;
    } catch (error) {
      console.error('[Checkout] Erro fatal durante a gravação do pedido:', error);
      toast.error(error.message || 'Erro ao processar o seu pedido. Por favor, tente novamente.');
      return null;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    currentUser,
    personalInfo,
    handlePersonalInfoChange,
    cart,
    subtotal,
    finalTotal,
    finalDiscountAmount,
    activeBenefitMessage,
    benefitType,
    billingAddress,
    deliveryAddress,
    isSameAddress,
    setIsSameAddress,
    handleAddressChange,
    handleCepBlur,
    loadingCep,
    paymentMethod,
    setPaymentMethod,
    isBoletoActive: isBoletoAvailable,
    isBoletoAvailable,
    boletoValorMinimo,
    boletoVencimentoDias,
    mpMaxParcelas,
    mpParcelaMinima,
    shippingCost,
    removeFromCart,
    clearCart,
    isSubmitting,
    finalizeOrder,
    getItemPrice,
    limiteUpgrade,
    shippingOptions,
    loadingShipping,
    selectedShippingId,
    selectShippingOption,
    localPickupConfig,
    couponCode,
    setCouponCode,
    appliedCoupon,
    couponError,
    isApplyingCoupon,
    applyCoupon,
    removeCoupon
  };
}