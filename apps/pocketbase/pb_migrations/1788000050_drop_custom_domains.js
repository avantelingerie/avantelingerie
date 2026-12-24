/// <reference path="../pb_data/types.d.ts" />
// Drop da Avante — Fase 2: Domínio Próprio (configurações da plataforma + coleção drop_custom_domains).
// PocketBase 0.38.0 (Goja). Idempotente e não-destrutiva.

migrate((app) => {
  // ---------- 1) Novos campos em drop_platform_settings ----------
  let settings = null;
  try { settings = app.findCollectionByNameOrId("drop_platform_settings"); } catch { settings = null; }

  if (settings) {
    let changed = false;
    const ensure = (name, factory) => {
      if (!settings.fields.getByName(name)) {
        settings.fields.add(factory());
        changed = true;
      }
    };
    ensure("custom_domain_enabled", () => new BoolField({ name: "custom_domain_enabled" }));
    ensure("hostinger_affiliate_url", () => new TextField({ name: "hostinger_affiliate_url", required: false }));
    ensure("custom_domain_min_orders", () => new NumberField({ name: "custom_domain_min_orders", required: false, onlyInt: true, min: 0 }));
    ensure("custom_domain_dns_target", () => new TextField({ name: "custom_domain_dns_target", required: false }));
    ensure("custom_domain_support_whatsapp", () => new TextField({ name: "custom_domain_support_whatsapp", required: false }));
    if (changed) app.save(settings);
  }

  // ---------- 2) Coleção drop_custom_domains ----------
  let exists = true;
  try { app.findCollectionByNameOrId("drop_custom_domains"); } catch { exists = false; }
  if (exists) return;

  const showcases = app.findCollectionByNameOrId("drop_showcases");
  const resellers = app.findCollectionByNameOrId("drop_resellers");

  const col = new Collection({
    type: "base",
    name: "drop_custom_domains",
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { type: "relation", name: "showcase", required: true, collectionId: showcases.id, minSelect: 0, maxSelect: 1, cascadeDelete: true },
      { type: "relation", name: "reseller", required: true, collectionId: resellers.id, minSelect: 0, maxSelect: 1, cascadeDelete: true },
      { type: "text", name: "domain", required: true, max: 253 },
      { type: "select", name: "status", required: true, maxSelect: 1, values: ["requested", "dns_pending", "active", "rejected", "disabled"] },
      { type: "select", name: "mode", required: true, maxSelect: 1, values: ["assisted", "self_service"] },
      { type: "text", name: "provider_hint", required: false, max: 60 },
      { type: "date", name: "dns_verified_at", required: false },
      { type: "bool", name: "hostinger_auto_configured", required: false },
      { type: "text", name: "last_check_status", required: false, max: 60 },
      { type: "text", name: "last_check_message", required: false, max: 500 },
      { type: "text", name: "notes", required: false, max: 1000 },
      { type: "date", name: "activated_at", required: false },
      { type: "autodate", name: "created", onCreate: true, onUpdate: false, system: false, hidden: false, presentable: false },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true, system: false, hidden: false, presentable: false },
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_drop_custom_domains_domain ON drop_custom_domains (domain)",
      "CREATE INDEX idx_drop_custom_domains_showcase ON drop_custom_domains (showcase)",
      "CREATE INDEX idx_drop_custom_domains_status ON drop_custom_domains (status)",
    ],
  });
  app.save(col);
}, () => {
  // Down no-op seguro (não-destrutivo)
});
