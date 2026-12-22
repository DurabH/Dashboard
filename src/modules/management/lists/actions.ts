"use server";

import { revalidatePath } from "next/cache";
import { getActiveProfile } from "@/server/auth/guards";
import { writeAuditLog } from "@/server/audit/log";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { canManageEmployees } from "@/shared/types/roles";
import {
  createCostCenterSchema,
  createDepartmentSchema,
  createLocationSchema,
  createVendorSchema,
  toggleListActiveSchema,
  type ListKind,
} from "@/modules/management/lists/schema";

export interface ListActionState {
  ok: boolean;
  message: string;
}

function getDuplicateMessage(code: string | undefined, fallback: string): string {
  if (code === "23505") {
    return "An entry with that name or code already exists.";
  }
  return fallback;
}

export async function createDepartmentAction(
  _prev: ListActionState,
  formData: FormData
): Promise<ListActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canManageEmployees(actor.role)) {
    return { ok: false, message: "Only management can modify shared lists." };
  }

  const parsed = createDepartmentSchema.safeParse({
    name: formData.get("name"),
    code: (formData.get("code") || undefined) as string | undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid department details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const codeValue = parsed.data.code?.trim() ? parsed.data.code.trim() : null;

  const { data, error } = await supabase
    .from("departments")
    .insert({
      name: parsed.data.name,
      code: codeValue,
      created_by: actor.id,
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) {
    return {
      ok: false,
      message: getDuplicateMessage(error?.code, "Could not add department."),
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "list_item_created",
    entityType: "departments",
    entityId: data.id,
    newValue: { name: parsed.data.name, code: codeValue },
  });

  revalidatePath("/lists");
  return { ok: true, message: `Added department "${parsed.data.name}".` };
}

export async function createCostCenterAction(
  _prev: ListActionState,
  formData: FormData
): Promise<ListActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canManageEmployees(actor.role)) {
    return { ok: false, message: "Only management can modify shared lists." };
  }

  const rawDeptId = formData.get("departmentId");
  const parsed = createCostCenterSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    departmentId:
      typeof rawDeptId === "string" && rawDeptId.trim()
        ? rawDeptId.trim()
        : undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid cost center details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("cost_centers")
    .insert({
      code: parsed.data.code,
      name: parsed.data.name,
      department_id: parsed.data.departmentId ?? null,
      created_by: actor.id,
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) {
    return {
      ok: false,
      message: getDuplicateMessage(error?.code, "Could not add cost center."),
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "list_item_created",
    entityType: "cost_centers",
    entityId: data.id,
    newValue: {
      code: parsed.data.code,
      name: parsed.data.name,
      department_id: parsed.data.departmentId ?? null,
    },
  });

  revalidatePath("/lists");
  return { ok: true, message: `Added cost center "${parsed.data.code}".` };
}

export async function createLocationAction(
  _prev: ListActionState,
  formData: FormData
): Promise<ListActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canManageEmployees(actor.role)) {
    return { ok: false, message: "Only management can modify shared lists." };
  }

  const parsed = createLocationSchema.safeParse({
    name: formData.get("name"),
    area: (formData.get("area") || undefined) as string | undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid location details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const areaValue = parsed.data.area?.trim() ? parsed.data.area.trim() : null;

  const { data, error } = await supabase
    .from("locations")
    .insert({
      name: parsed.data.name,
      area: areaValue,
      created_by: actor.id,
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) {
    return {
      ok: false,
      message: getDuplicateMessage(error?.code, "Could not add location."),
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "list_item_created",
    entityType: "locations",
    entityId: data.id,
    newValue: { name: parsed.data.name, area: areaValue },
  });

  revalidatePath("/lists");
  return { ok: true, message: `Added location "${parsed.data.name}".` };
}

export async function createVendorAction(
  _prev: ListActionState,
  formData: FormData
): Promise<ListActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canManageEmployees(actor.role)) {
    return { ok: false, message: "Only management can modify shared lists." };
  }

  const parsed = createVendorSchema.safeParse({
    name: formData.get("name"),
    contactInfo: (formData.get("contactInfo") || undefined) as string | undefined,
    notes: (formData.get("notes") || undefined) as string | undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid vendor details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const contactValue = parsed.data.contactInfo?.trim()
    ? parsed.data.contactInfo.trim()
    : null;
  const notesValue = parsed.data.notes?.trim() ? parsed.data.notes.trim() : null;

  const { data, error } = await supabase
    .from("vendors")
    .insert({
      name: parsed.data.name,
      contact_info: contactValue,
      notes: notesValue,
      created_by: actor.id,
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) {
    return {
      ok: false,
      message: getDuplicateMessage(error?.code, "Could not add vendor."),
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "list_item_created",
    entityType: "vendors",
    entityId: data.id,
    newValue: {
      name: parsed.data.name,
      contact_info: contactValue,
      notes: notesValue,
    },
  });

  revalidatePath("/lists");
  return { ok: true, message: `Added vendor "${parsed.data.name}".` };
}

export async function toggleListItemActiveAction(input: {
  kind: ListKind;
  id: string;
  nextActive: boolean;
}): Promise<ListActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canManageEmployees(actor.role)) {
    return { ok: false, message: "Only management can modify shared lists." };
  }

  const parsed = toggleListActiveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid request." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from(parsed.data.kind)
    .update({ is_active: parsed.data.nextActive })
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, message: "Could not update item status." };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: parsed.data.nextActive
      ? "list_item_reactivated"
      : "list_item_deactivated",
    entityType: parsed.data.kind,
    entityId: parsed.data.id,
    oldValue: { is_active: !parsed.data.nextActive },
    newValue: { is_active: parsed.data.nextActive },
  });

  revalidatePath("/lists");
  return {
    ok: true,
    message: parsed.data.nextActive
      ? "Item reactivated."
      : "Item deactivated (preserved for historical records).",
  };
}
