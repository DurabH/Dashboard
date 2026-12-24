"use server";

import { revalidatePath } from "next/cache";
import { getActiveProfile } from "@/server/auth/guards";
import { writeAuditLog } from "@/server/audit/log";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { canWriteRecords } from "@/shared/types/roles";
import {
  addMovementSchema,
  cancelPettyCashSchema,
  createPettyCashSchema,
  handoffFinanceSchema,
} from "@/modules/petty-cash/schema";

export interface PettyCashActionState {
  ok: boolean;
  message: string;
}

function canWritePettyCash(role: string, assignedModule: string | null, canWriteOwn: boolean): boolean {
  if (role === "developer") return true;
  return role === "employee" && assignedModule === "petty-cash" && canWriteRecords("employee", canWriteOwn);
}

function toCents(value: number | string): number {
  return Math.round(Number(value) * 100);
}

export async function createPettyCashEntryAction(
  _prev: PettyCashActionState,
  formData: FormData
): Promise<PettyCashActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWritePettyCash(actor.role, actor.assignedModule, actor.canWriteOwnModule)) {
    return { ok: false, message: "You have read-only access to Petty Cash." };
  }

  const rawDept = formData.get("departmentId");
  const rawVendor = formData.get("vendorId");

  const parsed = createPettyCashSchema.safeParse({
    entryDate: formData.get("entryDate"),
    recipientName: formData.get("recipientName"),
    purpose: formData.get("purpose"),
    category: formData.get("category"),
    departmentId: typeof rawDept === "string" && rawDept.trim() ? rawDept.trim() : undefined,
    vendorId: typeof rawVendor === "string" && rawVendor.trim() ? rawVendor.trim() : undefined,
    currency: formData.get("currency") || "PKR",
    amountGiven: formData.get("amountGiven"),
    notes: (formData.get("notes") || undefined) as string | undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid petty cash entry.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("petty_cash_entries")
    .insert({
      entry_date: parsed.data.entryDate,
      recipient_name: parsed.data.recipientName,
      purpose: parsed.data.purpose,
      category: parsed.data.category,
      department_id: parsed.data.departmentId ?? null,
      vendor_id: parsed.data.vendorId ?? null,
      currency: parsed.data.currency,
      amount_given: Number(parsed.data.amountGiven).toFixed(2),
      notes: parsed.data.notes?.trim() || null,
      performed_by_label: "Khalil Ahmed",
      created_by: actor.id,
    })
    .select("id, reference_no")
    .single<{ id: string; reference_no: string }>();

  if (error || !data) {
    return { ok: false, message: "Could not save petty cash entry." };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "petty_cash_entry_created",
    entityType: "petty_cash_entries",
    entityId: data.id,
    newValue: {
      reference_no: data.reference_no,
      recipient_name: parsed.data.recipientName,
      currency: parsed.data.currency,
      amount_given: Number(parsed.data.amountGiven).toFixed(2),
      category: parsed.data.category,
    },
  });

  revalidatePath("/petty-cash");
  return { ok: true, message: `Recorded ${data.reference_no}.` };
}

