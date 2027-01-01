"use server";

import { revalidatePath } from "next/cache";
import { getActiveProfile } from "@/server/auth/guards";
import { writeAuditLog } from "@/server/audit/log";
import { createSupabaseServerClient } from "@/server/supabase/server";
import {
  CloudinaryConfigurationError,
  CloudinaryDeliveryError,
  fetchPrivateDemandPdf,
  MAX_DEMAND_PDF_BYTES,
} from "@/server/storage/cloudinary";
import {
  confirmStoreDemandImportSchema,
  cancelStoreDemandImportSchema,
  createStoreGRNSchema,
  createStoreInventoryItemSchema,
  createStoreIssueSchema,
  createStorePRSchema,
  createStoreRequestSchema,
  retryStoreDemandPdfExtractionSchema,
  updateStorePhysicalIssueStatusSchema,
} from "@/modules/store/schema";
import { canEditDemandImport, canWriteStore } from "@/modules/store/permissions";
import { extractDemandPdfText } from "@/modules/store/demand-pdf";

export interface StoreActionState {
  ok: boolean;
  message: string;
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
  if (!actor || !canWriteStore(actor)) {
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
  if (!actor || !canWriteStore(actor)) {
    return { ok: false, message: "You have read-only access to Store." };
  }
  const parsed = createStoreRequestSchema.safeParse({
    requestDate: formData.get("requestDate") || undefined,
    departmentId: optional(formData.get("departmentId")),
    costCenterId: optional(formData.get("costCenterId")),
    requestedBy: formData.get("requestedBy") || undefined,
    remarks: optional(formData.get("remarks")),
    items: parseItems(formData.get("items")),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid Store request." };
  if (
    parsed.data.items.some((item) => {
      const departmentTotal = Object.values(
        item.departmentQuantities ?? {}
      ).reduce((sum, quantity) => sum + quantity, 0);
      return (
        departmentTotal <= 0 ||
        Math.abs(departmentTotal - Number(item.quantity)) > 0.000001
      );
    })
  ) {
    return {
      ok: false,
      message:
        "Enter a quantity for at least one department and ensure the total matches.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: request, error } = await supabase.from("store_requests").insert({
    request_date: parsed.data.requestDate || new Date().toISOString().slice(0, 10),
    department_id: parsed.data.departmentId ?? null,
    cost_center_id: parsed.data.costCenterId ?? null,
    requested_by: parsed.data.requestedBy || actor.fullName || "Store",
    remarks: parsed.data.remarks ?? null,
    created_by: actor.id,
  }).select("id").single();
  if (error || !request) return { ok: false, message: "Could not save the item request." };

  const itemRows = parsed.data.items.map((item) => ({
    request_id: request.id,
    inventory_item_id: item.inventoryItemId ?? null,
    item_name: item.itemName,
    description: item.description?.trim() || null,
    quantity: Number(item.quantity),
    unit: item.unit,
    code: item.code?.trim() || null,
    rate: item.rate ?? 0,
    amount: item.amount ?? 0,
    department_quantities: item.departmentQuantities ?? {},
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

export async function confirmStoreDemandImportAction(
  formData: FormData
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor)) {
    return { ok: false, message: "You have read-only access to Store." };
  }

  const rawItems = parseItems(formData.get("items"));
  const rawApprovalHistory = formData.get("approvalHistory");
  const parsed = confirmStoreDemandImportSchema.safeParse({
    importId: formData.get("importId"),
    requestDate: formData.get("requestDate"),
    requestedBy: formData.get("requestedBy"),
    remarks: optional(formData.get("remarks")),
    sourceRequestNumber: optional(formData.get("sourceRequestNumber")),
    designation: optional(formData.get("designation")),
    deliveryServiceDate: optional(formData.get("deliveryServiceDate")),
    locationDepartment: optional(formData.get("locationDepartment")),
    approvalProgress: formData.get("approvalProgress"),
    approvalHistory: typeof rawApprovalHistory === "string" ? JSON.parse(rawApprovalHistory) : rawApprovalHistory,
    items: rawItems,
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid demand form.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: source, error: sourceError } = await supabase
    .from("store_demand_imports")
    .select("id, uploaded_by, status")
    .eq("id", parsed.data.importId)
    .maybeSingle();
  if (sourceError) {
    console.error("Could not load Store demand PDF draft:", {
      importId: parsed.data.importId,
      code: sourceError.code,
    });
    return { ok: false, message: "Could not load this demand PDF draft." };
  }
  if (!source) {
    return { ok: false, message: "Could not load this demand PDF draft." };
  }
  if (!canEditDemandImport(actor, source.uploaded_by)) {
    return { ok: false, message: "Only the uploader or Developer can confirm this demand." };
  }
  if (source.status !== "needs_review") {
    return { ok: false, message: "This demand PDF is not ready for confirmation." };
  }

  const { data: requestId, error } = await supabase.rpc(
    "confirm_store_demand_import",
    {
      p_import_id: parsed.data.importId,
      p_request_date: parsed.data.requestDate,
      p_department_id: null,
      p_requested_by: parsed.data.requestedBy,
      p_remarks: parsed.data.remarks || null,
      p_source_request_number: parsed.data.sourceRequestNumber || null,
      p_designation: parsed.data.designation || null,
      p_delivery_service_date: parsed.data.deliveryServiceDate || null,
      p_location_department: parsed.data.locationDepartment || null,
      p_approval_progress: parsed.data.approvalProgress,
      p_items: parsed.data.items.map((item) => ({
        item_name: item.itemName,
        quantity: item.quantity,
        unit: item.unit,
        estimated_cost: item.estimatedCost || null,
        budget_head: item.budgetHead || null,
        available_budget: item.availableBudget || null,
        budget_type: item.budgetType || null,
      })),
    }
  );
  if (error || typeof requestId !== "string") {
    return {
      ok: false,
      message: `Could not confirm the demand${error?.code ? ` (${error.code})` : "."}`,
    };
  }

  if (parsed.data.approvalHistory.length > 0) {
    const { error: historyError } = await supabase
      .from("store_requests")
      .update({ approval_history: parsed.data.approvalHistory })
      .eq("id", requestId);
    if (historyError) {
      console.error("Could not save approval history for confirmed demand:", {
        requestId,
        code: historyError.code,
      });
    }
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store_demand_pdf_confirmed",
    entityType: "store_requests",
    entityId: requestId,
    newValue: {
      import_id: parsed.data.importId,
      source_request_number: parsed.data.sourceRequestNumber || null,
      item_count: parsed.data.items.length,
      approval_progress: parsed.data.approvalProgress,
    },
  });
  revalidatePath("/store");
  return { ok: true, message: "Demand reviewed and recorded." };
}

export async function retryStoreDemandPdfExtractionAction(
  importId: string
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor)) {
    return { ok: false, message: "You have read-only access to Store." };
  }

  const parsedId = retryStoreDemandPdfExtractionSchema.safeParse(importId);
  if (!parsedId.success) {
    return { ok: false, message: "Invalid demand PDF draft." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: source, error: sourceError } = await supabase
    .from("store_demand_imports")
    .select("id, uploaded_by, cloudinary_public_id, status")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (sourceError) {
    console.error("Could not load Store demand PDF for extraction retry:", {
      importId: parsedId.data,
      code: sourceError.code,
    });
    return { ok: false, message: "Could not load this demand PDF draft." };
  }
  if (!source) {
    return { ok: false, message: "Could not load this demand PDF draft." };
  }
  if (!canEditDemandImport(actor, source.uploaded_by)) {
    return { ok: false, message: "Only the uploader or Developer can retry extraction." };
  }
  if (source.status !== "needs_review") {
    return { ok: false, message: "This demand PDF is not ready for extraction." };
  }

  try {
    const pdfResponse = await fetchPrivateDemandPdf(source.cloudinary_public_id);
    const declaredSize = Number(pdfResponse.headers.get("content-length"));
    if (Number.isFinite(declaredSize) && declaredSize > MAX_DEMAND_PDF_BYTES) {
      return { ok: false, message: "The stored PDF exceeds the 10 MB processing limit." };
    }
    const bytes = new Uint8Array(await pdfResponse.arrayBuffer());
    if (
      bytes.byteLength > MAX_DEMAND_PDF_BYTES ||
      !Buffer.from(bytes).subarray(0, 1024).includes("%PDF-")
    ) {
      return { ok: false, message: "The stored file is not a supported PDF." };
    }

    const extraction = await extractDemandPdfText(bytes);
    const { data: updated, error: updateError } = await supabase
      .from("store_demand_imports")
      .update({
        extracted_data: extraction.data,
        extraction_warning: extraction.warning,
      })
      .eq("id", source.id)
      .eq("status", "needs_review")
      .select("id")
      .maybeSingle();
    if (updateError) {
      console.error("Could not save retried Store demand PDF extraction:", {
        importId: source.id,
        code: updateError.code,
      });
      return { ok: false, message: "Could not save the extracted fields." };
    }
    if (!updated) {
      return { ok: false, message: "This demand PDF changed. Refresh and try again." };
    }

    await writeAuditLog({
      actorId: actor.id,
      actorRole: actor.role,
      action: "store_demand_pdf_extraction_retried",
      entityType: "store_demand_imports",
      entityId: source.id,
      newValue: {
        warning: extraction.warning,
        item_count: extraction.data.items.length,
      },
    });
    revalidatePath("/store");
    return {
      ok: true,
      message: extraction.warning
        ? `Extraction retried. ${extraction.warning}`
        : "Text extracted again. Review the fields before confirming.",
    };
  } catch (error) {
    if (error instanceof CloudinaryConfigurationError) {
      return { ok: false, message: "Cloudinary storage is not configured." };
    }
    if (error instanceof CloudinaryDeliveryError) {
      console.error("Cloudinary PDF extraction retry failed:", {
        importId: source.id,
        status: error.status,
      });
      return {
        ok: false,
        message: "Could not retrieve the PDF from Cloudinary. Check PDF delivery settings.",
      };
    }
    console.error("Store demand PDF extraction retry failed:", {
      importId: source.id,
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : "Unknown error",
    });
    return {
      ok: false,
      message: "Automatic text extraction failed again. You can complete the form manually.",
    };
  }
}

export async function cancelStoreDemandImportAction(
  importId: string
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor)) {
    return { ok: false, message: "You have read-only access to Store." };
  }

  const parsedId = cancelStoreDemandImportSchema.safeParse(importId);
  if (!parsedId.success) {
    return { ok: false, message: "Invalid demand PDF draft." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: source, error: sourceError } = await supabase
    .from("store_demand_imports")
    .select("id, uploaded_by, status, source_file_name")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (sourceError) {
    console.error("Could not load Store demand PDF for cancellation:", {
      importId: parsedId.data,
      code: sourceError.code,
    });
    return { ok: false, message: "Could not load this demand PDF draft." };
  }
  if (!source) {
    return { ok: true, message: "Upload cancellation requested." };
  }
  if (!canEditDemandImport(actor, source.uploaded_by)) {
    return { ok: false, message: "Only the uploader or Developer can cancel this draft." };
  }
  if (source.status === "confirmed") {
    return {
      ok: false,
      message: "This demand is confirmed. Cancel it from the Store request register instead.",
    };
  }
  if (source.status === "cancelled") {
    return { ok: true, message: "This demand draft is already cancelled." };
  }

  const { error } = await supabase.rpc("cancel_store_demand_import", {
    p_import_id: source.id,
  });
  if (error) {
    console.error("Could not cancel Store demand PDF draft:", {
      importId: source.id,
      code: error.code,
    });
    return {
      ok: false,
      message: `Could not cancel the draft${error.code ? ` (${error.code})` : "."}`,
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store_demand_pdf_cancelled",
    entityType: "store_demand_imports",
    entityId: source.id,
    oldValue: { status: source.status },
    newValue: {
      status: "cancelled",
      source_file_name: source.source_file_name,
      original_retained: true,
    },
  });
  revalidatePath("/store");
  return { ok: true, message: "Demand draft cancelled. The original PDF is retained for audit." };
}

export async function updateStorePhysicalIssueStatusAction(
  _previous: StoreActionState,
  formData: FormData
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor)) {
    return { ok: false, message: "You have read-only access to Store." };
  }

  const parsed = updateStorePhysicalIssueStatusSchema.safeParse({
    requestId: formData.get("requestId"),
    issueStatus: formData.get("issueStatus"),
  });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid issue status." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: request, error: requestError } = await supabase
    .from("store_requests")
    .select("id, status, physical_issue_status")
    .eq("id", parsed.data.requestId)
    .maybeSingle();
  if (requestError) return { ok: false, message: "Could not load the department request." };
  if (!request || request.status === "cancelled") {
    return { ok: false, message: "This request cannot have its issue status changed." };
  }

  const { error } = await supabase
    .from("store_requests")
    .update({ physical_issue_status: parsed.data.issueStatus })
    .eq("id", request.id);
  if (error) return { ok: false, message: "Could not update the physical issue status." };

  if (request.physical_issue_status !== parsed.data.issueStatus) {
    await writeAuditLog({
      actorId: actor.id,
      actorRole: actor.role,
      action: "store_request_issue_status_updated",
      entityType: "store_requests",
      entityId: request.id,
      oldValue: { physical_issue_status: request.physical_issue_status },
      newValue: { physical_issue_status: parsed.data.issueStatus },
    });
  }

  revalidatePath("/store");
  return { ok: true, message: "Physical issue status updated." };
}

export async function createStorePRAction(
  _previous: StoreActionState,
  formData: FormData
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor)) {
    return { ok: false, message: "You have read-only access to Store." };
  }
  const parsed = createStorePRSchema.safeParse({
    demandReceivedDate: formData.get("demandReceivedDate"),
    departmentId: optional(formData.get("departmentId")),
    costCenterCode: optional(formData.get("costCenterCode")),
    glAccount: optional(formData.get("glAccount")),
    prNumber: optional(formData.get("prNumber")),
    itemsDescription: formData.get("itemsDescription"),
    amount: formData.get("amount"),
    sentBackDate: optional(formData.get("sentBackDate")),
    remarks: optional(formData.get("remarks")),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid purchase requisition." };

  const supabase = await createSupabaseServerClient();
  const { data: pr, error } = await supabase.from("store_purchase_requisitions").insert({
    demand_received_date: parsed.data.demandReceivedDate,
    department_id: parsed.data.departmentId ?? null,
    pr_cost_center_code: parsed.data.costCenterCode ?? null,
    gl_account: parsed.data.glAccount ?? null,
    pr_number: parsed.data.prNumber ?? null,
    items_description: parsed.data.itemsDescription,
    amount: Number(parsed.data.amount),
    sent_back_to_procurement_date: parsed.data.sentBackDate ?? null,
    remarks: parsed.data.remarks ?? null,
    created_by: actor.id,
  }).select("id").single();
  if (error || !pr) return { ok: false, message: "Could not save the purchase requisition." };

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store_pr_created",
    entityType: "store_purchase_requisitions",
    entityId: pr.id,
    newValue: {
      demand_received_date: parsed.data.demandReceivedDate,
      pr_number: parsed.data.prNumber ?? null,
      amount: parsed.data.amount,
    },
  });
  revalidatePath("/store");
  return { ok: true, message: "Purchase requisition recorded." };
}

