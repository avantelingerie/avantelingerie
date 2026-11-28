import 'dotenv/config';
import express from 'express';
import pb from '../utils/pocketbaseClient.js';
import logger from '../utils/logger.js';
import { notificationService } from '../services/notificationService.js';

const router = express.Router();

// Helper function to sync critical stock notifications based on configuracoes_estoque
async function syncStockNotifications() {
  try {
    const configs = await pb.collection('configuracoes_estoque').getFullList({ $autoCancel: false });
    const limiteAlerta = (configs.length > 0 && configs[0].limite_alerta_global != null)
      ? Number(configs[0].limite_alerta_global)
      : 10;

    const variacoes = await pb.collection('variacoes').getFullList({
      expand: 'produto_id',
      $autoCancel: false,
    });

    const unreadStockNotifs = await pb.collection('notificacoes').getFullList({
      filter: 'tipo = "estoque_baixo" && lida = false',
      $autoCancel: false,
    });

    const unreadMap = new Map();
    unreadStockNotifs.forEach((n) => {
      if (n.referencia_id) unreadMap.set(n.referencia_id, n);
    });

    for (const v of variacoes) {
      const qtd = v.estoque ?? 0;
      const isCritical = qtd <= limiteAlerta;
      const existingNotif = unreadMap.get(v.id);

      if (isCritical && !existingNotif) {
        const prod = v.expand?.produto_id;
        const prodNome = prod?.nome_produto || prod?.nome || prod?.name || 'Produto';
        const varDesc = [v.cor, v.tamanho].filter(Boolean).join(' ') || v.sku || 'Variação';
        const isZerado = qtd === 0;

        await pb.collection('notificacoes').create({
          tipo: 'estoque_baixo',
          titulo: isZerado ? `Estoque Zerado: ${prodNome}` : `Estoque Baixo: ${prodNome}`,
          mensagem: `${varDesc} está com ${qtd} un (limite de alerta: ${limiteAlerta} un). Providencie reposição.`,
          lida: false,
          referencia_id: v.id,
        });
      } else if (!isCritical && existingNotif) {
        // Se a variação foi reabastecida acima do limite, marca a notificação como lida automaticamente
        await pb.collection('notificacoes').update(existingNotif.id, {
          lida: true,
        });
      }
    }
  } catch (err) {
    logger.warn(`[notificacoes] Aviso ao sincronizar alertas de estoque: ${err?.message || err}`);
  }
}

// GET /notificacoes - Fetch all notifications sorted by lida (unread first) then by created (newest first)
router.get('/', async (req, res) => {
  try {
    await syncStockNotifications();

    const notificacoes = await pb.collection('notificacoes').getFullList({
      sort: 'lida,-created',
      $autoCancel: false,
    });

    res.json(notificacoes);
  } catch (err) {
    logger.error('Erro ao buscar notificações:', err);
    res.status(500).json({ erro: 'Falha ao buscar notificações' });
  }
});

// POST /notificacoes/:id/marcar-lida - Mark a specific notification as read
router.post('/:id/marcar-lida', async (req, res) => {
  const { id } = req.params;

  if (!id) {
    throw new Error('ID da notificação é obrigatório');
  }

  const notificacaoAtualizada = await pb.collection('notificacoes').update(id, {
    lida: true,
  });

  logger.info(`Notificação marcada como lida: ${id}`);

  res.json({
    sucesso: true,
    mensagem: 'Notificação marcada como lida',
    record: notificacaoAtualizada,
  });
});

// POST /notificacoes/marcar-todas-lidas - Mark all notifications as read
router.post('/marcar-todas-lidas', async (req, res) => {
  const notificacoes = await pb.collection('notificacoes').getFullList();

  // Update each notification to mark as read
  const updatePromises = notificacoes.map((notificacao) =>
    pb.collection('notificacoes').update(notificacao.id, {
      lida: true,
    })
  );

  await Promise.all(updatePromises);

  logger.info(`Todas as notificações foram marcadas como lidas: ${notificacoes.length} registros atualizados`);

  res.json({
    sucesso: true,
    mensagem: 'Todas as notificações foram marcadas como lidas',
    total_atualizadas: notificacoes.length,
  });
});

