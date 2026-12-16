/// <reference path="../pb_data/types.d.ts" />
// Drop da Avante — Endereço e CEP de Origem da Fábrica (ponto de partida do cálculo de frete).
// PocketBase 0.38.0 (Goja). Idempotente e não-destrutiva.

migrate((app) => {
  const FIELDS = [
    { name: "origin_cep", def: "28623620" },
    { name: "origin_address", def: "Rua Odenir Pinheiro, nº 20 - 3º Andar, Loteamento Nosso Sonho" },
    { name: "origin_city", def: "Nova Friburgo" },
    { name: "origin_state", def: "RJ" },
  ];

  let collection = null;
  try { collection = app.findCollectionByNameOrId("drop_platform_settings"); } catch { collection = null; }
  if (!collection) return;

  let schemaChanged = false;
  for (const f of FIELDS) {
    if (!collection.fields.getByName(f.name)) {
      collection.fields.add(new TextField({ name: f.name, required: false }));
      schemaChanged = true;
    }
  }
  if (schemaChanged) app.save(collection);

  let record = null;
  try {
    record = app.findFirstRecordByData("drop_platform_settings", "key", "default");
  } catch {
    record = null;
  }

  if (record) {
    let dirty = false;
    for (const f of FIELDS) {
      const cur = record.get(f.name);
      if (cur === null || cur === undefined || String(cur).trim() === "") {
        record.set(f.name, f.def);
        dirty = true;
      }
    }
    if (dirty) app.save(record);
  }
}, () => {
  // Down no-op seguro (não-destrutivo)
});
