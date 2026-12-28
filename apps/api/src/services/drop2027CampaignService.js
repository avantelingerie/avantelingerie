import axios from 'axios';
import pb from '../utils/pocketbaseClient.js';
import logger from '../utils/logger.js';

export const DROP_2027_VIDEO_PATH = '/var/www/public_media/video/tour-central-revendedoras.mp4';
const PAID_STATUS_KEYWORDS = [
  'pago', 'aprovado', 'confirmado', 'enviado', 'despachado',
  'entregue', 'concluido', 'concluído', 'paid', 'approved',
];
const SENT_COLLECTION = 'campanha_drop_envios';

// Horário comercial BRT (UTC-3): 09h às 20h
const BUSINESS_START_HOUR_BRT = 9;
const BUSINESS_END_HOUR_BRT = 20;
// Carência de 10 min após entrada no chat da Lia/WhatsApp para não atropelar atendimento ao vivo
const NEW_CONTACT_GRACE_MS = 10 * 60 * 1000;
// Limite anti-bloqueio por ciclo de 30 min
const MAX_SENDS_PER_AUTO_CYCLE = 35;
const AUTO_POLL_INTERVAL_MS = 30 * 60 * 1000;

const memorySentKeys = new Set();

export const drop2027DispatchState = {
  running: false,
  autoRunning: false,
  schedulerActive: false,
  startedAt: null,
  finishedAt: null,
  lastAutoTickAt: null,
  total: 0,
  sent: 0,
  failed: 0,
  lastErrors: [],
};

let schedulerTimer = null;

function getWhatsAppHosts() {
  const hosts = [];
  if (process.env.WHATSAPP_API_URL) hosts.push(process.env.WHATSAPP_API_URL.replace(/\/$/, ''));
  hosts.push('http://whatsapp-bot:3000');
  hosts.push('http://localhost:3000');
  return [...new Set(hosts)];
}

export function normalizeBrPhone(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  if (str.endsWith('@lid')) return str;
  const cleanedRaw = str.replace(/@c\.us$/i, '').replace(/@s\.whatsapp\.net$/i, '');
  if (/@g\.us|@broadcast|status@broadcast/i.test(str)) return '';
  let digits = cleanedRaw.replace(/\D/g, '');
  if (!digits || digits.length < 10) return '';
  if (!digits.startsWith('55') && digits.length <= 11) digits = '55' + digits;
  if (digits.length < 12 || digits.length > 13) return '';
  return digits;
}

export function phoneDedupKey(normalized) {
  if (!normalized) return '';
  if (normalized.endsWith('@lid')) return normalized;
  return normalized.slice(-8);
}

