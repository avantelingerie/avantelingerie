import defaultPb from '../../utils/pocketbaseClient.js';
import { HttpError } from './showcaseService.js';
import { writeAuditLog } from './auditService.js';
import { verifyPriceToken } from './priceTokenService.js';
import {
  loadActiveRulesForShowcase, isEligibleForDrop, priceVariant,
} from './catalogService.js';

// ---------- Lock serializado por chave (single-process) ----------
const tails = new Map();
function acquire(key) {
  const prev = tails.get(key) || Promise.resolve();
  let release;
  const gate = new Promise((r) => { release = r; });
  const tail = prev.then(() => gate);
  tails.set(key, tail);
  return prev.then(() => () => {
    release();
    if (tails.get(key) === tail) tails.delete(key);
  });
}

export async function withVariantLocks(variantIds, fn) {
  const keys = [...new Set(variantIds)].sort();
  const releases = [];
  try {
    for (const k of keys) releases.push(await acquire(`variant:${k}`));
    return await fn();
  } finally {
    for (const r of releases.reverse()) r();
  }
}

const reqField = (v, msg) => {
  if (!v || !String(v).trim()) throw new HttpError(422, msg);
};
const centsToReais = (c) => Math.round(c) / 100;
const STALE = 'O preço deste item foi atualizado. Recarregue a sacola.';

function normalizeAndValidate({ items, customer, address, consentAccepted }) {
  if (consentAccepted !== true) throw new HttpError(422, 'É necessário aceitar a política de privacidade (LGPD)');
  if (!Array.isArray(items) || !items.length) throw new HttpError(422, 'Sacola vazia');
  if (items.length > 50) throw new HttpError(422, 'Itens demais na sacola');

  const seen = new Set();
  const normalized = [];
  for (const it of items) {
    const qty = it?.quantity ?? it?.qty;
    if (!it || !it.variant_id || !it.price_token) throw new HttpError(422, 'Item inválido');
    if (!Number.isInteger(qty) || qty < 1 || qty > 999) throw new HttpError(422, 'Quantidade inválida');
    if (seen.has(it.variant_id)) throw new HttpError(422, 'Variação duplicada na sacola');
    seen.add(it.variant_id);
    normalized.push({ variant_id: it.variant_id, quantity: qty, price_token: it.price_token });
  }

  reqField(customer?.nome, 'Nome é obrigatório');
  reqField(customer?.email, 'E-mail é obrigatório');
  reqField(customer?.cpf, 'CPF é obrigatório');
  if (!/^\S+@\S+\.\S+$/.test(customer.email)) throw new HttpError(422, 'E-mail inválido');
  reqField(address?.endereco, 'Endereço é obrigatório');
  reqField(address?.cidade, 'Cidade é obrigatória');
  reqField(address?.estado, 'Estado é obrigatório');
  reqField(address?.cep, 'CEP é obrigatório');

  return normalized;
}

