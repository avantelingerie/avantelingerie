/// <reference path="../pb_data/types.d.ts" />
/**
 * Drop da Avante — Hardening de Schema (Auditoria Completa 24/12/2026)
 *
 * 1. Remove `required: true` de campos numéricos que legitimamente aceitam 0
 *    (no PocketBase, `required: true` em NumberField rejeita o valor 0).
 * 2. Adiciona índice composto em `pedidos (drop_reseller, drop_payment_status)`
 *    para acelerar ranking, carteira e contagem de vendas aprovadas.
 */
migrate((app) => {
  const relaxRequired = (colName, fieldNames) => {
    let col;
    try {
      col = app.findCollectionByNameOrId(colName);
    } catch {
      return;
    }
    let changed = false;
    for (const name of fieldNames) {
      const f = col.fields.getByName(name);
      if (f && f.required) {
        f.required = false;
        changed = true;
      }
    }
    if (changed) app.save(col);
  };

  relaxRequired("drop_price_snapshots", ["base_price", "sale_price"]);
  relaxRequired("drop_order_items", ["base_price", "sale_price"]);
  relaxRequired("drop_price_rule_versions", ["value"]);

  try {
    const pedidos = app.findCollectionByNameOrId("pedidos");
    const idx = "CREATE INDEX idx_pedidos_drop_reseller_pay ON pedidos (drop_reseller, drop_payment_status)";
    if (!pedidos.indexes.some((i) => i.includes("idx_pedidos_drop_reseller_pay"))) {
      pedidos.indexes.push(idx);
      app.save(pedidos);
    }
  } catch {
    /* pedidos inexistente em ambiente parcial */
  }
}, (app) => {
  try {
    const pedidos = app.findCollectionByNameOrId("pedidos");
    pedidos.indexes = pedidos.indexes.filter((i) => !i.includes("idx_pedidos_drop_reseller_pay"));
    app.save(pedidos);
  } catch {
    /* ignore */
  }
});
