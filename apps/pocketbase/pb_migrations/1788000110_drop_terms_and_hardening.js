/// <reference path="../pb_data/types.d.ts" />
/**
 * Drop da Avante — Termos de Parceria Imutáveis + Blindagem Fiscal + Leads LP (28/12/2026)
 *
 * 1. Adiciona campos de aceite/trava de termos em `drop_resellers`:
 *    - terms_accepted_version, terms_accepted_at, terms_doc_hash, terms_locked
 * 2. Adiciona campos fiscais configuráveis em `drop_platform_settings`:
 *    - tax_reserve_bps (0..3000), pf_annual_cap_cents (0..100000000)
 * 3. Cria coleção append-only `drop_terms_acceptances` (protegida por hook imutável)
 * 4. Cria coleção `drop_leads` (captação LGPD da Landing Page /drop-avante)
 */
migrate((app) => {
  // 1. Campos de termos em drop_resellers
  try {
    const resellers = app.findCollectionByNameOrId("drop_resellers");
    const addIfMissing = (name, def) => {
      if (!resellers.fields.getByName(name)) {
        resellers.fields.add(new Field(def));
      }
    };
    addIfMissing("terms_accepted_version", { name: "terms_accepted_version", type: "text", max: 40 });
    addIfMissing("terms_accepted_at", { name: "terms_accepted_at", type: "date" });
    addIfMissing("terms_doc_hash", { name: "terms_doc_hash", type: "text", max: 128 });
    addIfMissing("terms_locked", { name: "terms_locked", type: "bool" });
    app.save(resellers);
  } catch (e) {
    /* ignora se coleção não existir */
  }

  // 2. Campos fiscais configuráveis em drop_platform_settings
  try {
    const settings = app.findCollectionByNameOrId("drop_platform_settings");
    const addIfMissing = (name, def) => {
      if (!settings.fields.getByName(name)) {
        settings.fields.add(new Field(def));
      }
    };
    addIfMissing("tax_reserve_bps", { name: "tax_reserve_bps", type: "number", onlyInt: true, min: 0, max: 3000 });
    addIfMissing("pf_annual_cap_cents", { name: "pf_annual_cap_cents", type: "number", onlyInt: true, min: 0, max: 100000000 });
    app.save(settings);
  } catch (e) {
    /* ignora */
  }

  // 3. Coleção append-only drop_terms_acceptances
  let hasTermsCol = false;
  try {
    app.findCollectionByNameOrId("drop_terms_acceptances");
    hasTermsCol = true;
  } catch {
    hasTermsCol = false;
  }
  if (!hasTermsCol) {
    const resellersCol = app.findCollectionByNameOrId("drop_resellers");
    const termsCol = new Collection({
      name: "drop_terms_acceptances",
      type: "base",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "reseller", type: "relation", required: true, collectionId: resellersCol.id, maxSelect: 1 },
        { name: "version", type: "text", required: true, max: 40 },
        { name: "doc_hash", type: "text", required: true, max: 128 },
        { name: "ip", type: "text", max: 120 },
        { name: "user_agent", type: "text", max: 400 },
        { name: "accepted_at", type: "date", required: true },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      ],
      indexes: [
        "CREATE INDEX idx_drop_terms_reseller_version ON drop_terms_acceptances (reseller, version)",
      ],
    });
    app.save(termsCol);
  }

  // 4. Coleção drop_leads (LGPD LP /drop-avante)
  let hasLeadsCol = false;
  try {
    app.findCollectionByNameOrId("drop_leads");
    hasLeadsCol = true;
  } catch {
    hasLeadsCol = false;
  }
  if (!hasLeadsCol) {
    const leadsCol = new Collection({
      name: "drop_leads",
      type: "base",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "nome", type: "text", required: true, max: 160 },
        { name: "whatsapp", type: "text", required: true, max: 24 },
        { name: "experiencia", type: "text", max: 40 },
        { name: "utm_json", type: "json" },
        { name: "consent_version", type: "text", required: true, max: 40 },
        { name: "consent_at", type: "date", required: true },
        { name: "source", type: "text", max: 60 },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      ],
      indexes: [
        "CREATE INDEX idx_drop_leads_created ON drop_leads (created)",
        "CREATE INDEX idx_drop_leads_whatsapp ON drop_leads (whatsapp)",
      ],
    });
    app.save(leadsCol);
  }
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("drop_leads")); } catch { /* ignore */ }
  try { app.delete(app.findCollectionByNameOrId("drop_terms_acceptances")); } catch { /* ignore */ }
});