export async function createDropOrder(
  pb = defaultPb,
  { showcase, items, customer, address, shippingCents = 0, paymentMethod = 'pix', consentAccepted, mpGateway } = {},
  requestId,
) {
  if (!showcase?.id || showcase.status !== 'published') throw new HttpError(400, 'Vitrine inválida');
  const normItems = normalizeAndValidate({ items, customer, address, consentAccepted });
  const ship = Number.isInteger(shippingCents) && shippingCents >= 0 ? shippingCents : 0;

  const rules = await loadActiveRulesForShowcase(pb, showcase.id);
  const now = Date.now();
  const rollback = [];

  const runRollback = async () => {
    for (const fn of rollback.reverse()) {
      try { await fn(); } catch { /* best effort */ }
    }
  };

  return withVariantLocks(normItems.map((i) => i.variant_id), async () => {
    try {
      // 1) Validar tudo antes de qualquer escrita
      const validated = [];
      for (const it of normItems) {
        let claims;
        try {
          claims = verifyPriceToken(it.price_token);
        } catch {
          throw new HttpError(409, STALE);
        }
        if (!claims || claims.sid !== showcase.id || claims.vid !== it.variant_id) {
          throw new HttpError(409, STALE);
        }

        const variant = await pb.collection('variacoes').getOne(it.variant_id).catch(() => null);
        if (!variant || variant.status === false) throw new HttpError(409, 'Item indisponível');
        const product = await pb.collection('products').getOne(variant.produto_id).catch(() => null);
        if (!product || !isEligibleForDrop(product) || product.id !== claims.pid) {
          throw new HttpError(409, 'Item indisponível');
        }

        const pub = await pb
          .collection('drop_catalog_publications')
          .getFirstListItem(pb.filter("showcase = {:s} && product = {:p} && status = 'active'", { s: showcase.id, p: product.id }))
          .catch(() => null);
        if (!pub) throw new HttpError(409, 'Item não está mais publicado na vitrine');

        if ((variant.estoque || 0) < it.quantity) throw new HttpError(409, 'Estoque insuficiente');

        const recalc = priceVariant({ variant, product, showcaseId: showcase.id, rules, now });
        if (!recalc || recalc.sale_price !== claims.sale_price) throw new HttpError(409, STALE);

        validated.push({ it, claims, variant, product, recalc });
      }

      // 2) Débito de estoque sob lock com rollback
      for (const v of validated) {
        const fresh = await pb.collection('variacoes').getOne(v.variant.id);
        if ((fresh.estoque || 0) < v.it.quantity) throw new HttpError(409, 'Estoque insuficiente');
        const prevStock = fresh.estoque || 0;
        await pb.collection('variacoes').update(fresh.id, { estoque: prevStock - v.it.quantity });
        rollback.push(() => pb.collection('variacoes').update(fresh.id, { estoque: prevStock }));
        v.prevStock = prevStock;
      }

      // 3) Snapshots imutáveis
      for (const v of validated) {
        const snap = await pb.collection('drop_price_snapshots').create({
          showcase: showcase.id,
          product: v.product.id,
          variant: v.variant.id,
          rule_version: v.recalc.rule_version_id || '',
          base_price: v.recalc.base_price,
          calculation_type: v.recalc.calculation_type || '',
          input_value: v.recalc.input_value ?? 0,
          floor_price: v.recalc.floor_price ?? 0,
          ceiling_price: v.recalc.ceiling_price ?? 0,
          sale_price: v.recalc.sale_price,
          warnings: v.recalc.warnings || [],
          currency: 'BRL',
        });
        v.snapshot = snap;
      }

      // 4) Pedido (drop_order=true, 4 máquinas de estado, ZERO promoção B2B)
      const subtotal = validated.reduce((s, v) => s + v.recalc.sale_price * v.it.quantity, 0);
      const total = subtotal + ship;
      if (total < 1) throw new HttpError(422, 'Total inválido');
      const numero = `DRP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

      const order = await pb.collection('pedidos').create({
        numero_pedido: numero,
        cliente_nome: customer.nome.trim(),
        cliente_email: customer.email.trim().toLowerCase(),
        cliente_cpf: String(customer.cpf).replace(/\D/g, ''),
        data_pedido: new Date().toISOString(),
        status: 'pendente',
        valor_total: centsToReais(total),
        endereco_entrega: address.endereco.trim(),
        cidade: address.cidade.trim(),
        estado: address.estado.trim(),
        cep: String(address.cep).replace(/\D/g, ''),
        itens: validated.map((v) => ({
          variacao_id: v.variant.id,
          nome: `${v.product.name || v.product.nome || 'Produto'} ${v.variant.cor || ''} ${v.variant.tamanho || ''}`.trim(),
          quantidade: v.it.quantity,
          preco: centsToReais(v.recalc.sale_price),
        })),
        drop_order: true,
        drop_showcase: showcase.id,
        drop_reseller: showcase.reseller,
        drop_payment_status: 'pending',
        drop_operation_status: 'pending',
        drop_logistics_status: 'pending',
        drop_financial_status: 'pending',
      });
      rollback.push(() => pb.collection('pedidos').delete(order.id));

      // 5) Itens Drop relacionais com referência ao snapshot imutável
      const orderItems = [];
      for (const v of validated) {
        const oi = await pb.collection('drop_order_items').create({
          order: order.id,
          showcase: showcase.id,
          product: v.product.id,
          variant: v.variant.id,
          price_snapshot: v.snapshot.id,
          quantity: v.it.quantity,
          base_price: v.recalc.base_price,
          sale_price: v.recalc.sale_price,
          result_amount: (v.recalc.sale_price - v.recalc.base_price) * v.it.quantity,
        });
        rollback.push(() => pb.collection('drop_order_items').delete(oi.id));
        orderItems.push(oi);
      }

      // 6) Movimentação de estoque
      for (const v of validated) {
        await pb.collection('movimentacoes_estoque').create({
          variacao_id: v.variant.id,
          produto_id: v.product.id,
          tipo: 'saida',
          quantidade: v.it.quantity,
          estoque_anterior: v.prevStock,
          estoque_novo: v.prevStock - v.it.quantity,
          motivo: `Pedido Drop ${numero}`,
          pedido_id: order.id,
        }).catch(() => null);
      }

      // 7) Auditoria + consentimento LGPD
      await writeAuditLog(pb, {
        actor: order.cliente_email,
        actorType: 'customer',
        tenant: showcase.reseller,
        action: 'drop_order.create',
        entityType: 'pedidos',
        entityId: order.id,
        before: null,
        after: {
          numero_pedido: numero,
          showcase: showcase.id,
          total_cents: total,
          items: validated.length,
          consent_accepted: true,
          consent_at: new Date().toISOString(),
        },
        requestId,
      }).catch(() => null);

      // 8) Pagamento Mercado Pago (injetável para testes; nunca derruba o pedido)
      let payment = { provider: 'pending_config', status: 'pending' };
      if (mpGateway && typeof mpGateway.createPayment === 'function') {
        try {
          payment = await mpGateway.createPayment({
            external_reference: order.id,
            amount: centsToReais(total),
            method: paymentMethod,
            payer: { email: order.cliente_email, name: order.cliente_nome, cpf: customer.cpf },
            description: `Pedido ${numero}`,
          });
        } catch {
          payment = { provider: 'mercadopago', status: 'error', error: 'Falha ao gerar pagamento' };
        }
      }

      return {
        order,
        items: orderItems,
        payment,
        totals: { subtotal_cents: subtotal, shipping_cents: ship, total_cents: total },
      };
    } catch (err) {
      await runRollback();
      throw err;
    }
  });
}
