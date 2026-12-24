import logger from '../../utils/logger.js';

const DEFAULT_FROM = 'Avante Lingerie <nao-responda@avantelingerie.com.br>';

const brl = (v) =>
  Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

const firstName = (full) => String(full || '').trim().split(/\s+/)[0] || 'Cliente';

async function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !String(apiKey).trim()) return null;
  try {
    const { Resend } = await import('resend');
    return new Resend(String(apiKey).trim());
  } catch (err) {
    logger.warn(`[DropNotification] Pacote resend indisponível: ${err.message}`);
    return null;
  }
}

async function send({ to, subject, html, resend }) {
  const client = resend || (await getResendClient());
  if (!client) return { skipped: true, reason: 'resend_not_configured' };
  if (!to) return { skipped: true, reason: 'missing_recipient' };

  const from = process.env.RESEND_FROM || DEFAULT_FROM;
  const { data, error } = await client.emails.send({ from, to, subject, html });
  if (error) throw new Error(error.message || 'Falha ao enviar e-mail (Resend)');
  return { sent: true, id: data?.id || null };
}

function layout(title, bodyHtml) {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f6f4f2;font-family:Arial,Helvetica,sans-serif;color:#222">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:8px;padding:28px">
<tr><td><h2 style="margin:0 0 16px;font-size:20px">${esc(title)}</h2>${bodyHtml}
<p style="margin:24px 0 0;font-size:12px;color:#888">Avante Lingerie — Moda íntima de fábrica.</p>
</td></tr></table></td></tr></table></body></html>`;
}

/**
 * E-mail ao cliente final: pagamento aprovado.
 * D8: pós-venda centralizado na Avante. D10: sem referência à Lia AI.
 */
export async function sendDropOrderApprovedCustomerEmail({ order, showcase, resend } = {}) {
  const to = order?.cliente_email;
  const showcaseName = showcase?.display_name || showcase?.name || '';
  const subject = `Pagamento aprovado — Pedido ${order?.numero_pedido || ''}`.trim();
  const html = layout(
    'Pagamento aprovado!',
    `<p>Olá, ${esc(firstName(order?.cliente_nome))}!</p>
<p>Recebemos a confirmação do pagamento do seu pedido <strong>${esc(order?.numero_pedido)}</strong>${
      showcaseName ? ` realizado na vitrine <strong>${esc(showcaseName)}</strong>` : ''
    }.</p>
<p><strong>Total:</strong> ${brl(order?.valor_total)}</p>
<p>A Avante Lingerie cuida da separação, despacho e emissão da nota fiscal. Em breve você receberá o código de rastreio neste e-mail.</p>
<p>Dúvidas, trocas e devoluções são atendidas diretamente pela Avante Lingerie.</p>`,
  );
  return send({ to, subject, html, resend });
}

/**
 * E-mail à revendedora: nova venda aprovada.
 * LGPD: apenas primeiro nome, cidade/UF, nº do pedido e total.
 * NUNCA incluir CPF, endereço completo ou e-mail do cliente final.
 */
export async function sendDropOrderApprovedResellerEmail({ order, resellerEmail, showcase, resend } = {}) {
  const showcaseName = showcase?.display_name || showcase?.name || '';
  const subject = `Nova venda aprovada — Pedido ${order?.numero_pedido || ''}`.trim();
  const html = layout(
    'Você tem uma nova venda!',
    `<p>Um pedido da sua vitrine${showcaseName ? ` <strong>${esc(showcaseName)}</strong>` : ''} teve o pagamento aprovado.</p>
<ul style="padding-left:18px;line-height:1.7">
<li><strong>Pedido:</strong> ${esc(order?.numero_pedido)}</li>
<li><strong>Cliente:</strong> ${esc(firstName(order?.cliente_nome))}</li>
<li><strong>Destino:</strong> ${esc(order?.cidade)}/${esc(order?.estado)}</li>
<li><strong>Total:</strong> ${brl(order?.valor_total)}</li>
</ul>
<p>O resultado será contabilizado após a entrega. A Avante cuida de envio, nota fiscal e pós-venda.</p>`,
  );
  return send({ to: resellerEmail, subject, html, resend });
}
