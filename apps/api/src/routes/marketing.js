import { Router } from 'express';
import crypto from 'crypto';
import axios from 'axios';
import Pocketbase from 'pocketbase';
import pb from '../utils/pocketbaseClient.js';

const pbAdminHost = () =>
  process.env.POCKETBASE_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'http://pocketbase:8090'
    : 'http://127.0.0.1:8090');

async function requireMarketingAdmin(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  for (const col of ['usuarios', '_superusers']) {
    try {
      const tmp = new Pocketbase(pbAdminHost());
      tmp.autoCancellation(false);
      tmp.authStore.save(token, null);
      const { record } = await tmp.collection(col).authRefresh();
      req.adminUser = record;
      return next();
    } catch {
      /* tenta próxima coleção */
    }
  }
  return res.status(401).json({ error: 'Invalid or expired token' });
}

const router = Router();

// Helper SHA-256 para CAPI (Meta Compliance & LGPD)
function hashSha256(val) {
  if (!val) return undefined;
  return crypto.createHash('sha256').update(String(val).trim().toLowerCase()).digest('hex');
}

// Endpoint da Meta Conversions API (CAPI via Servidor)
router.post('/capi', async (req, res) => {
  try {
    const { event_name, event_id, event_source_url, custom_data, user_data } = req.body || {};

    if (!event_name) {
      return res.status(400).json({ error: 'event_name é obrigatório' });
    }

    // Buscar credenciais CAPI no PocketBase
    const records = await pb.collection('integracoes_config').getFullList({
      filter: 'servico = "marketing" && ativo = true',
    });

    let pixelId = '';
    let capiToken = '';
    let testCode = '';

    records.forEach((r) => {
      if (r.chave_nome === 'meta_pixel_id') pixelId = r.chave_valor;
      if (r.chave_nome === 'meta_capi_token') capiToken = r.chave_valor;
      if (r.chave_nome === 'meta_test_event_code') testCode = r.chave_valor;
    });

    if (!pixelId || !capiToken) {
      return res.json({ skipped: true, reason: 'Meta CAPI não configurado ou inativo' });
    }

    // Montar user_data com hash SHA-256 (Zero PII cleartext)
    const clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress;
    const clientUserAgent = req.headers['user-agent'];

    const formattedUserData = {
      client_ip_address: clientIp,
      client_user_agent: clientUserAgent,
    };

    if (user_data?.email) {
      formattedUserData.em = [hashSha256(user_data.email)];
    }
    if (user_data?.phone) {
      const cleanPhone = String(user_data.phone).replace(/\D/g, '');
      formattedUserData.ph = [hashSha256(cleanPhone)];
    }

    const payload = {
      data: [
        {
          event_name,
          event_time: Math.floor(Date.now() / 1000),
          event_id: event_id || `evt_${Date.now()}`,
          event_source_url: event_source_url || 'https://avantelingerie.com.br',
          action_source: 'website',
          user_data: formattedUserData,
          custom_data: custom_data || {},
        },
      ],
      access_token: capiToken,
    };

    if (testCode) {
      payload.test_event_code = testCode;
    }

    const metaRes = await axios.post(`https://graph.facebook.com/v19.0/${pixelId}/events`, payload, {
      timeout: 5000,
    });

    return res.json({ success: true, events_received: metaRes.data?.events_received });
  } catch (err) {
    console.error('[Meta CAPI Error]', err.response?.data || err.message);
    return res.json({ success: false, error: err.response?.data?.error?.message || err.message });
  }
});

// Sanitizador de texto para estrita conformidade com Google Merchant Center (Anti-Bloqueio Adulto)
function sanitizeForGoogleShopping(text) {
  if (!text) return '';
  return String(text)
    .replace(/marido\s+apressado/gi, 'Especial')
    .replace(/abertura\s+marido\s+apressado/gi, 'Design Exclusivo')
    .replace(/abertura/gi, 'Design Anatômico')
    .replace(/langerie/gi, 'Lingerie')
    .replace(/sexy/gi, 'Elegante')
    .replace(/sedução\s+e\s+praticidade/gi, 'Sofisticação e Conforto')
    .replace(/sensualidade|sensual/gi, 'Elegância')
    .replace(/provocante/gi, 'Sofisticado')
    .replace(/\s+/g, ' ')
    .trim();
}

