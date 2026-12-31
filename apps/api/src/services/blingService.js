import axios from 'axios';
import pb from '../utils/pocketbaseClient.js';
import logger from '../utils/logger.js';
import { getBlingToken } from '../utils/blingTokenManager.js';
import { resolveBlingIePayload } from '../utils/documentUtils.js';

function isValidCPF(cpf) {
  cpf = (cpf || '').replace(/\D/g, '');
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  let sum = 0, rest;
  for (let i = 1; i <= 9; i++) sum += parseInt(cpf.substring(i - 1, i), 10) * (11 - i);
  rest = (sum * 10) % 11;
  if (rest === 10 || rest === 11) rest = 0;
  if (rest !== parseInt(cpf.substring(9, 10), 10)) return false;
  sum = 0;
  for (let i = 1; i <= 10; i++) sum += parseInt(cpf.substring(i - 1, i), 10) * (12 - i);
  rest = (sum * 10) % 11;
  if (rest === 10 || rest === 11) rest = 0;
  if (rest !== parseInt(cpf.substring(10, 11), 10)) return false;
  return true;
}

function isValidCNPJ(cnpj) {
  cnpj = (cnpj || '').replace(/\D/g, '');
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  let size = cnpj.length - 2;
  let numbers = cnpj.substring(0, size);
  let digits = cnpj.substring(size);
  let sum = 0, pos = size - 7;
  for (let i = size; i >= 1; i--) {
    sum += parseInt(numbers.charAt(size - i), 10) * pos--;
    if (pos < 2) pos = 9;
  }
  let result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (result !== parseInt(digits.charAt(0), 10)) return false;
  size = size + 1;
  numbers = cnpj.substring(0, size);
  sum = 0; pos = size - 7;
  for (let i = size; i >= 1; i--) {
    sum += parseInt(numbers.charAt(size - i), 10) * pos--;
    if (pos < 2) pos = 9;
  }
  result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (result !== parseInt(digits.charAt(1), 10)) return false;
  return true;
}

const getBlingErrorMessage = (error) => {
  if (error.response?.data?.error) {
    const err = error.response.data.error;
    let msg = err.message || '';
    if (err.description) msg += ` (Detalhe: ${err.description})`;
    if (err.fields && Array.isArray(err.fields) && err.fields.length > 0) {
      const fieldErrors = err.fields.map(f => `${f.element || ''}: ${f.msg || ''}`).join(' | ');
      msg += ` [Campos inválidos: ${fieldErrors}]`;
    }
    return msg;
  }
  return error.response?.data ? (typeof error.response.data === 'object' ? JSON.stringify(error.response.data) : String(error.response.data)) : error.message;
};

const getBlingFormaPagamentoId = (metodo) => {
  if (!metodo) return 10033474; // Fallback seguro para PIX
  const m = metodo.toLowerCase();
  if (m === 'pix') return 10033474;
  if (m === 'boleto') return 10033469;
  if (m.includes('debit') || m === 'debito' || m === 'débito') return 10543801;
  if (m.includes('credit') || m === 'cartao' || m === 'cartão') return 10543793;
  return 10033474;
};

// Formata a data garantindo o fuso horário oficial de Brasília (evita que compras após as 21h fiquem com data de amanhã no Bling)
const getBrazilDateString = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
};

// Helper com controle de Rate Limit (máx 3 req/s no Bling) e retry automático para HTTP 429
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

export const normalizeBlingText = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

export const findExactBlingProductBySku = (candidates, sku) => {
  const targetSku = String(sku || '').trim().toUpperCase();
  if (!targetSku || !Array.isArray(candidates)) return null;
  return candidates.find(
    (p) => String(p?.codigo || '').trim().toUpperCase() === targetSku && p?.formato !== 'V'
  ) || null;
};

export const findExactBlingProductByName = (candidates, expectedName) => {
  const targetName = normalizeBlingText(expectedName);
  if (!targetName || !Array.isArray(candidates)) return null;
  return candidates.find(
    (p) => normalizeBlingText(p?.nome) === targetName && p?.formato !== 'V'
  ) || null;
};

