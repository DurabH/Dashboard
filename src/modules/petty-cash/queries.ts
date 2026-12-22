import { createSupabaseServerClient } from "@/server/supabase/server";
import type {
  PettyCashCategory,
  PettyCashStatus,
} from "@/modules/petty-cash/schema";

export interface PettyCashEntryItem {
  id: string;
  referenceNo: string;
  entryDate: string;
  recipientName: string;
  purpose: string;
  category: PettyCashCategory;
  departmentName: string | null;
  vendorName: string | null;
  currency: "PKR" | "USD";
  amountGiven: number;
  amountBilled: number;
  amountReturned: number;
  balance: number;
  status: PettyCashStatus;
  cancelReason: string | null;
  notes: string | null;
}

export interface PettyCashOption {
  id: string;
  name: string;
}

export interface PettyCashPageData {
  entries: PettyCashEntryItem[];
  departments: PettyCashOption[];
  vendors: PettyCashOption[];
  totals: {
    givenPKR: number;
    billedPKR: number;
    returnedPKR: number;
    pendingBalancePKR: number;
    unbilledCount: number;
    settledCount: number;
  };
  error: string | null;
}

function toCents(value: number | string): number {
  return Math.round(Number(value) * 100);
}

/**
 * Loads Petty Cash entries and dropdown options under the signed-in user's JWT (RLS enforced).
 */
export async function getPettyCashData(): Promise<PettyCashPageData> {
  const supabase = await createSupabaseServerClient();

  const [entriesRes, deptsRes, vendorsRes] = await Promise.all([
    supabase
      .from("petty_cash_entries")
      .select(
        "id, reference_no, entry_date, recipient_name, purpose, category, department_id, vendor_id, currency, amount_given, amount_billed, amount_returned, status, cancel_reason, notes"
      )
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<
        Array<{
          id: string;
          reference_no: string;
          entry_date: string;
          recipient_name: string;
          purpose: string;
          category: PettyCashCategory;
          department_id: string | null;
          vendor_id: string | null;
          currency: "PKR" | "USD";
          amount_given: string | number;
          amount_billed: string | number;
          amount_returned: string | number;
          status: PettyCashStatus;
          cancel_reason: string | null;
          notes: string | null;
        }>
      >(),
    supabase
      .from("departments")
      .select("id, name")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .returns<PettyCashOption[]>(),
    supabase
      .from("vendors")
      .select("id, name")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .returns<PettyCashOption[]>(),
  ]);

  if (entriesRes.error) {
    return {
      entries: [],
      departments: deptsRes.data ?? [],
      vendors: vendorsRes.data ?? [],
      totals: {
        givenPKR: 0,
        billedPKR: 0,
        returnedPKR: 0,
        pendingBalancePKR: 0,
        unbilledCount: 0,
        settledCount: 0,
      },
      error:
        "Could not load Petty Cash records. Confirm migration 0003_petty_cash.sql has been run in Supabase.",
    };
  }

  const deptMap = new Map<string, string>();
  for (const d of deptsRes.data ?? []) deptMap.set(d.id, d.name);

  const vendorMap = new Map<string, string>();
  for (const v of vendorsRes.data ?? []) vendorMap.set(v.id, v.name);

  let givenPKRCents = 0;
  let billedPKRCents = 0;
  let returnedPKRCents = 0;
  let pendingBalancePKRCents = 0;
  let unbilledCount = 0;
  let settledCount = 0;

  const entries: PettyCashEntryItem[] = (entriesRes.data ?? []).map((row) => {
    const givenCents = toCents(row.amount_given);
    const billedCents = toCents(row.amount_billed);
    const returnedCents = toCents(row.amount_returned);
    const balanceCents = givenCents - (billedCents + returnedCents);

    if (row.status !== "cancelled") {
      if (row.status === "unbilled") unbilledCount += 1;
      if (row.status === "settled" || row.status === "handed_to_finance") {
        settledCount += 1;
      }
      if (row.currency === "PKR") {
        givenPKRCents += givenCents;
        billedPKRCents += billedCents;
        returnedPKRCents += returnedCents;
        if (balanceCents > 0) pendingBalancePKRCents += balanceCents;
      }
    }

    return {
      id: row.id,
      referenceNo: row.reference_no,
      entryDate: row.entry_date,
      recipientName: row.recipient_name,
      purpose: row.purpose,
      category: row.category,
      departmentName: row.department_id
        ? (deptMap.get(row.department_id) ?? null)
        : null,
      vendorName: row.vendor_id ? (vendorMap.get(row.vendor_id) ?? null) : null,
      currency: row.currency,
      amountGiven: givenCents / 100,
      amountBilled: billedCents / 100,
      amountReturned: returnedCents / 100,
      balance: balanceCents / 100,
      status: row.status,
      cancelReason: row.cancel_reason,
      notes: row.notes,
    };
  });

  return {
    entries,
    departments: deptsRes.data ?? [],
    vendors: vendorsRes.data ?? [],
    totals: {
      givenPKR: givenPKRCents / 100,
      billedPKR: billedPKRCents / 100,
      returnedPKR: returnedPKRCents / 100,
      pendingBalancePKR: pendingBalancePKRCents / 100,
      unbilledCount,
      settledCount,
    },
    error: null,
  };
}
