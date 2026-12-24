import { createSupabaseServerClient } from "@/server/supabase/server";
import type {
  StoreGRNStatus,
  StorePhysicalIssueStatus,
  StorePRStatus,
  StoreRequestStatus,
} from "@/modules/store/schema";

export interface StoreOption {
  id: string;
  name: string;
}

export interface StoreRequest {
  id: string;
  referenceNo: string;
  requestDate: string;
  departmentName: string | null;
  requestedBy: string;
  remarks: string | null;
  status: StoreRequestStatus;
  physicalIssueStatus: StorePhysicalIssueStatus;
  items: Array<{
    id: string;
    itemName: string;
    quantity: number;
    unit: string;
  }>;
}

export interface StorePR {
  id: string;
  referenceNo: string;
  demandReceivedDate: string;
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

export interface StoreData {
  requests: StoreRequest[];
  prs: StorePR[];
  grns: StoreGRN[];
  departments: StoreOption[];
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
    grnItemsResult,
    departmentsResult,
    costCentersResult,
  ] = await Promise.all([
    supabase.from("store_inventory_items").select("id, name, unit"),
    supabase.from("store_requests")
      .select("id, reference_no, request_date, department_id, requested_by, remarks, status, physical_issue_status")
      .order("request_date", { ascending: false }),
    supabase.from("store_request_items")
      .select("id, request_id, item_name, quantity, unit"),
    supabase.from("store_purchase_requisitions")
      .select("id, reference_no, demand_received_date, department_id, cost_center_id, pr_cost_center_code, gl_account, items_description, amount, pr_number, sent_back_to_procurement_date, remarks, status")
      .order("demand_received_date", { ascending: false }),
    supabase.from("store_purchase_requisition_items")
      .select("requisition_id, item_name, quantity, unit, amount"),
    supabase.from("store_grns")
      .select("id, reference_no, invoice_received_date, department_id, grn_type, items_description, grn_number, amount, po_number, purchase_requisition_id, sent_back_to_procurement_date, remarks, status")
      .order("invoice_received_date", { ascending: false }),
    supabase.from("store_grn_items")
      .select("grn_id, inventory_item_id, quantity_received, unit"),
    supabase.from("departments").select("id, name").eq("is_active", true).order("name"),
    supabase.from("cost_centers").select("id, code"),
  ]);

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
      prs: [],
      grns: [],
      departments: departmentsResult.data ?? [],
      error: "Could not load Store registers. Confirm migrations 0006_store.sql and 0010_store_procurement_registers.sql have been run in Supabase.",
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
    items.push({
      id: row.id,
      itemName: row.item_name,
      quantity: numberValue(row.quantity),
      unit: row.unit,
    });
    itemsByRequest.set(row.request_id, items);
  }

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
      departmentName: row.department_id ? departments.get(row.department_id) ?? null : null,
      requestedBy: row.requested_by,
      remarks: row.remarks,
      status: row.status,
      physicalIssueStatus: row.physical_issue_status,
      items: itemsByRequest.get(row.id) ?? [],
    })),
    prs: (prsResult.data ?? []).map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      demandReceivedDate: row.demand_received_date,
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
    error: null,
  };
}