// POST /notificacoes/boas-vindas-revendedor - Dispara e-mail VIP (Resend) e mensagem WhatsApp da Lia
router.post('/boas-vindas-revendedor', async (req, res) => {
  try {
    const { name, email, whatsapp, solicitacaoId, userId } = req.body;

    if (!name && !email && !whatsapp) {
      return res.status(400).json({ erro: 'Dados insuficientes para envio de notificação' });
    }

    // Sincronização Ativa de Senha de Fábrica (Regra Suprema Avante Lingerie):
    // Garante que a senha no PocketBase corresponda rigorosamente ao WhatsApp informado na notificação oficial
    const cleanPhoneDigits = (whatsapp || '').replace(/\D/g, '').replace(/^55/, '');
    if (cleanPhoneDigits.length >= 10) {
      try {
        let targetUserId = userId;
        if (!targetUserId && email) {
          const userRec = await pb.collection('users').getFirstListItem(`email = "${(email || '').trim().toLowerCase()}"`, { $autoCancel: false });
          targetUserId = userRec.id;
        }
        if (targetUserId) {
          await pb.collection('users').update(targetUserId, {
            password: cleanPhoneDigits,
            passwordConfirm: cleanPhoneDigits,
            tipo_cliente: 'revendedor',
            commercial_profile: 'reseller',
            account_level: 'verified'
          }, { $autoCancel: false });
          logger.info(`[notificacoes] Senha e perfil de atacado sincronizados com sucesso para usuário ${targetUserId} (${cleanPhoneDigits})`);
        }
      } catch (errSync) {
        logger.warn(`[notificacoes] Aviso ao sincronizar senha de revendedora para ${email}: ${errSync.message}`);
      }
    }

    const result = await notificationService.sendResellerWelcomeNotification({
      name,
      email,
      phone: whatsapp,
      solicitacaoId
    });

    res.json({
      sucesso: true,
      mensagem: 'Notificação de boas-vindas processada com sucesso',
      ...result
    });
  } catch (err) {
    logger.error(`[notificacoes] Erro ao processar boas-vindas de revendedor: ${err.message}`);
    res.status(500).json({ erro: 'Falha ao processar notificação de revendedora', detalhe: err.message });
  }
});

// POST /notificacoes/ativar-cupom-vip - Dispara mensagem carinhosa da Lia com o cupom AVANTELIA10
router.post('/ativar-cupom-vip', async (req, res) => {
  try {
    const { orderId, whatsapp, nome, cpf } = req.body;

    if (!whatsapp || !orderId) {
      return res.status(400).json({ erro: 'WhatsApp e ID do pedido são obrigatórios.' });
    }

    let orderNum = orderId;
    try {
      const order = await pb.collection('pedidos').getOne(orderId, { $autoCancel: false });
      if (order && order.numero_pedido) orderNum = order.numero_pedido;
    } catch (e) {
      // Usa orderId como fallback
    }

    const sent = await notificationService.sendVipCouponNotification({
      phone: whatsapp,
      name: nome,
      orderNum,
      cpf
    });

    res.json({
      sucesso: true,
      whatsappEnviado: sent,
      mensagem: 'Presente VIP ativado com sucesso!'
    });
  } catch (err) {
    logger.error(`[notificacoes] Erro ao ativar cupom VIP da Lia: ${err.message}`);
    res.status(500).json({ erro: 'Falha ao ativar cupom VIP', detalhe: err.message });
  }
});

// GET /notificacoes/campanha-avante-drop/preview - Retorna preview dos textos para e-mail e WhatsApp
router.get('/campanha-avante-drop/preview', (req, res) => {
  const nome = req.query.nome || 'Revendedora';
  res.json({
    sucesso: true,
    assuntoEmail: '🚀 AVANTE DROP™: Sua Loja de Lingerie Pronta Sem Estoque (Convite VIP)',
    htmlEmail: notificationService.getAvanteDropCampaignHtml(nome),
    mensagemWhatsApp: notificationService.getAvanteDropCampaignWhatsAppMessage(nome)
  });
});

