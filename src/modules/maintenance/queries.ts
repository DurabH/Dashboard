import { createSupabaseServerClient } from "@/server/supabase/server";
import type {
  MaintenancePurchaseType,
  MaintenanceStatus,
  MaintenanceTrade,
} from "@/modules/maintenance/schema";

interface MaintenanceBillRow {
  id: string;
  bill_date: string;
  bill_number: string | null;
  supplier: string;
  purchase_type: MaintenancePurchaseType;
  tax_charges: string | number;
  payment_mode: string | null;
  status: MaintenanceStatus;
  purchased_by: string;
  remarks: string | null;
  cancel_reason: string | null;
}

interface MaintenanceBillItemRow {
  id: string;
  bill_id: string;
  description: string;
  category: string;
  location_id: string | null;
  quantity: string | number;
  unit: string;
  rate: string | number;
  amount: string | number;
}

interface MaintenanceWorkLogRow {
  id: string;
  work_date: string;
  trade: MaintenanceTrade;
  work_details: string;
  location_id: string | null;
  worker_names: string | null;
  remarks: string | null;
}

export interface MaintenanceBillItem {
  id: string;
  description: string;
  category: string;
  locationName: string | null;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
}

export interface MaintenanceBill {
  id: string;
  billDate: string;
  billNumber: string | null;
  supplier: string;
  purchaseType: MaintenancePurchaseType;
  taxCharges: number;
  paymentMode: string | null;
  status: MaintenanceStatus;
  purchasedBy: string;
  remarks: string | null;
  cancelReason: string | null;
  items: MaintenanceBillItem[];
  subtotal: number;
  total: number;
}

export interface MaintenanceWorkLog {
  id: string;
  workDate: string;
  trade: MaintenanceTrade;
  workDetails: string;
  locationName: string | null;
  workerNames: string | null;
  remarks: string | null;
}

export interface MaintenanceTotal {
  label: string;
  total: number;
}

export interface MaintenanceData {
  bills: MaintenanceBill[];
  workLogs: MaintenanceWorkLog[];
  locations: Array<{ id: string; name: string }>;
  billCount: number;
  pendingCount: number;
  partialCount: number;
  cancelledCount: number;
  totalAmount: number;
  dailyTotals: MaintenanceTotal[];
  monthlyTotals: MaintenanceTotal[];
  tradeTotals: MaintenanceTotal[];
  error: string | null;
}

const PAGE_SIZE = 500;

function toCents(value: number | string): number {
  return Math.round(Number(value) * 100);
}

function groupTotal(
  totals: Map<string, number>,
  label: string,
  amountCents: number
) {
  totals.set(label, (totals.get(label) ?? 0) + amountCents);
}

async function loadAllBills(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>
): Promise<{ rows: MaintenanceBillRow[]; error: string | null }> {
  const rows: MaintenanceBillRow[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("maintenance_bills")
      .select(
        "id, bill_date, bill_number, supplier, purchase_type, tax_charges, payment_mode, status, purchased_by, remarks, cancel_reason"
      )
      .order("bill_date", { ascending: false })
      .range(from, from + PAGE_SIZE - 1)
      .returns<MaintenanceBillRow[]>();

    if (error) {
      console.error("Could not load maintenance bills:", { code: error.code });
      return { rows: [], error: "Could not load Maintenance bills. Please retry." };
    }

    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) break;
  }

  return { rows, error: null };
}

async function loadAllItems(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>
): Promise<{ rows: MaintenanceBillItemRow[]; error: string | null }> {
  const rows: MaintenanceBillItemRow[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("maintenance_bill_items")
      .select(
        "id, bill_id, description, category, location_id, quantity, unit, rate, amount"
      )
      .order("created_at", { ascending: true })
      .range(from, from + PAGE_SIZE - 1)
      .returns<MaintenanceBillItemRow[]>();

    if (error) {
      console.error("Could not load maintenance bill items:", { code: error.code });
      return {
        rows: [],
        error: "Could not load Maintenance bill items. Please retry.",
      };
    }

    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) break;
  }

  return { rows, error: null };
}

async function loadAllWorkLogs(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>
): Promise<{ rows: MaintenanceWorkLogRow[]; error: string | null }> {
  const rows: MaintenanceWorkLogRow[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("maintenance_work_logs")
      .select(
        "id, work_date, trade, work_details, location_id, worker_names, remarks"
      )
      .order("work_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1)
      .returns<MaintenanceWorkLogRow[]>();

    if (error) {
      console.error("Could not load maintenance work logs:", {
        code: error.code,
      });
      return {
        rows: [],
        error:
          "Could not load completed Maintenance work. Confirm migration 0005_maintenance_work_logs.sql has been run in Supabase.",
      };
    }

    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) break;
  }

  return { rows, error: null };
}

