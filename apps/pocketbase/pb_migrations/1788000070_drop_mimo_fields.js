/// <reference path="../pb_data/types.d.ts" />
/**
 * Drop da Avante — Campos estruturados de Apps VIP (Mimo) em pedidos.
 * Regra comercial: 1 App VIP Grátis (drop_mimo_cents = 0) ou Combo 3 Apps VIP (+R$ 9,90 = 990 cents, 100% Avante).
 */
migrate((app) => {
  const pedidos = app.findCollectionByNameOrId('pedidos');
  if (!pedidos) return;

  if (!pedidos.fields.getByName('drop_mimo_type')) {
    pedidos.fields.add(new TextField({ name: 'drop_mimo_type', max: 24 }));
  }
  if (!pedidos.fields.getByName('drop_mimo_cents')) {
    pedidos.fields.add(new NumberField({ name: 'drop_mimo_cents', min: 0, onlyInt: true }));
  }

  app.save(pedidos);
}, (app) => {
  const pedidos = app.findCollectionByNameOrId('pedidos');
  if (!pedidos) return;
  pedidos.fields.removeByName('drop_mimo_type');
  pedidos.fields.removeByName('drop_mimo_cents');
  app.save(pedidos);
});
