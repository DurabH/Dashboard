import { createSupabaseServerClient } from "@/server/supabase/server";
import type {
  StoreGRNStatus,
  StorePhysicalIssueStatus,
  StorePRStatus,
  StoreRequestStatus,
} from "@/modules/store/schema";
import {
  demandPdfDraftSchema,
  emptyDemandPdfDraft,
  type DemandApprovalEntry,
  type DemandPdfDraft,
} from "@/modules/store/demand-pdf";

export interface StoreOption {
  id: string;
  name: string;
}

export interface StoreRequest {
  id: string;
  referenceNo: string;
  requestDate: string;
  createdAt: string;
  departmentName: string | null;
  locationDepartment: string | null;
  requestedBy: string;
  sourceRequestNumber: string | null;
  designation: string | null;
  deliveryServiceDate: string | null;
  approvalProgress: number;
  approvalHistory: DemandApprovalEntry[];
  remarks: string | null;
  status: StoreRequestStatus;
  physicalIssueStatus: StorePhysicalIssueStatus;
  sourcePdf: { id: string; fileName: string } | null;
  items: Array<{
    id: string;
    itemName: string;
    description: string | null;
    code: string | null;
    quantity: number;
    unit: string;
    rate: number;
    amount: number;
    departmentQuantities: Record<string, number>;
    estimatedCost: number | null;
    budgetHead: string | null;
    availableBudget: string | null;
    budgetType: string | null;
  }>;
}

export type StoreDemandImportStatus =
  | "uploading"
  | "needs_review"
  | "confirmed"
  | "failed"
  | "cancelled";

