"use server";

import { revalidatePath } from "next/cache";
import { getActiveProfile } from "@/server/auth/guards";
import { writeAuditLog } from "@/server/audit/log";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { canWriteRecords } from "@/shared/types/roles";
import {
  cancelMaintenanceBillSchema,
  createMaintenanceBillSchema,
  createMaintenanceWorkLogSchema,
  updateMaintenanceStatusSchema,
} from "@/modules/maintenance/schema";

export interface MaintenanceActionState {
  ok: boolean;
  message: string;
}

function canWriteMaintenance(
  role: string,
  assignedModule: string | null,
  canWriteOwn: boolean
): boolean {
  if (role === "developer") return true;
  return (
    role === "employee" &&
    assignedModule === "maintenance" &&
    canWriteRecords("employee", canWriteOwn)
  );
}

function readOptionalText(value: FormDataEntryValue | null): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export async function createMaintenanceBillAction(
  _previousState: MaintenanceActionState,
  formData: FormData
): Promise<MaintenanceActionState> {
  const actor = await getActiveProfile();
  if (
    !actor ||
    !canWriteMaintenance(
      actor.role,
      actor.assignedModule,
      actor.canWriteOwnModule
    )
  ) {
    return { ok: false, message: "You have read-only access to Maintenance." };
  }

  const rawItems = formData.get("items");
  if (typeof rawItems !== "string") {
    return { ok: false, message: "Add at least one valid bill item." };
  }

  let items: unknown;
  try {
    items = JSON.parse(rawItems);
  } catch {
    return { ok: false, message: "Bill items are not valid. Review the item rows." };
  }

  const parsed = createMaintenanceBillSchema.safeParse({
    billDate: formData.get("billDate"),
    billNumber: readOptionalText(formData.get("billNumber")),
    supplier: formData.get("supplier"),
    purchaseType: formData.get("purchaseType"),
    taxCharges: formData.get("taxCharges"),
    paymentMode: readOptionalText(formData.get("paymentMode")),
    status: formData.get("status"),
    purchasedBy: formData.get("purchasedBy"),
    remarks: readOptionalText(formData.get("remarks")),
    items,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid maintenance bill details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: billId, error } = await supabase.rpc(
    "create_maintenance_bill",
    {
      p_bill_date: parsed.data.billDate,
      p_bill_number: parsed.data.billNumber ?? "",
      p_supplier: parsed.data.supplier,
      p_purchase_type: parsed.data.purchaseType,
      p_tax_charges: parsed.data.taxCharges,
      p_payment_mode: parsed.data.paymentMode ?? "",
      p_status: parsed.data.status,
      p_purchased_by: parsed.data.purchasedBy,
      p_remarks: parsed.data.remarks ?? "",
      p_items: parsed.data.items.map((item) => ({
        description: item.description,
        category: item.category,
        location_id: item.locationId ?? null,
        quantity: item.quantity,
        unit: item.unit,
        rate: item.rate,
      })),
    }
  );

  if (error || !billId) {
    console.error("Could not create maintenance bill:", { code: error?.code });
    return {
      ok: false,
      message: `Could not save Maintenance bill${error?.code ? ` (${error.code})` : ""}.`,
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "maintenance_bill_created",
    entityType: "maintenance_bills",
    entityId: billId,
    newValue: {
      bill_date: parsed.data.billDate,
      bill_number: parsed.data.billNumber ?? null,
      supplier: parsed.data.supplier,
      purchase_type: parsed.data.purchaseType,
      status: parsed.data.status,
      item_count: parsed.data.items.length,
    },
  });

  revalidatePath("/maintenance");
  return { ok: true, message: "Maintenance bill recorded." };
}

export async function updateMaintenanceBillStatusAction(
  billId: string,
  status: string
): Promise<MaintenanceActionState> {
  const actor = await getActiveProfile();
  if (
    !actor ||
    !canWriteMaintenance(
      actor.role,
      actor.assignedModule,
      actor.canWriteOwnModule
    )
  ) {
    return { ok: false, message: "You have read-only access to Maintenance." };
  }

  const parsed = updateMaintenanceStatusSchema.safeParse({ billId, status });
  if (!parsed.success) {
    return { ok: false, message: "Select a valid Maintenance bill status." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: bill, error: readError } = await supabase
    .from("maintenance_bills")
    .select("id, status")
    .eq("id", parsed.data.billId)
    .maybeSingle<{ id: string; status: string }>();

  if (readError || !bill) {
    return { ok: false, message: "Maintenance bill not found." };
  }
  if (bill.status === "cancelled") {
    return { ok: false, message: "A cancelled bill cannot be changed." };
  }

  const { error } = await supabase
    .from("maintenance_bills")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.billId)
    .neq("status", "cancelled");

  if (error) {
    console.error("Could not update maintenance bill status:", {
      code: error.code,
    });
    return {
      ok: false,
      message: `Could not update bill status${error.code ? ` (${error.code})` : ""}.`,
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "maintenance_bill_status_updated",
    entityType: "maintenance_bills",
    entityId: parsed.data.billId,
    oldValue: { status: bill.status },
    newValue: { status: parsed.data.status },
  });

  revalidatePath("/maintenance");
  return { ok: true, message: "Maintenance bill status updated." };
}

export async function cancelMaintenanceBillAction(
  billId: string,
  reason: string
): Promise<MaintenanceActionState> {
  const actor = await getActiveProfile();
  if (
    !actor ||
    !canWriteMaintenance(
      actor.role,
      actor.assignedModule,
      actor.canWriteOwnModule
    )
  ) {
    return { ok: false, message: "You have read-only access to Maintenance." };
  }

  const parsed = cancelMaintenanceBillSchema.safeParse({ billId, reason });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Provide a cancellation reason.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: bill, error: readError } = await supabase
    .from("maintenance_bills")
    .select("id, status")
    .eq("id", parsed.data.billId)
    .maybeSingle<{ id: string; status: string }>();

  if (readError || !bill) {
    return { ok: false, message: "Maintenance bill not found." };
  }
  if (bill.status === "cancelled") {
    return { ok: false, message: "Maintenance bill is already cancelled." };
  }

  const { error } = await supabase
    .from("maintenance_bills")
    .update({
      status: "cancelled",
      cancel_reason: parsed.data.reason,
    })
    .eq("id", parsed.data.billId)
    .neq("status", "cancelled");

  if (error) {
    console.error("Could not cancel maintenance bill:", { code: error.code });
    return {
      ok: false,
      message: `Could not cancel Maintenance bill${error.code ? ` (${error.code})` : ""}.`,
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "maintenance_bill_cancelled",
    entityType: "maintenance_bills",
    entityId: parsed.data.billId,
    oldValue: { status: bill.status },
    newValue: { status: "cancelled", cancel_reason: parsed.data.reason },
  });

  revalidatePath("/maintenance");
  return { ok: true, message: "Maintenance bill cancelled and retained for audit." };
}

