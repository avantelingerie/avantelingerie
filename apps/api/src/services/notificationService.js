import 'dotenv/config';
import axios from 'axios';
import logger from '../utils/logger.js';
import { Resend } from 'resend';
import { getGenderTerms } from '../utils/genderHelper.js';

function getResendClient() {
    const key = process.env.RESEND_API_KEY;
    if (!key || key.trim() === '') return null;
    return new Resend(key.trim());
}

const getWhatsAppHosts = () => {
    const list = [];
    if (process.env.WHATSAPP_API_URL) list.push(process.env.WHATSAPP_API_URL.replace(/\/$/, ''));
    list.push('http://whatsapp-bot:3000');
    list.push('http://localhost:3000');
    return [...new Set(list)];
};

const normalizePhone = (phone) => {
    let clean = (phone || '').replace(/\D/g, '');
    if (clean.length > 0 && !clean.startsWith('55')) {
        clean = '55' + clean;
    }
    return clean;
};

async function sendWhatsAppDirect(phone, message) {
    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone || !message) return false;
    
    // Normalização estrita UTF-8 NFC para evitar caracteres corrompidos/mojibake
    const safeMessage = String(message).normalize('NFC');
    const hosts = getWhatsAppHosts();
    
    for (const host of hosts) {
        try {
            await axios.post(`${host}/send`, { phone: cleanPhone, message: safeMessage }, {
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Accept': 'application/json'
                },
                timeout: 4500
            });
            logger.info(`[NotificationService] WhatsApp enviado com sucesso para ${cleanPhone} via ${host}`);
            return true;
        } catch (err) {
            logger.warn(`[NotificationService] Falha ao tentar enviar via ${host} (${err.message}). Tentando próximo host...`);
        }
    }
    return false;
}

