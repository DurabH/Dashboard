"use server";

import { revalidatePath } from "next/cache";
import { getActiveProfile } from "@/server/auth/guards";
import { writeAuditLog } from "@/server/audit/log";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { canViewAllModules, canWriteRecords } from "@/shared/types/roles";
import {
  adjustRevolvingFundAllocationSchema,
  reportIdSchema,
  reimburseRevolvingFundReportSchema,
  recordRevolvingFundExpenseSchema,
  reviewRevolvingFundReportSchema,
} from "@/modules/petty-cash/revolving-fund-schema";
import type { PettyCashActionState } from "@/modules/petty-cash/actions";

function canWriteFund(actor: NonNullable<Awaited<ReturnType<typeof getActiveProfile>>>): boolean {
  return (
    actor.role === "developer" ||
    (actor.role === "employee" &&
      actor.assignedModule === "petty-cash" &&
      canWriteRecords("employee", actor.canWriteOwnModule))
  );
}

function actionFailure(
  operation: string,
  error: { message: string; code?: string }
): PettyCashActionState {
  console.error(`Petty Cash fund ${operation} failed:`, {
    code: error.code,
    message: error.message,
  });
  return { ok: false, message: error.message };
}

export async function recordRevolvingFundExpenseAction(input: {
  expenseDate: string;
  category: string;
  description: string;
  vendorName?: string;
  receiptReference?: string;
  amount: string;
}): Promise<PettyCashActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteFund(actor)) {
    return { ok: false, message: "You have read-only access to Khalil's fund." };
  }

  const parsed = recordRevolvingFundExpenseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid expense details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("record_petty_cash_expense", {
    p_expense_date: parsed.data.expenseDate,
    p_category: parsed.data.category,
    p_description: parsed.data.description,
    p_vendor_name: parsed.data.vendorName ?? "",
    p_receipt_reference: parsed.data.receiptReference ?? "",
    p_amount: Number(parsed.data.amount).toFixed(2),
  });
  if (error || !data) {
    return actionFailure("expense entry", error ?? { message: "Could not record expense." });
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "petty_cash_report_expense_added",
    entityType: "petty_cash_report_expenses",
    entityId: data,
    newValue: {
      expense_date: parsed.data.expenseDate,
      amount: Number(parsed.data.amount).toFixed(2),
      category: parsed.data.category,
    },
  });

  revalidatePath("/petty-cash");
  return { ok: true, message: "Petty cash entry recorded once." };
}

export async function submitRevolvingFundReportAction(
  reportId: string
): Promise<PettyCashActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteFund(actor)) {
    return { ok: false, message: "You have read-only access to Khalil's fund." };
  }

  const parsed = reportIdSchema.safeParse({ reportId });
  if (!parsed.success) return { ok: false, message: "Invalid report." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("submit_petty_cash_report", {
    p_report_id: parsed.data.reportId,
  });
  if (error) return actionFailure("report submission", error);

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "petty_cash_report_submitted",
    entityType: "petty_cash_reports",
    entityId: parsed.data.reportId,
    newValue: { status: "submitted" },
  });

  revalidatePath("/petty-cash");
  return {
    ok: true,
    message:
      "Report marked as sent. Download the file and send it to the Finance Department separately; this app does not email it.",
  };
}

export async function cancelRevolvingFundReportAction(
  reportId: string
): Promise<PettyCashActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteFund(actor)) {
    return { ok: false, message: "You have read-only access to Khalil's fund." };
  }

  const parsed = reportIdSchema.safeParse({ reportId });
  if (!parsed.success) return { ok: false, message: "Invalid report." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_petty_cash_report", {
    p_report_id: parsed.data.reportId,
  });
  if (error) return actionFailure("report cancellation", error);

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "petty_cash_report_cancelled",
    entityType: "petty_cash_reports",
    entityId: parsed.data.reportId,
    newValue: { status: "cancelled" },
  });

  revalidatePath("/petty-cash");
  return { ok: true, message: "Draft report cancelled; its expenses no longer reduce the fund balance." };
}

export async function recordRevolvingFundReviewAction(input: {
  reportId: string;
  reviewNote?: string;
}): Promise<PettyCashActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canViewAllModules(actor.role)) {
    return { ok: false, message: "Only management can record an external Finance review." };
  }

  const parsed = reviewRevolvingFundReportSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid review details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("record_petty_cash_report_review", {
    p_report_id: parsed.data.reportId,
    p_review_note: parsed.data.reviewNote ?? "",
  });
  if (error) return actionFailure("Finance review", error);

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "petty_cash_report_review_recorded",
    entityType: "petty_cash_reports",
    entityId: parsed.data.reportId,
    newValue: { status: "reviewed", review_note: parsed.data.reviewNote ?? null },
  });

  revalidatePath("/petty-cash");
  return { ok: true, message: "Finance Department review recorded." };
}

export async function recordRevolvingFundReimbursementAction(input: {
  reportId: string;
  movementDate: string;
  referenceNote?: string;
}): Promise<PettyCashActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canViewAllModules(actor.role)) {
    return { ok: false, message: "Only management can record that Finance replenished the fund." };
  }

  const parsed = reimburseRevolvingFundReportSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid reimbursement details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("record_petty_cash_reimbursement", {
    p_report_id: parsed.data.reportId,
    p_movement_date: parsed.data.movementDate,
    p_reference_note: parsed.data.referenceNote ?? "",
  });
  if (error || data === null) {
    return actionFailure("reimbursement", error ?? { message: "Could not record reimbursement." });
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "petty_cash_reimbursement_recorded",
    entityType: "petty_cash_reports",
    entityId: parsed.data.reportId,
    newValue: {
      amount: Number(data).toFixed(2),
      movement_date: parsed.data.movementDate,
    },
  });

  revalidatePath("/petty-cash");
  return {
    ok: true,
    message: `Recorded Finance reimbursement of PKR ${Number(data).toLocaleString("en-PK", { minimumFractionDigits: 2 })}.`,
  };
}

export async function adjustRevolvingFundAllocationAction(input: {
  newLimit: string;
  movementDate: string;
  referenceNote?: string;
}): Promise<PettyCashActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canViewAllModules(actor.role)) {
    return { ok: false, message: "Only management can adjust the fund allocation." };
  }

  const parsed = adjustRevolvingFundAllocationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid allocation details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("adjust_petty_cash_fund_allocation", {
    p_new_limit: Number(parsed.data.newLimit).toFixed(2),
    p_movement_date: parsed.data.movementDate,
    p_reference_note: parsed.data.referenceNote ?? "",
  });
  if (error) return actionFailure("allocation update", error);

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "petty_cash_fund_allocation_adjusted",
    entityType: "petty_cash_fund_settings",
    entityId: "1",
    newValue: {
      authorized_limit: Number(parsed.data.newLimit).toFixed(2),
      movement_date: parsed.data.movementDate,
    },
  });

  revalidatePath("/petty-cash");
  return { ok: true, message: "Fund allocation updated and the cash movement recorded." };
}