export async function executeBlingRequestWithRetry(requestFn, maxRetries = 4) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await delay(350); // Garante que nunca excederemos 3 req/s
      return await requestFn();
    } catch (error) {
      const status = error.response?.status;
      const errCode = error.code;
      const isRateLimit = status === 429 ||
                          error.response?.data?.error?.type === 'TOO_MANY_REQUESTS' ||
                          String(error.response?.data?.error?.message || '').includes('Limite de requisições');
      const isTransient = isRateLimit ||
                          (status >= 500 && status < 600) ||
                          errCode === 'ECONNRESET' ||
                          errCode === 'ETIMEDOUT';

      if (isTransient && attempt < maxRetries) {
        let waitTime = Math.min(1000 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 250), 15000);
        const retryAfterRaw = error.response?.headers?.['retry-after'];
        if (retryAfterRaw) {
          const retryAfterSec = Number(retryAfterRaw);
          if (!Number.isNaN(retryAfterSec) && retryAfterSec > 0) {
            waitTime = Math.min(retryAfterSec * 1000, 15000);
          }
        }
        logger.warn(`[BlingService] Falha transitória (${status || errCode || '429'}) detectada. Aguardando ${waitTime}ms antes da tentativa ${attempt + 1}/${maxRetries}...`);
        await delay(waitTime);
        continue;
      }
      throw error;
    }
  }
}

export const formatPedidoForBling = (pedido, userCpf = '') => {
  const itens = (pedido.itens || []).map((item, idx) => ({
    codigo: item.sku || '',
    descricao: (item.nome || item.name || '').trim(),
    quantidade: Number(item.quantidade || item.quantity || 1),
    valor: Number(item.preco_unitario || item.preco || item.price || 0),
    variacao_id: String(item.variacao_id || item.id || ''),
    cor: item.cor || item.selectedColor || '',
    tamanho: item.tamanho || item.selectedSize || '',
    is_mimo: Boolean(item.is_mimo),
    is_digital: Boolean(item.is_digital),
    indice: idx
  }));

  const freteVal = Number(pedido.valor_frete || pedido.frete_valor || 0);
  const descontoVal = Number(pedido.valor_desconto || pedido.desconto_valor || 0);

  const enderecoStr = pedido.endereco_entrega || '';
  let rua = 'Não informado';
  let numero = 'S/N';
  let bairro = 'Não informado';

  if (enderecoStr) {
    const partes = enderecoStr.split(', ');
    rua = partes[0] || 'Não informado';
    if (partes.length > 1) {
      const numCompBairro = partes[1].split(' - ');
      numero = numCompBairro[0] || 'S/N';
      bairro = partes[2] || (numCompBairro[1] ? numCompBairro[1] : 'Não informado');
    }
  }

  const cep = (pedido.cep || '').replace(/\D/g, '');

  let calcPeso = 0;
  if (pedido.itens && Array.isArray(pedido.itens)) {
    calcPeso = pedido.itens.reduce((sum, item) => {
      const w = parseFloat(item.peso_g || item.weight) || 100;
      return sum + ((w / 1000) * (item.quantidade || item.quantity || 1));
    }, 0);
  }
  const finalPeso = calcPeso > 0 ? calcPeso : 0.3;
  const transportName = pedido.metodo_envio || pedido.forma_envio || 'Envios por Melhor Envio';
  const dataPedidoBR = getBrazilDateString(pedido.created);

  return {
    numeroLoja: pedido.numero_pedido,
    data: dataPedidoBR,
    contato: {
      nome: (pedido.cliente_nome || 'Cliente Consumidor').trim(),
      numeroDocumento: pedido.cpf || userCpf || pedido.cliente_cpf || '',
      telefone: pedido.cliente_telefone || '',
      email: pedido.cliente_email || ''
    },
    desconto: {
      valor: Number(descontoVal)
    },
    itensMeta: itens, // Preserva todos os metadados para resolução inteligente
    itens: itens.map(item => ({
      codigo: item.codigo,
      descricao: item.descricao,
      quantidade: item.quantidade,
      valor: item.valor,
      variacao_id: item.variacao_id,
      cor: item.cor,
      tamanho: item.tamanho,
      is_mimo: item.is_mimo,
      is_digital: item.is_digital
    })),
    freteVal,
    descontoVal,
    dataPedidoBR,
    metodo_pagamento: pedido.metodo_pagamento,
    transporte: {
      fretePorConta: 0,
      frete: freteVal,
      volumes: [
        {
          servico: transportName,
          peso: {
            bruto: Number(finalPeso.toFixed(3)),
            liquido: Number(finalPeso.toFixed(3))
          }
        }
      ],
      enderecoEntrega: {
        nome: (pedido.cliente_nome || 'Cliente Consumidor').trim(),
        endereco: rua.substring(0, 120),
        numero: numero.substring(0, 20),
        bairro: bairro.substring(0, 120),
        municipio: (pedido.cidade || 'Não informado').substring(0, 120),
        uf: (pedido.estado || 'SP').substring(0, 2),
        cep: cep
      }
    },
    observacoes: pedido.observacoes || ''
  };
};