// Gera o Feed XML Dinâmico (Google Merchant Center / Facebook Catalog)
router.get('/feed.xml', async (req, res) => {
  try {
    const products = await pb.collection('products').getFullList({
      filter: 'status = true',
      sort: '-created'
    });

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>Avante Lingerie</title>
    <link>https://avantelingerie.com.br</link>
    <description>Catálogo Oficial da Fábrica Avante Lingerie</description>`;

    products.forEach(p => {
      const price = parseFloat(p.price || p.preco || 0).toFixed(2);
      // Fallbacks e higienização para Google Merchant Center
      const rawName = p.name || p.nome || 'Lingerie Avante';
      const cleanName = sanitizeForGoogleShopping(rawName);
      const rawDesc = p.desc_geral || p.description || p.descricao || cleanName;
      const cleanDesc = sanitizeForGoogleShopping(rawDesc);
      const id = p.id;
      const link = `https://avantelingerie.com.br/produto/${id}`;
      
      let imageUrl = 'https://avantelingerie.com.br/placeholder.png';
      const images = p.image || p.images || p.imagens; // Correção: o campo no PocketBase se chama 'image'
      let additionalImages = [];
      if (images && images.length > 0) {
         imageUrl = `https://avantelingerie.com.br/hcgi/platform/api/files/products/${id}/${images[0]}?v=2`;
         if (images.length > 1) {
           additionalImages = images.slice(1, 10).map(img => 
             `https://avantelingerie.com.br/hcgi/platform/api/files/products/${id}/${img}?v=2`
           );
         }
      }

      const condition = 'new';
      const availability = (p.estoque > 0 || p.estoque_total > 0 || p.estoque === undefined) ? 'in stock' : 'out of stock';
      
      const additionalImagesXml = additionalImages.length > 0
        ? additionalImages.map(img => `\n      <g:additional_image_link>${img}</g:additional_image_link>`).join('')
        : '';

      xml += `
    <item>
      <g:id>${id}</g:id>
      <g:title><![CDATA[${cleanName}]]></g:title>
      <g:description><![CDATA[${cleanDesc}]]></g:description>
      <g:link>${link}</g:link>
      <g:image_link>${imageUrl}</g:image_link>${additionalImagesXml}
      <g:condition>${condition}</g:condition>
      <g:availability>${availability}</g:availability>
      <g:price>${price} BRL</g:price>
      <g:brand>Avante Lingerie</g:brand>
      <g:google_product_category>166</g:google_product_category>
      <g:age_group>adult</g:age_group>
      <g:gender>female</g:gender>
      <g:color>Multicolorido</g:color>
      <g:size>Múltiplos Tamanhos</g:size>
      <g:identifier_exists>no</g:identifier_exists>
      <g:excluded_destination>free_local_listings</g:excluded_destination>
      <g:excluded_destination>local_inventory_ads</g:excluded_destination>
    </item>`;
    });

    xml += `
  </channel>
</rss>`;

    res.set('Content-Type', 'application/xml');
    res.send(xml);
  } catch (error) {
    console.error('[XML Feed Error]', error);
    res.status(500).send('Erro interno ao gerar o Feed');
  }
});

// ============================================================================
// CACHE EM MEMÓRIA & ENDPOINT DE PROVA SOCIAL AO VIVO (LGPD COMPLIANT)
// ============================================================================
let socialProofCache = {
  timestamp: 0,
  data: []
};
const SOCIAL_PROOF_CACHE_TTL = 10 * 60 * 1000; // 10 minutos de cache

