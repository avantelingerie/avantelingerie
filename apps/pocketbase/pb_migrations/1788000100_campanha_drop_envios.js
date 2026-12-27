/// <reference path="../pb_data/types.d.ts" />
// Campanha WhatsApp Drop da Avante 2027 — Registro persistente anti-duplicidade.
// Garante que cada telefone (site, WhatsApp ou Chat da Lia) receba o vídeo da campanha no máximo 1 vez.

migrate((app) => {
  let col = null;
  try { col = app.findCollectionByNameOrId("campanha_drop_envios"); } catch { col = null; }
  if (col) return;

  col = new Collection({
    type: "base",
    name: "campanha_drop_envios",
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { type: "text", name: "phone_key", required: true },
      { type: "text", name: "phone", required: true },
      { type: "text", name: "nome", required: false },
      { type: "text", name: "grupo", required: true },
      { type: "text", name: "origem", required: false },
      { type: "date", name: "sent_at", required: false },
      { type: "autodate", name: "created", onCreate: true, onUpdate: false, system: false, hidden: false, presentable: false },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true, system: false, hidden: false, presentable: false },
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_campanha_drop_envios_phone_key ON campanha_drop_envios (phone_key)",
    ],
  });

  app.save(col);
}, (app) => {
  try {
    const col = app.findCollectionByNameOrId("campanha_drop_envios");
    if (col) app.delete(col);
  } catch {
    /* ignore */
  }
});
