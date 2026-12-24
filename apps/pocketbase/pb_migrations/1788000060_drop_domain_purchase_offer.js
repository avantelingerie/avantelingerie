/// <reference path="../pb_data/types.d.ts" />
// Drop da Avante — Fase 2.1: Buscador de Disponibilidade Hostinger & Venda Direta de Domínio pela Avante.
// PocketBase 0.38.0 (Goja). Idempotente e não-destrutiva.

migrate((app) => {
  const addIfMissing = (collection, field) => {
    if (!collection.fields.getByName(field.name)) {
      collection.fields.add(field);
      return true;
    }
    return false;
  };

  // --- 1) drop_platform_settings ---
  let settings = null;
  try { settings = app.findCollectionByNameOrId("drop_platform_settings"); } catch { settings = null; }
  if (settings) {
    let changed = false;
    changed = addIfMissing(settings, new BoolField({ name: "domain_sale_enabled" })) || changed;
    changed = addIfMissing(settings, new NumberField({ name: "domain_sale_price_cents", required: false, onlyInt: true, min: 0 })) || changed;
    changed = addIfMissing(settings, new TextField({ name: "domain_sale_tlds", required: false })) || changed;
    if (changed) app.save(settings);

    try {
      const rec = app.findFirstRecordByData("drop_platform_settings", "key", "default");
      if (rec) {
        let dirty = false;
        if (!rec.get("domain_sale_price_cents")) { rec.set("domain_sale_price_cents", 12990); dirty = true; }
        if (!rec.get("domain_sale_tlds")) { rec.set("domain_sale_tlds", "com.br,com"); dirty = true; }
        if (dirty) app.save(rec);
      }
    } catch { /* registro 'default' será criado no service se ainda não existir */ }
  }

  // --- 2) drop_custom_domains ---
  let domains = null;
  try { domains = app.findCollectionByNameOrId("drop_custom_domains"); } catch { domains = null; }
  if (domains) {
    let changed = false;
    changed = addIfMissing(domains, new BoolField({ name: "purchase_requested" })) || changed;
    changed = addIfMissing(domains, new NumberField({ name: "quoted_price_cents", required: false, onlyInt: true, min: 0 })) || changed;
    changed = addIfMissing(domains, new SelectField({
      name: "payment_status",
      required: false,
      maxSelect: 1,
      values: ["not_required", "pending", "paid"],
    })) || changed;
    if (changed) app.save(domains);
  }
}, () => {
  // Down no-op seguro (não-destrutivo)
});
