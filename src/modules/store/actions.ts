"use server";

import { revalidatePath } from "next/cache";
import { getActiveProfile } from "@/server/auth/guards";
import { writeAuditLog } from "@/server/audit/log";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { canWriteRecords } from "@/shared/types/roles";
import {
  createStoreGRNSchema,
  createStoreInventoryItemSchema,
  createStoreIssueSchema,
  createStorePRSchema,
  createStoreRequestSchema,
} from "@/modules/store/schema";

export interface StoreActionState {
  ok: boolean;
  message: string;
}

function canWriteStore(role: string, assignedModule: string | null, canWriteOwn: boolean): boolean {
  if (role === "developer") return true;
  return role === "employee" && assignedModule === "store" && canWriteRecords("employee", canWriteOwn);
}

function optional(value: FormDataEntryValue | null): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function parseItems(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function createStoreInventoryItemAction(
  _previous: StoreActionState,
  formData: FormData
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor.role, actor.assignedModule, actor.canWriteOwnModule)) {
    return { ok: false, message: "You have read-only access to Store." };
  }
  const parsed = createStoreInventoryItemSchema.safeParse({
    name: formData.get("name"),
    category: optional(formData.get("category")),
    unit: formData.get("unit"),
    reorderLevel: formData.get("reorderLevel"),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid inventory item." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("store_inventory_items").insert({
    name: parsed.data.name,
    category: parsed.data.category ?? null,
    unit: parsed.data.unit,
    reorder_level: Number(parsed.data.reorderLevel),
    created_by: actor.id,
  }).select("id").single();
  if (error || !data) return { ok: false, message: "Could not add the inventory item." };

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store_inventory_item_created",
    entityType: "store_inventory_items",
    entityId: data.id,
    newValue: { name: parsed.data.name, unit: parsed.data.unit },
  });
  revalidatePath("/store");
  return { ok: true, message: "Inventory item added." };
}

export async function createStoreRequestAction(
  _previous: StoreActionState,
  formData: FormData
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor.role, actor.assignedModule, actor.canWriteOwnModule)) {
    return { ok: false, message: "You have read-only access to Store." };
  }
  const parsed = createStoreRequestSchema.safeParse({
    requestDate: formData.get("requestDate"),
    departmentId: optional(formData.get("departmentId")),
    costCenterId: optional(formData.get("costCenterId")),
    requestedBy: formData.get("requestedBy"),
    remarks: optional(formData.get("remarks")),
    items: parseItems(formData.get("items")),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid Store request." };

  const supabase = await createSupabaseServerClient();
  const { data: request, error } = await supabase.from("store_requests").insert({
    request_date: parsed.data.requestDate,
    department_id: parsed.data.departmentId ?? null,
    cost_center_id: parsed.data.costCenterId ?? null,
    requested_by: parsed.data.requestedBy,
    remarks: parsed.data.remarks ?? null,
    created_by: actor.id,
  }).select("id").single();
  if (error || !request) return { ok: false, message: "Could not save the item request." };

  const itemRows = parsed.data.items.map((item) => ({
    request_id: request.id,
    inventory_item_id: item.inventoryItemId ?? null,
    item_name: item.itemName,
    quantity: Number(item.quantity),
    unit: item.unit,
  }));
  const { error: itemError } = await supabase.from("store_request_items").insert(itemRows);
  if (itemError) return { ok: false, message: "Request was created but its items could not be saved." };

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store_request_created",
    entityType: "store_requests",
    entityId: request.id,
    newValue: { request_date: parsed.data.requestDate, item_count: itemRows.length },
  });
  revalidatePath("/store");
  return { ok: true, message: "Item request recorded." };
}

export async function createStorePRAction(
  _previous: StoreActionState,
  formData: FormData
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor.role, actor.assignedModule, actor.canWriteOwnModule)) {
    return { ok: false, message: "You have read-only access to Store." };
  }
  const parsed = createStorePRSchema.safeParse({
    demandReceivedDate: formData.get("demandReceivedDate"),
    departmentId: optional(formData.get("departmentId")),
    costCenterId: optional(formData.get("costCenterId")),
    glAccount: optional(formData.get("glAccount")),
    prNumber: optional(formData.get("prNumber")),
    sentBackDate: optional(formData.get("sentBackDate")),
    remarks: optional(formData.get("remarks")),
    items: parseItems(formData.get("items")),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid purchase requisition." };

  const supabase = await createSupabaseServerClient();
  const { data: pr, error } = await supabase.from("store_purchase_requisitions").insert({
    demand_received_date: parsed.data.demandReceivedDate,
    department_id: parsed.data.departmentId ?? null,
    cost_center_id: parsed.data.costCenterId ?? null,
    gl_account: parsed.data.glAccount ?? null,
    pr_number: parsed.data.prNumber ?? null,
    sent_back_to_procurement_date: parsed.data.sentBackDate ?? null,
    remarks: parsed.data.remarks ?? null,
    created_by: actor.id,
  }).select("id").single();
  if (error || !pr) return { ok: false, message: "Could not save the purchase requisition." };

  const { error: itemError } = await supabase.from("store_purchase_requisition_items").insert(
    parsed.data.items.map((item) => ({
      requisition_id: pr.id,
      item_name: item.itemName,
      quantity: Number(item.quantity),
      unit: item.unit,
      amount: Number(item.amount),
    }))
  );
  if (itemError) return { ok: false, message: "PR was created but its items could not be saved." };

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store_pr_created",
    entityType: "store_purchase_requisitions",
    entityId: pr.id,
    newValue: { demand_received_date: parsed.data.demandReceivedDate, item_count: parsed.data.items.length },
  });
  revalidatePath("/store");
  return { ok: true, message: "Purchase requisition recorded." };
}

