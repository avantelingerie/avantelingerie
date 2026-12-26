/// <reference path="../pb_data/types.d.ts" />
/**
 * Drop da Avante — Biblioteca de Banners Prontos (26/12/2026)
 *
 * Coleção `drop_banner_presets` gerenciada pelo Admin Drop e consultada
 * pelas revendedoras aprovadas na Central (`Minha Vitrine`) para aplicar
 * banners prontos em 1 clique sem sair do painel.
 *
 * API Rules: todas `null` (acesso exclusivamente via backend Express).
 * FileField `image`: `protected: false` para servir prévia via `/api/files`.
 */
migrate((app) => {
  try {
    app.findCollectionByNameOrId("drop_banner_presets");
    return;
  } catch {
    /* criar abaixo */
  }

  const col = new Collection({
    name: "drop_banner_presets",
    type: "base",
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: "title", type: "text", required: true, max: 120 },
      {
        name: "slot_type",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["unico", "duplo", "mosaico_principal", "mosaico_lateral"],
      },
      {
        name: "campaign",
        type: "select",
        required: true,
        maxSelect: 1,
        values: [
          "ano_todo",
          "janeiro",
          "fevereiro",
          "marco",
          "maio",
          "junho",
          "novembro",
          "dezembro",
          "outros",
        ],
      },
      {
        name: "image",
        type: "file",
        required: true,
        maxSelect: 1,
        maxSize: 5242880,
        mimeTypes: ["image/png", "image/jpeg", "image/webp"],
        protected: false,
      },
      { name: "active", type: "bool" },
      { name: "sort_order", type: "number", onlyInt: true, min: 0 },
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: [
      "CREATE INDEX idx_drop_banner_presets_slot_active ON drop_banner_presets (slot_type, active, campaign)",
    ],
  });

  app.save(col);
}, (app) => {
  try {
    const col = app.findCollectionByNameOrId("drop_banner_presets");
    app.delete(col);
  } catch {
    /* ignore */
  }
});
