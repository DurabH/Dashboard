"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActiveProfile } from "@/server/auth/guards";
import { writeAuditLog } from "@/server/audit/log";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";
import {
  canManageEmployees,
  canViewAllModules,
  MODULE_DEFINITIONS,
} from "@/shared/types/roles";
import {
  cancelDeletionSchema,
  createEmployeeSchema,
  deletionRequestActionSchema,
  loginSchema,
} from "@/modules/management/staff/schema";

export interface ActionState {
  ok: boolean;
  message: string;
}

function getSafeRedirectPath(rawNext: string | undefined): string | null {
  if (!rawNext) return null;
  if (!rawNext.startsWith("/") || rawNext.startsWith("//")) return null;
  if (rawNext.startsWith("/login")) return null;
  return rawNext;
}

export async function signInAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid login details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      message: "Invalid email or password.",
    };
  }

  const profile = await getActiveProfile();
  if (!profile) {
    await supabase.auth.signOut();
    return {
      ok: false,
      message:
        "No active dashboard profile is linked to this account. Contact the administrator.",
    };
  }

  const safeNext = getSafeRedirectPath(parsed.data.next);
  if (safeNext && canViewAllModules(profile.role)) {
    redirect(safeNext);
  }

  if (profile.role === "employee" && profile.assignedModule) {
    redirect(`/${profile.assignedModule}`);
  }

  redirect("/");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function createEmployeeAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canManageEmployees(actor.role)) {
    return {
      ok: false,
      message: "You do not have permission to add employees.",
    };
  }

  const parsed = createEmployeeSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    moduleKey: formData.get("moduleKey"),
    jobTitle: formData.get("jobTitle") || undefined,
    temporaryPassword: formData.get("temporaryPassword"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid employee details.",
    };
  }

  const admin = createSupabaseAdminClient();
  const defaultTitle = MODULE_DEFINITIONS[parsed.data.moduleKey].staffTitle;

  const { data: createdAuth, error: authError } =
    await admin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.temporaryPassword,
      email_confirm: true,
    });

  if (authError || !createdAuth.user) {
    return {
      ok: false,
      message: authError?.message.includes("already")
        ? "An account with this email already exists."
        : "Could not create user account. Check server configuration.",
    };
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: createdAuth.user.id,
    email: parsed.data.email,
    full_name: parsed.data.fullName,
    role: "employee",
    assigned_module_key: parsed.data.moduleKey,
    job_title: parsed.data.jobTitle || defaultTitle,
    can_write_own_module: false,
    status: "active",
    created_by: actor.id,
  });

  if (profileError) {
    // Roll back the orphaned auth user so partial accounts are not left behind.
    await admin.auth.admin.deleteUser(createdAuth.user.id);
    return {
      ok: false,
      message: "Could not save employee profile. Please try again.",
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "employee_created",
    entityType: "profile",
    entityId: createdAuth.user.id,
    newValue: {
      email: parsed.data.email,
      full_name: parsed.data.fullName,
      role: "employee",
      assigned_module_key: parsed.data.moduleKey,
      can_write_own_module: false,
    },
  });

  revalidatePath("/employees");
  return {
    ok: true,
    message: `Added ${parsed.data.fullName} with read-only access to ${MODULE_DEFINITIONS[parsed.data.moduleKey].title}.`,
  };
}

