/// <reference path="../pb_data/types.d.ts" />
// Drop da Avante — Imutabilidade e integridade (PocketBase 0.38.0 / Goja)
// ATENÇÃO GOJA: cada handler roda em VM isolada — NUNCA referenciar variáveis de closure externo!

// ---------------------------------------------------------------
// 1. Coleções append-only: snapshots, ledger, audit, terms_acceptances
// ---------------------------------------------------------------
onRecordUpdateRequest((e) => {
  const col = e.record.collection().name;
  throw new ForbiddenError("Collection '" + col + "' is immutable: updates are not allowed.");
}, "drop_price_snapshots", "drop_ledger_entries", "drop_audit_logs", "drop_terms_acceptances");

onRecordDeleteRequest((e) => {
  const col = e.record.collection().name;
  throw new ForbiddenError("Collection '" + col + "' is immutable: deletes are not allowed.");
}, "drop_price_snapshots", "drop_ledger_entries", "drop_audit_logs", "drop_terms_acceptances");

onRecordUpdate((e) => {
  const col = e.record.collection().name;
  throw new ForbiddenError("Collection '" + col + "' is immutable: updates are not allowed.");
}, "drop_price_snapshots", "drop_ledger_entries", "drop_audit_logs", "drop_terms_acceptances");

onRecordDelete((e) => {
  const col = e.record.collection().name;
  throw new ForbiddenError("Collection '" + col + "' is immutable: deletes are not allowed.");
}, "drop_price_snapshots", "drop_ledger_entries", "drop_audit_logs", "drop_terms_acceptances");

// ---------------------------------------------------------------
// 2. drop_price_rule_versions (imutabilidade pós-draft + sobreposição)
// ---------------------------------------------------------------
onRecordDeleteRequest((e) => {
  throw new ForbiddenError("Collection 'drop_price_rule_versions' is immutable: deletes are not allowed.");
}, "drop_price_rule_versions");

onRecordDelete((e) => {
  throw new ForbiddenError("Collection 'drop_price_rule_versions' is immutable: deletes are not allowed.");
}, "drop_price_rule_versions");

onRecordCreate((e) => {
  const status = e.record.getString("status");
  if (status === "scheduled" || status === "active") {
    const ruleId = e.record.getString("rule");
    const parseBound = (val, fallback) => {
      if (!val) return fallback;
      const str = String(val).trim();
      if (!str) return fallback;
      const t = Date.parse(str.replace(" ", "T"));
      return isNaN(t) ? fallback : t;
    };
    const startA = parseBound(e.record.getString("valid_from"), -8640000000000000);
    const endA = parseBound(e.record.getString("valid_until"), 8640000000000000);
    if (startA >= endA) {
      throw new BadRequestError("valid_from must be earlier than valid_until.");
    }
    const existing = e.app.findRecordsByFilter(
      "drop_price_rule_versions",
      "rule = {:rule} && (status = 'scheduled' || status = 'active')",
      "",
      0,
      0,
      { rule: ruleId }
    );
    for (let i = 0; i < existing.length; i++) {
      const other = existing[i];
      if (other.id === e.record.id) continue;
      const startB = parseBound(other.getString("valid_from"), -8640000000000000);
      const endB = parseBound(other.getString("valid_until"), 8640000000000000);
      if (startA < endB && startB < endA) {
        throw new BadRequestError("Overlapping price rule version validity window.");
      }
    }
  }
  e.next();
}, "drop_price_rule_versions");

onRecordUpdate((e) => {
  const ALLOWED = {
    draft: ["scheduled", "active", "cancelled"],
    scheduled: ["active", "cancelled"],
    active: ["expired", "cancelled"],
    expired: [],
    cancelled: [],
  };
  const IMMUTABLE_FIELDS = [
    "rule", "version", "calculation_type", "value",
    "min_price", "max_price", "valid_from", "valid_until",
  ];

  const orig = e.record.original();
  const origStatus = orig.getString("status");
  const newStatus = e.record.getString("status");

  if (origStatus !== "draft") {
    const normVal = (v) => {
      if (v === null || v === undefined) return "";
      const s = String(v).trim();
      if (!s || s.startsWith("0001-01-01")) return "";
      return s;
    };
    for (let i = 0; i < IMMUTABLE_FIELDS.length; i++) {
      const f = IMMUTABLE_FIELDS[i];
      if (normVal(e.record.get(f)) !== normVal(orig.get(f))) {
        throw new ForbiddenError("Field '" + f + "' cannot be modified once rule version leaves draft.");
      }
    }
    if (newStatus !== origStatus) {
      const list = ALLOWED[origStatus] || [];
      if (list.indexOf(newStatus) === -1) {
        throw new BadRequestError("Invalid status transition from '" + origStatus + "' to '" + newStatus + "'.");
      }
    }
  } else if (newStatus !== "draft") {
    const list = ALLOWED.draft;
    if (list.indexOf(newStatus) === -1) {
      throw new BadRequestError("Invalid status transition from 'draft' to '" + newStatus + "'.");
    }
  }

  if (newStatus === "scheduled" || newStatus === "active") {
    const ruleId = e.record.getString("rule");
    const parseBound = (val, fallback) => {
      if (!val) return fallback;
      const str = String(val).trim();
      if (!str) return fallback;
      const t = Date.parse(str.replace(" ", "T"));
      return isNaN(t) ? fallback : t;
    };
    const startA = parseBound(e.record.getString("valid_from"), -8640000000000000);
    const endA = parseBound(e.record.getString("valid_until"), 8640000000000000);
    if (startA >= endA) {
      throw new BadRequestError("valid_from must be earlier than valid_until.");
    }
    const existing = e.app.findRecordsByFilter(
      "drop_price_rule_versions",
      "rule = {:rule} && (status = 'scheduled' || status = 'active')",
      "",
      0,
      0,
      { rule: ruleId }
    );
    for (let i = 0; i < existing.length; i++) {
      const other = existing[i];
      if (other.id === e.record.id) continue;
      const startB = parseBound(other.getString("valid_from"), -8640000000000000);
      const endB = parseBound(other.getString("valid_until"), 8640000000000000);
      if (startA < endB && startB < endA) {
        throw new BadRequestError("Overlapping price rule version validity window.");
      }
    }
  }

  e.next();
}, "drop_price_rule_versions");