export async function getMaintenanceData(): Promise<MaintenanceData> {
  const supabase = await createSupabaseServerClient();
  const [billsResult, itemsResult, workLogsResult, locationsResult] = await Promise.all([
    loadAllBills(supabase),
    loadAllItems(supabase),
    loadAllWorkLogs(supabase),
    supabase
      .from("locations")
      .select("id, name")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .returns<Array<{ id: string; name: string }>>(),
  ]);

  if (
    billsResult.error ||
    itemsResult.error ||
    workLogsResult.error ||
    locationsResult.error
  ) {
    if (locationsResult.error) {
      console.error("Could not load maintenance locations:", {
        code: locationsResult.error.code,
      });
    }
    return {
      bills: [],
      workLogs: [],
      locations: [],
      billCount: 0,
      pendingCount: 0,
      partialCount: 0,
      cancelledCount: 0,
      totalAmount: 0,
      dailyTotals: [],
      monthlyTotals: [],
      tradeTotals: [],
      error:
        billsResult.error ??
        itemsResult.error ??
        workLogsResult.error ??
        "Could not load Maintenance locations. Please retry.",
    };
  }

  const locationsById = new Map(
    (locationsResult.data ?? []).map((location) => [location.id, location.name])
  );
  const itemsByBill = new Map<string, MaintenanceBillItem[]>();

  for (const row of itemsResult.rows) {
    const billItems = itemsByBill.get(row.bill_id) ?? [];
    billItems.push({
      id: row.id,
      description: row.description,
      category: row.category,
      locationName: row.location_id
        ? (locationsById.get(row.location_id) ?? null)
        : null,
      quantity: Number(row.quantity),
      unit: row.unit,
      rate: Number(row.rate),
      amount: toCents(row.amount) / 100,
    });
    itemsByBill.set(row.bill_id, billItems);
  }

  const dailyCents = new Map<string, number>();
  const monthlyCents = new Map<string, number>();
  const tradeCents = new Map<string, number>();
  let billCount = 0;
  let pendingCount = 0;
  let partialCount = 0;
  let cancelledCount = 0;
  let totalAmountCents = 0;
  const bills: MaintenanceBill[] = billsResult.rows.map((row) => {
    const items = itemsByBill.get(row.id) ?? [];
    const subtotalCents = items.reduce(
      (total, item) => total + toCents(item.amount),
      0
    );
    const taxCents = toCents(row.tax_charges);
    const totalCents = subtotalCents + taxCents;

    if (row.status !== "cancelled") {
      billCount += 1;
      if (row.status === "pending") pendingCount += 1;
      if (row.status === "partially_paid") partialCount += 1;
      totalAmountCents += totalCents;
      groupTotal(dailyCents, row.bill_date, totalCents);
      groupTotal(monthlyCents, row.bill_date.slice(0, 7), totalCents);
      for (const item of items) {
        groupTotal(tradeCents, item.category, toCents(item.amount));
      }
    } else {
      cancelledCount += 1;
    }

    return {
      id: row.id,
      billDate: row.bill_date,
      billNumber: row.bill_number,
      supplier: row.supplier,
      purchaseType: row.purchase_type,
      taxCharges: taxCents / 100,
      paymentMode: row.payment_mode,
      status: row.status,
      purchasedBy: row.purchased_by,
      remarks: row.remarks,
      cancelReason: row.cancel_reason,
      items,
      subtotal: subtotalCents / 100,
      total: totalCents / 100,
    };
  });

  const workLogs: MaintenanceWorkLog[] = workLogsResult.rows.map((row) => ({
    id: row.id,
    workDate: row.work_date,
    trade: row.trade,
    workDetails: row.work_details,
    locationName: row.location_id
      ? (locationsById.get(row.location_id) ?? null)
      : null,
    workerNames: row.worker_names,
    remarks: row.remarks,
  }));

  const toTotals = (totals: Map<string, number>): MaintenanceTotal[] =>
    [...totals.entries()]
      .map(([label, totalCents]) => ({ label, total: totalCents / 100 }))
      .sort((a, b) => b.total - a.total);

  return {
    bills,
    workLogs,
    locations: locationsResult.data ?? [],
    billCount,
    pendingCount,
    partialCount,
    cancelledCount,
    totalAmount: totalAmountCents / 100,
    dailyTotals: toTotals(dailyCents),
    monthlyTotals: toTotals(monthlyCents),
    tradeTotals: toTotals(tradeCents),
    error: null,
  };
}
