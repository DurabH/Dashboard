import { createSupabaseServerClient } from "@/server/supabase/server";
import type {
  StoreGRNStatus,
  StorePRStatus,
  StoreRequestStatus,
} from "@/modules/store/schema";

export interface StoreOption {
  id: string;
  name: string;
}

export interface StoreInventoryItem {
  id: string;
  name: string;
  category: string | null;
  unit: string;
  onHand: number;
  reorderLevel: number;
  isActive: boolean;
}

export interface StoreRequest {
  id: string;
  referenceNo: string;
  requestDate: string;
  departmentName: string | null;
  costCenterName: string | null;
  requestedBy: string;
  remarks: string | null;
  status: StoreRequestStatus;
  items: Array<{
    id: string;
    itemName: string;
    quantity: number;
    issuedQuantity: number;
    unit: string;
  }>;
}

export interface StorePR {
  id: string;
  referenceNo: string;
  demandReceivedDate: string;
  departmentName: string | null;
  costCenterName: string | null;
  glAccount: string | null;
  prNumber: string | null;
  sentBackDate: string | null;
  remarks: string | null;
  status: StorePRStatus;
  amount: number;
}

export interface StoreGRN {
  id: string;
  referenceNo: string;
  invoiceReceivedDate: string;
  departmentName: string | null;
  grnType: string;
  grnNumber: string | null;
  amount: number;
  poNumber: string | null;
  sentBackDate: string | null;
  remarks: string | null;
  status: StoreGRNStatus;
}

export interface StoreIssue {
  id: string;
  referenceNo: string;
  issueDate: string;
  departmentName: string | null;
  issuedTo: string;
  remarks: string | null;
  quantityCount: number;
}

export interface StoreData {
  inventory: StoreInventoryItem[];
  requests: StoreRequest[];
  prs: StorePR[];
  grns: StoreGRN[];
  issues: StoreIssue[];
  departments: StoreOption[];
  costCenters: StoreOption[];
  locations: StoreOption[];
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
    prsResult,
    prItemsResult,
    grnsResult,
    issuesResult,
    issueItemsResult,
    departmentsResult,
    costCentersResult,
    locationsResult,
  ] = await Promise.all([
    supabase.from("store_inventory_items").select("id, name, category, unit, on_hand, reorder_level, is_active").order("name"),
    supabase.from("store_requests").select("id, reference_no, request_date, department_id, cost_center_id, requested_by, remarks, status").order("request_date", { ascending: false }),
    supabase.from("store_request_items").select("id, request_id, item_name, quantity, issued_quantity, unit"),
    supabase.from("store_purchase_requisitions").select("id, reference_no, demand_received_date, department_id, cost_center_id, gl_account, pr_number, sent_back_to_procurement_date, remarks, status").order("demand_received_date", { ascending: false }),
    supabase.from("store_purchase_requisition_items").select("requisition_id, amount"),
    supabase.from("store_grns").select("id, reference_no, invoice_received_date, department_id, grn_type, grn_number, amount, po_number, sent_back_to_procurement_date, remarks, status").order("invoice_received_date", { ascending: false }),
    supabase.from("store_issues").select("id, reference_no, issue_date, department_id, issued_to, remarks").order("issue_date", { ascending: false }),
    supabase.from("store_issue_items").select("issue_id, quantity"),
    supabase.from("departments").select("id, name").eq("is_active", true).order("name"),
    supabase.from("cost_centers").select("id, name").eq("is_active", true).order("name"),
    supabase.from("locations").select("id, name").eq("is_active", true).order("name"),
  ]);

  const results = [
    inventoryResult, requestsResult, requestItemsResult, prsResult,
    prItemsResult, grnsResult, issuesResult, issueItemsResult,
  ];
  if (results.some((result) => result.error)) {
    return {
      inventory: [], requests: [], prs: [], grns: [], issues: [],
      departments: departmentsResult.data ?? [],
      costCenters: costCentersResult.data ?? [],
      locations: locationsResult.data ?? [],
      error: "Could not load Store records. Confirm migration 0006_store.sql has been run in Supabase.",
    };
  }

  const departments = new Map((departmentsResult.data ?? []).map((row) => [row.id, row.name]));
  const costCenters = new Map((costCentersResult.data ?? []).map((row) => [row.id, row.name]));
  const itemsByRequest = new Map<string, StoreRequest["items"]>();
  for (const row of requestItemsResult.data ?? []) {
    const items = itemsByRequest.get(row.request_id) ?? [];
    items.push({
      id: row.id,
      itemName: row.item_name,
      quantity: numberValue(row.quantity),
      issuedQuantity: numberValue(row.issued_quantity),
      unit: row.unit,
    });
    itemsByRequest.set(row.request_id, items);
  }

  const prAmounts = new Map<string, number>();
  for (const row of prItemsResult.data ?? []) {
    prAmounts.set(row.requisition_id, (prAmounts.get(row.requisition_id) ?? 0) + Math.round(numberValue(row.amount) * 100));
  }

  const issueCounts = new Map<string, number>();
  for (const row of issueItemsResult.data ?? []) {
    issueCounts.set(row.issue_id, (issueCounts.get(row.issue_id) ?? 0) + 1);
  }

  return {
    inventory: (inventoryResult.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      unit: row.unit,
      onHand: numberValue(row.on_hand),
      reorderLevel: numberValue(row.reorder_level),
      isActive: row.is_active,
    })),
    requests: (requestsResult.data ?? []).map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      requestDate: row.request_date,
      departmentName: row.department_id ? departments.get(row.department_id) ?? null : null,
      costCenterName: row.cost_center_id ? costCenters.get(row.cost_center_id) ?? null : null,
      requestedBy: row.requested_by,
      remarks: row.remarks,
      status: row.status,
      items: itemsByRequest.get(row.id) ?? [],
    })),
    prs: (prsResult.data ?? []).map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      demandReceivedDate: row.demand_received_date,
      departmentName: row.department_id ? departments.get(row.department_id) ?? null : null,
      costCenterName: row.cost_center_id ? costCenters.get(row.cost_center_id) ?? null : null,
      glAccount: row.gl_account,
      prNumber: row.pr_number,
      sentBackDate: row.sent_back_to_procurement_date,
      remarks: row.remarks,
      status: row.status,
      amount: (prAmounts.get(row.id) ?? 0) / 100,
    })),
    grns: (grnsResult.data ?? []).map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      invoiceReceivedDate: row.invoice_received_date,
      departmentName: row.department_id ? departments.get(row.department_id) ?? null : null,
      grnType: row.grn_type,
      grnNumber: row.grn_number,
      amount: numberValue(row.amount),
      poNumber: row.po_number,
      sentBackDate: row.sent_back_to_procurement_date,
      remarks: row.remarks,
      status: row.status,
    })),
    issues: (issuesResult.data ?? []).map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      issueDate: row.issue_date,
      departmentName: row.department_id ? departments.get(row.department_id) ?? null : null,
      issuedTo: row.issued_to,
      remarks: row.remarks,
      quantityCount: issueCounts.get(row.id) ?? 0,
    })),
    departments: departmentsResult.data ?? [],
    costCenters: costCentersResult.data ?? [],
    locations: locationsResult.data ?? [],
    error: null,
  };
}