export interface StoreDemandImport {
  id: string;
  fileName: string;
  status: StoreDemandImportStatus;
  extractedData: DemandPdfDraft;
  extractionWarning: string | null;
  uploadError: string | null;
  uploadedBy: string;
  confirmedRequestId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StorePR {
  id: string;
  referenceNo: string;
  demandReceivedDate: string;
  createdAt: string;
  departmentName: string | null;
  costCenterCode: string | null;
  glAccount: string | null;
  itemsDescription: string | null;
  amount: number;
  prNumber: string | null;
  sentBackDate: string | null;
  remarks: string | null;
  status: StorePRStatus;
}

export interface StoreGRN {
  id: string;
  referenceNo: string;
  invoiceReceivedDate: string;
  createdAt: string;
  departmentName: string | null;
  grnType: string;
  itemsDescription: string | null;
  grnNumber: string | null;
  amount: number;
  poNumber: string | null;
  linkedPRNumber: string | null;
  sentBackDate: string | null;
  remarks: string | null;
  status: StoreGRNStatus;
}

export interface StoreReferenceValues {
  prCostCenter: string[];
  prGL: string[];
  prItems: string[];
  prNumber: string[];
  grnType: string[];
  grnItems: string[];
  grnNumber: string[];
  grnPONumber: string[];
}

export interface StoreData {
  requests: StoreRequest[];
  demandImports: StoreDemandImport[];
  demandImportsError: string | null;
  prs: StorePR[];
  grns: StoreGRN[];
  departments: StoreOption[];
  referenceValues: StoreReferenceValues;
  error: string | null;
}

function numberValue(value: number | string): number {
  return Number(value);
}

export async function getStoreData(): Promise<StoreData> {
  const supabase = await createSupabaseServerClient();
  const [
    inventoryResult,
    requestsResult,
    requestItemsResult,
    demandImportsResult,
    confirmedDemandPdfsResult,
    prsResult,
    prItemsResult,
    grnsResult,
    grnItemsResult,
    departmentsResult,
    costCentersResult,
    referenceValuesResult,
  ] = await Promise.all([
    supabase.from("store_inventory_items").select("id, name, unit"),
    supabase.from("store_requests")
      .select("id, reference_no, request_date, created_at, department_id, requested_by, remarks, status, physical_issue_status, source_request_number, designation, delivery_service_date, location_department, approval_progress, approval_history")
      .order("request_date", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("store_request_items")
      .select("id, request_id, item_name, description, code, quantity, unit, rate, amount, department_quantities, estimated_cost, budget_head, available_budget, budget_type"),
    supabase.from("store_demand_imports")
      .select("id, source_file_name, status, extracted_data, extraction_warning, upload_error, uploaded_by, confirmed_request_id, created_at, updated_at")
      .neq("status", "confirmed")
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("store_demand_imports")
      .select("id, source_file_name, confirmed_request_id")
      .eq("status", "confirmed"),
    supabase.from("store_purchase_requisitions")
      .select("id, reference_no, demand_received_date, created_at, department_id, cost_center_id, pr_cost_center_code, gl_account, items_description, amount, pr_number, sent_back_to_procurement_date, remarks, status")
      .order("demand_received_date", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("store_purchase_requisition_items")
      .select("requisition_id, item_name, quantity, unit, amount"),
    supabase.from("store_grns")
      .select("id, reference_no, invoice_received_date, created_at, department_id, grn_type, items_description, grn_number, amount, po_number, purchase_requisition_id, sent_back_to_procurement_date, remarks, status")
      .order("invoice_received_date", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("store_grn_items")
      .select("grn_id, inventory_item_id, quantity_received, unit"),
    supabase.from("departments").select("id, name").eq("is_active", true).order("name"),
    supabase.from("cost_centers").select("id, code"),
    supabase.from("store_register_reference_values")
      .select("register_key, field_key, value")
      .order("value"),
  ]);

  const referenceValues: StoreReferenceValues = {
    prCostCenter: [],
    prGL: [],
    prItems: [],
    prNumber: [],
    grnType: [],
    grnItems: [],
    grnNumber: [],
    grnPONumber: [],
  };
  for (const row of referenceValuesResult.data ?? []) {
    if (row.field_key === "cost_center") referenceValues.prCostCenter.push(row.value);
    else if (row.field_key === "gl") referenceValues.prGL.push(row.value);
    else if (row.field_key === "items") referenceValues.prItems.push(row.value);
    else if (row.field_key === "pr_number") referenceValues.prNumber.push(row.value);
    else if (row.field_key === "grn_type") referenceValues.grnType.push(row.value);
    else if (row.field_key === "grn_items") referenceValues.grnItems.push(row.value);
    else if (row.field_key === "grn_number") referenceValues.grnNumber.push(row.value);
    else if (row.field_key === "po_number") referenceValues.grnPONumber.push(row.value);
  }

  const results = [
    inventoryResult,
    requestsResult,
    requestItemsResult,
    prsResult,
    prItemsResult,
    grnsResult,
    grnItemsResult,
  ];
  if (results.some((result) => result.error)) {
    return {
      requests: [],
      demandImports: [],
      demandImportsError: null,
      prs: [],
      grns: [],
      departments: departmentsResult.data ?? [],
      referenceValues,
      error: "Could not load Store registers. Confirm migrations 0006_store.sql, 0010_store_procurement_registers.sql, and 0016_store_demand_documents.sql have been run in Supabase.",
    };
  }

  const departments = new Map(
    (departmentsResult.data ?? []).map((row) => [row.id, row.name])
  );
  const costCenterCodes = new Map(
    (costCentersResult.data ?? []).map((row) => [row.id, row.code])
  );
  const inventoryItems = new Map(
    (inventoryResult.data ?? []).map((row) => [row.id, { name: row.name, unit: row.unit }])
  );

  const itemsByRequest = new Map<string, StoreRequest["items"]>();
  for (const row of requestItemsResult.data ?? []) {
    const items = itemsByRequest.get(row.request_id) ?? [];
    const rawDeptQty =
      row.department_quantities &&
      typeof row.department_quantities === "object" &&
      !Array.isArray(row.department_quantities)
        ? (row.department_quantities as Record<string, unknown>)
        : {};
    const departmentQuantities: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawDeptQty)) {
      const n = typeof v === "string" || typeof v === "number" ? numberValue(v) : 0;
      if (n > 0) departmentQuantities[k] = n;
    }

    items.push({
      id: row.id,
      itemName: row.item_name,
      description: row.description ?? null,
      code: row.code ?? null,
      quantity: numberValue(row.quantity),
      unit: row.unit,
      rate: numberValue(row.rate),
      amount: numberValue(row.amount),
      departmentQuantities,
      estimatedCost: row.estimated_cost === null ? null : numberValue(row.estimated_cost),
      budgetHead: row.budget_head,
      availableBudget: row.available_budget,
      budgetType: row.budget_type,
    });
    itemsByRequest.set(row.request_id, items);
  }

  const demandImports: StoreDemandImport[] = (demandImportsResult.data ?? []).map((row) => {
    const parsedDraft = demandPdfDraftSchema.safeParse(row.extracted_data);
    if (!parsedDraft.success) {
      console.error("Stored Store demand PDF review data is invalid:", {
        importId: row.id,
      });
    }
    return {
      id: row.id,
      fileName: row.source_file_name,
      status: row.status,
      extractedData: parsedDraft.success ? parsedDraft.data : emptyDemandPdfDraft(),
      extractionWarning: parsedDraft.success
        ? row.extraction_warning
        : row.extraction_warning ?? "Stored review data could not be read. Complete the form manually.",
      uploadError: row.upload_error,
      uploadedBy: row.uploaded_by,
      confirmedRequestId: row.confirmed_request_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
  const demandPdfByRequest = new Map(
    (confirmedDemandPdfsResult.data ?? []).flatMap((item) =>
      item.confirmed_request_id
        ? [[item.confirmed_request_id, { id: item.id, fileName: item.source_file_name }] as const]
        : []
    )
  );

  const legacyPRItems = new Map<string, string[]>();
  const legacyPRAmounts = new Map<string, number>();
  for (const row of prItemsResult.data ?? []) {
    const items = legacyPRItems.get(row.requisition_id) ?? [];
    items.push(`${row.item_name} (${numberValue(row.quantity)} ${row.unit})`);
    legacyPRItems.set(row.requisition_id, items);
    legacyPRAmounts.set(
      row.requisition_id,
      (legacyPRAmounts.get(row.requisition_id) ?? 0) +
        Math.round(numberValue(row.amount) * 100)
    );
  }

  const legacyGRNItems = new Map<string, string[]>();
  for (const row of grnItemsResult.data ?? []) {
    const inventoryItem = inventoryItems.get(row.inventory_item_id);
    const itemText = inventoryItem
      ? `${inventoryItem.name} (${numberValue(row.quantity_received)} ${row.unit})`
      : `${numberValue(row.quantity_received)} ${row.unit}`;
    const items = legacyGRNItems.get(row.grn_id) ?? [];
    items.push(itemText);
    legacyGRNItems.set(row.grn_id, items);
  }

  const prNumbers = new Map(
    (prsResult.data ?? []).map((row) => [
      row.id,
      row.pr_number || row.reference_no,
    ])
  );

  return {
    requests: (requestsResult.data ?? []).map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      requestDate: row.request_date,
      createdAt: row.created_at,
      departmentName: row.department_id ? departments.get(row.department_id) ?? null : null,
      locationDepartment: row.location_department,
      requestedBy: row.requested_by,
      sourceRequestNumber: row.source_request_number,
      designation: row.designation,
      deliveryServiceDate: row.delivery_service_date,
      approvalProgress: row.approval_progress,
      approvalHistory: Array.isArray(row.approval_history) ? row.approval_history : [],
      remarks: row.remarks,
      status: row.status,
      physicalIssueStatus: row.physical_issue_status,
      sourcePdf: demandPdfByRequest.get(row.id) ?? null,
      items: itemsByRequest.get(row.id) ?? [],
    })),
    demandImports,
    demandImportsError: demandImportsResult.error || confirmedDemandPdfsResult.error
      ? "Could not load demand PDF records. Confirm migration 0016_store_demand_documents.sql has been applied."
      : null,
    prs: (prsResult.data ?? []).map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      demandReceivedDate: row.demand_received_date,
      createdAt: row.created_at,
      departmentName: row.department_id ? departments.get(row.department_id) ?? null : null,
      costCenterCode:
        row.pr_cost_center_code ??
        (row.cost_center_id ? costCenterCodes.get(row.cost_center_id) ?? null : null),
      glAccount: row.gl_account,
      itemsDescription:
        row.items_description ??
        legacyPRItems.get(row.id)?.join("; ") ??
        null,
      amount:
        numberValue(row.amount) ||
        (legacyPRAmounts.get(row.id) ?? 0) / 100,
      prNumber: row.pr_number,
      sentBackDate: row.sent_back_to_procurement_date,
      remarks: row.remarks,
      status: row.status,
    })),
    grns: (grnsResult.data ?? []).map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      invoiceReceivedDate: row.invoice_received_date,
      createdAt: row.created_at,
      departmentName: row.department_id ? departments.get(row.department_id) ?? null : null,
      grnType: row.grn_type,
      itemsDescription:
        row.items_description ??
        legacyGRNItems.get(row.id)?.join("; ") ??
        null,
      grnNumber: row.grn_number,
      amount: numberValue(row.amount),
      poNumber: row.po_number,
      linkedPRNumber: row.purchase_requisition_id
        ? prNumbers.get(row.purchase_requisition_id) ?? null
        : null,
      sentBackDate: row.sent_back_to_procurement_date,
      remarks: row.remarks,
      status: row.status,
    })),
    departments: departmentsResult.data ?? [],
    referenceValues,
    error: null,
  };
}
