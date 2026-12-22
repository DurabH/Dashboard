import { createSupabaseAdminClient } from "@/server/supabase/admin";
import type { UserRole } from "@/shared/types/roles";

interface AuditLogInput {
  actorId: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
}

/**
 * Appends an immutable audit entry using the server-only admin client.
 */
export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("audit_logs").insert({
    actor_id: input.actorId,
    actor_role: input.actorRole,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId,
    old_value: input.oldValue ?? null,
    new_value: input.newValue ?? null,
  });

  if (error) {
    // Log without sensitive secrets so operational debugging stays possible.
    console.error("Failed to write audit log:", {
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      code: error.code,
    });
  }
}