export async function requestOrApproveDeactivationAction(
  input: { targetProfileId: string; reason?: string }
): Promise<ActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canManageEmployees(actor.role)) {
    return {
      ok: false,
      message: "You do not have permission to deactivate accounts.",
    };
  }

  const parsed = deletionRequestActionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid request.",
    };
  }

  if (parsed.data.targetProfileId === actor.id) {
    return {
      ok: false,
      message: "You cannot deactivate your own account.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: target, error: targetError } = await admin
    .from("profiles")
    .select("id, full_name, email, role, status")
    .eq("id", parsed.data.targetProfileId)
    .maybeSingle<{
      id: string;
      full_name: string;
      email: string;
      role: string;
      status: string;
    }>();

  if (targetError || !target) {
    return { ok: false, message: "Employee account not found." };
  }

  if (target.status !== "active") {
    return { ok: false, message: "This account is already deactivated." };
  }

  if (target.role === "developer") {
    return {
      ok: false,
      message: "The Developer/Owner profile is protected and cannot be deleted or deactivated.",
    };
  }

  if (actor.role !== "developer" && target.role !== "employee") {
    return {
      ok: false,
      message:
        "Only the Developer/Administrator can deactivate management accounts.",
    };
  }

  const nowIso = new Date().toISOString();

  // Developer holds overall authority across the entire system.
  if (actor.role === "developer") {
    const { error: updateError } = await admin
      .from("profiles")
      .update({
        status: "deactivated",
        deactivated_at: nowIso,
        deactivated_by: actor.id,
      })
      .eq("id", target.id);

    if (updateError) {
      return { ok: false, message: "Failed to deactivate account." };
    }

    await admin
      .from("deletion_requests")
      .update({
        status: "approved",
        completed_by: actor.id,
        completed_at: nowIso,
      })
      .eq("target_profile_id", target.id)
      .eq("status", "pending");

    await admin.auth.admin.updateUserById(target.id, {
      ban_duration: "876000h",
    });

    await writeAuditLog({
      actorId: actor.id,
      actorRole: actor.role,
      action: "employee_deactivated_by_developer",
      entityType: "profile",
      entityId: target.id,
      oldValue: { status: "active" },
      newValue: { status: "deactivated", reason: parsed.data.reason ?? null },
    });

    revalidatePath("/employees");
    return {
      ok: true,
      message: `${target.full_name}'s account has been deactivated.`,
    };
  }

  // Dual approval flow for Manager and Deputy Manager.
  const { data: existing } = await admin
    .from("deletion_requests")
    .select(
      "id, manager_approved_by, deputy_manager_approved_by, reason"
    )
    .eq("target_profile_id", target.id)
    .eq("status", "pending")
    .maybeSingle<{
      id: string;
      manager_approved_by: string | null;
      deputy_manager_approved_by: string | null;
      reason: string | null;
    }>();

  const isManager = actor.role === "manager";
  let requestId: string;
  let managerApprovedBy = existing?.manager_approved_by ?? null;
  let deputyApprovedBy = existing?.deputy_manager_approved_by ?? null;

  if (isManager && managerApprovedBy) {
    return {
      ok: false,
      message: "Manager approval is already recorded. Waiting for Deputy Manager.",
    };
  }

  if (!isManager && deputyApprovedBy) {
    return {
      ok: false,
      message:
        "Deputy Manager approval is already recorded. Waiting for Manager.",
    };
  }

  if (existing) {
    requestId = existing.id;
    const updatePayload = isManager
      ? { manager_approved_by: actor.id, manager_approved_at: nowIso }
      : { deputy_manager_approved_by: actor.id, deputy_manager_approved_at: nowIso };

    const { error: reqUpdateError } = await admin
      .from("deletion_requests")
      .update(updatePayload)
      .eq("id", existing.id);

    if (reqUpdateError) {
      return { ok: false, message: "Could not record approval." };
    }
  } else {
    const insertPayload = {
      target_profile_id: target.id,
      reason: parsed.data.reason ?? null,
      status: "pending",
      requested_by: actor.id,
      manager_approved_by: isManager ? actor.id : null,
      manager_approved_at: isManager ? nowIso : null,
      deputy_manager_approved_by: !isManager ? actor.id : null,
      deputy_manager_approved_at: !isManager ? nowIso : null,
    };

    const { data: inserted, error: insertError } = await admin
      .from("deletion_requests")
      .insert(insertPayload)
      .select("id")
      .single<{ id: string }>();

    if (insertError || !inserted) {
      return { ok: false, message: "Could not create deactivation request." };
    }
    requestId = inserted.id;
  }

  if (isManager) {
    managerApprovedBy = actor.id;
  } else {
    deputyApprovedBy = actor.id;
  }

  // Only deactivate when BOTH Manager and Deputy Manager have approved.
  if (managerApprovedBy && deputyApprovedBy) {
    const { error: deactivateError } = await admin
      .from("profiles")
      .update({
        status: "deactivated",
        deactivated_at: nowIso,
        deactivated_by: actor.id,
      })
      .eq("id", target.id);

    if (deactivateError) {
      return { ok: false, message: "Approval recorded, but deactivation failed." };
    }

    await admin
      .from("deletion_requests")
      .update({
        status: "approved",
        completed_by: actor.id,
        completed_at: nowIso,
      })
      .eq("id", requestId);

    await admin.auth.admin.updateUserById(target.id, {
      ban_duration: "876000h",
    });

    await writeAuditLog({
      actorId: actor.id,
      actorRole: actor.role,
      action: "employee_deactivated_dual_approved",
      entityType: "profile",
      entityId: target.id,
      oldValue: { status: "active" },
      newValue: {
        status: "deactivated",
        request_id: requestId,
        manager_approved_by: managerApprovedBy,
        deputy_manager_approved_by: deputyApprovedBy,
      },
    });

    revalidatePath("/employees");
    return {
      ok: true,
      message: `Dual approval complete. ${target.full_name}'s account has been deactivated.`,
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "employee_deletion_approved_partial",
    entityType: "deletion_request",
    entityId: requestId,
    newValue: {
      target_profile_id: target.id,
      approved_by_role: actor.role,
    },
  });

  revalidatePath("/employees");
  return {
    ok: true,
    message: isManager
      ? `Manager approval recorded for ${target.full_name}. Waiting for Deputy Manager approval.`
      : `Deputy Manager approval recorded for ${target.full_name}. Waiting for Manager approval.`,
  };
}

export async function cancelDeactivationRequestAction(
  requestId: string
): Promise<ActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canManageEmployees(actor.role)) {
    return { ok: false, message: "You do not have permission for this action." };
  }

  const parsed = cancelDeletionSchema.safeParse({ requestId });
  if (!parsed.success) {
    return { ok: false, message: "Invalid request ID." };
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("deletion_requests")
    .update({ status: "cancelled" })
    .eq("id", parsed.data.requestId)
    .eq("status", "pending");

  if (error) {
    return { ok: false, message: "Could not cancel the pending request." };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "employee_deletion_request_cancelled",
    entityType: "deletion_request",
    entityId: parsed.data.requestId,
  });

  revalidatePath("/employees");
  return { ok: true, message: "Pending deactivation request cancelled." };
}
