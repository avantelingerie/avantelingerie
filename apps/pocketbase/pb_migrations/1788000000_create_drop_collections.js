/// <reference path="../pb_data/types.d.ts" />
// Drop da Avante — Etapa 1A: coleções drop_* (PocketBase 0.38.0)
// Regras de API todas null => acesso somente via superuser (Express).
// Dinheiro sempre em centavos inteiros.

migrate((app) => {
  const exists = (name) => {
    try { app.findCollectionByNameOrId(name); return true; } catch { return false; }
  };
  const idOf = (name) => app.findCollectionByNameOrId(name).id;

  const autodates = () => ([
    { type: "autodate", name: "created", onCreate: true, onUpdate: false, system: false, hidden: false, presentable: false },
    { type: "autodate", name: "updated", onCreate: true, onUpdate: true, system: false, hidden: false, presentable: false },
  ]);

  const sel = (name, values, required) => ({ type: "select", name, values, maxSelect: 1, required: !!required });
  const txt = (name, required) => ({ type: "text", name, required: !!required });
  const num = (name, opts) => Object.assign({ type: "number", name, required: false }, opts || {});
  const int = (name, opts) => Object.assign({ type: "number", name, required: false, onlyInt: true }, opts || {});
  const dt = (name, required) => ({ type: "date", name, required: !!required });
  const js = (name) => ({ type: "json", name, required: false, maxSize: 2000000 });
  const bl = (name) => ({ type: "bool", name, required: false });
  const rel = (name, colName, required) => ({
    type: "relation", name, collectionId: idOf(colName),
    cascadeDelete: false, minSelect: 0, maxSelect: 1, required: !!required,
  });

  const make = (name, fields, indexes) => {
    if (exists(name)) return;
    const col = new Collection({
      type: "base",
      name: name,
      listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
      fields: fields.concat(autodates()),
      indexes: indexes || [],
    });
    app.save(col);
  };

  // 1. drop_resellers
  make("drop_resellers", [
    rel("user", "users", true),
    sel("person_type", ["PF", "PJ"], true),
    txt("full_name", true),
    txt("legal_name"),
    txt("document_hash"),
    txt("document_last4"),
    sel("status", ["pending", "approved", "suspended", "rejected"], true),
    sel("verification_status", ["unverified", "pending", "verified", "rejected"], false),
    bl("drop_enabled"),
    txt("pix_key_enc"),
    rel("approved_by", "usuarios", false),
    dt("approved_at"),
    txt("rejection_reason"),
  ], [
    "CREATE UNIQUE INDEX idx_drop_resellers_user ON drop_resellers (user)",
    "CREATE INDEX idx_drop_resellers_status ON drop_resellers (status)",
  ]);

  // 2. drop_showcases
  make("drop_showcases", [
    rel("reseller", "drop_resellers", true),
    txt("slug", true),
    sel("status", ["draft", "in_review", "published", "paused", "suspended"], true),
    dt("published_at"),
    txt("paused_reason"),
  ], [
    "CREATE UNIQUE INDEX idx_drop_showcases_slug ON drop_showcases (slug)",
    "CREATE INDEX idx_drop_showcases_reseller ON drop_showcases (reseller)",
  ]);

  // 3. drop_showcase_settings (nome da loja, logo, banner e cores/tema — sem SVG)
  make("drop_showcase_settings", [
    rel("showcase", "drop_showcases", true),
    txt("display_name", true),
    txt("description"),
    {
      type: "file", name: "logo", maxSelect: 1, maxSize: 2097152, required: false, protected: false,
      mimeTypes: ["image/png", "image/jpeg", "image/webp"], thumbs: [],
    },
    {
      type: "file", name: "banner", maxSelect: 1, maxSize: 5242880, required: false, protected: false,
      mimeTypes: ["image/png", "image/jpeg", "image/webp"], thumbs: [],
    },
    js("theme_json"),
    js("contact_json"),
    js("legal_display_json"),
  ], [
    "CREATE UNIQUE INDEX idx_drop_showcase_settings_showcase ON drop_showcase_settings (showcase)",
  ]);

  // 4. drop_catalog_publications
  make("drop_catalog_publications", [
    rel("showcase", "drop_showcases", true),
    rel("product", "products", true),
    sel("status", ["active", "hidden"], true),
    int("sort_order"),
    txt("title_override"),
    txt("description_override"),
  ], [
    "CREATE UNIQUE INDEX idx_drop_catalog_pub_showcase_product ON drop_catalog_publications (showcase, product)",
  ]);

  // 5. drop_price_rules (precificação por produto/variante, categoria ou global da loja)
  make("drop_price_rules", [
    sel("scope_type", ["platform", "showcase", "category", "product", "variant"], true),
    txt("scope_ref"),
    rel("showcase", "drop_showcases", false),
    int("priority"),
  ], [
    "CREATE INDEX idx_drop_price_rules_showcase ON drop_price_rules (showcase)",
    "CREATE INDEX idx_drop_price_rules_scope ON drop_price_rules (scope_type, scope_ref)",
  ]);

  // 6. drop_price_rule_versions
  make("drop_price_rule_versions", [
    rel("rule", "drop_price_rules", true),
    int("version", { required: true, min: 1 }),
    sel("calculation_type", ["markup", "margin", "fixed_price", "campaign"], true),
    num("value", { required: true }),
    int("min_price", { min: 0 }),
    int("max_price", { min: 0 }),
    dt("valid_from"),
    dt("valid_until"),
    sel("status", ["draft", "scheduled", "active", "expired", "cancelled"], true),
    txt("created_by"),
    txt("approved_by"),
    txt("reason"),
  ], [
    "CREATE UNIQUE INDEX idx_drop_price_rule_versions_rule_version ON drop_price_rule_versions (rule, version)",
    "CREATE INDEX idx_drop_price_rule_versions_status ON drop_price_rule_versions (rule, status)",
  ]);

  // 7. drop_price_snapshots
  make("drop_price_snapshots", [
    rel("showcase", "drop_showcases", true),
    rel("product", "products", true),
    rel("variant", "variacoes", false),
    rel("rule_version", "drop_price_rule_versions", false),
    int("base_price", { required: true, min: 0 }),
    txt("calculation_type"),
    num("input_value"),
    int("floor_price", { min: 0 }),
    int("ceiling_price", { min: 0 }),
    int("sale_price", { required: true, min: 0 }),
    js("warnings"),
    txt("currency"),
  ], [
    "CREATE INDEX idx_drop_price_snapshots_showcase ON drop_price_snapshots (showcase)",
    "CREATE INDEX idx_drop_price_snapshots_variant ON drop_price_snapshots (variant)",
  ]);

  // 8. drop_attributions
  make("drop_attributions", [
    txt("token_hash", true),
    rel("showcase", "drop_showcases", true),
    dt("expires_at"),
    dt("first_seen"),
    js("utm_json"),
  ], [
    "CREATE UNIQUE INDEX idx_drop_attributions_token ON drop_attributions (token_hash)",
    "CREATE INDEX idx_drop_attributions_showcase ON drop_attributions (showcase)",
  ]);

  // 9. drop_order_items
  make("drop_order_items", [
    rel("order", "pedidos", true),
    rel("showcase", "drop_showcases", true),
    rel("product", "products", true),
    rel("variant", "variacoes", false),
    rel("price_snapshot", "drop_price_snapshots", true),
    int("quantity", { required: true, min: 1 }),
    int("base_price", { required: true, min: 0 }),
    int("sale_price", { required: true, min: 0 }),
    int("result_amount"),
  ], [
    "CREATE INDEX idx_drop_order_items_order ON drop_order_items (order)",
    "CREATE INDEX idx_drop_order_items_showcase ON drop_order_items (showcase)",
  ]);

  // 10. drop_payment_events
  make("drop_payment_events", [
    txt("provider", true),
    txt("provider_event_id", true),
    txt("payload_hash"),
    txt("status"),
    dt("processed_at"),
  ], [
    "CREATE UNIQUE INDEX idx_drop_payment_events_provider_event ON drop_payment_events (provider, provider_event_id)",
  ]);

  // 11. drop_wallets
  make("drop_wallets", [
    rel("reseller", "drop_resellers", true),
    txt("currency"),
    sel("status", ["active", "frozen"], true),
  ], [
    "CREATE UNIQUE INDEX idx_drop_wallets_reseller ON drop_wallets (reseller)",
  ]);

  // 12. drop_ledger_entries (reversal_of é self-relation: adicionado após criar a coleção)
  make("drop_ledger_entries", [
    rel("wallet", "drop_wallets", true),
    rel("showcase", "drop_showcases", false),
    rel("order", "pedidos", false),
    rel("order_item", "drop_order_items", false),
    sel("entry_type", ["sale_result", "refund_reversal", "chargeback_reversal", "payout", "adjustment", "compensation"], true),
    sel("direction", ["credit", "debit"], true),
    int("amount", { required: true, min: 1 }),
    sel("status", ["pending", "blocked", "eligible", "available", "reversed", "compensated"], true),
    txt("reference_type"),
    txt("reference_id"),
    dt("available_at"),
    txt("idempotency_key", true),
    txt("created_by"),
  ], [
    "CREATE UNIQUE INDEX idx_drop_ledger_idempotency ON drop_ledger_entries (idempotency_key)",
    "CREATE INDEX idx_drop_ledger_wallet_status ON drop_ledger_entries (wallet, status)",
  ]);

  const ledger = app.findCollectionByNameOrId("drop_ledger_entries");
  if (!ledger.fields.getByName("reversal_of")) {
    ledger.fields.add(new RelationField({
      name: "reversal_of",
      collectionId: ledger.id,
      cascadeDelete: false,
      minSelect: 0,
      maxSelect: 1,
      required: false,
    }));
    app.save(ledger);
  }

  // 13. drop_payout_requests
  make("drop_payout_requests", [
    rel("wallet", "drop_wallets", true),
    int("amount", { required: true, min: 1 }),
    sel("status", ["requested", "approved", "paid", "rejected"], true),
    rel("ledger_entry", "drop_ledger_entries", false),
    rel("reviewed_by", "usuarios", false),
    txt("reason"),
  ], [
    "CREATE INDEX idx_drop_payout_wallet_status ON drop_payout_requests (wallet, status)",
  ]);

  // 14. drop_audit_logs
  make("drop_audit_logs", [
    txt("actor"),
    txt("actor_type"),
    txt("tenant"),
    txt("action", true),
    txt("entity_type"),
    txt("entity_id"),
    js("before_json"),
    js("after_json"),
    txt("request_id"),
  ], [
    "CREATE INDEX idx_drop_audit_entity ON drop_audit_logs (entity_type, entity_id)",
  ]);

}, (app) => {
  const order = [
    "drop_audit_logs",
    "drop_payout_requests",
    "drop_ledger_entries",
    "drop_wallets",
    "drop_payment_events",
    "drop_order_items",
    "drop_attributions",
    "drop_price_snapshots",
    "drop_price_rule_versions",
    "drop_price_rules",
    "drop_catalog_publications",
    "drop_showcase_settings",
    "drop_showcases",
    "drop_resellers",
  ];
  order.forEach((name) => {
    let col = null;
    try { col = app.findCollectionByNameOrId(name); } catch { return; }
    if (name === "drop_ledger_entries" && col.fields.getByName("reversal_of")) {
      col.fields.removeByName("reversal_of");
      app.save(col);
      col = app.findCollectionByNameOrId(name);
    }
    app.delete(col);
  });
});