export async function createStoreGRNAction(
  _previous: StoreActionState,
  formData: FormData
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor.role, actor.assignedModule, actor.canWriteOwnModule)) {
    return { ok: false, message: "You have read-only access to Store." };
  }
  const parsed = createStoreGRNSchema.safeParse({
    invoiceReceivedDate: formData.get("invoiceReceivedDate"),
    departmentId: optional(formData.get("departmentId")),
    grnType: formData.get("grnType"),
    grnNumber: optional(formData.get("grnNumber")),
    amount: formData.get("amount"),
    poNumber: optional(formData.get("poNumber")),
    sentBackDate: optional(formData.get("sentBackDate")),
    remarks: optional(formData.get("remarks")),
    status: formData.get("status"),
    items: parseItems(formData.get("items")),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid GRN." };

  const supabase = await createSupabaseServerClient();
  const { data: grnId, error } = await supabase.rpc("receive_store_grn", {
    p_invoice_received_date: parsed.data.invoiceReceivedDate,
    p_department_id: parsed.data.departmentId ?? null,
    p_grn_type: parsed.data.grnType,
    p_grn_number: parsed.data.grnNumber ?? "",
    p_amount: Number(parsed.data.amount),
    p_po_number: parsed.data.poNumber ?? "",
    p_sent_back_to_procurement_date: parsed.data.sentBackDate || null,
    p_remarks: parsed.data.remarks ?? "",
    p_status: parsed.data.status,
    p_items: parsed.data.items.map((item) => ({
      inventory_item_id: item.inventoryItemId,
      quantity_received: Number(item.quantity),
      unit: item.unit,
      unit_cost: Number(item.unitCost),
    })),
  });
  if (error || !grnId) return { ok: false, message: `Could not receive goods${error?.code ? ` (${error.code})` : ""}.` };

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store_grn_received",
    entityType: "store_grns",
    entityId: grnId,
    newValue: { invoice_received_date: parsed.data.invoiceReceivedDate, amount: parsed.data.amount },
  });
  revalidatePath("/store");
  return { ok: true, message: "Goods received and inventory updated." };
}

export async function createStoreIssueAction(
  _previous: StoreActionState,
  formData: FormData
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor.role, actor.assignedModule, actor.canWriteOwnModule)) {
    return { ok: false, message: "You have read-only access to Store." };
  }
  const parsed = createStoreIssueSchema.safeParse({
    issueDate: formData.get("issueDate"),
    departmentId: optional(formData.get("departmentId")),
    requestId: optional(formData.get("requestId")),
    requestItemId: optional(formData.get("requestItemId")),
    issuedTo: formData.get("issuedTo"),
    remarks: optional(formData.get("remarks")),
    inventoryItemId: formData.get("inventoryItemId"),
    quantity: formData.get("quantity"),
    unit: formData.get("unit"),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid Store issue." };

  const supabase = await createSupabaseServerClient();
  const { data: issueId, error } = await supabase.rpc("issue_store_items", {
    p_issue_date: parsed.data.issueDate,
    p_department_id: parsed.data.departmentId ?? null,
    p_request_id: parsed.data.requestId ?? null,
    p_issued_to: parsed.data.issuedTo,
    p_remarks: parsed.data.remarks ?? "",
    p_items: [{
      inventory_item_id: parsed.data.inventoryItemId,
      request_item_id: parsed.data.requestItemId ?? null,
      quantity: Number(parsed.data.quantity),
      unit: parsed.data.unit,
    }],
  });
  if (error || !issueId) {
    return {
      ok: false,
      message: `Could not issue item${error?.code ? ` (${error.code})` : ". Check available stock."}`,
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store_items_issued",
    entityType: "store_issues",
    entityId: issueId,
    newValue: {
      issue_date: parsed.data.issueDate,
      inventory_item_id: parsed.data.inventoryItemId,
      quantity: parsed.data.quantity,
    },
  });
  revalidatePath("/store");
  return { ok: true, message: "Inventory issued successfully." };
}