export async function createStoreGRNAction(
  _previous: StoreActionState,
  formData: FormData
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor)) {
    return { ok: false, message: "You have read-only access to Store." };
  }
  const parsed = createStoreGRNSchema.safeParse({
    invoiceReceivedDate: formData.get("invoiceReceivedDate"),
    departmentId: formData.get("departmentId"),
    purchaseRequisitionId: optional(formData.get("purchaseRequisitionId")),
    grnType: formData.get("grnType"),
    grnNumber: optional(formData.get("grnNumber")),
    amount: formData.get("amount"),
    itemsDescription: formData.get("itemsDescription"),
    poNumber: optional(formData.get("poNumber")),
    sentBackDate: optional(formData.get("sentBackDate")),
    remarks: optional(formData.get("remarks")),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid GRN." };

  const supabase = await createSupabaseServerClient();
  const { data: grn, error } = await supabase.from("store_grns").insert({
    invoice_received_date: parsed.data.invoiceReceivedDate,
    department_id: parsed.data.departmentId,
    purchase_requisition_id: parsed.data.purchaseRequisitionId ?? null,
    grn_type: parsed.data.grnType,
    grn_number: parsed.data.grnNumber ?? null,
    amount: Number(parsed.data.amount),
    items_description: parsed.data.itemsDescription,
    po_number: parsed.data.poNumber ?? null,
    sent_back_to_procurement_date: parsed.data.sentBackDate || null,
    remarks: parsed.data.remarks ?? null,
    created_by: actor.id,
  }).select("id").single();
  if (error || !grn) {
    return { ok: false, message: `Could not record the GRN${error?.code ? ` (${error.code})` : "."}` };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store_grn_received",
    entityType: "store_grns",
    entityId: grn.id,
    newValue: {
      invoice_received_date: parsed.data.invoiceReceivedDate,
      grn_number: parsed.data.grnNumber ?? null,
      amount: parsed.data.amount,
      purchase_requisition_id: parsed.data.purchaseRequisitionId ?? null,
    },
  });
  revalidatePath("/store");
  return { ok: true, message: "GRN recorded; inventory was not changed." };
}

export async function createStoreIssueAction(
  _previous: StoreActionState,
  formData: FormData
): Promise<StoreActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteStore(actor)) {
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
