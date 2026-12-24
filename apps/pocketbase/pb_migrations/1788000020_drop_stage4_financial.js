/// <reference path="../pb_data/types.d.ts" />
// Drop da Avante — Etapa 4A: configurações financeiras, campos de pedido, ledger, eventos e saques.
// Tudo opcional/idempotente (Zero-Breakage). Regras de API null => acesso só via superuser.

migrate((app) => {
  // ---------- 1. drop_platform_settings ----------
  let settingsCol = null;
  try { settingsCol = app.findCollectionByNameOrId("drop_platform_settings"); } catch { settingsCol = null; }

  if (!settingsCol) {
    settingsCol = new Collection({
      type: "base",
      name: "drop_platform_settings",
      listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
      fields: [
        { type: "text", name: "key", required: true },
        { type: "number", name: "pix_fee_bps", required: false, onlyInt: true, min: 0 },
        { type: "number", name: "card_fee_bps", required: false, onlyInt: true, min: 0 },
        { type: "number", name: "pix_release_days_after_delivery", required: false, onlyInt: true, min: 0 },
        { type: "number", name: "card_release_days_after_paid", required: false, onlyInt: true, min: 0 },
        { type: "number", name: "card_release_days_after_delivery", required: false, onlyInt: true, min: 0 },
        { type: "number", name: "min_payout_cents", required: false, onlyInt: true, min: 0 },
        { type: "number", name: "payout_cycle_days", required: false, onlyInt: true, min: 0 },
        { type: "number", name: "tracking_stale_days", required: false, onlyInt: true, min: 0 },
        { type: "autodate", name: "created", onCreate: true, onUpdate: false, system: false, hidden: false, presentable: false },
        { type: "autodate", name: "updated", onCreate: true, onUpdate: true, system: false, hidden: false, presentable: false },
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_drop_platform_settings_key ON drop_platform_settings (key)",
      ],
    });
    app.save(settingsCol);
  }

  // Seed idempotente do registro "default"
  let hasDefault = true;
  try {
    app.findFirstRecordByData("drop_platform_settings", "key", "default");
  } catch (e) {
    hasDefault = false;
  }
  if (!hasDefault) {
    const rec = new Record(app.findCollectionByNameOrId("drop_platform_settings"));
    rec.set("key", "default");
    rec.set("pix_fee_bps", 100);
    rec.set("card_fee_bps", 500);
    rec.set("pix_release_days_after_delivery", 9);
    rec.set("card_release_days_after_paid", 30);
    rec.set("card_release_days_after_delivery", 9);
    rec.set("min_payout_cents", 5000);
    rec.set("payout_cycle_days", 7);
    rec.set("tracking_stale_days", 5);
    app.save(rec);
  }

  // ---------- 2. pedidos: campos opcionais ----------
  const pedidos = app.findCollectionByNameOrId("pedidos");
  const addText = (name) => {
    if (!pedidos.fields.getByName(name)) pedidos.fields.add(new TextField({ name: name, required: false }));
  };
  const addDate = (name) => {
    if (!pedidos.fields.getByName(name)) pedidos.fields.add(new DateField({ name: name, required: false }));
  };
  const addInt = (name) => {
    if (!pedidos.fields.getByName(name)) pedidos.fields.add(new NumberField({ name: name, required: false, onlyInt: true }));
  };
  const addBool = (name) => {
    if (!pedidos.fields.getByName(name)) pedidos.fields.add(new BoolField({ name: name, required: false }));
  };
  addText("drop_payment_method");
  addText("drop_gateway_provider");
  addDate("drop_paid_at");
  addDate("drop_delivered_at");
  addInt("drop_shipping_cents");
  addText("drop_tracking_code");
  addText("drop_carrier");
  addDate("drop_tracking_checked_at");
  addDate("drop_shipped_at");
  addInt("drop_gateway_fee_cents");
  addInt("drop_net_result_cents");
  addBool("drop_stock_restored");
  app.save(pedidos);

  // ---------- 3. drop_payment_events: campos extras opcionais ----------
  const payEvents = app.findCollectionByNameOrId("drop_payment_events");
  const pedidosId = pedidos.id;
  if (!payEvents.fields.getByName("kind")) {
    payEvents.fields.add(new TextField({ name: "kind", required: false }));
  }
  if (!payEvents.fields.getByName("order")) {
    payEvents.fields.add(new RelationField({
      name: "order", collectionId: pedidosId,
      cascadeDelete: false, minSelect: 0, maxSelect: 1, required: false,
    }));
  }
  if (!payEvents.fields.getByName("raw_hash")) {
    payEvents.fields.add(new TextField({ name: "raw_hash", required: false }));
  }
  if (!payEvents.fields.getByName("error")) {
    payEvents.fields.add(new TextField({ name: "error", required: false }));
  }
  app.save(payEvents);

  // ---------- 4. drop_ledger_entries ----------
  const ledger = app.findCollectionByNameOrId("drop_ledger_entries");
  const entryType = ledger.fields.getByName("entry_type");
  if (entryType && entryType.values.indexOf("payout_release") === -1) {
    entryType.values = entryType.values.concat(["payout_release"]);
  }
  if (!ledger.fields.getByName("breakdown_json")) {
    ledger.fields.add(new JSONField({ name: "breakdown_json", required: false, maxSize: 2000000 }));
  }
  const ledgerIdx = "CREATE INDEX idx_drop_ledger_order ON drop_ledger_entries (order)";
  if (!(ledger.indexes || []).some((i) => i.indexOf("idx_drop_ledger_order") !== -1)) {
    ledger.indexes = (ledger.indexes || []).concat([ledgerIdx]);
  }
  app.save(ledger);

  // ---------- 5. drop_payout_requests ----------
  const payouts = app.findCollectionByNameOrId("drop_payout_requests");
  const ledgerId = app.findCollectionByNameOrId("drop_ledger_entries").id;
  if (!payouts.fields.getByName("reserve_ledger_entry")) {
    payouts.fields.add(new RelationField({
      name: "reserve_ledger_entry", collectionId: ledgerId,
      cascadeDelete: false, minSelect: 0, maxSelect: 1, required: false,
    }));
  }
  if (!payouts.fields.getByName("release_ledger_entry")) {
    payouts.fields.add(new RelationField({
      name: "release_ledger_entry", collectionId: ledgerId,
      cascadeDelete: false, minSelect: 0, maxSelect: 1, required: false,
    }));
  }
  if (!payouts.fields.getByName("idempotency_key")) {
    payouts.fields.add(new TextField({ name: "idempotency_key", required: false }));
  }
  if (!payouts.fields.getByName("paid_at")) {
    payouts.fields.add(new DateField({ name: "paid_at", required: false }));
  }
  if (!payouts.fields.getByName("pix_key_snapshot_last4")) {
    payouts.fields.add(new TextField({ name: "pix_key_snapshot_last4", required: false }));
  }
  const payIdx = "CREATE UNIQUE INDEX idx_drop_payout_idempotency ON drop_payout_requests (idempotency_key) WHERE idempotency_key != ''";
  if (!(payouts.indexes || []).some((i) => i.indexOf("idx_drop_payout_idempotency") !== -1)) {
    payouts.indexes = (payouts.indexes || []).concat([payIdx]);
  }
  app.save(payouts);

}, (app) => {
  // ---------- DOWN ----------
  try {
    const payouts = app.findCollectionByNameOrId("drop_payout_requests");
    payouts.indexes = (payouts.indexes || []).filter((i) => i.indexOf("idx_drop_payout_idempotency") === -1);
    app.save(payouts);
    ["reserve_ledger_entry", "release_ledger_entry", "idempotency_key", "paid_at", "pix_key_snapshot_last4"]
      .forEach((f) => { if (payouts.fields.getByName(f)) payouts.fields.removeByName(f); });
    app.save(payouts);
  } catch (e) {
    if (!String(e.message || e).includes("no rows in result set")) throw e;
  }

  try {
    const ledger = app.findCollectionByNameOrId("drop_ledger_entries");
    ledger.indexes = (ledger.indexes || []).filter((i) => i.indexOf("idx_drop_ledger_order") === -1);
    app.save(ledger);
    if (ledger.fields.getByName("breakdown_json")) ledger.fields.removeByName("breakdown_json");
    app.save(ledger);
  } catch (e) {
    if (!String(e.message || e).includes("no rows in result set")) throw e;
  }

  try {
    const payEvents = app.findCollectionByNameOrId("drop_payment_events");
    ["kind", "order", "raw_hash", "error"]
      .forEach((f) => { if (payEvents.fields.getByName(f)) payEvents.fields.removeByName(f); });
    app.save(payEvents);
  } catch (e) {
    if (!String(e.message || e).includes("no rows in result set")) throw e;
  }

  try {
    const pedidos = app.findCollectionByNameOrId("pedidos");
    [
      "drop_payment_method", "drop_gateway_provider", "drop_paid_at", "drop_delivered_at",
      "drop_shipping_cents", "drop_tracking_code", "drop_carrier", "drop_tracking_checked_at",
      "drop_shipped_at", "drop_gateway_fee_cents", "drop_net_result_cents", "drop_stock_restored",
    ].forEach((f) => { if (pedidos.fields.getByName(f)) pedidos.fields.removeByName(f); });
    app.save(pedidos);
  } catch (e) {
    if (!String(e.message || e).includes("no rows in result set")) throw e;
  }

  try {
    const ledger = app.findCollectionByNameOrId("drop_ledger_entries");
    const et = ledger.fields.getByName("entry_type");
    if (et && Array.isArray(et.values)) {
      et.values = et.values.filter((v) => v !== "payout_release");
    }
    app.save(ledger);
  } catch (e) {
    if (!String(e.message || e).includes("no rows in result set")) throw e;
  }

  try {
    const settings = app.findCollectionByNameOrId("drop_platform_settings");
    app.delete(settings);
  } catch (e) {
    if (!String(e.message || e).includes("no rows in result set")) throw e;
  }
});