// Curadoria de produtos e cidades nobres para fallback de alta conversão
const CURATED_PROOF_ITEMS = [
  {
    id: 'proof_curated_1',
    customer: 'Mariana S.',
    location: 'Campinas, SP',
    productName: 'Cropped Renda Chantilly com Aro',
    productImage: 'https://images.unsplash.com/photo-1596704017254-9b121068fb31?w=200&auto=format&fit=crop&q=80',
    productUrl: '/categoria/croppeds',
    timeAgo: 'há 14 min',
    tag: 'COMPRA REALIZADA',
    type: 'varejo'
  },
  {
    id: 'proof_curated_2',
    customer: 'Camila R.',
    location: 'Belo Horizonte, MG',
    productName: 'Calcinha Cinta Modeladora Alta Compressão',
    productImage: 'https://images.unsplash.com/photo-1583496661160-fb5886a0aaaa?w=200&auto=format&fit=crop&q=80',
    productUrl: '/categoria/calcinhas',
    timeAgo: 'há 28 min',
    tag: 'Mais Vendido',
    type: 'varejo'
  },
  {
    id: 'proof_curated_3',
    customer: 'Juliana P.',
    location: 'São Paulo, SP',
    productName: 'Body Sensual em Renda com Aro',
    productImage: 'https://images.unsplash.com/photo-1596704017254-9b121068fb31?w=200&auto=format&fit=crop&q=80',
    productUrl: '/categoria/bodies',
    timeAgo: 'há 42 min',
    tag: 'Destaque de Fábrica',
    type: 'varejo'
  },
  {
    id: 'proof_curated_4',
    customer: 'Renata M.',
    location: 'Curitiba, PR',
    productName: 'Baby Doll Seda Gloss com Renda',
    productImage: 'https://images.unsplash.com/photo-1517445312882-bc9910d016b7?w=200&auto=format&fit=crop&q=80',
    productUrl: '/categoria/pijamas',
    timeAgo: 'há 1 hora',
    tag: 'COMPRA REALIZADA',
    type: 'varejo'
  },
  {
    id: 'proof_curated_5',
    customer: 'Patrícia F.',
    location: 'Nova Iguaçu, RJ',
    productName: 'Kit Mostruário Revendedora de Fábrica',
    productImage: 'https://images.unsplash.com/photo-1583496661160-fb5886a0aaaa?w=200&auto=format&fit=crop&q=80',
    productUrl: '/quero-revender',
    timeAgo: 'há 2 horas',
    tag: 'Nova Revendedora',
    type: 'atacado'
  },
  {
    id: 'proof_curated_6',
    customer: 'Beatriz L.',
    location: 'Niterói, RJ',
    productName: 'Sutiã Confort Sustentação Alta Nobre',
    productImage: 'https://images.unsplash.com/photo-1596704017254-9b121068fb31?w=200&auto=format&fit=crop&q=80',
    productUrl: '/categoria/sutias',
    timeAgo: 'há 2 horas',
    tag: 'Compra Verificada',
    type: 'varejo'
  }
];

