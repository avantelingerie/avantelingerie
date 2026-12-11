export async function writeAuditLog(
  pb,
  { actor, actorType, tenant, action, entityType, entityId, before, after, requestId },
) {
  return pb.collection('drop_audit_logs').create({
    actor: actor ?? '',
    actor_type: actorType ?? 'system',
    tenant: tenant ?? '',
    action,
    entity_type: entityType ?? '',
    entity_id: entityId ?? '',
    before_json: before ?? null,
    after_json: after ?? null,
    request_id: requestId ?? '',
  });
}
