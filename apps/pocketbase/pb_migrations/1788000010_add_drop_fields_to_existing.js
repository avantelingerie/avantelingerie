/// <reference path="../pb_data/types.d.ts" />
// Drop da Avante — Etapa 1A: campos opcionais em variacoes e pedidos.
// Todos opcionais => pedidos/variações legados continuam válidos (Zero-Breakage).

migrate((app) => {
  // ---- variacoes.preco_drop (D1) ----
  const variacoes = app.findCollectionByNameOrId("variacoes");
  const pd = variacoes.fields.getByName("preco_drop");
  if (pd && pd.type !== "number") {
    variacoes.fields.removeByName("preco_drop");
  }
  if (!variacoes.fields.getByName("preco_drop")) {
    variacoes.fields.add(new NumberField({ name: "preco_drop", required: false, min: 0 }));
  }
  app.save(variacoes);

  // ---- pedidos ----
  const pedidos = app.findCollectionByNameOrId("pedidos");
  const showcasesId = app.findCollectionByNameOrId("drop_showcases").id;
  const resellersId = app.findCollectionByNameOrId("drop_resellers").id;

  if (!pedidos.fields.getByName("drop_order")) {
    pedidos.fields.add(new BoolField({ name: "drop_order", required: false }));
  }
  if (!pedidos.fields.getByName("drop_showcase")) {
    pedidos.fields.add(new RelationField({
      name: "drop_showcase", collectionId: showcasesId,
      cascadeDelete: false, minSelect: 0, maxSelect: 1, required: false,
    }));
  }
  if (!pedidos.fields.getByName("drop_reseller")) {
    pedidos.fields.add(new RelationField({
      name: "drop_reseller", collectionId: resellersId,
      cascadeDelete: false, minSelect: 0, maxSelect: 1, required: false,
    }));
  }
  ["drop_payment_status", "drop_operation_status", "drop_logistics_status", "drop_financial_status"]
    .forEach((fname) => {
      if (!pedidos.fields.getByName(fname)) {
        pedidos.fields.add(new TextField({ name: fname, required: false }));
      }
    });

  const idx = "CREATE INDEX idx_pedidos_drop_showcase ON pedidos (drop_showcase)";
  const hasIdx = (pedidos.indexes || []).some((i) => i.indexOf("idx_pedidos_drop_showcase") !== -1);
  if (!hasIdx) {
    pedidos.indexes = (pedidos.indexes || []).concat([idx]);
  }
  app.save(pedidos);

}, (app) => {
  try {
    const pedidos = app.findCollectionByNameOrId("pedidos");
    pedidos.indexes = (pedidos.indexes || []).filter((i) => i.indexOf("idx_pedidos_drop_showcase") === -1);
    [
      "drop_order", "drop_showcase", "drop_reseller",
      "drop_payment_status", "drop_operation_status", "drop_logistics_status", "drop_financial_status",
    ].forEach((f) => { if (pedidos.fields.getByName(f)) pedidos.fields.removeByName(f); });
    app.save(pedidos);
  } catch (e) {
    if (!String(e.message || e).includes("no rows in result set")) throw e;
  }

  try {
    const variacoes = app.findCollectionByNameOrId("variacoes");
    if (variacoes.fields.getByName("preco_drop")) {
      variacoes.fields.removeByName("preco_drop");
      app.save(variacoes);
    }
  } catch (e) {
    if (!String(e.message || e).includes("no rows in result set")) throw e;
  }
});