const formatBRL = (val) => Number(val || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const escapeHtml = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function buildOrderSummaryEmailHtml({ firstName, numPedido, badgeText, introHtml, order }) {
    const rawItens = Array.isArray(order?.itens)
        ? order.itens
        : (typeof order?.itens === 'string' ? (() => { try { return JSON.parse(order.itens); } catch { return []; } })() : []);

    const rowsHtml = rawItens.map((it) => {
        const isMimo = Boolean(it.is_mimo || it.is_digital);
        const qty = Number(it.quantidade) || 1;
        const unit = isMimo ? 0 : Number(it.preco_unitario ?? it.preco ?? 0);
        const meta = [it.cor, it.tamanho].filter(Boolean).join(' • ');
        return `
          <tr>
            <td style="padding:10px 8px;border-bottom:1px solid #efe9e0;font-size:13px;color:#1f1a17;">
              <strong>${escapeHtml(it.nome || 'Peça Avante Lingerie')}</strong>
              ${meta ? `<div style="font-size:11px;color:#78716c;margin-top:2px;">${escapeHtml(meta)}</div>` : ''}
            </td>
            <td style="padding:10px 8px;border-bottom:1px solid #efe9e0;font-size:13px;color:#1f1a17;text-align:center;">${qty}</td>
            <td style="padding:10px 8px;border-bottom:1px solid #efe9e0;font-size:13px;color:#1f1a17;text-align:right;white-space:nowrap;">
              ${isMimo ? '<strong style="color:#047857;">Brinde VIP</strong>' : escapeHtml(formatBRL(unit * qty))}
            </td>
          </tr>`;
    }).join('');

    const frete = Number(order?.valor_frete || 0);
    const desconto = Number(order?.valor_desconto || 0);
    const total = Number(order?.valor_total || 0);
    const destino = order?.endereco_entrega || [order?.cidade, order?.estado].filter(Boolean).join(' - ');

    return `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#faf6f0;font-family:Arial,Helvetica,sans-serif;color:#1f1a17;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e6d8c3;">
    <div style="background:#0f0d0b;padding:24px 28px;text-align:center;border-bottom:2px solid #c59b5f;">
      <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#e6c78f;font-weight:bold;">AVANTE LINGERIE · NOVA FRIBURGO/RJ</div>
      <h1 style="margin:8px 0 0;font-size:22px;color:#faf6f0;">Pedido #${escapeHtml(numPedido)}</h1>
      <div style="display:inline-block;margin-top:10px;padding:4px 12px;border-radius:999px;background:#c59b5f;color:#090807;font-size:11px;font-weight:bold;text-transform:uppercase;">${escapeHtml(badgeText)}</div>
    </div>
    <div style="padding:28px;">
      <p style="margin:0 0 12px;font-size:15px;">Olá, <strong>${escapeHtml(firstName)}</strong>! 💖</p>
      <div style="font-size:14px;line-height:1.6;color:#44403c;">${introHtml}</div>

      ${rawItens.length > 0 ? `
      <h2 style="margin:24px 0 10px;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;color:#9a743e;">Relação dos Itens do Pedido</h2>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#faf6f0;">
            <th style="padding:8px;text-align:left;font-size:11px;color:#78716c;text-transform:uppercase;">Produto</th>
            <th style="padding:8px;text-align:center;font-size:11px;color:#78716c;text-transform:uppercase;">Qtd</th>
            <th style="padding:8px;text-align:right;font-size:11px;color:#78716c;text-transform:uppercase;">Valor</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>` : ''}

      <div style="margin-top:18px;padding:14px 16px;background:#faf6f0;border-radius:12px;font-size:13px;">
        ${desconto > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px;color:#047857;"><span>Desconto:</span><strong>- ${escapeHtml(formatBRL(desconto))}</strong></div>` : ''}
        <div style="display:flex;justify-content:space-between;margin-bottom:6px;color:#57534e;"><span>Frete:</span><strong>${frete > 0 ? escapeHtml(formatBRL(frete)) : 'Grátis'}</strong></div>
        <div style="display:flex;justify-content:space-between;font-size:15px;color:#090807;border-top:1px solid #e6d8c3;padding-top:8px;"><span>Total do Pedido:</span><strong>${escapeHtml(formatBRL(total))}</strong></div>
      </div>

      ${destino ? `<p style="margin:16px 0 0;font-size:12px;color:#57534e;"><strong>Entrega:</strong> ${escapeHtml(destino)}</p>` : ''}

      <div style="text-align:center;margin-top:24px;">
        <a href="https://avantelingerie.com.br/account" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#090807;color:#e6c78f;text-decoration:none;font-weight:bold;font-size:12px;letter-spacing:1px;text-transform:uppercase;">Acompanhar em Minha Conta</a>
      </div>
    </div>
    <div style="background:#f5efe6;padding:16px 24px;text-align:center;font-size:11px;color:#78716c;">
      AVANTE LINGERIE LTDA - ME · CNPJ 54.615.037/0001-53 · Nova Friburgo/RJ<br/>
      Dúvidas? WhatsApp (22) 98122-5010 · avantelingerie.com.br
    </div>
  </div>
</body>
</html>`;
}

class NotificationService {
    async sendOrderStatusNotification(order, novoStatus, rastreio = null) {
        if (!order || (!order.cliente_telefone && !order.cliente_email)) {
            logger.warn('[NotificationService] Pedido sem telefone e sem e-mail cadastrados, disparo ignorado.');
            return;
        }

        const firstName = (order.cliente_nome || order.nome_cliente || 'Cliente').split(' ')[0];
        const numPedido = order.numero_pedido || order.id;
        
        let messageWa = '';
        let subjectEmail = '';
        let htmlEmail = '';

        const isEncomendaOrder = (order.observacoes || '').includes('ENCOMENDA') || (Array.isArray(order.itens) && order.itens.some(i => i.is_encomenda));

        if (novoStatus === 'pendente' || novoStatus === 'criado') {
            messageWa = `Olá, ${firstName}! 💖\n\nRecebemos o seu pedido *#${numPedido}* aqui na Avante Lingerie!\n\nEle está aguardando a confirmação do pagamento para podermos separar tudo com muito carinho para você. Assim que aprovar, eu te aviso!\n\nQualquer dúvida, é só me chamar!\n\n*Lia, Consultora Avante*`;
            subjectEmail = `[Avante Lingerie] Recebemos seu pedido #${numPedido}`;
            htmlEmail = buildOrderSummaryEmailHtml({
                firstName,
                numPedido,
                badgeText: 'Pedido Recebido',
                introHtml: `<p>Recebemos o seu pedido <strong>#${escapeHtml(numPedido)}</strong> com sucesso! Ele está aguardando a confirmação do pagamento para iniciarmos a separação na nossa fábrica em Nova Friburgo/RJ.</p>`,
                order,
            });
        }
        else if (novoStatus === 'pago' || novoStatus === 'confirmado') {
            if (isEncomendaOrder) {
                messageWa = `Olá, ${firstName}! 💖\n\nBoas notícias! O pagamento do seu pedido *#${numPedido}* foi aprovado com sucesso! 🎉\n\n🧵 *Sua peça sob encomenda já entrou para a nossa esteira de corte e confecção* aqui em Nova Friburgo/RJ! O prazo de produção é de até 5 dias úteis. Assim que ela estiver pronta, embalada e sair para entrega, eu te aviso por aqui com o código de rastreamento! 🥰\n\n*Lia, Consultora Avante*`;
                subjectEmail = `[Avante Lingerie] Pagamento Aprovado! Peça em Confecção (#${numPedido})`;
                htmlEmail = buildOrderSummaryEmailHtml({
                    firstName,
                    numPedido,
                    badgeText: 'Pagamento Aprovado · Em Confecção',
                    introHtml: `<p>O pagamento do seu pedido <strong>#${escapeHtml(numPedido)}</strong> foi aprovado com sucesso!</p><p>🧵 <strong>Sua peça sob encomenda já entrou para a nossa esteira de confecção em Nova Friburgo/RJ!</strong> O prazo de produção é de até 5 dias úteis e enviaremos o código de rastreio assim que despachar.</p>`,
                    order,
                });
            } else {
                messageWa = `Olá, ${firstName}! 💖\n\nBoas notícias! O pagamento do seu pedido *#${numPedido}* foi aprovado com sucesso! 🎉\n\nEm breve ele será embalado com muito carinho e despachado. Assim que ele sair daqui, eu te aviso! 🥰\n\n*Lia, Consultora Avante*`;
                subjectEmail = `[Avante Lingerie] Pagamento Aprovado! Pedido #${numPedido}`;
                htmlEmail = buildOrderSummaryEmailHtml({
                    firstName,
                    numPedido,
                    badgeText: 'Pagamento Aprovado',
                    introHtml: `<p>O pagamento do seu pedido <strong>#${escapeHtml(numPedido)}</strong> foi aprovado com sucesso! Confira abaixo a relação completa das suas peças — em breve embalaremos tudo com carinho e enviaremos seu código de rastreamento.</p>`,
                    order,
                });
            }
        } 
        else if (novoStatus === 'despachado' || (rastreio && !order.rastreio_enviado)) {
            const trackCode = rastreio || order.codigo_rastreio;
            return await this.sendOrderDispatchedNotification({
                order,
                codigoRastreio: trackCode,
                transportadora: order.transportadora || 'J&T Express'
            });
        }
        else {
            return; // Status irrelevante
        }

        // 1. Disparo de WhatsApp
        await sendWhatsAppDirect(order.cliente_telefone, messageWa);

        // 2. Disparo de E-mail (Se Resend configurado)
        const resend = getResendClient();
        if (resend && order.cliente_email) {
            try {
                await resend.emails.send({
                    from: 'Avante Lingerie <pedidos@avantelingerie.com.br>',
                    to: order.cliente_email,
                    subject: subjectEmail,
                    html: htmlEmail
                });
                logger.info(`[NotificationService] E-mail enviado para ${order.cliente_email}`);
            } catch (err) {
                logger.error(`[NotificationService] Falha ao enviar E-mail: ${err.message}`);
            }
        }
    }

    /**
     * Dispara as boas-vindas oficiais e VIP para revendedoras aprovadas
     * no painel B2B (E-mail via Resend + Mensagem WhatsApp da Lia)
     */
    async sendResellerWelcomeNotification({ name, email, phone, solicitacaoId }) {
        // 1. Idempotência (Portão Nemotron): Evita disparos duplicados por duplo clique
        if (solicitacaoId) {
            const lastProcessed = processedApprovals.get(solicitacaoId);
            const now = Date.now();
            if (lastProcessed && (now - lastProcessed.timestamp) < 300000) { // 5 minutos
                logger.warn(`[NotificationService] Solicitação ${solicitacaoId} já processada recentemente. Retornando cache de idempotência.`);
                return lastProcessed.result;
            }
        }

        const genderTerms = getGenderTerms(name);
        const firstName = (name || genderTerms.revendedor).trim().split(' ')[0];
        
        // 2. Sanitização estrita de telefone (Portão Nemotron: DDI 55)
        let cleanPhone = (phone || '').replace(/\D/g, '');
        if (cleanPhone.length > 0 && !cleanPhone.startsWith('55')) {
            cleanPhone = '55' + cleanPhone;
        }

        // 3. Cópia oficial persuasiva da Lia para WhatsApp (com gênero dinâmico e credenciais claras)
        const cleanDigitsPhone = cleanPhone.replace(/^55/, '');
        const messageWa = `Olá, ${firstName}! Tudo bem? Aqui é a Lia, consultora de revenda da *Avante Lingerie*, direto da nossa confecção em Nova Friburgo/RJ! 🌸✨\n\nPassando para te dar as *boas-vindas oficiais ao nosso ${genderTerms.clubeRevendedores}!* 👑\n\nSeu cadastro foi ativado com sucesso e agora você tem acesso direto de fábrica com preços de atacado!\n\n🔐 *Como destravar seus Preços de Atacado no site:*\nComo nossa loja também atende consumidor final, quem entra sem login vê os preços normais de varejo. Para o sistema te reconhecer e liberar a tabela de atacado, basta fazer seu login rápido:\n\n👉 Acesse: https://avantelingerie.com.br/login\n✉️ *Seu E-mail:* ${email || 'Seu e-mail cadastrado'}\n🔑 *Sua Senha:* O seu número de WhatsApp com DDD (apenas números, ex: ${cleanDigitsPhone || 'Seu WhatsApp'})\n_(Se quiser alterar depois, basta clicar em "Esqueceu a senha?")_\n\n🚨 *Vantagens Especiais de Fábrica:*\n• *Pedido Mínimo de apenas R$ 69,90:* Sem travas de R$ 500 ou R$ 1.000 para começar a lucrar.\n• *Margem de 100% a 150% de lucro líquido* no seu bolso.\n• *+5% OFF no PIX à vista* ou até 6x no cartão.\n\n📘 *Guia Oficial da Parceira 2027 (PDF):*\n👉 https://avantelingerie.com.br/guia-revendedora-avante-2027.pdf\n\n🎬 *Vídeo Tour Oficial da Central (3m36s):*\n👉 https://avantelingerie.com.br/video/tour-central-revendedoras.mp4\n\n🚀 *Conheça também o Drop da Avante 2027 (Vitrine Parceira sem estoque):*\n👉 https://avantelingerie.com.br/drop-avante\n\nAcesse agora e veja seus custos de fábrica liberados:\n👉 https://avantelingerie.com.br/login\n\nQualquer dúvida com tecidos ou tamanhos, é só me responder aqui! Conte comigo para abastecer sua revenda! 💖🧵\n\n🏢 *AVANTE LINGERIE LTDA - ME* • CNPJ: 54.615.037/0001-53\n📍 Rua Odenir Pinheiro, 20 - 3º Andar, Loteamento Nosso Sonho - Nova Friburgo/RJ • CEP 28623-620\n🌐 avantelingerie.com.br`;

        const waLink = cleanPhone.length >= 12 
            ? `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(messageWa)}`
            : null;

        let waSent = false;
        let emailSent = false;

        // 4. Disparo WhatsApp automatizado (se bot disponível)
        if (cleanPhone.length >= 12) {
            waSent = await sendWhatsAppDirect(cleanPhone, messageWa);
            if (!waSent) {
                logger.warn(`[NotificationService] WhatsApp automático indisponível em todos os hosts testados. Link manual pronto: ${waLink}`);
            }
        }

        // 5. Template Editorial de E-mail VIP (Resend)
        const resendClient = getResendClient();
        if (resendClient && email && email.includes('@')) {
            const subjectEmail = '👑 Seu acesso de fábrica foi liberado! (Atacado R$ 69,90 + Guia Oficial 2027)';
            const htmlEmail = `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <title>${subjectEmail}</title>
            </head>
            <body style="margin: 0; padding: 0; background-color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #18181b;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f4f5; padding: 30px 15px;">
                <tr>
                  <td align="center">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e4e4e7;">
                      
                      <!-- Header Luxo Preto & Dourado -->
                      <tr>
                        <td style="background-color: #121212; padding: 35px 30px; text-align: center; border-bottom: 3px solid #c59b5f;">
                          <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase;">
                            AVANTE LINGERIE
                          </h1>
                          <p style="margin: 6px 0 0; color: #c59b5f; font-size: 11px; letter-spacing: 3px; text-transform: uppercase; font-weight: 600;">
                            Confecção Própria • Nova Friburgo / RJ
                          </p>
                        </td>
                      </tr>

                      <!-- Conteúdo Principal -->
                      <tr>
                        <td style="padding: 35px 30px;">
                          <h2 style="margin: 0 0 15px; color: #18181b; font-size: 20px; font-weight: 700;">
                            Parabéns, ${firstName}! Seu acesso de fábrica foi ativado! 👑✨
                          </h2>
                          <p style="margin: 0 0 20px; color: #52525b; font-size: 15px; line-height: 1.6;">
                            É um grande privilégio ter você como ${genderTerms.nossoRevendedor}. A partir de agora, você tem um canal direto com a nossa fábrica aqui na <strong>Capital da Moda Íntima</strong> para abastecer seu negócio com máxima lucratividade.
                          </p>

                          <!-- Box Destaque Parceria 2027 -->
                          <div style="background: linear-gradient(135deg, #18181b 0%, #27272a 100%); border: 1px solid #c59b5f; border-radius: 12px; padding: 22px; text-align: center; margin: 25px 0;">
                            <span style="display: inline-block; background-color: #c59b5f; color: #121212; font-size: 11px; font-weight: 800; padding: 4px 12px; border-radius: 20px; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 10px;">
                              Parceria Oficial de Fábrica 2027
                            </span>
                            <h3 style="margin: 5px 0 8px; color: #ffffff; font-size: 18px; font-weight: 700;">
                              Pedido Mínimo de Atacado: <span style="color: #c59b5f;">Apenas R$ 69,90</span>
                            </h3>
                            <p style="margin: 0 0 12px; color: #d4d4d8; font-size: 13px; line-height: 1.5;">
                              Baixe o <a href="https://avantelingerie.com.br/guia-revendedora-avante-2027.pdf" style="color:#e6c78f; font-weight:700;">Guia Oficial da Parceira 2027 (PDF)</a>, assista ao <a href="https://avantelingerie.com.br/video/tour-central-revendedoras.mp4" style="color:#e6c78f; font-weight:700;">Vídeo Tour Oficial (3m36s)</a> e conheça também o <a href="https://avantelingerie.com.br/drop-avante" style="color:#e6c78f; font-weight:700;">Drop da Avante (Vitrine Parceira sem estoque)</a>.
                            </p>
                              Chega de travas de R$ 500 ou R$ 1.000 para começar. Com apenas R$ 69,90 no carrinho, toda a nossa tabela de atacado destrava automaticamente para você!
                            </p>
                          </div>

                          <!-- Tabela de Vantagens -->
                          <h4 style="margin: 25px 0 12px; color: #18181b; font-size: 15px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">
                            📊 O seu raio-x de lucratividade:
                          </h4>
                          <table width="100%" border="0" cellspacing="0" cellpadding="8" style="background-color: #fafafa; border-radius: 8px; font-size: 13px; color: #3f3f46; border: 1px solid #f4f4f5; margin-bottom: 25px;">
                            <tr style="border-bottom: 1px solid #e4e4e7;">
                              <td style="font-weight: 600;">💎 Sua Margem Líquida:</td>
                              <td style="color: #16a34a; font-weight: 700; text-align: right;">100% a 150% de lucro real</td>
                            </tr>
                            <tr style="border-bottom: 1px solid #e4e4e7;">
                              <td style="font-weight: 600;">🏷️ Peças a partir de:</td>
                              <td style="color: #18181b; font-weight: 600; text-align: right;">R$ 9,90 a R$ 28,28 (Preço de Custo)</td>
                            </tr>
                            <tr style="border-bottom: 1px solid #e4e4e7;">
                              <td style="font-weight: 600;">⚡ Condições Especiais:</td>
                              <td style="color: #18181b; font-weight: 600; text-align: right;">+5% no PIX ou até 6x no Cartão</td>
                            </tr>
                            <tr>
                              <td style="font-weight: 600;">🧵 Padrão de Fábrica:</td>
                              <td style="color: #18181b; font-weight: 600; text-align: right;">Forro 100% Algodão e Costura Reforçada</td>
                            </tr>
                          </table>

                          <!-- Instruções de Login Detalhadas -->
                          <div style="background-color: #fffbeb; border-left: 4px solid #c59b5f; padding: 18px 20px; border-radius: 8px; margin: 25px 0;">
                            <h4 style="margin: 0 0 8px; color: #92400e; font-size: 15px; font-weight: 700;">
                              🔐 Como acessar seus preços de fábrica na loja:
                            </h4>
                            <p style="margin: 0 0 12px; color: #78350f; font-size: 13px; line-height: 1.5;">
                              Nossa vitrine pública exibe preços de varejo para proteger a sua margem de revenda perante o cliente final. Para o sistema liberar a sua tabela de custo de fábrica, basta conectar sua conta:
                            </p>
                            <table width="100%" border="0" cellspacing="0" cellpadding="8" style="background-color: #ffffff; border-radius: 6px; font-size: 13px; border: 1px solid #fde68a;">
                              <tr style="border-bottom: 1px solid #fef3c7;">
                                <td style="color: #92400e; font-weight: 600; width: 85px;">Página:</td>
                                <td><a href="https://avantelingerie.com.br/login" style="color: #b45309; font-weight: 700; text-decoration: none;">avantelingerie.com.br/login</a></td>
                              </tr>
                              <tr style="border-bottom: 1px solid #fef3c7;">
                                <td style="color: #92400e; font-weight: 600;">E-mail:</td>
                                <td style="font-family: monospace; font-weight: 700; color: #18181b;">${email}</td>
                              </tr>
                              <tr>
                                <td style="color: #92400e; font-weight: 600;">Senha:</td>
                                <td style="font-family: monospace; font-weight: 700; color: #18181b;">Seu WhatsApp com DDD (apenas números)</td>
                              </tr>
                            </table>
                            <p style="margin: 10px 0 0; color: #a16207; font-size: 11px;">
                              <em>*Você pode redefinir sua senha a qualquer momento clicando em "Esqueceu a senha?".</em>
                            </p>
                          </div>

                          <!-- Catálogo em Expansão & Confecção Sob Demanda -->
                          <div style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 20px; margin: 25px 0;">
                            <h4 style="margin: 0 0 8px; color: #18181b; font-size: 14px; font-weight: 700;">
                              🧵 Catálogo em Expansão & Confecção Sob Demanda
                            </h4>
                            <p style="margin: 0; color: #52525b; font-size: 13px; line-height: 1.6;">
                              Nosso catálogo está em constante crescimento, com a inclusão de novas linhas como <strong>fitness, camisolas, conjuntos e novidades semanais</strong>. E se você não encontrar exatamente o que procura, fale conosco: <strong>como fabricantes próprios, podemos estudar a produção sob demanda para atender sua necessidade!</strong>
                            </p>
                          </div>

                          <!-- Botão CTA -->
                          <div style="text-align: center; margin: 30px 0;">
                            <a href="https://avantelingerie.com.br/login" style="background-color: #c59b5f; color: #121212; padding: 16px 36px; border-radius: 30px; font-weight: 700; font-size: 14px; text-decoration: none; display: inline-block; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(197,155,95,0.3);">
                              ACESSAR CATÁLOGO DE ATACADO ➜
                            </a>
                          </div>

                          <!-- Contato da Consultora Lia -->
                          <p style="margin: 30px 0 0; color: #71717a; font-size: 13px; text-align: center; border-top: 1px solid #e4e4e7; padding-top: 20px;">
                            Precisa de ajuda com tamanhos ou quer conhecer nossa coleção completa?<br>
                            Fale diretamente com a <strong>Lia</strong> no WhatsApp: <a href="https://wa.me/5522981225010" style="color: #c59b5f; font-weight: 600; text-decoration: none;">(22) 98122-5010</a>
                          </p>
                        </td>
                      </tr>

                      <!-- Footer Corporativo Oficial -->
                      <tr>
                        <td style="background-color: #fafafa; padding: 25px 30px; text-align: center; border-top: 1px solid #e4e4e7;">
                          <p style="margin: 0 0 6px; color: #18181b; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">
                            AVANTE LINGERIE LTDA - ME
                          </p>
                          <p style="margin: 0 0 4px; color: #71717a; font-size: 11px; line-height: 1.5;">
                            CNPJ: 54.615.037/0001-53 • IE: 14568603<br>
                            Rua Odenir Pinheiro, 20 - 3º Andar, Loteamento Nosso Sonho<br>
                            Nova Friburgo / RJ — CEP 28623-620
                          </p>
                          <p style="margin: 6px 0 0; color: #c59b5f; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.5px;">
                            Direto da Capital Nacional da Moda Íntima • Todos os direitos reservados.
                          </p>
                        </td>
                      </tr>

                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            `;

            try {
                await resendClient.emails.send({
                    from: 'Avante Lingerie <pedidos@avantelingerie.com.br>',
                    to: email,
                    subject: subjectEmail,
                    html: htmlEmail
                });
                emailSent = true;
                logger.info(`[NotificationService] E-mail de boas-vindas B2B enviado com sucesso via Resend para ${email}`);
            } catch (err) {
                logger.error(`[NotificationService] Erro ao enviar e-mail de boas-vindas para ${email}: ${err.message}`);
            }
        }

        const result = {
            success: true,
            emailSent,
            waSent,
            waLink,
            messageWa
        };

        if (solicitacaoId) {
            processedApprovals.set(solicitacaoId, {
                timestamp: Date.now(),
                result
            });
        }

        return result;
    }

    /**
     * Dispara notificação oficial e de alto padrão quando um pedido é despachado:
     * - E-mail VIP via Resend (pedidos@avantelingerie.com.br)
     * - Notificação carinhosa no WhatsApp da Lia com normalização UTF-8 sem emojis corrompidos
     * - Idempotência por orderId + trackingCode (Portão Nemotron)
     */
    async sendOrderDispatchedNotification({ order, codigoRastreio, transportadora }) {
        if (!order) {
            logger.warn('[NotificationService] Pedido inválido para notificação de despacho.');
            return { success: false, erro: 'Pedido não fornecido' };
        }

        const numPedido = order.numero_pedido || (order.id ? order.id.slice(-6) : 'Avante');
        const trackingCode = (codigoRastreio || order.codigo_rastreio || order.rastreamento || '').trim();
        const carrier = (transportadora || order.transportadora || 'J&T Express').trim();
        const firstName = (order.cliente_nome || order.nome_cliente || 'Cliente').trim().split(' ')[0];
        const fullName = (order.cliente_nome || order.nome_cliente || firstName).trim();
        const email = (order.cliente_email || '').trim();
        const phone = order.cliente_telefone || '';

        // 1. Idempotência (Portão Nemotron): Evita disparos duplicados num intervalo de 2 minutos
        const cacheKey = `${order.id || numPedido}_${trackingCode}`;
        const lastDispatch = processedDispatches.get(cacheKey);
        const now = Date.now();
        if (lastDispatch && (now - lastDispatch.timestamp) < 120000) {
            logger.warn(`[NotificationService] Despacho ${cacheKey} já processado há menos de 2 min. Retornando cache.`);
            return lastDispatch.result;
        }

        const trackingUrl = `https://avantelingerie.com.br/rastreio?codigo=${encodeURIComponent(trackingCode)}`;

        // Monta o endereço de entrega formatado
        const addressParts = [
            order.endereco_entrega,
            order.numero ? `nº ${order.numero}` : '',
            order.complemento ? `(${order.complemento})` : '',
            order.bairro,
            order.cidade && order.estado ? `${order.cidade} - ${order.estado}` : (order.cidade || order.estado || ''),
            order.cep ? `CEP: ${order.cep}` : ''
        ].filter(Boolean);
        const enderecoDestino = addressParts.length > 0 ? addressParts.join(', ') : (order.cidade && order.estado ? `${order.cidade} - ${order.estado}` : 'Endereço cadastrado');

        // 2. Cópia oficial e carinhosa da Lia para WhatsApp (Unicode Seguro)
        const destinationShort = order.cidade && order.estado ? `${order.cidade} / ${order.estado}` : 'Contagem / MG';
        const messageWa = [
            `Olá, ${firstName}! Tudo bem? Aqui é a Lia, consultora da Avante Lingerie, direto da nossa fábrica em Nova Friburgo/RJ! 🌸✨`,
            ``,
            `Passando com uma notícia maravilhosa sobre o seu pedido *#${numPedido}*! 💖`,
            ``,
            `Seu Pedido acabou de ser inspecionado no nosso controle de qualidade, carinhosamente embalado e já foi entregue à transportadora! 🚚📦`,
            ``,
            `📋 *Dados do Envio:*`,
            `• *Pedido:* #${numPedido}`,
            `• *Transportadora:* ${carrier}`,
            `• *Código de Rastreio:* ${trackingCode}`,
            `• *Destino:* ${destinationShort}`,
            ``,
            `Você pode acompanhar cada movimentação da sua entrega em tempo real direto na nossa página oficial:`,
            `👉 ${trackingUrl}`,
            ``,
            `Assim que suas lingeries chegarem, me conta o que achou! Se precisar de qualquer ajuda durante o transporte, estou aqui à disposição. 🥰`,
            ``,
            `Com carinho,`,
            `*Lia • Avante Lingerie* 💕`
        ].join('\n').normalize('NFC');

        const cleanPhone = normalizePhone(phone);
        const waLink = cleanPhone.length >= 12
            ? `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(messageWa)}`
            : null;

        let waSent = false;
        let emailSent = false;

        // 3. Disparo WhatsApp automatizado (via bot)
        if (cleanPhone.length >= 12) {
            waSent = await sendWhatsAppDirect(cleanPhone, messageWa);
            if (!waSent) {
                logger.warn(`[NotificationService] WhatsApp automático offline ou indisponível. Link manual gerado: ${waLink}`);
            }
        }

        // 4. Montagem da lista de itens para o e-mail
        let itemsList = Array.isArray(order.itens) ? order.itens : [];
        if (typeof order.itens === 'string') {
            try { itemsList = JSON.parse(order.itens); } catch (e) {}
        }

        let itemsRows = '';
        if (itemsList.length > 0) {
            itemsRows = itemsList.map(item => {
                const nome = item.nome_produto || item.nome || item.name || item.title || 'Lingerie Avante';
                const variacao = [item.tamanho, item.cor].filter(Boolean).join(' / ') || item.variacao || '';
                const qtd = item.quantity || item.quantidade || item.qtd || 1;
                return `
                    <tr style="border-bottom: 1px solid #f4f4f5;">
                        <td style="padding: 10px 12px; font-weight: 500; color: #18181b;">
                            ${nome}
                            ${variacao ? `<br><span style="font-size: 11px; color: #71717a;">${variacao}</span>` : ''}
                        </td>
                        <td style="padding: 10px 12px; text-align: center; color: #52525b; font-weight: 600;">${qtd}x</td>
                    </tr>
                `;
            }).join('');
        }

        // 5. Template Editorial de E-mail VIP (Resend)
        const resendClient = getResendClient();
        if (resendClient && email && email.includes('@')) {
            const subjectEmail = `✨ Seu pedido #${numPedido} foi despachado! Sua caixinha Avante está a caminho 🚚`;
            const htmlEmail = `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <title>${subjectEmail}</title>
            </head>
            <body style="margin: 0; padding: 0; background-color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #18181b;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f4f5; padding: 30px 15px;">
                <tr>
                  <td align="center">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e4e4e7;">
                      
                      <!-- Header Luxo Preto & Dourado -->
                      <tr>
                        <td style="background-color: #121212; padding: 35px 30px; text-align: center; border-bottom: 3px solid #c59b5f;">
                          <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase;">
                            AVANTE LINGERIE
                          </h1>
                          <p style="margin: 6px 0 0; color: #c59b5f; font-size: 11px; letter-spacing: 3px; text-transform: uppercase; font-weight: 600;">
                            Confecção Própria • Nova Friburgo / RJ
                          </p>
                        </td>
                      </tr>

                      <!-- Conteúdo Principal -->
                      <tr>
                        <td style="padding: 35px 30px;">
                          <h2 style="margin: 0 0 15px; color: #18181b; font-size: 20px; font-weight: 700;">
                            Olá, ${firstName}! Suas lingeries estão a caminho! 🚚✨
                          </h2>
                          <p style="margin: 0 0 20px; color: #52525b; font-size: 15px; line-height: 1.6;">
                            Temos uma notícia maravilhosa! Suas peças foram cuidadosamente separadas, passaram pelo nosso rigoroso controle de qualidade, foram embaladas com todo carinho no nosso ateliê e <strong>já foram entregues à transportadora</strong>.
                          </p>

                          <!-- Box Destaque de Rastreio -->
                          <div style="background: linear-gradient(135deg, #18181b 0%, #27272a 100%); border: 1px solid #c59b5f; border-radius: 12px; padding: 22px; margin: 25px 0; color: #ffffff;">
                            <span style="display: inline-block; background-color: #c59b5f; color: #121212; font-size: 11px; font-weight: 800; padding: 4px 12px; border-radius: 20px; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 12px;">
                              📦 Pedido Despachado
                            </span>
                            <h3 style="margin: 0 0 10px; color: #ffffff; font-size: 18px; font-weight: 700;">
                              Código: <span style="color: #c59b5f; letter-spacing: 1px;">${trackingCode}</span>
                            </h3>
                            <p style="margin: 0 0 6px; color: #d4d4d8; font-size: 13px;">
                              <strong>Transportadora:</strong> ${carrier}
                            </p>
                            <p style="margin: 0 0 6px; color: #d4d4d8; font-size: 13px;">
                              <strong>Pedido:</strong> #${numPedido}
                            </p>
                            <p style="margin: 0; color: #d4d4d8; font-size: 13px;">
                              <strong>Destino:</strong> ${enderecoDestino}
                            </p>
                          </div>

                          <!-- Botão CTA Principal -->
                          <div style="text-align: center; margin: 30px 0;">
                            <a href="${trackingUrl}" style="background-color: #c59b5f; color: #121212; padding: 16px 36px; border-radius: 30px; font-weight: 700; font-size: 14px; text-decoration: none; display: inline-block; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(197,155,95,0.3);">
                              RASTREAR MINHA ENCOMENDA NO SITE ➜
                            </a>
                          </div>

                          ${itemsRows ? `
                          <!-- Resumo dos Itens -->
                          <h4 style="margin: 25px 0 12px; color: #18181b; font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">
                            🛍️ Peças da sua caixinha:
                          </h4>
                          <table width="100%" border="0" cellspacing="0" cellpadding="8" style="background-color: #fafafa; border-radius: 8px; font-size: 13px; color: #3f3f46; border: 1px solid #f4f4f5; margin-bottom: 25px;">
                            <thead>
                              <tr style="border-bottom: 1px solid #e4e4e7; background-color: #f4f4f5; text-align: left; color: #71717a; font-size: 11px; text-transform: uppercase;">
                                <th style="padding: 10px 12px;">Produto</th>
                                <th style="padding: 10px 12px; text-align: center;">Quantidade</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${itemsRows}
                            </tbody>
                          </table>
                          ` : ''}

                          <!-- Dica Especial de Cuidado -->
                          <div style="background-color: #fffbeb; border-left: 4px solid #c59b5f; padding: 14px 16px; border-radius: 4px; margin: 25px 0;">
                            <p style="margin: 0; color: #92400e; font-size: 13px; line-height: 1.5;">
                              💡 <strong>Dica especial de cuidado Avante:</strong><br>
                              Ao receber suas lingeries, lave-as preferencialmente à mão com sabão neutro e deixe secar à sombra. Isso preserva a maciez da renda, a vivacidade das cores e a durabilidade das peças por muito mais tempo!
                            </p>
                          </div>

                          <!-- Contato da Consultora Lia -->
                          <p style="margin: 30px 0 0; color: #71717a; font-size: 13px; text-align: center; border-top: 1px solid #e4e4e7; padding-top: 20px;">
                            Dúvidas sobre o transporte ou quer falar com a nossa equipe?<br>
                            Fale com a <strong>Lia</strong> no WhatsApp: <a href="https://wa.me/5522981225010" style="color: #c59b5f; font-weight: 600; text-decoration: none;">(22) 98122-5010</a>
                          </p>
                        </td>
                      </tr>

                      <!-- Footer Corporativo Oficial -->
                      <tr>
                        <td style="background-color: #fafafa; padding: 25px 30px; text-align: center; border-top: 1px solid #e4e4e7;">
                          <p style="margin: 0 0 6px; color: #18181b; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">
                            AVANTE LINGERIE LTDA - ME
                          </p>
                          <p style="margin: 0 0 4px; color: #71717a; font-size: 11px; line-height: 1.5;">
                            CNPJ: 54.615.037/0001-53 • IE: 14568603<br>
                            Rua Odenir Pinheiro, 20 - 3º Andar, Loteamento Nosso Sonho<br>
                            Nova Friburgo / RJ — CEP 28623-620
                          </p>
                          <p style="margin: 6px 0 0; color: #c59b5f; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.5px;">
                            Direto da Capital Nacional da Moda Íntima • Todos os direitos reservados.
                          </p>
                        </td>
                      </tr>

                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            `;

            try {
                await resendClient.emails.send({
                    from: 'Avante Lingerie <pedidos@avantelingerie.com.br>',
                    to: email,
                    subject: subjectEmail,
                    html: htmlEmail
                });
                emailSent = true;
                logger.info(`[NotificationService] E-mail de despacho enviado com sucesso via Resend para ${email}`);
            } catch (err) {
                logger.error(`[NotificationService] Erro ao enviar e-mail de despacho para ${email}: ${err.message}`);
            }
        }

        const result = {
            success: true,
            emailSent,
            waSent,
            waLink,
            messageWa,
            trackingUrl
        };

        processedDispatches.set(cacheKey, {
            timestamp: Date.now(),
            result
        });

        return result;
    }

    /**
     * Envia mensagem carinhosa e oficial no WhatsApp da cliente ativando o cupom VIP AVANTELIA10
     */
    async sendVipCouponNotification({ phone, name, orderNum, cpf }) {
        if (!phone) {
            logger.warn('[NotificationService] Telefone não informado para envio de cupom VIP.');
            return false;
        }

        const firstName = (name || 'Cliente').trim().split(' ')[0];
        const cleanPhone = phone.replace(/\D/g, '');
        const targetPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;

        const messageWa = `Olá, ${firstName}! 💖 Aqui é a Lia, consultora da *Avante Lingerie*!\n\nPassando para te parabenizar pelo seu primeiro pedido *#${orderNum || 'Confirmado'}* e confirmar que o seu *Presente VIP de Boas-Vindas* já está ativado com sucesso! 🎁✨\n\n🏷️ *Seu Cupom Exclusivo:* AVANTELIA10\n✨ *Benefício:* 10% OFF no seu próximo pedido (em compras acima de R$ 59,90 no Varejo)\n🔒 *Validade:* Vinculado exclusivamente ao seu CPF para uso único.\n\nO seu pedido atual já está sendo preparado com muito carinho aqui na fábrica em Nova Friburgo/RJ. Assim que for despachado, te aviso por aqui com o código de rastreamento! 🥰\n\nGuarde este contato para não perder seu cupom. Se precisar de qualquer ajuda com tamanhos ou tecidos, é só me responder por aqui!\n\nCom carinho,\n*Lia • Avante Lingerie 🌸*`;

        const sent = await sendWhatsAppDirect(targetPhone, messageWa);
        return sent;
    }

    /**
     * Retorna o HTML boutique do e-mail da Campanha AVANTE DROP 2027
     */
    getAvanteDropCampaignHtml(name = 'Futura Parceira') {
        const firstName = (name || 'Futura Parceira').trim().split(' ')[0];
        return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AVANTE DROP™: Sua Loja de Lingerie Pronta Sem Estoque</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8f6f0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1a1a1a;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8f6f0; padding: 30px 15px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 620px; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.06); border: 1px solid #e7e5e4;">
          
          <!-- Banner Topo Luxo: AVANTE DROP GIGANTE -->
          <tr>
            <td style="background: linear-gradient(135deg, #0d0d0d 0%, #1c1813 50%, #0d0d0d 100%); padding: 45px 25px; text-align: center; border-bottom: 3px solid #c59b5f;">
              <div style="display: inline-block; background: rgba(197, 155, 95, 0.2); border: 1px solid #c59b5f; border-radius: 50px; padding: 6px 20px; color: #f3dcb6; font-size: 11px; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 18px;">
                🚀 O DROPSHIPPING OFICIAL DA FÁBRICA • 2027 🚀
              </div>
              <h1 style="color: #ffffff; font-family: 'Playfair Display', Georgia, serif; font-size: 46px; line-height: 1.1; margin: 0 0 12px 0; font-weight: 900; letter-spacing: 2px; text-transform: uppercase;">
                AVANTE <span style="color: #c59b5f;">DROP™</span>
              </h1>
              <p style="color: #e5c595; font-size: 14px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; margin: 0 0 18px 0;">
                Sua Loja de Lingerie Pronta • Zero Estoque • Direto da Fonte
              </p>
              <div style="width: 80px; height: 3px; background: #c59b5f; margin: 0 auto 18px auto;"></div>
              <span style="color: #ffffff; font-size: 13px; font-weight: 600; background: rgba(255,255,255,0.08); padding: 7px 18px; border-radius: 20px; border: 1px solid rgba(197,155,95,0.3);">
                👑 PROGRAMA OFICIAL: <strong style="color: #c59b5f;">PARCEIRA FUNDADORA</strong>
              </span>
            </td>
          </tr>

          <!-- Conteúdo Persuasivo -->
          <tr>
            <td style="padding: 40px 35px;">
              <h2 style="margin: 0 0 16px; color: #121212; font-size: 22px; font-weight: 800; font-family: 'Playfair Display', Georgia, serif;">
                Olá, ${firstName}! Uma oportunidade histórica para o seu 2027. ✨
              </h2>
              <p style="margin: 0 0 20px; color: #444444; font-size: 15px; line-height: 1.7;">
                Hoje queremos compartilhar uma decisão estratégica da nossa confecção que pode transformar o seu negócio: estamos desenvolvendo o <strong>AVANTE DROP™</strong>, a plataforma onde você terá <strong>sua própria loja virtual de lingerie sem precisar investir um único centavo em estoque</strong>!
              </p>

              <!-- Benefícios em Cards -->
              <div style="background-color: #faf9f6; border: 1px solid #e7e5e4; border-radius: 14px; padding: 22px; margin: 25px 0;">
                <h3 style="margin: 0 0 14px; color: #c59b5f; font-size: 16px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px;">
                  ✨ COMO FUNCIONARÁ A SUA LOJA:
                </h3>
                <ul style="margin: 0; padding-left: 20px; color: #333333; font-size: 14px; line-height: 1.8;">
                  <li><strong>Seu Espaço Exclusivo:</strong> Loja virtual com o seu nome e sua marca.</li>
                  <li><strong>Margem de Lucro Livre:</strong> Você define quanto quer lucrar por peça ou categoria.</li>
                  <li><strong>Zero Preocupação com Estoque:</strong> Nós cuidamos do estoque, das fotos de estúdio e do catálogo.</li>
                  <li><strong>Logística 100% por Conta da Avante:</strong> Nós separamos, embalamos e despachamos com seus dados de remetente!</li>
                  <li><strong>Painel Financeiro & Saque PIX:</strong> Acompanhe suas vendas e retire seus lucros diretamente na sua conta.</li>
                </ul>
              </div>

              <!-- Box Selo Parceira Fundadora -->
              <div style="background: linear-gradient(135deg, #18181b 0%, #27272a 100%); border: 2px solid #c59b5f; border-radius: 14px; padding: 25px; margin: 30px 0; color: #ffffff; text-align: center;">
                <span style="background-color: #c59b5f; color: #121212; font-size: 11px; font-weight: 900; padding: 5px 14px; border-radius: 20px; text-transform: uppercase; letter-spacing: 1.5px; display: inline-block; margin-bottom: 12px;">
                  ⭐ VAGAS LIMITADAS
                </span>
                <h3 style="margin: 0 0 10px; color: #ffffff; font-size: 20px; font-weight: 800;">
                  SEJA UMA PARCEIRA FUNDADORA DROP
                </h3>
                <p style="margin: 0 0 16px; color: #e5e5e5; font-size: 14px; line-height: 1.6;">
                  As revendedoras que realizarem sua <strong>primeira compra de atacado até 31/12/2026</strong> terão sua vaga garantida na <strong>Fase 1 de implantação com prioridade máxima de ativação</strong>!
                </p>
                <div style="background: rgba(197, 155, 95, 0.15); border: 1px dashed #c59b5f; border-radius: 10px; padding: 12px; margin-bottom: 20px;">
                  <span style="color: #e5c595; font-weight: 700; font-size: 14px;">
                    Pedido Mínimo de Entrada: Apenas R$ 69,90 no Atacado!
                  </span>
                </div>

                <!-- CTA Principal -->
                <a href="https://avantelingerie.com.br/categorias/todas?modo=atacado" style="background: linear-gradient(135deg, #c59b5f 0%, #e5c595 100%); color: #121212; padding: 18px 36px; border-radius: 30px; font-weight: 900; font-size: 14px; text-decoration: none; display: inline-block; text-transform: uppercase; letter-spacing: 1px; box-shadow: 0 8px 25px rgba(197,155,95,0.4);">
                  👑 QUERO SER PARCEIRA FUNDADORA (R$ 69,90) ➜
                </a>
              </div>

              <p style="margin: 25px 0 0; color: #71717a; font-size: 13px; text-align: center; border-top: 1px solid #e7e5e4; padding-top: 20px;">
                Dúvidas? Fale direto com nossa consultora no WhatsApp:<br>
                <a href="https://wa.me/5522981225010" style="color: #c59b5f; font-weight: 700; text-decoration: none;">(22) 98122-5010 • Lia da Avante</a>
              </p>
            </td>
          </tr>

          <!-- Footer Oficial -->
          <tr>
            <td style="background-color: #faf9f6; padding: 25px 30px; text-align: center; border-top: 1px solid #e7e5e4;">
              <p style="margin: 0 0 6px; color: #121212; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px;">
                AVANTE LINGERIE LTDA
              </p>
              <p style="margin: 0 0 4px; color: #78716c; font-size: 11px;">
                Rua Odenir Pinheiro, 20 - 3º Andar • Nova Friburgo / RJ • CEP 28623-620
              </p>
              <p style="margin: 4px 0 0; color: #c59b5f; font-size: 10px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase;">
                Direto da Capital da Moda Íntima • 2026/2027
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
    }

    /**
     * Retorna a mensagem de WhatsApp da Campanha AVANTE DROP 2027
     */
    getAvanteDropCampaignWhatsAppMessage(name = 'Futura Parceira') {
        const firstName = (name || 'Futura Parceira').trim().split(' ')[0];
        return `🚀💎 *AVANTE DROP™* 💎🚀\n*O DROPSHIPPING OFICIAL DA FÁBRICA*\n*Sua Loja de Lingerie Pronta • Zero Estoque*\n━━━━━━━━━━━━━━━━━━━━━━━━\n\n🚨👑 *CONVITE OFICIAL: PARCEIRA FUNDADORA 2027!*\n\nOlá, ${firstName}! Tudo bem? 💖✨\n\nImagine ter a sua *própria loja online de lingerie* com a sua marca, vendendo para clientes do Brasil inteiro, mas com uma grande diferença:\n\n👉 *ZERO estoque físico* (não precisa comprar peças adiantado)\n👉 *ZERO trabalho de Correios e embalagem*\n👉 *Você só vende e lucra, a Avante faz todo o resto!*\n\nEsse é o 🚀 *AVANTE DROP™* — o nosso projeto oficial de revenda automatizada para 2027!\n\n⭐ *COMO GARANTIR SUA VAGA DE FUNDADORA HOJE:*\nPara quem acredita e apoia a fábrica desde já, criamos o grupo pioneiro de *Parceiras Fundadoras do Avante Drop*.\n\nAs revendedoras que fizerem seu *primeiro pedido de atacado até 31/12/2026* terão prioridade máxima na liberação da sua loja virtual própria no ano novo!\n\n⚠️ *PEDIDO MÍNIMO DE ENTRADA: APENAS R$ 69,90!*\nCom menos de setenta reais você destrava o atacado de fábrica, recebe suas primeiras peças físicas e garante sua vaga na Fase 1 do *Avante Drop*.\n\n👉 *Toque no link abaixo para escolher suas peças no atacado e ativar seu título de Fundadora:*\n🔗 https://avantelingerie.com.br/categorias/todas?modo=atacado\n\n⏰ *Atenção:* Essa condição especial de entrada encerra impreterivelmente em 31/12/2026.\n\nQualquer dúvida, é só me responder aqui no WhatsApp! 💬👠👑`;
    }

    /**
     * Dispara envio individual (ou teste) da campanha Avante Drop
     */
    async sendAvanteDropCampaign({ email, phone, name }) {
        let emailSent = false;
        let waSent = false;

        const resendClient = getResendClient();
        if (resendClient && email && email.includes('@')) {
            try {
                await resendClient.emails.send({
                    from: 'Avante Lingerie <novidades@avantelingerie.com.br>',
                    to: email.trim().toLowerCase(),
                    subject: '🚀 AVANTE DROP™: Sua Loja de Lingerie Pronta Sem Estoque (Convite VIP)',
                    html: this.getAvanteDropCampaignHtml(name)
                });
                emailSent = true;
                logger.info(`[NotificationService] Campanha Avante Drop enviada por e-mail para ${email}`);
            } catch (errEmail) {
                // Se falhar com novidades@, tenta com pedidos@
                try {
                    await resendClient.emails.send({
                        from: 'Avante Lingerie <pedidos@avantelingerie.com.br>',
                        to: email.trim().toLowerCase(),
                        subject: '🚀 AVANTE DROP™: Sua Loja de Lingerie Pronta Sem Estoque (Convite VIP)',
                        html: this.getAvanteDropCampaignHtml(name)
                    });
                    emailSent = true;
                    logger.info(`[NotificationService] Campanha Avante Drop enviada por e-mail (fallback) para ${email}`);
                } catch (errFallback) {
                    logger.error(`[NotificationService] Falha ao enviar e-mail Avante Drop para ${email}: ${errFallback.message}`);
                }
            }
        }

        if (phone) {
            const cleanPhone = phone.replace(/\D/g, '');
            const targetPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
            if (targetPhone.length >= 12) {
                try {
                    const message = this.getAvanteDropCampaignWhatsAppMessage(name);
                    waSent = await sendWhatsAppDirect(targetPhone, message);
                    if (waSent) {
                        logger.info(`[NotificationService] Campanha Avante Drop enviada por WhatsApp para ${targetPhone}`);
                    }
                } catch (errWa) {
                    logger.error(`[NotificationService] Falha ao enviar WhatsApp Avante Drop para ${phone}: ${errWa.message}`);
                }
            }
        }

        return { emailSent, waSent };
    }
}

// Map de idempotência em memória para prevenir múltiplos cliques acidentais
const processedApprovals = new Map();
const processedDispatches = new Map();

export const notificationService = new NotificationService();

