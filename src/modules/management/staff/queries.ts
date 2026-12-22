import { createSupabaseServerClient } from "@/server/supabase/server";
import type { ModuleKey, UserRole } from "@/shared/types/roles";
import { isModuleKey } from "@/shared/types/roles";

export interface StaffListItem {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  assignedModule: ModuleKey | null;
  jobTitle: string | null;
  canWriteOwnModule: boolean;
  status: "active" | "deactivated";
  pendingDeletion: {
    id: string;
    reason: string | null;
    managerApproved: boolean;
    deputyManagerApproved: boolean;
  } | null;
}

interface ProfileQueryRow {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  assigned_module_key: string | null;
  job_title: string | null;
  can_write_own_module: boolean;
  status: "active" | "deactivated";
}

interface DeletionQueryRow {
  id: string;
  target_profile_id: string;
  reason: string | null;
  manager_approved_by: string | null;
  deputy_manager_approved_by: string | null;
}

/**
 * Fetches staff profiles and any pending dual-approval deletion requests
 * under the signed-in user's JWT so RLS is enforced.
 */
export async function getStaffDirectory(): Promise<{
  items: StaffListItem[];
  error: string | null;
}> {
  const supabase = await createSupabaseServerClient();

  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, role, assigned_module_key, job_title, can_write_own_module, status"
    )
    .order("status", { ascending: true })
    .order("role", { ascending: true })
    .order("full_name", { ascending: true })
    .returns<ProfileQueryRow[]>();

  if (profilesError) {
    return {
      items: [],
      error: "Could not load staff profiles. Confirm the Step 2 migration has been applied in Supabase.",
    };
  }

  const { data: pendingRequests, error: requestsError } = await supabase
    .from("deletion_requests")
    .select(
      "id, target_profile_id, reason, manager_approved_by, deputy_manager_approved_by"
    )
    .eq("status", "pending")
    .returns<DeletionQueryRow[]>();

  if (requestsError) {
    return {
      items: [],
      error: "Could not load deletion approval requests.",
    };
  }

  const pendingByTarget = new Map<string, DeletionQueryRow>();
  for (const req of pendingRequests ?? []) {
    pendingByTarget.set(req.target_profile_id, req);
  }

  const items: StaffListItem[] = (profiles ?? []).map((p) => {
    const req = pendingByTarget.get(p.id);
    return {
      id: p.id,
      fullName: p.full_name,
      email: p.email,
      role: p.role,
      assignedModule:
        p.assigned_module_key && isModuleKey(p.assigned_module_key)
          ? p.assigned_module_key
          : null,
      jobTitle: p.job_title,
      canWriteOwnModule: p.can_write_own_module,
      status: p.status,
      pendingDeletion: req
        ? {
            id: req.id,
            reason: req.reason,
            managerApproved: Boolean(req.manager_approved_by),
            deputyManagerApproved: Boolean(req.deputy_manager_approved_by),
          }
        : null,
    };
  });

  return { items, error: null };
}
