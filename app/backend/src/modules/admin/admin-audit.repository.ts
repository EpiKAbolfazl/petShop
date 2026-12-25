import {
  queryDatabase,
  type DatabaseClient,
} from '../../shared/database/database.ts';

export interface AdminAuditContext {
  actorUserId: string;
  requestId: string;
}

export async function insertAdminAudit(
  client: DatabaseClient,
  context: AdminAuditContext,
  event: {
    action: string;
    resourceType: 'comment' | 'product' | 'category' | 'user' | 'order';
    resourceId: string;
    metadata: Record<string, unknown>;
  },
) {
  await queryDatabase(
    client,
    `INSERT INTO audit_logs (
      actor_user_id, request_id, action, resource_type, resource_id, metadata
    ) VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      context.actorUserId,
      context.requestId,
      event.action,
      event.resourceType,
      event.resourceId,
      event.metadata,
    ],
  );
}
