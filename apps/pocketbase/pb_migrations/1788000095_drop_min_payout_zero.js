/// <reference path="../pb_data/types.d.ts" />
// Drop da Avante — D5-rev2 (26/12/2026): remove valor mínimo de R$ 50,00 para saques (padrão R$ 0,00).
// Idempotente e não destrutiva: atualiza apenas o registro "default" se ainda estiver no valor legado (5000).

migrate((app) => {
  try {
    const rec = app.findFirstRecordByData("drop_platform_settings", "key", "default");
    if (rec && Number(rec.get("min_payout_cents")) === 5000) {
      rec.set("min_payout_cents", 0);
      app.save(rec);
    }
  } catch (e) {
    // Coleção ou registro ainda não existe: ignora com segurança.
  }
}, (app) => {
  try {
    const rec = app.findFirstRecordByData("drop_platform_settings", "key", "default");
    if (rec && Number(rec.get("min_payout_cents")) === 0) {
      rec.set("min_payout_cents", 5000);
      app.save(rec);
    }
  } catch (e) {
    // ignora
  }
});
