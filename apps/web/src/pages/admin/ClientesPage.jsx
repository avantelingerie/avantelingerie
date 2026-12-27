import React, { useState, useEffect } from 'react';
import { Users, Download, Search, ArrowUpDown, AlertCircle, Briefcase, Crown, Mail, MessageCircle, ExternalLink, Copy, Rocket, Send, Sparkles, Loader2, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select.jsx';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from '@/components/ui/pagination.jsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.jsx";
import { toast } from 'sonner';
import apiServerClient from '@/lib/apiServerClient.js';
import { clientesService } from '@/services/clientesService.js';
import ClientesTable from '@/components/admin/ClientesTable.jsx';
import SolicitacoesRevendedorTable from '@/components/admin/SolicitacoesRevendedorTable.jsx';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert.jsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog.jsx';
import { adminPb } from '@/context/AdminAuthContext.jsx';
import { onlyDigits } from '@/lib/documentUtils.js';


export default function ClientesPage() {
  const [clientes, setClientes] = useState([]);
  const [isLoadingClientes, setIsLoadingClientes] = useState(true);
  const [errorClientes, setErrorClientes] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('-criado_em');

  const [solicitacoes, setSolicitacoes] = useState([]);
  const [isLoadingSolicitacoes, setIsLoadingSolicitacoes] = useState(true);
  const [approvingId, setApprovingId] = useState(null);
  const [approvedModalData, setApprovedModalData] = useState(null);

  // Estados da Campanha AVANTE DROP™
  const [isCampanhaModalOpen, setIsCampanhaModalOpen] = useState(false);
  const [campanhaTab, setCampanhaTab] = useState('whatsapp');
  const [testeEmail, setTesteEmail] = useState('contato@avantelingerie.com.br');
  const [testeWhatsapp, setTesteWhatsapp] = useState('22981225010');
  const [isEnviandoTeste, setIsEnviandoTeste] = useState(false);
  const [isDisparandoMassa, setIsDisparandoMassa] = useState(false);
  const [resultadoMassa, setResultadoMassa] = useState(null);
  const [campanhaJob, setCampanhaJob] = useState(null);
  const [apenasRevendedoras, setApenasRevendedoras] = useState(false);
  const [enviarEmail, setEnviarEmail] = useState(true);
  const [enviarWhatsApp, setEnviarWhatsApp] = useState(true);

  const mensagemWhatsAppOficial = `🚀💎 *AVANTE DROP™* 💎🚀
*O DROPSHIPPING OFICIAL DA FÁBRICA*
*Sua Loja de Lingerie Pronta • Zero Estoque*
━━━━━━━━━━━━━━━━━━━━━━━━

🚨👑 *CONVITE OFICIAL: PARCEIRA FUNDADORA 2027!*

Olá, futura Parceira! Tudo bem? 💖✨

Imagine ter a sua *própria loja online de lingerie* com a sua marca, vendendo para clientes do Brasil inteiro, mas com uma grande diferença:

👉 *ZERO estoque físico* (não precisa comprar peças adiantado)
👉 *ZERO trabalho de Correios e embalagem*
👉 *Você só vende e lucra, a Avante faz todo o resto!*

Esse é o 🚀 *AVANTE DROP™* — o nosso projeto oficial de revenda automatizada para 2027!

⭐ *COMO GARANTIR SUA VAGA DE FUNDADORA HOJE:*
Para quem acredita e apoia a fábrica desde já, criamos o grupo pioneiro de *Parceiras Fundadoras do Avante Drop*. 

As revendedoras que fizerem seu *primeiro pedido de atacado até 31/12/2026* terão prioridade máxima na liberação da sua loja virtual própria no ano novo!

⚠️ *PEDIDO MÍNIMO DE ENTRADA: APENAS R$ 69,90!*
Com menos de setenta reais você destrava o atacado de fábrica, recebe suas primeiras peças físicas e garante sua vaga na Fase 1 do *Avante Drop*.

👉 *Toque no link abaixo para escolher suas peças no atacado e ativar seu título de Fundadora:*
🔗 https://avantelingerie.com.br/categorias/todas?modo=atacado

⏰ *Atenção:* Essa condição especial de entrada encerra impreterivelmente em 31/12/2026.

Qualquer dúvida, é só me responder aqui no WhatsApp! 💬👠👑`;

  const handleEnviarTeste = async () => {
    if (!testeEmail && !testeWhatsapp) {
      toast.error('Informe ao menos um e-mail ou WhatsApp para o envio de teste.');
      return;
    }
    setIsEnviandoTeste(true);
    try {
      const response = await apiServerClient.fetch('/notificacoes/campanha-avante-drop/teste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testeEmail,
          whatsapp: testeWhatsapp,
          nome: 'Administrador Avante'
        })
      });
      const data = await response.json();
      if (!response.ok || !data.sucesso) {
        throw new Error(data.detalhe || data.erro || 'Falha no envio de teste');
      }
      
      if (data.emailSent && data.waSent) {
        toast.success('🚀 Teste enviado com sucesso por E-mail e WhatsApp!');
      } else if (data.emailSent) {
        toast.success('✉️ E-mail de teste enviado com sucesso! (WhatsApp: verifique se o bot da Lia está conectado no painel Lia)');
      } else if (data.waSent) {
        toast.success('💬 WhatsApp de teste enviado com sucesso!');
      } else {
        toast.warning('O servidor processou o teste, mas nem o e-mail nem o WhatsApp puderam ser confirmados.');
      }
    } catch (err) {
      console.error('Erro ao enviar teste da campanha:', err);
      toast.error(`Erro ao disparar teste: ${err.message}`);
    } finally {
      setIsEnviandoTeste(false);
    }
  };

  // Polling em tempo real do status do disparo da campanha quando o modal está aberto
  useEffect(() => {
    let interval = null;
    const checkStatus = async () => {
      try {
        const res = await apiServerClient.fetch('/notificacoes/campanha-avante-drop/status');
        const data = await res.json();
        if (data?.sucesso && data?.job) {
          setCampanhaJob(data.job);
          if (data.job.emAndamento) {
            setIsDisparandoMassa(true);
          } else {
            setIsDisparandoMassa(false);
          }
        }
      } catch (e) {
        // Ignora erros temporários de polling
      }
    };

    if (isCampanhaModalOpen) {
      checkStatus();
      interval = setInterval(checkStatus, 2500);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isCampanhaModalOpen]);

  const handleCancelarDisparo = async () => {
    if (!window.confirm('Deseja interromper o envio da campanha para os contatos restantes?')) return;
    try {
      const res = await apiServerClient.fetch('/notificacoes/campanha-avante-drop/cancelar', { method: 'POST' });
      const data = await res.json();
      toast.info(data?.mensagem || 'Disparo cancelado.');
      setIsDisparandoMassa(false);
    } catch (err) {
      toast.error('Erro ao cancelar disparo.');
    }
  };

  const handleDispararMassa = async () => {
    if (!window.confirm('Confirma o início do disparo da Campanha AVANTE DROP™ para a base de contatos em segundo plano?')) {
      return;
    }
    setIsDisparandoMassa(true);
    setResultadoMassa(null);
    try {
      const response = await apiServerClient.fetch('/notificacoes/campanha-avante-drop/disparar-base', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apenasRevendedoras,
          enviarEmail,
          enviarWhatsApp
        })
      });
      const data = await response.json();
      if (!response.ok || !data.sucesso) {
        throw new Error(data.detalhe || data.erro || 'Falha no disparo em massa');
      }
      toast.success(`🚀 ${data.mensagem}`);
    } catch (err) {
      console.error('Erro no disparo em massa:', err);
      toast.error(`Erro ao disparar campanha: ${err.message}`);
      setIsDisparandoMassa(false);
    }
  };


  const fetchClientesList = async (currentPage = 1) => {
    setIsLoadingClientes(true);
    setErrorClientes(null);
    try {
      const res = await clientesService.getClientes(currentPage, 20, { search }, sort);
      setClientes(res.items || []);
      setTotalPages(res.totalPages || 1);
      setPage(res.page || 1);
    } catch (err) {
      console.error('Erro na página ClientesPage:', err);
      const msg = err?.response?.message || err?.message || 'Falha ao buscar dados';
      setErrorClientes(`Erro ao carregar clientes: ${msg}. Consulte o console (F12) para detalhes técnicos.`);
      toast.error('Não foi possível carregar a lista de clientes.');
    } finally {
      setIsLoadingClientes(false);
    }
  };

  const fetchSolicitacoes = async () => {
    setIsLoadingSolicitacoes(true);
    try {
      const res = await clientesService.getSolicitacoesPendentes(1, 50);
      setSolicitacoes(res.items || []);
    } catch (err) {
      console.error('Erro ao buscar solicitações:', err);
      toast.error('Não foi possível carregar as solicitações de revenda.');
    } finally {
      setIsLoadingSolicitacoes(false);
    }
  };

  useEffect(() => {
    const delayFn = setTimeout(() => fetchClientesList(1), 400);
    return () => clearTimeout(delayFn);
  }, [search, sort]);

  useEffect(() => {
    fetchSolicitacoes();
  }, []);

  const handleExport = () => {
    clientesService.exportClientesCSV(clientes);
    toast.success('Exportação iniciada.');
  };

  const handleAprovar = async (id, userId) => {
    setApprovingId(id);
    try {
      const res = await clientesService.aprovarRevendedor(id, userId);

      // Ponte B2B -> Fila de Pendentes do Admin Drop (best-effort; tree-shaken quando VITE_DROP_ENABLED != 'true')
      if (import.meta.env.VITE_DROP_ENABLED === 'true') {
        const resolvedUid = res?.user?.id || (typeof userId === 'string' ? userId : userId?.id);
        const documentDigits = onlyDigits(res?.solicitacao?.cpf_cnpj || res?.user?.cpf || '');
        if (resolvedUid) {
          import('@/lib/dropApi.js')
            .then(({ admin }) => admin.enqueueB2b(adminPb.authStore.token, {
              userId: resolvedUid,
              fullName: res?.targetName || '',
              document: documentDigits,
            }))
            .catch((err) => console.warn('[ClientesPage] enqueueB2b falhou (best-effort):', err));
        }
      }
      const notif = res?.notification;
      const targetName = res?.targetName || 'Revendedora';
      const targetEmail = res?.targetEmail || '';
      const targetPhone = res?.targetPhone || '';
      const emailSent = Boolean(notif?.emailSent);
      const messageWa = notif?.messageWa;

      // Sanitiza telefone e constrói link nativo api.whatsapp.com que preserva 100% dos emojis UTF-8
      const rawDigits = targetPhone.replace(/\D/g, '');
      const cleanPhone = rawDigits.startsWith('55') ? rawDigits : (rawDigits.length > 0 ? `55${rawDigits}` : '');
      const cleanDigitsPhone = cleanPhone.replace(/^55/, '');

      // Mensagem oficial da Lia com garantia de nunca ficar vazia mesmo se a API falhar
      const fallbackMessageWa = [
        `Olá, ${targetName.split(' ')[0]}! Tudo bem? Aqui é a Lia, consultora de revenda da *Avante Lingerie*, direto da nossa confecção em Nova Friburgo/RJ! 🌸✨`,
        ``,
        `Passando para te dar as *boas-vindas oficiais ao nosso Clube de Revendedoras!* 👑`,
        ``,
        `Seu cadastro foi ativado com sucesso e agora você tem acesso direto de fábrica com preços de atacado!`,
        ``,
        `🔐 *Como destravar seus Preços de Atacado no site:*`,
        `Como nossa loja também atende consumidor final, quem entra sem login vê os preços normais de varejo. Para o sistema te reconhecer e liberar a tabela de atacado, basta fazer seu login rápido:`,
        ``,
        `👉 Acesse: https://avantelingerie.com.br/login`,
        `✉️ *Seu E-mail:* ${targetEmail || 'Seu e-mail cadastrado'}`,
        `🔑 *Sua Senha:* O seu número de WhatsApp com DDD (apenas números, ex: ${cleanDigitsPhone || 'Seu WhatsApp'})`,
        `_(Se quiser alterar depois, basta clicar em "Esqueceu a senha?")_`,
        ``,
        `🚨 *Vantagens Especiais de Fábrica:*`,
        `• *Pedido Mínimo de apenas R$ 69,90:* Sem travas de R$ 500 ou R$ 1.000 para começar a lucrar.`,
        `• *Margem de 100% a 150% de lucro líquido* no seu bolso.`,
        `• *+5% OFF no PIX à vista* ou até 6x no cartão.`,
        ``,
        `Acesse agora e veja seus custos de fábrica liberados:`,
        `👉 https://avantelingerie.com.br/login`,
        ``,
        `Qualquer dúvida com tecidos ou tamanhos, é só me responder aqui! Conte comigo para abastecer sua revenda! 💖🧵`,
        ``,
        `*Avante Lingerie • Nova Friburgo/RJ* 💕`
      ].join('\n');

      const finalMessageWa = messageWa || fallbackMessageWa;
      const safeWaLink = cleanPhone.length >= 10
        ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(finalMessageWa)}`
        : (cleanDigitsPhone ? `https://api.whatsapp.com/send?phone=55${cleanDigitsPhone}&text=${encodeURIComponent(finalMessageWa)}` : `https://api.whatsapp.com/send?text=${encodeURIComponent(finalMessageWa)}`);

      if (emailSent) {
        toast.success(`👑 ${targetName} aprovada! E-mail VIP de boas-vindas enviado.`, {
          duration: 8000,
          action: safeWaLink ? {
            label: 'WhatsApp da Lia',
            onClick: () => window.open(safeWaLink, '_blank')
          } : undefined
        });
      } else {
        toast.success(`👑 ${targetName} aprovada com sucesso! Perfil B2B ativo na loja.`);
      }

      setApprovedModalData({
        name: targetName,
        email: targetEmail,
        phone: targetPhone,
        emailSent,
        waSent: Boolean(notif?.waSent),
        waLink: safeWaLink,
        messageWa: finalMessageWa
      });

      await Promise.all([
        fetchSolicitacoes(),
        fetchClientesList(page)
      ]);
    } catch (error) {
      toast.error('Erro ao aprovar solicitação: ' + (error?.message || 'Tente novamente.'));
    } finally {
      setApprovingId(null);
    }
  };


  const handleRejeitar = async (id) => {
    try {
      await clientesService.rejeitarRevendedor(id);
      toast.success('Solicitação rejeitada.');
      fetchSolicitacoes();
    } catch (error) {
      toast.error('Erro ao rejeitar solicitação.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
            <Users className="w-8 h-8 text-primary" />
            Central de Clientes e B2B
          </h1>
          <p className="text-muted-foreground mt-1">Gerencie os clientes cadastrados e aprove solicitações de revenda.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button 
            onClick={() => setIsCampanhaModalOpen(true)}
            className="bg-gradient-to-r from-[#c59b5f] to-[#e5c595] text-black font-extrabold hover:brightness-110 shadow-md gap-2 cursor-pointer border border-[#c59b5f]/40"
          >
            <Rocket className="w-4 h-4 text-black" /> Campanha AVANTE DROP™
          </Button>
          <Button variant="outline" onClick={handleExport} disabled={isLoadingClientes || clientes.length === 0}>
            <Download className="w-4 h-4 mr-2" /> Exportar CSV
          </Button>
        </div>
      </div>

      <Tabs defaultValue="clientes" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="clientes" className="flex items-center gap-2">
            <Users className="w-4 h-4" /> Base de Clientes
          </TabsTrigger>
          <TabsTrigger value="solicitacoes" className="flex items-center gap-2 relative">
            <Briefcase className="w-4 h-4" /> Solicitações B2B
            {solicitacoes.length > 0 && (
               <span className="ml-2 bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                {solicitacoes.length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="clientes" className="space-y-4">
          <div className="flex flex-col md:flex-row gap-4 bg-card p-4 border rounded-xl shadow-sm">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input 
                placeholder="Buscar por nome, email ou CPF..." 
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="w-full md:w-64 flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-muted-foreground shrink-0" />
              <Select value={sort} onValueChange={setSort}>
                <SelectTrigger><SelectValue placeholder="Ordenar por" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="-criado_em">Mais recentes primeiro</SelectItem>
                  <SelectItem value="criado_em">Mais antigos primeiro</SelectItem>
                  <SelectItem value="-total_compras">Maior volume de compras</SelectItem>
                  <SelectItem value="total_compras">Menor volume de compras</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {errorClientes ? (
            <Alert variant="destructive" className="mb-6">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Erro</AlertTitle>
              <AlertDescription className="flex flex-col gap-3 items-start">
                <p>{errorClientes}</p>
                <Button variant="outline" size="sm" onClick={() => fetchClientesList(page)}>
                  Tentar Novamente
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <ClientesTable clientes={clientes} isLoading={isLoadingClientes} />

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-4">
                  <span className="text-sm text-muted-foreground">Página {page} de {totalPages}</span>
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious 
                          onClick={() => page > 1 && fetchClientesList(page - 1)}
                          className={page === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                        />
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationNext 
                          onClick={() => page < totalPages && fetchClientesList(page + 1)}
                          className={page === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="solicitacoes" className="space-y-4 mt-6">
          <SolicitacoesRevendedorTable 
            solicitacoes={solicitacoes} 
            isLoading={isLoadingSolicitacoes} 
            onAprovar={handleAprovar} 
            onRejeitar={handleRejeitar} 
            approvingId={approvingId}
          />
        </TabsContent>
      </Tabs>

      {/* Modal de Conclusão de Aprovação e Boas-Vindas VIP */}
      <Dialog open={!!approvedModalData} onOpenChange={(open) => !open && setApprovedModalData(null)}>
        <DialogContent className="max-w-md bg-zinc-950 text-white border border-[#c59b5f]/40 p-6 rounded-2xl shadow-2xl">
          <DialogHeader className="text-left space-y-2">
            <div className="w-12 h-12 rounded-full bg-[#c59b5f]/20 border border-[#c59b5f]/50 flex items-center justify-center text-[#c59b5f] mb-1">
              <Crown className="w-6 h-6 animate-pulse" />
            </div>
            <DialogTitle className="text-xl font-serif font-bold text-white flex items-center gap-2">
              Revendedora Oficial Aprovada! 👑
            </DialogTitle>
            <DialogDescription className="text-zinc-400 text-sm">
              <strong className="text-white">{approvedModalData?.name}</strong> foi promovida para a tabela de atacado e já acessa os preços de fábrica com pedido mínimo de R$ 69,90.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 my-2 text-xs">
            {/* Status E-mail */}
            <div className="flex items-start gap-2.5 bg-zinc-900/90 border border-zinc-800 p-3 rounded-xl">
              <Mail className={`w-4 h-4 shrink-0 mt-0.5 ${approvedModalData?.emailSent ? 'text-emerald-400' : 'text-zinc-500'}`} />
              <div className="flex-1">
                <p className="font-semibold text-zinc-200">
                  {approvedModalData?.emailSent ? 'E-mail VIP Enviado com Sucesso' : 'E-mail VIP Pendente / Verifique Resend'}
                </p>
                <p className="text-zinc-400 text-[11px] truncate">
                  {approvedModalData?.email || 'Nenhum e-mail cadastrado'}
                </p>
              </div>
              {approvedModalData?.emailSent && (
                <span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded font-bold">
                  Enviado
                </span>
              )}
            </div>

            {/* Status WhatsApp */}
            <div className="flex items-start gap-2.5 bg-zinc-900/90 border border-zinc-800 p-3 rounded-xl">
              <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold text-zinc-200">
                  {approvedModalData?.waSent ? 'WhatsApp da Lia Disparado Automaticamente' : 'Mensagem da Lia no WhatsApp'}
                </p>
                <p className="text-zinc-400 text-[11px]">
                  {approvedModalData?.phone ? approvedModalData.phone : 'Telefone não informado'}
                </p>
              </div>
              {approvedModalData?.waSent && (
                <span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded font-bold">
                  Enviado
                </span>
              )}
            </div>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2 mt-4">
            <Button
              type="button"
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 shadow-lg shadow-emerald-900/40"
              onClick={() => {
                if (approvedModalData?.waLink) {
                  window.open(approvedModalData.waLink, '_blank');
                } else {
                  window.open('https://web.whatsapp.com', '_blank');
                }
              }}
            >
              <MessageCircle className="w-4 h-4" />
              Conversar no WhatsApp da Lia
              <ExternalLink className="w-3.5 h-3.5 ml-1" />
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto border-zinc-700 text-zinc-300 hover:bg-zinc-900 gap-1.5"
              onClick={() => {
                if (approvedModalData?.messageWa) {
                  navigator.clipboard.writeText(approvedModalData.messageWa);
                  toast.success('Mensagem VIP copiada com todos os emojis!');
                }
              }}
            >
              <Copy className="w-3.5 h-3.5 text-[#c59b5f]" />
              Copiar Texto
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto border-zinc-700 text-zinc-300 hover:bg-zinc-900"
              onClick={() => setApprovedModalData(null)}
            >
              Concluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL CAMPANHA AVANTE DROP 2027 */}
      <Dialog open={isCampanhaModalOpen} onOpenChange={setIsCampanhaModalOpen}>
        <DialogContent className="max-w-3xl bg-zinc-950 border border-[#c59b5f]/40 text-white rounded-3xl p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="text-left border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#c59b5f] to-[#e5c595] text-black flex items-center justify-center font-bold shadow-lg">
                <Rocket className="w-5 h-5 text-black" />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold font-serif text-white flex items-center gap-2">
                  Campanha Oficial: <span className="text-[#c59b5f]">AVANTE DROP™</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-zinc-400">
                  Divulgue o projeto de dropshipping sem estoque e ative novas Parceiras Fundadoras no Atacado (R$ 69,90).
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <Tabs value={campanhaTab} onValueChange={setCampanhaTab} className="w-full mt-2">
            <TabsList className="bg-zinc-900 border border-zinc-800 p-1 rounded-xl w-full grid grid-cols-3 mb-4">
              <TabsTrigger value="whatsapp" className="text-xs font-bold data-[state=active]:bg-[#c59b5f] data-[state=active]:text-black">
                <MessageCircle className="w-3.5 h-3.5 mr-1.5" /> WhatsApp
              </TabsTrigger>
              <TabsTrigger value="email" className="text-xs font-bold data-[state=active]:bg-[#c59b5f] data-[state=active]:text-black">
                <Mail className="w-3.5 h-3.5 mr-1.5" /> E-mail (Resend)
              </TabsTrigger>
              <TabsTrigger value="disparo" className="text-xs font-bold data-[state=active]:bg-[#c59b5f] data-[state=active]:text-black">
                <Send className="w-3.5 h-3.5 mr-1.5" /> Disparar & Testar
              </TabsTrigger>
            </TabsList>

            {/* ABA WHATSAPP */}
            <TabsContent value="whatsapp" className="space-y-4">
              <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 text-xs font-mono text-zinc-300 leading-relaxed whitespace-pre-wrap max-h-[350px] overflow-y-auto selection:bg-[#c59b5f] selection:text-black">
                {mensagemWhatsAppOficial}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs text-zinc-400">
                  ✨ Formatação 100% reta, testada contra quebra de fonte no celular.
                </span>
                <Button
                  onClick={() => {
                    navigator.clipboard.writeText(mensagemWhatsAppOficial);
                    toast.success('Mensagem do WhatsApp copiada para a área de transferência!');
                  }}
                  className="bg-[#c59b5f] hover:bg-[#b58c52] text-black font-extrabold text-xs gap-1.5 rounded-xl cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copiar Mensagem WhatsApp
                </Button>
              </div>
            </TabsContent>

            {/* ABA E-MAIL */}
            <TabsContent value="email" className="space-y-4">
              <div className="bg-zinc-900/90 border border-[#c59b5f]/30 rounded-2xl p-5 text-sm space-y-4 max-h-[350px] overflow-y-auto text-zinc-200">
                <div className="bg-black/60 border border-[#c59b5f]/50 rounded-xl p-4 text-center">
                  <span className="text-[10px] text-[#e5c595] font-extrabold tracking-widest uppercase block mb-1">
                    🚀 O DROPSHIPPING OFICIAL DA FÁBRICA • 2027 🚀
                  </span>
                  <h2 className="text-2xl font-serif font-black text-white uppercase tracking-wider">
                    AVANTE <span className="text-[#c59b5f]">DROP™</span>
                  </h2>
                  <p className="text-xs text-[#e5c595] font-semibold mt-1">
                    Sua Loja de Lingerie Pronta • Zero Estoque • Direto da Fonte
                  </p>
                </div>

                <div className="space-y-2 text-xs text-zinc-300 leading-relaxed">
                  <p><strong>Assunto:</strong> 🚀 AVANTE DROP™: Sua Loja de Lingerie Pronta Sem Estoque (Convite VIP)</p>
                  <p><strong>Remetente:</strong> Avante Lingerie &lt;novidades@avantelingerie.com.br&gt;</p>
                  <p><strong>Destino do Botão Principal:</strong> <code>https://avantelingerie.com.br/categorias/todas?modo=atacado</code></p>
                </div>

                <div className="p-3 bg-emerald-950/30 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  E-mail formatado em HTML responsivo com botão dourado chamativo de compra mínima de R$ 69,90.
                </div>
              </div>
            </TabsContent>

            {/* ABA DISPARO & TESTE */}
            <TabsContent value="disparo" className="space-y-6 pt-1">
              {/* BLOCO 1: TESTE PESSOAL */}
              <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#c59b5f]" />
                  <h4 className="text-sm font-bold text-white uppercase tracking-wider">1. Enviar Teste de Segurança para Mim</h4>
                </div>
                <p className="text-xs text-zinc-400">
                  Receba na sua própria caixa de entrada e WhatsApp para conferir antes de mandar para os clientes:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400 font-semibold block mb-1">Seu E-mail de Teste</label>
                    <Input
                      type="email"
                      value={testeEmail}
                      onChange={(e) => setTesteEmail(e.target.value)}
                      placeholder="seuemail@exemplo.com"
                      className="bg-black/50 border-zinc-700 text-white text-xs h-10 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400 font-semibold block mb-1">Seu WhatsApp de Teste</label>
                    <Input
                      type="text"
                      value={testeWhatsapp}
                      onChange={(e) => setTesteWhatsapp(e.target.value)}
                      placeholder="22981225010"
                      className="bg-black/50 border-zinc-700 text-white text-xs h-10 rounded-xl"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <Button
                    onClick={handleEnviarTeste}
                    disabled={isEnviandoTeste}
                    className="flex-1 bg-[#c59b5f] hover:bg-[#b58c52] text-black font-extrabold text-xs h-11 rounded-xl gap-2 cursor-pointer shadow-md"
                  >
                    {isEnviandoTeste ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Disparando Teste Automático...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" /> Disparar Teste Automático (E-mail & Bot Zap)
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const clean = (testeWhatsapp || '').replace(/\D/g, '');
                      const full = clean.length > 0 ? (clean.startsWith('55') ? clean : `55${clean}`) : '5522981124281';
                      window.open(`https://api.whatsapp.com/send?phone=${full}&text=${encodeURIComponent(mensagemWhatsAppOficial)}`, '_blank');
                    }}
                    className="border-emerald-600/50 hover:bg-emerald-950/40 text-emerald-400 font-bold text-xs h-11 rounded-xl gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" /> Abrir no Zap Web
                  </Button>
                </div>
              </div>

              {/* BLOCO 2: DISPARO EM LOTE */}
              <div className="bg-zinc-900/80 border border-[#c59b5f]/30 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Rocket className="w-4 h-4 text-[#c59b5f]" />
                  <h4 className="text-sm font-bold text-white uppercase tracking-wider">2. Disparo para a Base de Contatos</h4>
                </div>

                <div className="space-y-2 text-xs text-zinc-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enviarEmail}
                      onChange={(e) => setEnviarEmail(e.target.checked)}
                      className="rounded border-zinc-700 text-[#c59b5f] focus:ring-[#c59b5f]"
                    />
                    <span>Enviar via <strong>E-mail</strong> (Resend API)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enviarWhatsApp}
                      onChange={(e) => setEnviarWhatsApp(e.target.checked)}
                      className="rounded border-zinc-700 text-[#c59b5f] focus:ring-[#c59b5f]"
                    />
                    <span>Enviar via <strong>WhatsApp</strong> (Com cadência segura de 3s para proteção do chip)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={apenasRevendedoras}
                      onChange={(e) => setApenasRevendedoras(e.target.checked)}
                      className="rounded border-zinc-700 text-[#c59b5f] focus:ring-[#c59b5f]"
                    />
                    <span>Filtrar apenas usuárias cadastradas como revendedoras (desmarcado: envia para toda a base)</span>
                  </label>
                </div>

                {/* PAINEL EM TEMPO REAL: DISPARO EM ANDAMENTO */}
                {campanhaJob?.emAndamento && (
                  <div className="bg-black/50 border border-[#c59b5f]/50 rounded-xl p-4 space-y-3 shadow-inner">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#e5c595] flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c59b5f]" />
                        Disparando Campanha em Segundo Plano...
                      </span>
                      <span className="font-extrabold text-white">
                        {campanhaJob.totalContatos > 0 ? Math.round((campanhaJob.processados / campanhaJob.totalContatos) * 100) : 0}% 
                        ({campanhaJob.processados}/{campanhaJob.totalContatos})
                      </span>
                    </div>

                    <div className="w-full bg-zinc-800 rounded-full h-3 overflow-hidden p-0.5 border border-zinc-700">
                      <div
                        className="bg-gradient-to-r from-amber-500 via-amber-400 to-[#c59b5f] h-2 rounded-full transition-all duration-500 ease-out"
                        style={{ width: `${campanhaJob.totalContatos > 0 ? Math.round((campanhaJob.processados / campanhaJob.totalContatos) * 100) : 0}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-zinc-300 pt-1">
                      <div className="bg-zinc-900/90 border border-zinc-800 p-2 rounded-lg text-center">
                        <span className="text-zinc-400 block text-[10px]">E-mails</span>
                        <strong className="text-white text-xs">✉️ {campanhaJob.emailsEnviados}</strong>
                      </div>
                      <div className="bg-zinc-900/90 border border-zinc-800 p-2 rounded-lg text-center">
                        <span className="text-zinc-400 block text-[10px]">WhatsApps</span>
                        <strong className="text-white text-xs">💬 {campanhaJob.whatsAppEnviados}</strong>
                      </div>
                      <div className="bg-zinc-900/90 border border-zinc-800 p-2 rounded-lg text-center col-span-2 sm:col-span-1">
                        <span className="text-zinc-400 block text-[10px]">Cadência Segura</span>
                        <strong className="text-amber-400 text-xs">⏱️ 3s anti-ban</strong>
                      </div>
                    </div>

                    {campanhaJob.ultimoContato && (
                      <p className="text-[10px] text-zinc-400 truncate pt-0.5">
                        Processando agora: <span className="text-zinc-200 font-semibold">{campanhaJob.ultimoContato}</span>
                      </p>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleCancelarDisparo}
                      className="w-full border-red-500/50 hover:bg-red-950/40 text-red-400 font-bold text-xs h-9 rounded-xl mt-1 cursor-pointer"
                    >
                      Pausar / Interromper Disparo Restante
                    </Button>
                  </div>
                )}

                {/* PAINEL DE CONCLUSÃO */}
                {!campanhaJob?.emAndamento && campanhaJob?.concluidoEm && (
                  <div className="p-3.5 bg-emerald-950/40 border border-emerald-500/40 rounded-xl text-xs text-emerald-200 space-y-1">
                    <p className="font-bold flex items-center gap-1.5 text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Disparo finalizado com sucesso!
                    </p>
                    <p>Total de contatos processados: <strong>{campanhaJob.processados}</strong> de <strong>{campanhaJob.totalContatos}</strong></p>
                    <p>E-mails entregues: <strong>{campanhaJob.emailsEnviados}</strong> | WhatsApps enviados: <strong>{campanhaJob.whatsAppEnviados}</strong></p>
                    {campanhaJob.falhas > 0 && <p className="text-amber-400">Falhas/sem contato válido: {campanhaJob.falhas}</p>}
                  </div>
                )}

                {!campanhaJob?.emAndamento && (
                  <Button
                    onClick={handleDispararMassa}
                    disabled={isDisparandoMassa}
                    className="w-full bg-gradient-to-r from-red-600 via-amber-600 to-[#c59b5f] hover:brightness-110 text-white font-black uppercase tracking-wider text-xs h-12 rounded-xl gap-2 cursor-pointer shadow-lg"
                  >
                    <Rocket className="w-4 h-4" /> Disparar Campanha para Todos os Contatos
                  </Button>
                )}
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="border-t border-zinc-800 pt-4 mt-2">
            <Button
              type="button"
              variant="outline"
              className="border-zinc-700 text-zinc-300 hover:bg-zinc-900"
              onClick={() => setIsCampanhaModalOpen(false)}
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}