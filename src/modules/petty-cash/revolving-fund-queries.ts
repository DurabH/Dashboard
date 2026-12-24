import { createSupabaseServerClient } from "@/server/supabase/server";
import type { RevolvingFundReportStatus } from "@/modules/petty-cash/revolving-fund-schema";

export interface RevolvingFundExpense {
  id: string;
  expenseDate: string;
  category: "refreshments" | "daily_supplies" | "other";
  description: string;
  vendorName: string | null;
  receiptReference: string | null;
  amount: number;
}

export interface RevolvingFundReport {
  id: string;
  referenceNo: string;
  reportDate: string;
  status: RevolvingFundReportStatus;
  notes: string | null;
  reviewNote: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  reimbursedAt: string | null;
  reimbursementAmount: number | null;
  total: number;
  expenses: RevolvingFundExpense[];
}

export interface RevolvingFundData {
  authorizedLimit: number;
  availableBalance: number;
  totalExpenses: number;
  totalReimbursed: number;
  reports: RevolvingFundReport[];
  error: string | null;
}

interface FundSettingRow {
  authorized_limit: string | number;
}

interface ReportRow {
  id: string;
  reference_no: string;
  report_date: string;
  status: RevolvingFundReportStatus;
  notes: string | null;
  review_note: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  reimbursed_at: string | null;
  reimbursement_amount: string | number | null;
}

interface ExpenseRow {
  id: string;
  report_id: string;
  expense_date: string;
  category: RevolvingFundExpense["category"];
  description: string;
  vendor_name: string | null;
  receipt_reference: string | null;
  amount: string | number;
}

interface MovementRow {
  movement_type: "allocation" | "reimbursement" | "return";
  amount: string | number;
}

function toCents(value: number | string): number {
  return Math.round(Number(value) * 100);
}

function emptyData(error: string): RevolvingFundData {
  return {
    authorizedLimit: 0,
    availableBalance: 0,
    totalExpenses: 0,
    totalReimbursed: 0,
    reports: [],
    error,
  };
}

export async function getRevolvingFundData(): Promise<RevolvingFundData> {
  const supabase = await createSupabaseServerClient();
  const [settingsRes, reportsRes, expensesRes, movementsRes] =
    await Promise.all([
      supabase
        .from("petty_cash_fund_settings")
        .select("authorized_limit")
        .eq("id", 1)
        .maybeSingle<FundSettingRow>(),
      supabase
        .from("petty_cash_reports")
        .select(
          "id, reference_no, report_date, status, notes, review_note, submitted_at, reviewed_at, reimbursed_at, reimbursement_amount"
        )
        .order("report_date", { ascending: false })
        .order("created_at", { ascending: false })
        .returns<ReportRow[]>(),
      supabase
        .from("petty_cash_report_expenses")
        .select(
          "id, report_id, expense_date, category, description, vendor_name, receipt_reference, amount"
        )
        .order("expense_date", { ascending: false })
        .returns<ExpenseRow[]>(),
      supabase
        .from("petty_cash_fund_movements")
        .select("movement_type, amount")
        .returns<MovementRow[]>(),
    ]);

  const queryError =
    settingsRes.error ??
    reportsRes.error ??
    expensesRes.error ??
    movementsRes.error;

  if (queryError || !settingsRes.data) {
    const message = queryError?.message ?? "The fund settings row is missing.";
    console.error("Could not load Khalil's revolving fund:", {
      code: queryError?.code,
      message,
    });
    return emptyData(
      `Could not load Khalil's revolving fund: ${message} Confirm migration 0007_khalil_revolving_fund.sql has been run in Supabase.`
    );
  }

  const expensesByReport = new Map<string, RevolvingFundExpense[]>();
  for (const row of expensesRes.data ?? []) {
    const items = expensesByReport.get(row.report_id) ?? [];
    items.push({
      id: row.id,
      expenseDate: row.expense_date,
      category: row.category,
      description: row.description,
      vendorName: row.vendor_name,
      receiptReference: row.receipt_reference,
      amount: toCents(row.amount) / 100,
    });
    expensesByReport.set(row.report_id, items);
  }

  let expenseCents = 0;
  const reports: RevolvingFundReport[] = (reportsRes.data ?? []).map((row) => {
    const expenses = expensesByReport.get(row.id) ?? [];
    const totalCents = expenses.reduce(
      (total, expense) => total + toCents(expense.amount),
      0
    );
    if (row.status !== "cancelled") expenseCents += totalCents;

    return {
      id: row.id,
      referenceNo: row.reference_no,
      reportDate: row.report_date,
      status: row.status,
      notes: row.notes,
      reviewNote: row.review_note,
      submittedAt: row.submitted_at,
      reviewedAt: row.reviewed_at,
      reimbursedAt: row.reimbursed_at,
      reimbursementAmount:
        row.reimbursement_amount === null
          ? null
          : toCents(row.reimbursement_amount) / 100,
      total: totalCents / 100,
      expenses,
    };
  });

  let movementCents = 0;
  let reimbursementCents = 0;
  for (const movement of movementsRes.data ?? []) {
    const amountCents = toCents(movement.amount);
    if (
      movement.movement_type === "allocation" ||
      movement.movement_type === "reimbursement"
    ) {
      movementCents += amountCents;
      if (movement.movement_type === "reimbursement") {
        reimbursementCents += amountCents;
      }
    } else {
      movementCents -= amountCents;
    }
  }

  return {
    authorizedLimit: toCents(settingsRes.data.authorized_limit) / 100,
    availableBalance: (movementCents - expenseCents) / 100,
    totalExpenses: expenseCents / 100,
    totalReimbursed: reimbursementCents / 100,
    reports,
    error: null,
  };
}