export const blingService = {
  async sendPedidoToBling(pedidoOrId) {
    const pedidoId = typeof pedidoOrId === 'string' ? pedidoOrId : pedidoOrId?.id;
    return this.processarEnvioPedidoBling(pedidoId);
  },

  async sincronizarPedido(pedidoOrId) {
    return this.sendPedidoToBling(pedidoOrId);
  },

  async processarEnvioPedidoBling(pedidoId) {
    try {
      const pedido = await pb.collection('pedidos').getOne(pedidoId, { $autoCancel: false });

      // Se o pedido já possui um ID real do Bling cadastrado, não reenvia inutilmente
      if (pedido.bling_pedido_id && /^\d+$/.test(pedido.bling_pedido_id)) {
        logger.info(`[BlingService] Pedido ${pedido.numero_pedido} já está integrado ao Bling com ID ${pedido.bling_pedido_id}.`);
        return {
          sucesso: true,
          mensagem: `Este pedido já foi integrado ao Bling com sucesso (ID: ${pedido.bling_pedido_id})!`,
          bling_pedido_id: pedido.bling_pedido_id,
          duplicado: true
        };
      }

      let userCpf = '';
      let userIe = '';
      if (pedido.cliente_id) {
        try {
          const user = await pb.collection('users').getOne(pedido.cliente_id, { $autoCancel: false });
          userCpf = user.cpf || '';
          userIe = user.inscricao_estadual || '';
        } catch (errUser) {
          logger.warn(`[BlingService] Não foi possível carregar o CPF/IE do usuário ${pedido.cliente_id}: ${errUser.message}`);
        }
      }

      const blingApiToken = await getBlingToken();
      const formattedPedido = formatPedidoForBling(pedido, userCpf);
      const contatoInfo = formattedPedido.contato;

      const rawCpfCnpj = (contatoInfo.numeroDocumento || '').replace(/[^\d]/g, '');
      const isCpfCnpjValid = (rawCpfCnpj.length === 11 && isValidCPF(rawCpfCnpj)) ||
                             (rawCpfCnpj.length === 14 && isValidCNPJ(rawCpfCnpj));
      const cpfCnpj = isCpfCnpjValid ? rawCpfCnpj : null;
      const inscricaoEstadual = pedido.inscricao_estadual || userIe || '';
      const blingFiscalContact = resolveBlingIePayload({ cpfCnpj, inscricaoEstadual });

      if (!isCpfCnpjValid && rawCpfCnpj) {
        logger.warn(`[BlingService] Documento '${rawCpfCnpj}' no pedido ${pedido.numero_pedido} possui erro de digitação/dígitos verificadores. Criando contato no Bling sem documento para não travar a venda.`);
        formattedPedido.observacoes = (formattedPedido.observacoes || '') + ` [ATENÇÃO: CPF informado no checkout (${rawCpfCnpj}) continha erro de dígitos verificadores. Confirmar com o cliente antes de emitir a NF-e.]`;
      }

      let blingClienteId;

      if (cpfCnpj) {
        try {
          const searchContact = await executeBlingRequestWithRetry(() =>
            axios.get(`https://api.bling.com.br/Api/v3/contatos?numeroDocumento=${cpfCnpj}`, {
              headers: { 'Authorization': `Bearer ${blingApiToken}`, 'Accept': 'application/json' },
            })
          );
          if (searchContact.data?.data?.length > 0) blingClienteId = searchContact.data.data[0].id;
        } catch (errDocSearch) {
          logger.warn(`[BlingService] Erro ao pesquisar contato por documento: ${errDocSearch.message}`);
        }
      }

      if (!blingClienteId && contatoInfo.nome) {
        try {
          const searchContact = await executeBlingRequestWithRetry(() =>
            axios.get(`https://api.bling.com.br/Api/v3/contatos?pesquisa=${encodeURIComponent(contatoInfo.nome)}`, {
              headers: { 'Authorization': `Bearer ${blingApiToken}`, 'Accept': 'application/json' },
            })
          );
          if (searchContact.data?.data?.length > 0) blingClienteId = searchContact.data.data[0].id;
        } catch (errNameSearch) {
          logger.warn(`[BlingService] Erro ao pesquisar contato por nome: ${errNameSearch.message}`);
        }
      }

      if (!blingClienteId) {
        const contactCreatePayload = {
          nome: contatoInfo.nome,
          tipo: blingFiscalContact.tipo,
          situacao: 'A',
          contribuinte: blingFiscalContact.contribuinte,
          numeroDocumento: cpfCnpj || undefined,
          email: contatoInfo.email || undefined,
          telefone: contatoInfo.telefone || undefined,
          endereco: {
            geral: {
              endereco: formattedPedido.transporte.enderecoEntrega.endereco,
              numero: formattedPedido.transporte.enderecoEntrega.numero,
              bairro: formattedPedido.transporte.enderecoEntrega.bairro,
              cep: formattedPedido.transporte.enderecoEntrega.cep,
              municipio: formattedPedido.transporte.enderecoEntrega.municipio,
              uf: formattedPedido.transporte.enderecoEntrega.uf
            }
          }
        };
        if (blingFiscalContact.ie) {
          contactCreatePayload.ie = blingFiscalContact.ie;
        }
        const createContact = await executeBlingRequestWithRetry(() =>
          axios.post('https://api.bling.com.br/Api/v3/contatos', contactCreatePayload, {
            headers: { 'Authorization': `Bearer ${blingApiToken}`, 'Content-Type': 'application/json' },
          })
        );
        if (createContact.data?.data) blingClienteId = createContact.data.data.id;
      } else if (blingFiscalContact.tipo === 'J' && blingFiscalContact.ie) {
        // Se o contato PJ já existia no Bling sem IE preenchida, atualiza automaticamente para evitar erro na emissão da NF-e
        try {
          const detailRes = await executeBlingRequestWithRetry(() =>
            axios.get(`https://api.bling.com.br/Api/v3/contatos/${blingClienteId}`, {
              headers: { 'Authorization': `Bearer ${blingApiToken}`, 'Accept': 'application/json' },
            })
          );
          const existingContact = detailRes.data?.data;
          if (existingContact && !String(existingContact.ie || '').trim()) {
            await executeBlingRequestWithRetry(() =>
              axios.put(`https://api.bling.com.br/Api/v3/contatos/${blingClienteId}`, {
                ...existingContact,
                tipo: 'J',
                contribuinte: blingFiscalContact.contribuinte,
                ie: blingFiscalContact.ie
              }, {
                headers: { 'Authorization': `Bearer ${blingApiToken}`, 'Content-Type': 'application/json' },
              })
            );
            logger.info(`[BlingService] Inscrição Estadual (${blingFiscalContact.ie}) atualizada automaticamente no contato Bling #${blingClienteId}.`);
          }
        } catch (ieUpdateErr) {
          logger.warn(`[BlingService] Aviso não-bloqueante ao atualizar IE do contato Bling #${blingClienteId}: ${ieUpdateErr.message}`);
        }
      }

      if (!blingClienteId) throw new Error('Falha ao identificar ou cadastrar cliente no Bling');

      formattedPedido.contato = { 
        id: blingClienteId
      };
      if (cpfCnpj) {
        formattedPedido.contato.numeroDocumento = cpfCnpj;
      }

      // --- RESOLUÇÃO BLINDADA DOS ITENS NO BLING ---
      const itensFinaisBling = [];
      const brindesDigitaisObservacao = [];

      for (let i = 0; i < formattedPedido.itens.length; i++) {
        const item = formattedPedido.itens[i];
        item.valor = Number(item.valor || 0);

        // 1. Tratamento de Brindes e Mimos Digitais (Regra 09 - Blindagem do Ecossistema)
        // Se for brinde gratuito ou app VIP (valor zero ou simbólico <= 0.01), não envia como item físico comercial
        // para não poluir NF-e e não gerar tentativa de cadastro de produto no Bling
        if (item.is_mimo || item.is_digital) {
          if (item.valor <= 0.01) {
            brindesDigitaisObservacao.push(item.descricao || 'Brinde VIP Digital');
            continue;
          }
        }

        // 2. Resolução do SKU se não tiver no item
        if (!item.codigo && item.variacao_id) {
          try {
            const variation = await pb.collection('variacoes').getOne(item.variacao_id, { $autoCancel: false });
            if (variation?.sku) {
              item.codigo = variation.sku;
            }
          } catch (err) {
            logger.warn(`[BlingService] Não foi possível resolver SKU no PocketBase para variação ${item.variacao_id}: ${err.message}`);
          }
        }

        let blingProdutoId = null;
        let fallbackMotivo = null;

        // 3. Busca no Bling por Código / SKU com controle de Rate Limit e match exato obrigatório
        if (item.codigo) {
          try {
            for (let pagina = 1; pagina <= 3 && !blingProdutoId; pagina++) {
              const searchProd = await executeBlingRequestWithRetry(() =>
                axios.get(`https://api.bling.com.br/Api/v3/produtos?codigo=${encodeURIComponent(item.codigo)}&limite=100&pagina=${pagina}`, {
                  headers: { 'Authorization': `Bearer ${blingApiToken}`, 'Accept': 'application/json' }
                })
              );
              const list = searchProd.data?.data || [];
              const exactMatch = findExactBlingProductBySku(list, item.codigo);
              if (exactMatch?.id) {
                blingProdutoId = exactMatch.id;
                break;
              }
              if (list.length < 100) break;
            }
            if (!blingProdutoId) {
              fallbackMotivo = 'SKU_NAO_ENCONTRADO';
            }
          } catch (err) {
            fallbackMotivo = 'ERRO_BUSCA_SKU';
            logger.warn(`[BlingService] Busca por SKU ${item.codigo} no Bling retornou: ${err.message}`);
          }
        }

        // 4. Busca alternativa no Bling por Nome APENAS quando o item NÃO possui SKU
        // (Nunca usar ?pesquisa= em /produtos na API v3: parâmetro inexistente é ignorado e retorna o catálogo inteiro!)
        // Se item.codigo existe e não foi encontrado no Bling, NÃO vincula por nome para jamais trocar produto/cor/tamanho.
        if (!blingProdutoId && !item.codigo && item.descricao) {
          try {
            const cleanDesc = item.descricao.trim();
            for (let pagina = 1; pagina <= 3 && !blingProdutoId; pagina++) {
              const searchByName = await executeBlingRequestWithRetry(() =>
                axios.get(`https://api.bling.com.br/Api/v3/produtos?nome=${encodeURIComponent(cleanDesc)}&limite=100&pagina=${pagina}`, {
                  headers: { 'Authorization': `Bearer ${blingApiToken}`, 'Accept': 'application/json' }
                })
              );
              const list = searchByName.data?.data || [];
              const exactMatch = findExactBlingProductByName(list, cleanDesc);
              if (exactMatch?.id) {
                blingProdutoId = exactMatch.id;
                logger.info(`[BlingService] Produto sem SKU encontrado no Bling por nome exato "${cleanDesc}" -> ID: ${blingProdutoId}`);
                break;
              }
              if (list.length < 100) break;
            }
            if (!blingProdutoId) {
              fallbackMotivo = 'SEM_SKU_SEM_MATCH_EXATO';
            }
          } catch (errName) {
            fallbackMotivo = 'ERRO_BUSCA_NOME';
            logger.warn(`[BlingService] Busca por nome no Bling falhou: ${errName.message}`);
          }
        }

        // 5. Montagem do Item para o Bling
        if (blingProdutoId) {
          // Forma oficial recomendada pelo Bling V3: vinculação direta por ID de produto existente
          itensFinaisBling.push({
            produto: { id: blingProdutoId },
            quantidade: item.quantidade,
            valor: item.valor
          });
        } else {
          // Fallback ultra-seguro: Se o produto não existe no Bling, gera SKU único com índice e descrição detalhada
          // para JAMAIS colidir com produtos existentes nem trocar por outro produto do catálogo
          const uniqueSku = item.codigo ? `${item.codigo}-${i + 1}` : `AVT-${item.variacao_id || i + 1}-${Date.now().toString(36).slice(-4)}`;
          const descDetalhada = `${item.descricao} ${item.cor ? '- ' + item.cor : ''} ${item.tamanho ? '(' + item.tamanho + ')' : ''}`.trim();
          
          itensFinaisBling.push({
            codigo: uniqueSku,
            descricao: descDetalhada,
            unidade: 'UN',
            quantidade: item.quantidade,
            valor: item.valor
          });
          logger.warn(`[BlingService] Fallback seguro acionado (${fallbackMotivo || 'NAO_LOCALIZADO'}) para skuLocal="${item.codigo || ''}" item="${item.descricao}". Enviado com SKU único: ${uniqueSku}`);
        }
      }

      if (itensFinaisBling.length === 0) {
        throw new Error('Nenhum item válido para envio ao Bling no pedido.');
      }

      // 6. Atualização das observações com brindes digitais (se houver)
      const obsList = [formattedPedido.observacoes || ''];
      if (brindesDigitaisObservacao.length > 0) {
        obsList.push(`[🎁 ITENS DIGITAIS/BRINDES VIP: ${brindesDigitaisObservacao.join(', ')}]`);
      }
      formattedPedido.observacoes = obsList.filter(Boolean).join(' | ');

      // 7. Cálculo das parcelas garantindo soma exata com os itens reais enviados
      const totalFromItems = itensFinaisBling.reduce((sum, it) => sum + (it.quantidade * it.valor), 0);
      const totalParaParcelas = Math.max(0, Math.round((totalFromItems + formattedPedido.freteVal - formattedPedido.descontoVal) * 100) / 100);

      const formaPagamentoId = getBlingFormaPagamentoId(formattedPedido.metodo_pagamento);
      formattedPedido.parcelas = [
        {
          valor: totalParaParcelas,
          dataVencimento: formattedPedido.dataPedidoBR,
          formaPagamento: { id: formaPagamentoId }
        }
      ];

      // Substitui o array de itens pelo array devidamente tratado e blindado
      formattedPedido.itens = itensFinaisBling;
      delete formattedPedido.itensMeta;
      delete formattedPedido.freteVal;
      delete formattedPedido.descontoVal;
      delete formattedPedido.dataPedidoBR;
      delete formattedPedido.metodo_pagamento;

      logger.info(`[BlingService] Enviando pedido ${pedido.numero_pedido} para o Bling (${formattedPedido.itens.length} itens)...`);

      const response = await executeBlingRequestWithRetry(() =>
        axios.post('https://api.bling.com.br/Api/v3/pedidos/vendas', formattedPedido, {
          headers: { 'Authorization': `Bearer ${blingApiToken}`, 'Content-Type': 'application/json' },
        })
      );

      const blingPedidoId = response.data?.data?.id;
      
      if (blingPedidoId) {
        await pb.collection('pedidos').update(pedido.id, { bling_pedido_id: String(blingPedidoId) });
        logger.info(`[BlingService] Pedido ${pedido.numero_pedido} enviado com sucesso ao Bling com ID: ${blingPedidoId}`);
      }

      return { sucesso: true, bling_pedido_id: blingPedidoId };

    } catch (error) {
      const errMsg = getBlingErrorMessage(error);
      if (errMsg.includes('Informações idênticas') || errMsg.includes('já cadastrado') || errMsg.includes('já existem')) {
        // Se o erro indicar duplicidade ou que a venda já foi processada anteriormente
        logger.info(`[BlingService] Pedido já existia no Bling (duplicado/identificado): ${errMsg}.`);
        if (pedidoId) {
          const ped = await pb.collection('pedidos').getOne(pedidoId, { $autoCancel: false }).catch(() => null);
          if (ped && !ped.bling_pedido_id) {
            await pb.collection('pedidos').update(pedidoId, { bling_pedido_id: 'sincronizado' }).catch(() => {});
          }
        }
        return { sucesso: true, mensagem: 'Este pedido já foi integrado ao Bling com sucesso!', duplicado: true };
      }
      logger.error(`[BlingService] Erro ao enviar pedido ao Bling: ${errMsg}`);
      throw new Error(errMsg);
    }
  }
};

export default blingService;