function extractFirstName(fullName) {
  const clean = String(fullName || '').trim();
  if (!clean || /^cliente|^visitante|^revendedora avante|^whatsapp/i.test(clean)) return '';
  const first = clean.split(/\s+/)[0].replace(/[^a-zA-ZÀ-ÿ]/g, '');
  if (first.length < 2) return '';
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

export function buildDrop2027Message(group, rawName) {
  const firstName = extractFirstName(rawName);
  const greeting = firstName ? `Oi, *${firstName}*! Tudo bem?` : 'Oi! Tudo bem?';

  if (group === 'compraram') {
    return `${greeting} ✨

Passando para te dar um recado importante em primeira mão: *o Programa de Parceiras Digitais — Drop da Avante 2027 começa no dia 03 de Janeiro!* 🚀👑

Por você já ser cliente da *Avante Lingerie*, seu cadastro já está com *prioridade na fila de análise* para liberar a *Vitrine Digital Parceira disponibilizada gratuitamente pela fábrica* (mediante aprovação e aceite dos Termos de Parceria na Central).

Com essa ferramenta oficial da fábrica em Nova Friburgo/RJ você divulga e lucra com *zero estoque parado*, banners prontos em 1 clique, Nota Fiscal e entrega 100% pela Avante e *saque PIX sem valor mínimo*!

👆 Dá o play no vídeo acima mostrando a Central por dentro e confira todos os detalhes:
🔗 Página oficial: https://avantelingerie.com.br/drop-avante
📘 Guia da Revendedora 2027: https://avantelingerie.com.br/guia-revendedora-avante-2027.pdf

Qualquer dúvida, é só me responder por aqui! 💖`;
  }

  return `${greeting} 🌸

*Atenção — vem aí o Programa de Parceiras Digitais Drop da Avante 2027!* ✨

A partir de *03 de Janeiro de 2027*, a *Avante Lingerie* vai disponibilizar gratuitamente para parceiras aprovadas uma *Vitrine Digital Parceira* direto da nossa fábrica em Nova Friburgo/RJ — para você empreender em moda íntima com *zero estoque parado*, banners prontos em 1 clique, Nota Fiscal e entrega 100% pela fábrica e *saque PIX sem valor mínimo*.

👆 Dá o play no vídeo acima mostrando como a Central funciona por dentro e veja como participar:
🔗 Página oficial: https://avantelingerie.com.br/drop-avante
📘 Guia da Revendedora 2027: https://avantelingerie.com.br/guia-revendedora-avante-2027.pdf

*(A liberação da Vitrine Parceira é gratuita e sujeita a análise cadastral e aceite dos Termos de Parceria.)*
Me responde aqui se quiser tirar alguma dúvida! 💛`;
}

export async function isWhatsAppConnected() {
  for (const host of getWhatsAppHosts()) {
    try {
      const r = await axios.get(`${host}/status`, { timeout: 3000 });
      if (r.data?.connected === true) return true;
    } catch {
      /* tenta próximo host */
    }
  }
  return false;
}

export async function sendWhatsAppVideo(phone, caption, mediaPath = DROP_2027_VIDEO_PATH) {
  let lastErr = null;
  for (const host of getWhatsAppHosts()) {
    try {
      const r = await axios.post(
        `${host}/send`,
        { phone, message: caption, mediaPath },
        { headers: { 'Content-Type': 'application/json; charset=utf-8' }, timeout: 90000 }
      );
      return { ok: true, host, data: r.data };
    } catch (err) {
      lastErr = err.response?.data?.detalhe || err.response?.data?.erro || err.message;
    }
  }
  return { ok: false, error: lastErr || 'WhatsApp bot indisponível' };
}

export async function loadSentKeys() {
  const keys = new Set(memorySentKeys);
  try {
    const rows = await pb.collection(SENT_COLLECTION).getFullList({
      fields: 'phone_key',
      $autoCancel: false,
    });
    for (const r of rows) {
      if (r.phone_key) {
        keys.add(r.phone_key);
        memorySentKeys.add(r.phone_key);
      }
    }
  } catch (err) {
    logger.warn(`[Drop2027Campaign] Aviso ao ler ${SENT_COLLECTION}: ${err.message}`);
  }
  return keys;
}

export async function markPhoneSent({ phone, nome = '', group = 'nao_compraram', origem = 'auto' }) {
  const key = phoneDedupKey(phone);
  if (!key) return;
  memorySentKeys.add(key);
  try {
    await pb.collection(SENT_COLLECTION).create({
      phone_key: key,
      phone,
      nome: String(nome || '').slice(0, 120),
      grupo: group,
      origem,
      sent_at: new Date().toISOString(),
    }, { $autoCancel: false });
  } catch {
    /* unique index já existe ou tabela indisponível — ignora com segurança */
  }
}

export async function collectAllDrop2027Contacts() {
  const [pedidos, users, liaConversas, contactMessages] = await Promise.all([
    pb.collection('pedidos').getFullList({
      fields: 'id,status,cliente_nome,nome_cliente,cliente_telefone,cliente_email,user_id,created',
      $autoCancel: false,
    }).catch(() => []),
    pb.collection('users').getFullList({
      fields: 'id,name,nome,email,whatsapp,telefone,phone,created',
      $autoCancel: false,
    }).catch(() => []),
    pb.collection('lia_conversas').getFullList({
      fields: 'id,session_id,canal,cliente_nome,created',
      $autoCancel: false,
    }).catch(() => []),
    pb.collection('contact_messages').getFullList({
      fields: 'id,name,phone,email,created',
      $autoCancel: false,
    }).catch(() => []),
  ]);

  const paidUserIds = new Set();
  const paidEmails = new Set();
  const paidPhoneKeys = new Set();
  const compraramMap = new Map();

  // 1. Pedidos pagos -> Grupo 1 (compraram)
  for (const p of pedidos) {
    const st = String(p.status || '').toLowerCase();
    const isPaid = PAID_STATUS_KEYWORDS.some((kw) => st.includes(kw));
    if (!isPaid) continue;
    if (p.user_id) paidUserIds.add(p.user_id);
    if (p.cliente_email) paidEmails.add(String(p.cliente_email).trim().toLowerCase());
    const phone = normalizeBrPhone(p.cliente_telefone);
    if (phone) {
      const key = phoneDedupKey(phone);
      paidPhoneKeys.add(key);
      if (!compraramMap.has(key)) {
        compraramMap.set(key, {
          phone,
          nome: p.cliente_nome || p.nome_cliente || '',
          origem: 'pedido',
          createdAt: p.created || null,
        });
      }
    }
  }

  const naoCompraramMap = new Map();
  const addNonBuyer = (phone, nome, origem, createdAt, email = '', userId = '') => {
    if (!phone) return;
    const key = phoneDedupKey(phone);
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (
      (userId && paidUserIds.has(userId)) ||
      (cleanEmail && paidEmails.has(cleanEmail)) ||
      paidPhoneKeys.has(key)
    ) {
      paidPhoneKeys.add(key);
      if (!compraramMap.has(key)) {
        compraramMap.set(key, { phone, nome, origem, createdAt });
      }
      return;
    }
    if (!naoCompraramMap.has(key)) {
      naoCompraramMap.set(key, { phone, nome, origem, createdAt });
    } else if (!naoCompraramMap.get(key).nome && nome) {
      naoCompraramMap.get(key).nome = nome;
    }
  };

  // 2. Usuários cadastrados no site
  for (const u of users) {
    addNonBuyer(
      normalizeBrPhone(u.whatsapp || u.telefone || u.phone),
      u.name || u.nome || '',
      'user',
      u.created || null,
      u.email,
      u.id
    );
  }

  // 3. Contatos do WhatsApp registrados pela Lia (lia_conversas)
  for (const c of liaConversas) {
    const phone = normalizeBrPhone(c.session_id);
    if (!phone) continue;
    addNonBuyer(phone, c.cliente_nome || '', 'whatsapp_lia', c.created || null);
  }

  // 4. Leads capturados no Chat da Lia / Formulário de Contato (contact_messages)
  for (const m of contactMessages) {
    const phone = normalizeBrPhone(m.phone);
    if (!phone) continue;
    addNonBuyer(phone, m.name || '', 'chat_lia', m.created || null, m.email);
  }

  return {
    compraram: Array.from(compraramMap.values()),
    naoCompraram: Array.from(naoCompraramMap.values()),
  };
}

function isBusinessHoursBRT(now = new Date()) {
  const brtHour = (now.getUTCHours() - 3 + 24) % 24;
  return brtHour >= BUSINESS_START_HOUR_BRT && brtHour < BUSINESS_END_HOUR_BRT;
}

export async function runAutoCampaignCycle() {
  if (process.env.DROP_2027_AUTO_CAMPAIGN !== 'true') return { skipped: true, reason: 'disabled' };
  if (drop2027DispatchState.running || drop2027DispatchState.autoRunning) {
    return { skipped: true, reason: 'already_running' };
  }
  if (!isBusinessHoursBRT()) {
    return { skipped: true, reason: 'outside_business_hours' };
  }

  const connected = await isWhatsAppConnected();
  if (!connected) {
    return { skipped: true, reason: 'whatsapp_disconnected' };
  }

  drop2027DispatchState.autoRunning = true;
  drop2027DispatchState.lastAutoTickAt = new Date().toISOString();
  let sentCount = 0;

  try {
    const [sentKeys, { compraram, naoCompraram }] = await Promise.all([
      loadSentKeys(),
      collectAllDrop2027Contacts(),
    ]);

    const nowMs = Date.now();
    const isPastGrace = (item) => {
      if (!item.createdAt) return true;
      const t = Date.parse(item.createdAt);
      return Number.isNaN(t) || (nowMs - t) >= NEW_CONTACT_GRACE_MS;
    };

    const queue = [
      ...compraram.map((c) => ({ ...c, group: 'compraram' })),
      ...naoCompraram.map((c) => ({ ...c, group: 'nao_compraram' })),
    ].filter((c) => !sentKeys.has(phoneDedupKey(c.phone)) && isPastGrace(c));

    if (queue.length === 0) return { skipped: false, sent: 0 };

    const batch = queue.slice(0, MAX_SENDS_PER_AUTO_CYCLE);
    logger.info(`[Drop2027Auto] Iniciando ciclo automático para ${batch.length} novo(s) contato(s) (fila total: ${queue.length}).`);

    for (let i = 0; i < batch.length; i++) {
      if (process.env.DROP_2027_AUTO_CAMPAIGN !== 'true' || !drop2027DispatchState.schedulerActive) {
        logger.info('[Drop2027Auto] Disparo interrompido imediatamente.');
        break;
      }
      if (i > 0 && !(await isWhatsAppConnected())) {
        logger.warn('[Drop2027Auto] WhatsApp desconectou no meio do ciclo. Pausando.');
        break;
      }
      const item = batch[i];
      const caption = buildDrop2027Message(item.group, item.nome);
      const r = await sendWhatsAppVideo(item.phone, caption);
      if (r.ok) {
        sentCount += 1;
        await markPhoneSent(item);
      } else {
        logger.warn(`[Drop2027Auto] Falha ao enviar para final ${item.phone.slice(-4)}: ${r.error}`);
      }
      if (i < batch.length - 1) {
        const delayMs = 35000 + Math.floor(Math.random() * 25000); // 35s–60s humano
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    logger.info(`[Drop2027Auto] Ciclo concluído: ${sentCount}/${batch.length} enviados.`);
    return { skipped: false, sent: sentCount, queuedRemaining: Math.max(0, queue.length - batch.length) };
  } catch (err) {
    logger.error(`[Drop2027Auto] Erro no ciclo automático: ${err.message}`);
    return { skipped: false, error: err.message };
  } finally {
    drop2027DispatchState.autoRunning = false;
  }
}

export const drop2027CampaignService = {
  start() {
    if (schedulerTimer || process.env.NODE_ENV === 'test') return;
    if (process.env.DROP_2027_AUTO_CAMPAIGN !== 'true') {
      logger.info('[Drop2027Auto] Agendador automático pausado (exige DROP_2027_AUTO_CAMPAIGN=true para ativar).');
      return;
    }
    drop2027DispatchState.schedulerActive = true;
    logger.info('[Drop2027Auto] Agendador diário ativo (09h–20h BRT, novos contatos WhatsApp + Chat da Lia + Site).');
    // Primeiro tick 3 minutos após o boot para dar tempo ao PocketBase e WhatsApp Bot
    setTimeout(() => {
      runAutoCampaignCycle().catch(() => null);
    }, 3 * 60 * 1000);
    schedulerTimer = setInterval(() => {
      runAutoCampaignCycle().catch(() => null);
    }, AUTO_POLL_INTERVAL_MS);
  },
  stop() {
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    drop2027DispatchState.schedulerActive = false;
  },
};