export async function addPettyCashMovementAction(input: {
  entryId: string;
  movementDate: string;
  movementType: "bill" | "return";
  amount: string;
  referenceNote?: string;
}): Promise<PettyCashActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWritePettyCash(actor.role, actor.assignedModule, actor.canWriteOwnModule)) {
    return { ok: false, message: "You have read-only access to Petty Cash." };
  }

  const parsed = addMovementSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid movement details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: entry, error: entryError } = await supabase
    .from("petty_cash_entries")
    .select("id, reference_no, amount_given, status")
    .eq("id", parsed.data.entryId)
    .maybeSingle<{
      id: string;
      reference_no: string;
      amount_given: string | number;
      status: string;
    }>();

  if (entryError || !entry) {
    return { ok: false, message: "Petty cash entry not found." };
  }

  if (entry.status === "cancelled") {
    return { ok: false, message: "Cannot add movements to a cancelled entry." };
  }

  const amountStr = Number(parsed.data.amount).toFixed(2);
  const { error: moveError } = await supabase.from("petty_cash_movements").insert({
    entry_id: entry.id,
    movement_date: parsed.data.movementDate,
    movement_type: parsed.data.movementType,
    amount: amountStr,
    reference_note: parsed.data.referenceNote?.trim() || null,
    created_by: actor.id,
  });

  if (moveError) {
    return { ok: false, message: "Could not record cash movement." };
  }

  // Recompute billed & returned totals on the server using exact integer cents.
  const { data: allMoves } = await supabase
    .from("petty_cash_movements")
    .select("movement_type, amount")
    .eq("entry_id", entry.id)
    .returns<Array<{ movement_type: "bill" | "return"; amount: string | number }>>();

  let billedCents = 0;
  let returnedCents = 0;
  for (const m of allMoves ?? []) {
    if (m.movement_type === "bill") billedCents += toCents(m.amount);
    else returnedCents += toCents(m.amount);
  }

  const givenCents = toCents(entry.amount_given);
  const nextStatus =
    entry.status === "handed_to_finance"
      ? "handed_to_finance"
      : billedCents + returnedCents >= givenCents
        ? "settled"
        : "unbilled";

  await supabase
    .from("petty_cash_entries")
    .update({
      amount_billed: (billedCents / 100).toFixed(2),
      amount_returned: (returnedCents / 100).toFixed(2),
      status: nextStatus,
    })
    .eq("id", entry.id);

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: `petty_cash_${parsed.data.movementType}_added`,
    entityType: "petty_cash_entries",
    entityId: entry.id,
    newValue: {
      movement_type: parsed.data.movementType,
      amount: amountStr,
      amount_billed: (billedCents / 100).toFixed(2),
      amount_returned: (returnedCents / 100).toFixed(2),
      status: nextStatus,
    },
  });

  revalidatePath("/petty-cash");
  return {
    ok: true,
    message:
      nextStatus === "settled"
        ? `${entry.reference_no} is now settled.`
        : `Recorded ${parsed.data.movementType} on ${entry.reference_no}.`,
  };
}

export async function markHandedToFinanceAction(
  entryId: string
): Promise<PettyCashActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWritePettyCash(actor.role, actor.assignedModule, actor.canWriteOwnModule)) {
    return { ok: false, message: "You have read-only access to Petty Cash." };
  }

  const parsed = handoffFinanceSchema.safeParse({ entryId });
  if (!parsed.success) {
    return { ok: false, message: "Invalid entry ID." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("petty_cash_entries")
    .update({ status: "handed_to_finance" })
    .eq("id", parsed.data.entryId)
    .neq("status", "cancelled");

  if (error) {
    return { ok: false, message: "Could not mark entry handed to Finance." };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "petty_cash_handed_to_finance",
    entityType: "petty_cash_entries",
    entityId: parsed.data.entryId,
    newValue: { status: "handed_to_finance" },
  });

  revalidatePath("/petty-cash");
  return { ok: true, message: "Marked as handed to the Finance Department." };
}

export async function cancelPettyCashEntryAction(input: {
  entryId: string;
  reason: string;
}): Promise<PettyCashActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWritePettyCash(actor.role, actor.assignedModule, actor.canWriteOwnModule)) {
    return { ok: false, message: "You have read-only access to Petty Cash." };
  }

  const parsed = cancelPettyCashSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Provide a valid reason.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("petty_cash_entries")
    .update({ status: "cancelled", cancel_reason: parsed.data.reason })
    .eq("id", parsed.data.entryId)
    .neq("status", "cancelled");

  if (error) {
    return { ok: false, message: "Could not cancel entry." };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "petty_cash_entry_cancelled",
    entityType: "petty_cash_entries",
    entityId: parsed.data.entryId,
    newValue: { status: "cancelled", cancel_reason: parsed.data.reason },
  });

  revalidatePath("/petty-cash");
  return { ok: true, message: "Entry cancelled (kept for audit history)." };
}