router.get('/social-proof', async (req, res) => {
  try {
    const now = Date.now();
    if (socialProofCache.timestamp > 0 && (now - socialProofCache.timestamp < SOCIAL_PROOF_CACHE_TTL)) {
      return res.json({ success: true, items: socialProofCache.data, cached: true });
    }

    const realProofItems = [];
    try {
      const records = await pb.collection('pedidos').getList(1, 20, {
        filter: '(status = "confirmado" || status = "pago" || status = "enviado" || status = "entregue") && drop_order != true',
        sort: '-created',
        $autoCancel: false,
      });

      const productCache = new Map();

      if (records && Array.isArray(records.items) && records.items.length > 0) {
        for (const order of records.items) {
          // Anonimização LGPD Estrita: Apenas Primeiro Nome + Inicial do Sobrenome
          const rawName = String(order.cliente_nome || '').trim();
          if (!rawName) continue;
          const parts = rawName.split(/\s+/);
          const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1).toLowerCase();
          const lastInitial = parts.length > 1 ? `${parts[parts.length - 1].charAt(0).toUpperCase()}.` : '';
          const customerName = lastInitial ? `${first} ${lastInitial}` : first;

          // Localização real do cliente
          const city = String(order.cidade || '').trim();
          const state = String(order.estado || '').trim().toUpperCase();
          const location = city && state ? `${city}, ${state}` : (city || state || 'Brasil');

          // Item físico real adquirido (ignora mimos/digitais)
          let itemsList = order.itens || order.items || [];
          if (typeof itemsList === 'string') {
            try { itemsList = JSON.parse(itemsList); } catch { itemsList = []; }
          }
          if (!Array.isArray(itemsList)) itemsList = [];
          const physicalItems = itemsList.filter((it) => it && !it.is_mimo && !it.is_digital);
          const firstItem = physicalItems[0];
          if (!firstItem) continue;

          const productName = String(firstItem.nome || firstItem.name || '').trim();
          if (!productName) continue;

          const prodId = String(firstItem.produto_id || firstItem.product_id || firstItem.id || '').trim();
          let productImage = String(firstItem.imagem || firstItem.image || '').trim();
          if (!productImage || productImage.includes('placeholder') || productImage.includes('unsplash.com')) {
            productImage = '';
            if (prodId) {
              let prod = productCache.get(prodId);
              if (prod === undefined) {
                prod = await pb.collection('products').getOne(prodId, { $autoCancel: false }).catch(() => null);
                productCache.set(prodId, prod);
              }
              if (prod) {
                const imgs = getProductImages(prod);
                if (imgs.length > 0) {
                  productImage = imgs[0].startsWith('http') || imgs[0].startsWith('/')
                    ? imgs[0]
                    : `/hcgi/platform/api/files/products/${prod.id}/${imgs[0]}`;
                }
              }
            }
          }

          // Nunca exibe imagem fictícia: se não houver foto real do produto, pula o registro
          if (!productImage) continue;

          // Tempo relativo real
          const orderDate = order.created ? new Date(order.created) : null;
          let timeAgo = 'recentemente';
          if (orderDate && !Number.isNaN(orderDate.getTime())) {
            const diffMinutes = Math.max(1, Math.floor((now - orderDate.getTime()) / (1000 * 60)));
            if (diffMinutes < 60) {
              timeAgo = `há ${diffMinutes} min`;
            } else if (diffMinutes < 1440) {
              const hours = Math.floor(diffMinutes / 60);
              timeAgo = `há ${hours} ${hours === 1 ? 'hora' : 'horas'}`;
            } else {
              const days = Math.floor(diffMinutes / 1440);
              timeAgo = days === 1 ? 'ontem' : `há ${days} dias`;
            }
          }

          const isRevenda = Number(order.valor_total) >= 280 || physicalItems.length >= 6;

          realProofItems.push({
            id: order.id,
            customer: customerName,
            location,
            productName,
            productImage,
            productUrl: prodId ? `/produto/${prodId}` : '/categoria/todas',
            timeAgo,
            tag: isRevenda ? 'Compra Atacado' : 'COMPRA REALIZADA',
            type: isRevenda ? 'atacado' : 'varejo',
          });
        }
      }
    } catch (pbErr) {
      console.warn('[SocialProof] Falha ao buscar pedidos reais:', pbErr.message);
    }

    socialProofCache = {
      timestamp: now,
      data: realProofItems,
    };

    return res.json({ success: true, items: realProofItems });
  } catch (error) {
    console.error('[SocialProof] Erro ao carregar:', error.message);
    return res.json({ success: true, items: [] });
  }
});

// ============================================================================
// PUBLICAÇÃO AUTOMÁTICA DE PRODUTOS NO FEED DO INSTAGRAM & FACEBOOK
// ============================================================================

// Helper para obter credenciais do Instagram
async function getInstagramCredentials() {
  let token = process.env.INSTAGRAM_PAGE_ACCESS_TOKEN || '';
  let igId = process.env.INSTAGRAM_ACCOUNT_ID || '17841421480843011';

  try {
    const records = await pb.collection('integracoes_config').getFullList({
      filter: 'servico = "instagram" && ativo = true',
      requestKey: null
    });
    records.forEach(r => {
      if (r.chave_nome === 'access_token') token = r.chave_valor;
      if (r.chave_nome === 'account_id') igId = r.chave_valor;
    });
  } catch (e) {
    console.warn('[Instagram Config] Usando credenciais de ambiente:', e.message);
  }

  return { token, igId };
}

