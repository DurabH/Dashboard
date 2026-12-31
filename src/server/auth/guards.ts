import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/server/supabase/server";
import type { ModuleKey, UserRole } from "@/shared/types/roles";
import { isModuleKey } from "@/shared/types/roles";

export interface AuthenticatedProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  assignedModule: ModuleKey | null;
  jobTitle: string | null;
  canWriteOwnModule: boolean;
  status: "active" | "deactivated";
}

interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  assigned_module_key: string | null;
  job_title: string | null;
  can_write_own_module: boolean;
  status: "active" | "deactivated";
}

function mapProfile(row: ProfileRow): AuthenticatedProfile {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    assignedModule:
      row.assigned_module_key && isModuleKey(row.assigned_module_key)
        ? row.assigned_module_key
        : null,
    jobTitle: row.job_title,
    canWriteOwnModule: row.can_write_own_module,
    status: row.status,
  };
}

/**
 * Returns the currently signed-in active profile, or null if not signed in
 * or if the user has no active profile record.
 * Memoized per server request so layout and pages share one auth/profile check.
 */
export const getActiveProfile = cache(
  async (): Promise<AuthenticatedProfile | null> => {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return null;
    }

    const { data, error } = await supabase
      .from("profiles")
      .select(
        "id, email, full_name, role, assigned_module_key, job_title, can_write_own_module, status"
      )
      .eq("id", user.id)
      .eq("status", "active")
      .maybeSingle<ProfileRow>();

    if (error || !data) {
      return null;
    }

    return mapProfile(data);
  }
);

/**
 * Server guard for protected dashboard routes.
 * Redirects unauthenticated or deactivated users to /login.
 */
export async function requireActiveProfile(): Promise<AuthenticatedProfile> {
  const profile = await getActiveProfile();
  if (!profile) {
    redirect("/login");
  }
  return profile;
}