// POST /notificacoes/campanha-avante-drop/teste - Envia disparo de teste para o administrador
router.post('/campanha-avante-drop/teste', async (req, res) => {
  try {
    const { email, whatsapp, nome } = req.body;
    if (!email && !whatsapp) {
      return res.status(400).json({ erro: 'Informe ao menos um e-mail ou WhatsApp para o teste.' });
    }

    const resultado = await notificationService.sendAvanteDropCampaign({
      email,
      phone: whatsapp,
      name: nome || 'Administrador Avante'
    });

    res.json({
      sucesso: true,
      mensagem: 'Teste da campanha Avante Drop disparado com sucesso!',
      ...resultado
    });
  } catch (err) {
    logger.error(`[notificacoes] Erro ao enviar teste da campanha Avante Drop: ${err.message}`);
    res.status(500).json({ erro: 'Falha no teste da campanha', detalhe: err.message });
  }
});

// Estado em memória para controle e monitoramento em tempo real do Disparo em Massa
let activeCampaignJob = {
  emAndamento: false,
  iniciadoEm: null,
  totalContatos: 0,
  processados: 0,
  emailsEnviados: 0,
  whatsAppEnviados: 0,
  falhas: 0,
  ultimoContato: '',
  concluidoEm: null,
  cancelado: false
};

// GET /notificacoes/campanha-avante-drop/status - Retorna o status do job em tempo real
router.get('/campanha-avante-drop/status', (req, res) => {
  res.json({
    sucesso: true,
    job: activeCampaignJob
  });
});

// POST /notificacoes/campanha-avante-drop/cancelar - Interrompe o disparo em andamento
router.post('/campanha-avante-drop/cancelar', (req, res) => {
  if (activeCampaignJob.emAndamento) {
    activeCampaignJob.cancelado = true;
    activeCampaignJob.emAndamento = false;
    logger.info('[notificacoes] Disparo da campanha Avante Drop cancelado pelo administrador.');
    return res.json({ sucesso: true, mensagem: 'Disparo cancelado com sucesso.' });
  }
  res.json({ sucesso: true, mensagem: 'Nenhum disparo ativo para cancelar.' });
});