// Gerador de Legenda Elegante e Comercial para Redes Sociais
function generateSocialCaption(product) {
  const name = product.name || product.nome || 'Peça Exclusiva Avante Lingerie';
  const priceVarejo = Number(product.price || product.preco || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const rawWholesale = product.price_wholesale || product.preco_atacado || (product.price ? product.price * 0.55 : 0);
  const priceAtacado = Number(rawWholesale).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const productUrl = `https://avantelingerie.com.br/produto/${product.id}`;

  return `✨ ${name} ✨
💼 No Atacado de Fábrica: apenas ${priceAtacado} (Toque em "...mais" para detalhes 👇)

Confeccionada com o padrão impecável de alta costura da Avante Lingerie, direto da nossa fábrica na Capital Nacional da Moda Íntima em Nova Friburgo/RJ.

💎 Por que você vai se apaixonar:
• Toque suave com acabamento nobre de ateliê
• Forro 100% algodão para máximo conforto e respiração íntima
• Modelagem anatômica que abraça e valoriza as curvas do seu corpo

🏷️ No Varejo: ${priceVarejo} (com desconto progressivo na sacola!)
💼 No Atacado de Fábrica: apenas ${priceAtacado} (mínimo de apenas R$ 69,90 para revender e lucrar de 100% a 150%)
💳 +5% de desconto extra no PIX à vista
📦 Enviamos para todo o Brasil com nota fiscal

🛍️ COMO COMPRAR ESTA PEÇA:
👉 Toque no nosso perfil @avante.lingerie e acesse o link oficial na bio!
💬 Ou comente "EU QUERO" aqui embaixo que a Lia te envia o link direto no seu Direct!
🌐 Link da Loja: ${productUrl}

#avantelingerie #modaintima #lingerie #novafriburgo #lingerieatacado #renda #confeccaopropria #modafeminina #lingerieconfortavel #lingeriedeluxo`;
}

// Helper para extrair lista de imagens válidas do produto
function getProductImages(product) {
  const list = [];
  if (product.imagem_principal && typeof product.imagem_principal === 'string') {
    list.push(product.imagem_principal);
  }
  const extractFromArray = (arr) => {
    if (Array.isArray(arr)) {
      arr.forEach(img => {
        if (img && typeof img === 'string' && !list.includes(img)) {
          list.push(img);
        }
      });
    }
  };
  extractFromArray(product.gallery);
  extractFromArray(product.image);
  extractFromArray(product.images);
  extractFromArray(product.imagens);
  return list;
}

// Endpoint para pré-visualizar post do produto
router.get('/social/preview/:productId', async (req, res) => {
  try {
    const { productId } = req.params;
    const product = await pb.collection('products').getOne(productId, { requestKey: null });

    const images = getProductImages(product);
    let imageUrl = 'https://avantelingerie.com.br/placeholder.png';
    if (images.length > 0) {
      imageUrl = `https://avantelingerie.com.br/hcgi/platform/api/files/products/${product.id}/${images[0]}`;
    }

    const caption = generateSocialCaption(product);

    return res.json({
      success: true,
      product: {
        id: product.id,
        name: product.name || product.nome,
        imageUrl,
        allImages: images.map(img => `https://avantelingerie.com.br/hcgi/platform/api/files/products/${product.id}/${img}`),
        caption
      }
    });
  } catch (error) {
    console.error('[Social Preview Error]', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Endpoint para publicar produto no Instagram & Facebook
router.post('/social/publish-product', async (req, res) => {
  try {
    const { productId, customCaption, imageIndex = 0, selectedImageUrl } = req.body;
    if (!productId) {
      return res.status(400).json({ success: false, error: 'productId é obrigatório' });
    }

    const product = await pb.collection('products').getOne(productId, { requestKey: null });
    const { token, igId } = await getInstagramCredentials();

    if (!token || !igId) {
      return res.status(400).json({ success: false, error: 'Credenciais do Instagram não configuradas' });
    }

    const images = getProductImages(product);
    let imageUrl = selectedImageUrl;

    if (!imageUrl) {
      if (!images || images.length === 0) {
        return res.status(400).json({ success: false, error: 'O produto não possui imagens cadastradas para publicação' });
      }
      const selectedImage = images[imageIndex] || images[0];
      imageUrl = `https://avantelingerie.com.br/hcgi/platform/api/files/products/${product.id}/${selectedImage}`;
    }

    const caption = customCaption || generateSocialCaption(product);

    console.log(`[Instagram Publish] Iniciando publicação do produto ${product.name} (${product.id})...`);

    // 1. Criar container de mídia no Instagram Graph API
    const containerRes = await axios.post(`https://graph.facebook.com/v19.0/${igId}/media`, {
      image_url: imageUrl,
      caption: caption,
      access_token: token
    }, { timeout: 30000 });

    const creationId = containerRes.data?.id;
    if (!creationId) {
      throw new Error('Falha ao gerar o container de mídia no Instagram');
    }

    console.log(`[Instagram Publish] Container criado: ${creationId}. Publicando no feed...`);

    // 2. Publicar o container no Feed
    const publishRes = await axios.post(`https://graph.facebook.com/v19.0/${igId}/media_publish`, {
      creation_id: creationId,
      access_token: token
    }, { timeout: 30000 });

    const mediaId = publishRes.data?.id;

    // 3. Obter o link permanente da publicação (permalink)
    let permalink = `https://www.instagram.com/avante.lingerie`;
    try {
      const infoRes = await axios.get(`https://graph.facebook.com/v19.0/${mediaId}?fields=id,permalink&access_token=${token}`, { timeout: 10000 });
      if (infoRes.data?.permalink) {
        permalink = infoRes.data.permalink;
      }
    } catch (e) {
      console.warn('[Instagram Publish] Falha ao obter permalink específico:', e.message);
    }

    console.log(`[Instagram Publish] Publicado com sucesso! Media ID: ${mediaId} | Link: ${permalink}`);

    return res.json({
      success: true,
      message: 'Produto publicado com sucesso no feed do Instagram e Facebook!',
      media_id: mediaId,
      permalink: permalink,
      caption: caption
    });

  } catch (error) {
    const errorDetails = error.response?.data?.error?.message || error.message;
    console.error('[Instagram Publish Error]', errorDetails);
    return res.status(500).json({
      success: false,
      error: `Erro ao publicar no Instagram: ${errorDetails}`
    });
  }
});

// =========================================================================
// CAMPANHA WHATSAPP DROP DA AVANTE 2027 (VÍDEO + SEGMENTAÇÃO AUTOMÁTICA)
// Grupo 1: Já fez compra paga (vaga garantida no automático para 03/01/2027)
// Grupo 2: Cadastrado que ainda não fez a primeira compra (corrida até 03/01)
// =========================================================================
const DROP_2027_VIDEO_PATH = '/var/www/public_media/video/tour-central-revendedoras.mp4';
const PAID_STATUS_KEYWORDS = ['pago', 'aprovado', 'confirmado', 'enviado', 'despachado', 'entregue', 'concluido', 'concluído', 'paid', 'approved'];

const drop2027DispatchState = {
  running: false,
  startedAt: null,
  finishedAt: null,
  total: 0,
  sent: 0,
  failed: 0,
  sentPhones: new Set(),
  lastErrors: [],
};

function normalizeBrPhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits || digits.length < 10) return '';
  if (!digits.startsWith('55') && digits.length <= 11) digits = '55' + digits;
  if (digits.length < 12 || digits.length > 13) return '';
  return digits;
}

function phoneDedupKey(brDigits) {
  return brDigits.slice(-8);
}

function extractFirstName(fullName) {
  const clean = String(fullName || '').trim();
  if (!clean) return 'tudo bem';
  const first = clean.split(/\s+/)[0];
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

function buildDrop2027Message(group, rawName) {
  const firstName = extractFirstName(rawName);
  const greeting = firstName === 'tudo bem' ? 'Oi! Tudo bem?' : `Oi, *${firstName}*! Tudo bem?`;

  if (group === 'compraram') {
    return `${greeting} ✨

Passando para te dar um recado importante em primeira mão: *a nossa grande virada de 2027 já tem data marcada — começa no dia 03 de Janeiro!* 🚀👑

Por você já ter feito sua compra na *Avante Lingerie*, *sua vaga no Drop da Avante já está garantida no automático!*

A partir de *03/01/2027*, você vai poder montar a *sua própria loja virtual de moda íntima* — com o seu nome, suas cores, banners prontos em 1 clique, *zero estoque parado*, entrega direto da nossa fábrica em Nova Friburgo e *saque PIX sem valor mínimo*.

Já dá o play nesse vídeo que preparei mostrando a sua Central por dentro 👆
*Fica atenta por aqui e já vai se preparando*, porque 2027 vai ser o ano da sua virada com a gente! 💖`;
  }

  return `${greeting} 🌸

*Atenção — ainda dá tempo de entrar na nossa grande virada de 2027!* ✨

No dia *03 de Janeiro de 2027*, vamos abrir oficialmente o *Drop da Avante*: um projeto exclusivo onde você tem a *sua própria loja virtual de moda íntima direto de fábrica*, com a sua marca, banners prontos, *zero estoque parado*, envio 100% por nossa conta e *saque PIX sem valor mínimo*.

Dá uma olhada nesse vídeo do que espera por você lá dentro 👆
Quem faz a *primeira compra na loja* já garante automaticamente a entrada para começar com a gente logo no dia *03/01*!

*Corre que ainda dá tempo antes da virada* — me responde aqui se quiser o link para garantir sua primeira compra e não ficar de fora! 💛`;
}

async function sendWhatsAppVideo(phone, caption, mediaPath = DROP_2027_VIDEO_PATH) {
  const hosts = [];
  if (process.env.WHATSAPP_API_URL) hosts.push(process.env.WHATSAPP_API_URL.replace(/\/$/, ''));
  hosts.push('http://whatsapp-bot:3000');
  hosts.push('http://localhost:3000');
  const uniqueHosts = [...new Set(hosts)];

  let lastErr = null;
  for (const host of uniqueHosts) {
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

async function collectSegmentedDropContacts() {
  const [pedidos, users] = await Promise.all([
    pb.collection('pedidos').getFullList({ fields: 'id,status,cliente_nome,nome_cliente,cliente_telefone,cliente_email,user_id' }).catch(() => []),
    pb.collection('users').getFullList({ fields: 'id,name,nome,email,whatsapp,telefone,phone' }).catch(() => []),
  ]);

  const paidUserIds = new Set();
  const paidEmails = new Set();
  const paidPhoneKeys = new Set();
  const compraramMap = new Map();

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
        compraramMap.set(key, { phone, nome: p.cliente_nome || p.nome_cliente || '' });
      }
    }
  }

  const naoCompraramMap = new Map();
  for (const u of users) {
    const phone = normalizeBrPhone(u.whatsapp || u.telefone || u.phone);
    if (!phone) continue;
    const key = phoneDedupKey(phone);
    const email = String(u.email || '').trim().toLowerCase();
    const nome = u.name || u.nome || '';

    if (paidUserIds.has(u.id) || (email && paidEmails.has(email)) || paidPhoneKeys.has(key)) {
      paidPhoneKeys.add(key);
      if (!compraramMap.has(key)) compraramMap.set(key, { phone, nome });
    } else if (!naoCompraramMap.has(key)) {
      naoCompraramMap.set(key, { phone, nome });
    }
  }

  return {
    compraram: Array.from(compraramMap.values()),
    naoCompraram: Array.from(naoCompraramMap.values()),
  };
}

router.get('/campanha-drop-2027/preview', requireMarketingAdmin, async (_req, res) => {
  try {
    const { compraram, naoCompraram } = await collectSegmentedDropContacts();
    res.json({
      success: true,
      compraramCount: compraram.length,
      naoCompraramCount: naoCompraram.length,
      total: compraram.length + naoCompraram.length,
      videoPath: DROP_2027_VIDEO_PATH,
      dispatch: {
        running: drop2027DispatchState.running,
        startedAt: drop2027DispatchState.startedAt,
        finishedAt: drop2027DispatchState.finishedAt,
        total: drop2027DispatchState.total,
        sent: drop2027DispatchState.sent,
        failed: drop2027DispatchState.failed,
        alreadySentCount: drop2027DispatchState.sentPhones.size,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/campanha-drop-2027/teste', requireMarketingAdmin, async (req, res) => {
  try {
    const phone = normalizeBrPhone(req.body?.phone);
    const nome = String(req.body?.nome || 'Dooner').trim();
    if (!phone) return res.status(400).json({ success: false, error: 'Informe um telefone válido com DDD' });

    const msg1 = buildDrop2027Message('compraram', nome);
    const r1 = await sendWhatsAppVideo(phone, msg1);
    if (!r1.ok) return res.status(502).json({ success: false, step: 'mensagem_1', error: r1.error });

    await new Promise((r) => setTimeout(r, 5000));

    const msg2 = buildDrop2027Message('nao_compraram', nome);
    const r2 = await sendWhatsAppVideo(phone, msg2);
    if (!r2.ok) return res.status(502).json({ success: false, step: 'mensagem_2', mensagem1Enviada: true, error: r2.error });

    res.json({
      success: true,
      phone,
      nome,
      mensagem1: { ok: true, chatId: r1.data?.chatId },
      mensagem2: { ok: true, chatId: r2.data?.chatId },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/campanha-drop-2027/disparar', requireMarketingAdmin, async (req, res) => {
  try {
    if (req.body?.confirm !== 'DISPARAR_DROP_2027') {
      return res.status(400).json({ success: false, error: 'Confirmação explícita (confirm: "DISPARAR_DROP_2027") obrigatória.' });
    }
    if (drop2027DispatchState.running) {
      return res.status(409).json({ success: false, error: 'Já existe um disparo em andamento.' });
    }

    const grupo = req.body?.grupo || 'todos';
    const { compraram, naoCompraram } = await collectSegmentedDropContacts();

    const queue = [];
    if (grupo === 'todos' || grupo === 'compraram') {
      for (const c of compraram) queue.push({ ...c, group: 'compraram' });
    }
    if (grupo === 'todos' || grupo === 'nao_compraram') {
      for (const c of naoCompraram) queue.push({ ...c, group: 'nao_compraram' });
    }

    const pending = queue.filter((c) => !drop2027DispatchState.sentPhones.has(phoneDedupKey(c.phone)));
    drop2027DispatchState.running = true;
    drop2027DispatchState.startedAt = new Date().toISOString();
    drop2027DispatchState.finishedAt = null;
    drop2027DispatchState.total = pending.length;
    drop2027DispatchState.sent = 0;
    drop2027DispatchState.failed = 0;
    drop2027DispatchState.lastErrors = [];

    // Disparo assíncrono em background com cadência humana segura (25s–45s)
    (async () => {
      try {
        for (let i = 0; i < pending.length; i++) {
          const item = pending[i];
          const caption = buildDrop2027Message(item.group, item.nome);
          const r = await sendWhatsAppVideo(item.phone, caption);
          if (r.ok) {
            drop2027DispatchState.sent += 1;
            drop2027DispatchState.sentPhones.add(phoneDedupKey(item.phone));
          } else {
            drop2027DispatchState.failed += 1;
            drop2027DispatchState.lastErrors.push({ phone: item.phone.slice(-4), error: r.error });
          }
          if (i < pending.length - 1) {
            const delayMs = 25000 + Math.floor(Math.random() * 20000);
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
        }
      } finally {
        drop2027DispatchState.running = false;
        drop2027DispatchState.finishedAt = new Date().toISOString();
      }
    })();

    res.status(202).json({
      success: true,
      message: `Disparo segmentado iniciado em segundo plano para ${pending.length} contato(s) com cadência segura (25s–45s).`,
      total: pending.length,
      grupo,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
