import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Send, FileText, Copy, CheckCircle2, Truck, ExternalLink, MessageCircle, RotateCw, Loader2, Check, Sparkles, Printer, Search, Tag, Barcode, Clock, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import { Badge } from '@/components/ui/badge.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select.jsx';
import { Skeleton } from '@/components/ui/skeleton.jsx';
import { toast } from 'sonner';
import { pedidosService } from '@/services/pedidosService.js';
import { blingService } from '@/services/blingService.js';
import pb from '@/lib/pocketbaseClient.js';

import PedidoDetalhes from '@/components/admin/PedidoDetalhes.jsx';
import PedidoItens from '@/components/admin/PedidoItens.jsx';
import PedidoResumo from '@/components/admin/PedidoResumo.jsx';
import PedidoHistorico from '@/components/admin/PedidoHistorico.jsx';

export default function PedidoDetalhePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [pedido, setPedido] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isSendingBling, setIsSendingBling] = useState(false);
  const [codigoRastreioInput, setCodigoRastreioInput] = useState('');
  const [transportadoraInput, setTransportadoraInput] = useState('J&T Express');
  const [chaveNfeInput, setChaveNfeInput] = useState('');
  const [isCheckingNfe, setIsCheckingNfe] = useState(false);
  const [isGeneratingLabel, setIsGeneratingLabel] = useState(false);
  const [isDespachando, setIsDespachando] = useState(false);
  const [dispatchFeedback, setDispatchFeedback] = useState(null);
  const [isCopied, setIsCopied] = useState(false);
  const [isMsgCopied, setIsMsgCopied] = useState(false);

  const CARRIER_OPTIONS = [
    'Loggi',
    'J&T Express',
    'Correios PAC',
    'Correios SEDEX',
    'Jadlog',
    'Azul Cargo Express',
    'Total Express',
    'Buslog',
    'Outra'
  ];

  const normalizeCarrierOption = (rawCarrier) => {
    const val = String(rawCarrier || '').trim();
    if (!val) return 'J&T Express';
    const exact = CARRIER_OPTIONS.find(opt => opt.toLowerCase() === val.toLowerCase());
    if (exact) return exact;
    const lower = val.toLowerCase();
    if (lower.includes('j&t') || lower.includes('jt')) return 'J&T Express';
    if (lower.includes('loggi')) return 'Loggi';
    if (lower.includes('sedex')) return 'Correios SEDEX';
    if (lower.includes('pac')) return 'Correios PAC';
    if (lower.includes('jadlog')) return 'Jadlog';
    if (lower.includes('azul')) return 'Azul Cargo Express';
    if (lower.includes('total')) return 'Total Express';
    if (lower.includes('buslog')) return 'Buslog';
    return 'Outra';
  };

  const fetchPedido = async () => {
    try {
      const data = await pedidosService.getPedidoById(id);
      setPedido(data);
      if (data) {
        const track = data.codigo_rastreio || data.rastreamento || '';
        setCodigoRastreioInput(track);
        let transp = data.transportadora;
        if (!transp || /^outra/i.test(String(transp))) {
          if (/^LGI-/i.test(String(track))) {
            transp = 'Loggi';
          } else {
            const fromForma = normalizeCarrierOption(data.forma_envio || data.metodo_envio);
            if (fromForma && fromForma !== 'Outra') transp = fromForma;
          }
        }
        setTransportadoraInput(normalizeCarrierOption(transp));
        if (data.chave_nfe) {
          setChaveNfeInput(data.chave_nfe);
        }
      }
    } catch (err) {
      toast.error('Erro ao carregar detalhes do pedido.');
      navigate('/admin/pedidos');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPedido();
  }, [id]);

  const handleStatusChange = async (newStatus) => {
    setIsUpdating(true);
    try {
      await pedidosService.updatePedidoStatus(id, newStatus, 'Status atualizado manualmente');
      toast.success('Status atualizado com sucesso.');
      fetchPedido();
    } catch (err) {
      toast.error('Erro ao atualizar status.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSendToBling = async () => {
    setIsSendingBling(true);
    try {
      await blingService.sendPedidoToBling(pedido);
      toast.success('Pedido enviado para o Bling com sucesso!');
      fetchPedido();
    } catch (err) {
      toast.error(err.message || 'Erro ao enviar para o Bling.');
    } finally {
      setIsSendingBling(false);
    }
  };

  const handleDespachar = async (isReenvio = false) => {
    if (!codigoRastreioInput || !codigoRastreioInput.trim()) {
      toast.error('Por favor, informe o código de rastreamento antes de despachar.');
      return;
    }
    setIsDespachando(true);
    try {
      const res = await pedidosService.despacharPedido({
        pedidoId: pedido.id || pedido.numero_pedido,
        codigoRastreio: codigoRastreioInput.trim(),
        transportadora: transportadoraInput
      });

      setDispatchFeedback({
        emailSent: res.emailSent,
        waSent: res.waSent,
        waLink: res.waLink,
        trackingUrl: res.trackingUrl
      });

      if (res.emailSent && res.waSent) {
        toast.success(isReenvio ? 'Notificações reenviadas com sucesso!' : 'Pedido despachado! E-mail VIP e WhatsApp enviados com sucesso.');
      } else if (res.emailSent) {
        toast.success('Pedido despachado! E-mail VIP enviado com sucesso via Resend.');
      } else {
        toast.success('Pedido despachado com sucesso!');
      }

      await fetchPedido();
    } catch (err) {
      toast.error(err.message || 'Erro ao despachar pedido.');
    } finally {
      setIsDespachando(false);
    }
  };

  const copyTracking = (code) => {
    const textToCopy = code || pedido?.codigo_rastreio || pedido?.rastreamento || codigoRastreioInput;
    if (textToCopy) {
      navigator.clipboard.writeText(textToCopy);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
      toast.success('Código de rastreio copiado!');
    }
  };

  const handleSalvarChaveNfe = async (chave) => {
    const cleanChave = (chave || chaveNfeInput || '').replace(/\D/g, '');
    if (cleanChave.length === 44 && cleanChave !== pedido?.chave_nfe) {
      try {
        await pb.collection('pedidos').update(pedido.id, { chave_nfe: cleanChave }, { $autoCancel: false });
        toast.success('Chave da NF-e vinculada e salva no pedido!');
        await fetchPedido();
      } catch (e) {
        console.warn('Erro ao salvar chave nfe:', e);
      }
    }
  };

  const handleBuscarNfeBling = async () => {
    setIsCheckingNfe(true);
    try {
      const res = await pedidosService.consultarNfeBling(pedido.id || pedido.numero_pedido);
      if (res.sucesso && res.nfe?.chaveAcesso) {
        setChaveNfeInput(res.nfe.chaveAcesso);
        toast.success(`NF-e #${res.nfe.numero || ''} localizada no Bling! Chave vinculada.`);
        await fetchPedido();
      } else {
        toast.info(res.mensagem || 'Nenhuma NF-e de saída localizada no Bling para este pedido.');
      }
    } catch (err) {
      toast.error('Erro ao consultar NF-e no Bling.');
    } finally {
      setIsCheckingNfe(false);
    }
  };

  const handleGerarEtiquetaUnificada = async () => {
    if (pedido?.status === 'pendente') {
      const confirmPending = window.confirm(
        `⚠️ ATENÇÃO: O pagamento do pedido ${pedido.numero_pedido || ''} ainda está PENDENTE no Mercado Pago!\n\nDeseja realmente gerar/contratar a etiqueta de envio no Melhor Envio antes da confirmação do pagamento?`
      );
      if (!confirmPending) return;
    }
    setIsGeneratingLabel(true);
    try {
      const res = await pedidosService.gerarEtiquetaUnificada({
        pedidoId: pedido.id || pedido.numero_pedido,
        chaveNfe: chaveNfeInput.trim(),
        transportadora: transportadoraInput
      });

      if (res.jaGerada) {
        toast.info('Etiqueta já contratada no Melhor Envio. Abrindo para visualização...');
      } else {
        toast.success('Etiqueta unificada gerada com sucesso no Melhor Envio!');
      }
      
      // Abre a etiqueta unificada 100x150mm pronta para a Gainscha GS-2406T em nova aba completa
      const rawUrl = res.thermalUrl || pedidosService.getEtiquetaUnificadaUrl(pedido.id, true);
      const printUrl = (rawUrl.startsWith('/hcgi/api') || rawUrl.startsWith('http'))
        ? rawUrl
        : `/hcgi/api${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
      window.open(printUrl, '_blank');

      if (res?.transportadora) {
        setTransportadoraInput(normalizeCarrierOption(res.transportadora));
      }

      await fetchPedido();
    } catch (err) {
      toast.error(err.message || 'Erro ao gerar etiqueta unificada.');
    } finally {
      setIsGeneratingLabel(false);
    }
  };

  const handleImprimirEtiquetaGainscha = () => {
    const rawUrl = pedidosService.getEtiquetaUnificadaUrl(pedido.id, true);
    const printUrl = (rawUrl.startsWith('/hcgi/api') || rawUrl.startsWith('http'))
      ? rawUrl
      : `/hcgi/api${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
    window.open(printUrl, '_blank');
  };

  const getWhatsAppMessageText = () => {
    const firstName = (pedido?.cliente_nome || 'Cliente').trim().split(' ')[0];
    const numPedido = pedido?.numero_pedido || pedido?.id?.slice(-6) || 'PED';
    const tracking = codigoRastreioInput || pedido?.rastreamento || pedido?.codigo_rastreio || '';
    const carrier = transportadoraInput || pedido?.transportadora || 'Loggi';
    const dest = pedido?.cidade && pedido?.estado ? `${pedido.cidade} / ${pedido.estado}` : '';
    const url = tracking ? `https://avantelingerie.com.br/rastreio?codigo=${encodeURIComponent(tracking)}` : 'https://avantelingerie.com.br/rastreio';

    return [
      `Olá, ${firstName}! Tudo bem? Aqui é a Lia, consultora da Avante Lingerie, direto da nossa fábrica em Nova Friburgo/RJ! 🌸✨`,
      ``,
      `Passando com uma notícia maravilhosa sobre o seu pedido *#${numPedido}*! 💖`,
      ``,
      `Seu Pedido acabou de ser inspecionado no nosso controle de qualidade, carinhosamente embalado e já foi entregue à transportadora! 🚚📦`,
      ``,
      `📋 *Dados do Envio:*`,
      `• *Pedido:* #${numPedido}`,
      `• *Transportadora:* ${carrier}`,
      `• *Código de Rastreio:* ${tracking}`,
      `• *Destino:* ${dest}`,
      ``,
      `Você pode acompanhar cada movimentação da sua entrega em tempo real direto na nossa página oficial:`,
      `👉 ${url}`,
      ``,
      `Assim que suas lingeries chegarem, me conta o que achou! Se precisar de qualquer ajuda durante o transporte, estou aqui à disposição. 🥰`,
      ``,
      `Com carinho,`,
      `*Lia • Avante Lingerie* 💕`
    ].join('\n');
  };

  const copyWhatsAppMessage = () => {
    const text = getWhatsAppMessageText();
    navigator.clipboard.writeText(text);
    setIsMsgCopied(true);
    setTimeout(() => setIsMsgCopied(false), 2500);
    toast.success('Texto oficial copiado! Basta colar (Ctrl + V) no WhatsApp.');
  };

  if (isLoading) {
    return <div className="p-8 space-y-6"><Skeleton className="h-12 w-1/3" /><Skeleton className="h-64 w-full" /></div>;
  }

  if (!pedido) return null;

  const canSendToBling = pedido.status === 'pago' || pedido.status === 'em_separacao' || pedido.status === 'confirmado' || pedido.status === 'processando';
  const isPaidOrConfirmed = pedido.status === 'pago' || pedido.status === 'confirmado' || pedido.status === 'em_separacao' || pedido.status === 'processando' || pedido.status === 'enviado' || pedido.status === 'entregue';
  const isPendingPayment = pedido.status === 'pendente';
  const isCancelled = pedido.status === 'cancelado';

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <div className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin/pedidos')}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-3">
            Pedido {pedido.numero_pedido}
            <Badge variant="secondary" className="text-sm uppercase">{pedido.status}</Badge>
            {pedido.bling_pedido_id ? (
              <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 text-xs">Bling: Enviado</Badge>
            ) : (
              <Badge variant="destructive" className="bg-red-50 text-red-700 hover:bg-red-50 border border-red-200 text-xs">Bling: Pendente</Badge>
            )}
          </h1>
          <p className="text-sm text-muted-foreground">
            Realizado em {new Date(pedido.created).toLocaleString('pt-BR')}
          </p>
        </div>
        
        <div className="ml-auto flex items-center gap-3">
          <Select value={pedido.status} onValueChange={handleStatusChange} disabled={isUpdating}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Alterar Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pendente">Pendente</SelectItem>
              <SelectItem value="confirmado">Confirmado / Pago</SelectItem>
              <SelectItem value="processando">Em Separação</SelectItem>
              <SelectItem value="enviado">Enviado</SelectItem>
              <SelectItem value="entregue">Entregue</SelectItem>
              <SelectItem value="cancelado">Cancelado</SelectItem>
            </SelectContent>
          </Select>

          <Button 
            variant="outline" 
            onClick={handleSendToBling} 
            disabled={!canSendToBling || isSendingBling}
          >
            <Send className="w-4 h-4 mr-2" /> {pedido.bling_pedido_id ? 'Reenviar p/ Bling' : 'Enviar p/ Bling'}
          </Button>
        </div>
      </div>

      {/* CARD ELEGANTE: EXPEDIÇÃO & RASTREAMENTO */}
      {(() => {
        const isDispatched = pedido.status === 'enviado' || pedido.status === 'entregue' || Boolean(pedido.codigo_rastreio || pedido.rastreamento);
        const currentTracking = pedido.codigo_rastreio || pedido.rastreamento || codigoRastreioInput;
        const cleanPhone = (pedido.cliente_telefone || '').replace(/\D/g, '');
        const waPhone = cleanPhone.startsWith('55') ? cleanPhone : (cleanPhone ? `55${cleanPhone}` : '');
        const textEncoded = encodeURIComponent(getWhatsAppMessageText());
        const waWebUrl = waPhone ? `https://web.whatsapp.com/send?phone=${waPhone}&text=${textEncoded}` : null;

        return (
          <div className="bg-card border border-border/80 rounded-xl p-5 md:p-6 shadow-sm space-y-5 bg-gradient-to-br from-card via-card to-amber-950/10">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-foreground flex items-center gap-2">
                    Expedição & Rastreamento
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Despache o pacote, registre o rastreio e notifique a cliente por E-mail VIP (Resend) e WhatsApp (Lia).
                  </p>
                </div>
              </div>
              <div>
                {isDispatched ? (
                  <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 gap-1.5 px-3 py-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Enviado à Transportadora
                  </Badge>
                ) : isCancelled ? (
                  <Badge variant="outline" className="border-red-500/40 text-red-500 gap-1.5 px-3 py-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Pedido Cancelado
                  </Badge>
                ) : isPaidOrConfirmed ? (
                  <Badge variant="outline" className="border-amber-500/40 text-amber-600 dark:text-amber-400 gap-1.5 px-3 py-1">
                    <Sparkles className="w-3.5 h-3.5" /> Pronto p/ Expedição
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 gap-1.5 px-3 py-1">
                    <Clock className="w-3.5 h-3.5" /> Aguardando Pagamento
                  </Badge>
                )}
              </div>
            </div>

            {/* INFORMAÇÕES DE FRETE E ESCOLHA DA CLIENTE */}
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-amber-500 flex-shrink-0" />
                <div>
                  <span className="text-muted-foreground mr-1.5">Opção Escolhida no Checkout:</span>
                  <strong className="text-foreground font-semibold">
                    {pedido.forma_envio || pedido.transportadora || 'Entrega Regular'}
                  </strong>
                  {pedido.prazo_envio && (
                    <Badge variant="outline" className="ml-2 text-[10px] border-amber-500/30 text-amber-400 py-0">
                      Prazo: {pedido.prazo_envio}
                    </Badge>
                  )}
                </div>
              </div>
              <div className="text-right">
                <span className="text-muted-foreground">
                  {isPaidOrConfirmed ? 'Valor pago de frete: ' : 'Valor do frete cotado: '}
                </span>
                <strong className="text-foreground font-semibold">
                  {Number(pedido.valor_frete) > 0 ? `R$ ${Number(pedido.valor_frete).toFixed(2).replace('.', ',')}` : 'Frete Grátis'}
                </strong>
                {!isPaidOrConfirmed && (
                  <span className="text-[10px] text-amber-500 dark:text-amber-400 block font-medium">
                    (Aguardando Pagamento do Pedido)
                  </span>
                )}
              </div>
            </div>

            {/* BLOCO PREMIUM: GERAÇÃO & IMPRESSÃO TÉRMICA UNIFICADA (GAINSCHA GS-2406T 100x150mm) */}
            <div className="bg-background/60 border border-amber-500/30 rounded-lg p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2.5">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-amber-500" />
                  <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Etiqueta Unificada Térmica (Gainscha GS-2406T &bull; 100x150mm)
                  </span>
                  <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-500 py-0">
                    DANFE + Envio
                  </Badge>
                </div>
                
                <div className="flex items-center gap-2">
                  {pedido.chave_nfe ? (
                    <div className="flex items-center gap-1.5">
                      <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs gap-1">
                        <Check className="w-3 h-3" /> NF-e Vinculada
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={handleBuscarNfeBling}
                        disabled={isCheckingNfe}
                        className="h-7 w-7 text-muted-foreground hover:text-amber-500 hover:bg-amber-500/10"
                        title="Reconsultar / Sincronizar NF-e do Bling"
                      >
                        {isCheckingNfe ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCw className="w-3.5 h-3.5" />}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleBuscarNfeBling}
                      disabled={isCheckingNfe}
                      className="h-7 text-xs border-amber-500/40 hover:bg-amber-500/10 text-amber-500"
                    >
                      {isCheckingNfe ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Search className="w-3 h-3 mr-1" />}
                      Puxar NF-e do Bling
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-7 space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
                    <span>Chave de Acesso da NF-e (44 dígitos da SEFAZ):</span>
                    {chaveNfeInput && (
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {chaveNfeInput.length}/44 dígitos
                      </span>
                    )}
                  </label>
                  <Input
                    value={chaveNfeInput}
                    onChange={(e) => setChaveNfeInput(e.target.value.replace(/\D/g, ''))}
                    onBlur={(e) => handleSalvarChaveNfe(e.target.value)}
                    placeholder="Ex: 33261154615037000153550010000000161206888561"
                    className="font-mono text-xs tracking-wider"
                    maxLength={44}
                  />
                </div>

                <div className="md:col-span-5 flex flex-wrap gap-2">
                  {pedido.etiqueta_url ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => window.open(pedido.etiqueta_url, '_blank')}
                        className="flex-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 font-bold text-xs h-9"
                        title="Abrir PDF oficial já contratado no Melhor Envio"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 text-emerald-500" />
                        PDF Oficial Melhor Envio
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleImprimirEtiquetaGainscha}
                        className="bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/50 text-amber-500 font-bold text-xs h-9 px-3"
                        title="Imprimir formato térmico 100x150mm (DANFE + Envio)"
                      >
                        <Printer className="w-3.5 h-3.5 mr-1.5" />
                        Imprimir na Gainscha (100x150)
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        onClick={handleGerarEtiquetaUnificada}
                        disabled={isGeneratingLabel}
                        className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs h-9 shadow-sm"
                      >
                        {isGeneratingLabel ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                            Gerando...
                          </>
                        ) : (
                          <>
                            <Tag className="w-3.5 h-3.5 mr-1.5" />
                            Gerar no Melhor Envio
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleImprimirEtiquetaGainscha}
                        disabled={!codigoRastreioInput?.trim() && !pedido.codigo_rastreio && !pedido.rastreamento}
                        className="border-amber-500/50 hover:bg-amber-500/10 text-amber-500 font-semibold text-xs h-9 px-3 disabled:opacity-40"
                        title={(!codigoRastreioInput?.trim() && !pedido.codigo_rastreio && !pedido.rastreamento) ? 'Gere a etiqueta no Melhor Envio ou informe um rastreio real primeiro' : 'Imprimir formato térmico 100x150mm'}
                      >
                        <Printer className="w-3.5 h-3.5 mr-1.5" />
                        Imprimir na Gainscha (100x150)
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Formulário de Despacho */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-5 space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Código de Rastreamento (J&T / Melhor Envio)
                </label>
                <div className="relative">
                  <Input 
                    value={codigoRastreioInput}
                    onChange={(e) => setCodigoRastreioInput(e.target.value.toUpperCase())}
                    placeholder="Ex: LGI-ME262FS47I1BR"
                    className="font-mono font-medium tracking-wide uppercase pr-10"
                  />
                  {codigoRastreioInput && (
                    <Button 
                      type="button" 
                      variant="ghost" 
                      size="icon" 
                      onClick={() => copyTracking(codigoRastreioInput)} 
                      className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 text-muted-foreground hover:text-foreground"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </Button>
                  )}
                </div>
              </div>

              <div className="md:col-span-3 space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Transportadora
                </label>
                <Select value={transportadoraInput} onValueChange={setTransportadoraInput}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Loggi">Loggi (Express / Ponto)</SelectItem>
                    <SelectItem value="J&T Express">J&T Express</SelectItem>
                    <SelectItem value="Correios PAC">Correios PAC</SelectItem>
                    <SelectItem value="Correios SEDEX">Correios SEDEX</SelectItem>
                    <SelectItem value="Jadlog">Jadlog (.Package / .Com)</SelectItem>
                    <SelectItem value="Azul Cargo Express">Azul Cargo Express</SelectItem>
                    <SelectItem value="Total Express">Total Express</SelectItem>
                    <SelectItem value="Buslog">Buslog Rodoviário</SelectItem>
                    <SelectItem value="Outra">Outra Transportadora</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="md:col-span-4">
                <Button 
                  onClick={() => handleDespachar(isDispatched)}
                  disabled={isDespachando || !codigoRastreioInput.trim()}
                  className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-bold shadow-md h-10"
                >
                  {isDespachando ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Despachando...
                    </>
                  ) : isDispatched ? (
                    <>
                      <RotateCw className="w-4 h-4 mr-2" />
                      Atualizar / Reenviar Notificações
                    </>
                  ) : (
                    <>
                      <Truck className="w-4 h-4 mr-2" />
                      🚚 Despachar & Notificar Cliente
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Barra de Ações Rápidas (Rastreio, WhatsApp, DANFE, Etiqueta) */}
            {(currentTracking || pedido.danfe_url || waWebUrl) && (
              <div className="pt-2 border-t border-border/40 flex flex-wrap items-center gap-3">
                {currentTracking && (
                  <Button variant="outline" size="sm" asChild className="hover:border-amber-500/50 hover:text-amber-500">
                    <a 
                      href={`https://avantelingerie.com.br/rastreio?codigo=${encodeURIComponent(currentTracking)}`} 
                      target="_blank" 
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="w-4 h-4 mr-1.5 text-amber-500" />
                      Ver Rastreio na Loja
                    </a>
                  </Button>
                )}

                {waWebUrl && (
                  <Button variant="outline" size="sm" asChild className="border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10">
                    <a href={waWebUrl} target="_blank" rel="noopener noreferrer">
                      <MessageCircle className="w-4 h-4 mr-1.5 text-emerald-500" />
                      Abrir WhatsApp Web
                    </a>
                  </Button>
                )}

                {(waWebUrl || currentTracking) && (
                  <Button 
                    type="button" 
                    variant="outline" 
                    size="sm" 
                    onClick={copyWhatsAppMessage}
                    className="border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 font-semibold"
                  >
                    {isMsgCopied ? <Check className="w-4 h-4 mr-1.5 text-emerald-500" /> : <Copy className="w-4 h-4 mr-1.5 text-amber-500" />}
                    {isMsgCopied ? 'Texto Copiado!' : 'Copiar Mensagem (Zap)'}
                  </Button>
                )}

                {pedido.danfe_url && (
                  <Button variant="outline" size="sm" asChild className="border-blue-500/30 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10">
                    <a href={pedido.danfe_url} target="_blank" rel="noopener noreferrer">
                      <FileText className="w-4 h-4 mr-1.5 text-blue-500" />
                      Ver DANFE (NF-e)
                    </a>
                  </Button>
                )}

                {pedido.etiqueta_url && (
                  <Button variant="outline" size="sm" asChild className="border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10">
                    <a href={pedido.etiqueta_url} target="_blank" rel="noopener noreferrer">
                      <Tag className="w-4 h-4 mr-1.5 text-amber-500" />
                      PDF Oficial Melhor Envio
                    </a>
                  </Button>
                )}
              </div>
            )}

            {/* Banner de Feedback dos Disparos */}
            {dispatchFeedback && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-xs text-emerald-700 dark:text-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>
                    {dispatchFeedback.emailSent ? '✉️ E-mail VIP enviado via Resend. ' : ''}
                    {dispatchFeedback.waSent ? '📲 WhatsApp disparado via Lia.' : '📲 Link de WhatsApp pronto para envio.'}
                  </span>
                </div>
                {dispatchFeedback.waLink && (
                  <a 
                    href={dispatchFeedback.waLink} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="underline font-semibold hover:text-emerald-200"
                  >
                    Abrir mensagem no WhatsApp ➜
                  </a>
                )}
              </div>
            )}
          </div>
        );
      })()}

      <PedidoDetalhes pedido={pedido} />
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <PedidoItens itens={pedido.itens} />
          <PedidoHistorico historico={pedido.historico_status} />
        </div>
        <div>
          <PedidoResumo pedido={pedido} />
        </div>
      </div>
    </div>
  );
}