// POST /notificacoes/campanha-avante-drop/disparar-base - Disparo em lote assíncrono em segundo plano
router.post('/campanha-avante-drop/disparar-base', async (req, res) => {
  try {
    if (activeCampaignJob.emAndamento) {
      return res.json({
        sucesso: true,
        emAndamento: true,
        mensagem: 'Já existe um disparo em andamento!',
        job: activeCampaignJob
      });
    }

    const { apenasRevendedoras = false, enviarEmail = true, enviarWhatsApp = true } = req.body;

    // 1. Coleta contatos de usuários
    const users = await pb.collection('users').getFullList({ $autoCancel: false });
    
    // 2. Coleta contatos de solicitações de revenda
    let solicitacoes = [];
    try {
      solicitacoes = await pb.collection('solicitacoes_revendedor').getFullList({ $autoCancel: false });
    } catch (eSol) {
      logger.warn(`[notificacoes] Não foi possível carregar solicitacoes_revendedor: ${eSol.message}`);
    }

    // 3. Normalização e Deduplicação Inteligente
    const contatosMap = new Map();

    const addContato = (nome, email, whatsapp, tipo) => {
      const cleanEmail = (email || '').trim().toLowerCase();
      const rawPhone = (whatsapp || '').replace(/\D/g, '');
      const cleanPhone = rawPhone.length >= 10 ? (rawPhone.startsWith('55') ? rawPhone : `55${rawPhone}`) : '';

      const chave = cleanEmail || cleanPhone;
      if (!chave) return;

      if (!contatosMap.has(chave)) {
        contatosMap.set(chave, {
          nome: (nome || 'Parceira').trim(),
          email: cleanEmail,
          whatsapp: cleanPhone,
          tipo: tipo || 'cliente'
        });
      } else {
        const existente = contatosMap.get(chave);
        if (!existente.whatsapp && cleanPhone) existente.whatsapp = cleanPhone;
        if (!existente.email && cleanEmail) existente.email = cleanEmail;
      }
    };

    for (const u of users) {
      const isRev = u.commercial_profile === 'reseller' || u.tipo_cliente === 'revendedor';
      if (apenasRevendedoras && !isRev) continue;
      addContato(u.name || u.nome_completo || u.nome, u.email, u.whatsapp || u.telefone, isRev ? 'revendedora' : 'cliente');
    }

    for (const s of solicitacoes) {
      addContato(s.nome, s.email, s.whatsapp, 'solicitacao_revenda');
    }

    const listaContatos = Array.from(contatosMap.values());
    logger.info(`[notificacoes] Iniciando disparo em background da campanha Avante Drop para ${listaContatos.length} contatos únicos...`);

    // Inicializa o job
    activeCampaignJob = {
      emAndamento: true,
      iniciadoEm: new Date().toISOString(),
      totalContatos: listaContatos.length,
      processados: 0,
      emailsEnviados: 0,
      whatsAppEnviados: 0,
      falhas: 0,
      ultimoContato: '',
      concluidoEm: null,
      cancelado: false
    };

    // Responde IMEDIATAMENTE ao frontend para não travar a conexão HTTP nem estourar timeout do NGINX
    res.json({
      sucesso: true,
      emAndamento: true,
      totalContatos: listaContatos.length,
      mensagem: `Disparo da campanha iniciado em segundo plano para ${listaContatos.length} contatos.`
    });

    // Execução assíncrona em background
    (async () => {
      for (let i = 0; i < listaContatos.length; i++) {
        if (activeCampaignJob.cancelado) {
          logger.info('[notificacoes] Interrupção do disparo confirmada.');
          break;
        }

        const contato = listaContatos[i];
        activeCampaignJob.ultimoContato = `${contato.nome} (${contato.email || contato.whatsapp || ''})`;

        try {
          const targetEmail = enviarEmail ? contato.email : null;
          const targetPhone = enviarWhatsApp ? contato.whatsapp : null;

          const resultado = await notificationService.sendAvanteDropCampaign({
            email: targetEmail,
            phone: targetPhone,
            name: contato.nome
          });

          if (resultado.emailSent) activeCampaignJob.emailsEnviados++;
          if (resultado.waSent) {
            activeCampaignJob.whatsAppEnviados++;
            // Delay cadenciado de segurança para proteger o chip de WhatsApp
            await new Promise(resolve => setTimeout(resolve, 3000));
          } else {
            // Pequeno espaçamento de 400ms para envio de e-mails
            await new Promise(resolve => setTimeout(resolve, 400));
          }
        } catch (errContato) {
          activeCampaignJob.falhas++;
          logger.error(`[notificacoes] Falha no disparo para ${contato.nome}: ${errContato.message}`);
        } finally {
          activeCampaignJob.processados = i + 1;
        }
      }

      activeCampaignJob.emAndamento = false;
      activeCampaignJob.concluidoEm = new Date().toISOString();
      logger.info(`[notificacoes] Disparo da campanha Avante Drop finalizado: ${activeCampaignJob.emailsEnviados} e-mails, ${activeCampaignJob.whatsAppEnviados} WhatsApps, ${activeCampaignJob.falhas} falhas.`);
    })().catch(errBg => {
      activeCampaignJob.emAndamento = false;
      logger.error(`[notificacoes] Erro fatal no worker de background: ${errBg.message}`);
    });

  } catch (err) {
    logger.error(`[notificacoes] Erro ao iniciar disparo em massa: ${err.message}`);
    activeCampaignJob.emAndamento = false;
    res.status(500).json({ erro: 'Falha ao processar disparo em massa', detalhe: err.message });
  }
});

export default router;