export async function createMaintenanceWorkLogAction(
  _previousState: MaintenanceActionState,
  formData: FormData
): Promise<MaintenanceActionState> {
  const actor = await getActiveProfile();
  if (
    !actor ||
    !canWriteMaintenance(
      actor.role,
      actor.assignedModule,
      actor.canWriteOwnModule
    )
  ) {
    return { ok: false, message: "You have read-only access to Maintenance." };
  }

  const parsed = createMaintenanceWorkLogSchema.safeParse({
    workDate: formData.get("workDate"),
    trade: formData.get("trade"),
    workDetails: formData.get("workDetails"),
    locationId: readOptionalText(formData.get("locationId")),
    workerNames: readOptionalText(formData.get("workerNames")),
    remarks: readOptionalText(formData.get("remarks")),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid completed-work details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("maintenance_work_logs")
    .insert({
      work_date: parsed.data.workDate,
      trade: parsed.data.trade,
      work_details: parsed.data.workDetails,
      location_id: parsed.data.locationId ?? null,
      worker_names: parsed.data.workerNames ?? null,
      remarks: parsed.data.remarks ?? null,
      created_by: actor.id,
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) {
    console.error("Could not record completed maintenance work:", {
      code: error?.code,
    });
    return {
      ok: false,
      message: `Could not save completed work${error?.code ? ` (${error.code})` : ""}.`,
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "maintenance_work_log_created",
    entityType: "maintenance_work_logs",
    entityId: data.id,
    newValue: {
      work_date: parsed.data.workDate,
      trade: parsed.data.trade,
      work_details: parsed.data.workDetails,
      location_id: parsed.data.locationId ?? null,
      worker_names: parsed.data.workerNames ?? null,
    },
  });

  revalidatePath("/maintenance");
  return { ok: true, message: "Completed work recorded." };
}
