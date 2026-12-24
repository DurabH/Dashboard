"use client";

import { useState, useTransition } from "react";
import {
  BadgeCheck,
  Download,
  Plus,
  Send,
  Wallet,
} from "lucide-react";
import { useDashboard } from "@/shared/components/DashboardContext";
import { formatDatePK } from "@/shared/lib/format";
import { canViewAllModules, canWriteRecords } from "@/shared/types/roles";
import type {
  RevolvingFundData,
  RevolvingFundReport,
} from "@/modules/petty-cash/revolving-fund-queries";
import {
  REVOLVING_FUND_EXPENSE_CATEGORIES,
  REVOLVING_FUND_REPORT_STATUS_LABELS,
} from "@/modules/petty-cash/revolving-fund-schema";
import {
  adjustRevolvingFundAllocationAction,
  cancelRevolvingFundReportAction,
  recordRevolvingFundReimbursementAction,
  recordRevolvingFundExpenseAction,
  recordRevolvingFundReviewAction,
  submitRevolvingFundReportAction,
} from "@/modules/petty-cash/revolving-fund-actions";
import type { PettyCashActionState } from "@/modules/petty-cash/actions";

const INITIAL_FEEDBACK: PettyCashActionState = { ok: false, message: "" };

const STATUS_STYLES: Record<RevolvingFundReport["status"], string> = {
  draft: "bg-slate-100 text-slate-700",
  submitted: "bg-amber-100 text-amber-900",
  reviewed: "bg-sky-100 text-sky-900",
  reimbursed: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-slate-200 text-slate-600",
};

function formatMoney(amount: number): string {
  return `PKR ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getTodayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

export function RevolvingFundView({ data }: { data: RevolvingFundData }) {
  const { user } = useDashboard();
  const canWrite =
    user.role === "developer" ||
    (user.role === "employee" &&
      user.assignedModule === "petty-cash" &&
      canWriteRecords("employee", user.canWriteOwnModule));
  const canManage = canViewAllModules(user.role);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState(INITIAL_FEEDBACK);

  function showResult(result: PettyCashActionState) {
    setFeedback(result);
  }

  function handleAddExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    startTransition(async () => {
      const result = await recordRevolvingFundExpenseAction({
        expenseDate: String(formData.get("expenseDate") ?? ""),
        category: String(formData.get("category") ?? ""),
        description: String(formData.get("description") ?? ""),
        vendorName: String(formData.get("vendorName") ?? ""),
        receiptReference: String(formData.get("receiptReference") ?? ""),
        amount: String(formData.get("amount") ?? ""),
      });
      showResult(result);
      if (result.ok) form.reset();
    });
  }

  function handleAllocationChange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    startTransition(async () => {
      const result = await adjustRevolvingFundAllocationAction({
        newLimit: String(formData.get("newLimit") ?? ""),
        movementDate: String(formData.get("movementDate") ?? ""),
        referenceNote: String(formData.get("referenceNote") ?? ""),
      });
      showResult(result);
    });
  }

  function runReportAction(action: () => Promise<PettyCashActionState>) {
    startTransition(async () => {
      showResult(await action());
    });
  }

  return (
    <section className="space-y-5 rounded-xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Petty Cash &amp; Refreshments — Khalil
            </h2>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
              Finance Department review; separate from Adnan&apos;s utility/SAP logbook
            </span>
          </div>
          <p className="mt-1 max-w-3xl text-xs text-slate-600">
            Record each expense once below. The app groups entries into an
            open report automatically. Use Overview&apos;s date-range export to
            create a printable report; download the Excel report here before
            marking it as sent to Finance.
          </p>
        </div>
        {data.error && (
          <span className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {data.error}
          </span>
        )}
      </div>

      {feedback.message && (
        <div
          role="status"
          className={`rounded-lg border px-3 py-2 text-sm ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {!data.error && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase text-slate-500">
                Authorized fund allocation
              </p>
              <p className="mt-1.5 text-xl font-semibold text-slate-900">
                {formatMoney(data.authorizedLimit)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase text-slate-500">
                Cash currently available
              </p>
              <p className="mt-1.5 text-xl font-semibold text-[#0F2942]">
                {formatMoney(data.availableBalance)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase text-slate-500">
                Expenses recorded
              </p>
              <p className="mt-1.5 text-xl font-semibold text-slate-900">
                {formatMoney(data.totalExpenses)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase text-slate-500">
                Reimbursed by Finance
              </p>
              <p className="mt-1.5 text-xl font-semibold text-slate-900">
                {formatMoney(data.totalReimbursed)}
              </p>
            </div>
          </div>

          {canManage && (
            <details className="rounded-xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                Adjust the authorized fund allocation
              </summary>
              <p className="mt-2 text-xs text-slate-600">
                Increasing the limit records additional funds received. Reducing
                it records a return to Finance and is allowed only when the cash
                on hand covers the reduction.
              </p>
              <form
                onSubmit={handleAllocationChange}
                className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4"
              >
                <label className="text-xs font-medium text-slate-600">
                  New allocation
                  <input
                    name="newLimit"
                    type="number"
                    min="0.01"
                    step="0.01"
                    defaultValue={data.authorizedLimit.toFixed(2)}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium text-slate-600">
                  Movement date
                  <input
                    name="movementDate"
                    type="date"
                    defaultValue={getTodayISO()}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium text-slate-600 sm:col-span-2">
                  Finance reference / reason
                  <input
                    name="referenceNote"
                    maxLength={200}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white disabled:opacity-60 sm:col-span-4"
                >
                  {isPending ? "Saving..." : "Save allocation"}
                </button>
              </form>
            </details>
          )}

          {canWrite && (
            <form
              onSubmit={handleAddExpense}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Plus className="h-4 w-4" />
                New petty cash entry
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-6">
                <label className="text-xs font-medium text-slate-600">
                  Expense date
                  <input
                    name="expenseDate"
                    type="date"
                    defaultValue={getTodayISO()}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium text-slate-600">
                  Category
                  <select
                    name="category"
                    defaultValue="refreshments"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {REVOLVING_FUND_EXPENSE_CATEGORIES.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-600 sm:col-span-2">
                  Expense details
                  <input
                    name="description"
                    minLength={2}
                    maxLength={240}
                    required
                    placeholder="For example, tea and refreshments"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium text-slate-600">
                  Amount (PKR)
                  <input
                    name="amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium text-slate-600">
                  Vendor
                  <input
                    name="vendorName"
                    maxLength={120}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium text-slate-600 sm:col-span-4">
                  Receipt / reference (optional)
                  <input
                    name="receiptReference"
                    maxLength={120}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white disabled:opacity-60 sm:col-span-2"
                >
                  {isPending ? "Saving..." : "Save petty cash entry"}
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Expense reports
            </h3>
            {data.reports.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                No petty-cash entries yet. Add the first entry above; the app
                will create and group reports automatically.
              </div>
            ) : (
              data.reports.map((report) => (
                <article
                  key={report.id}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-mono text-sm font-semibold text-slate-900">
                          {report.referenceNo}
                        </h4>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[report.status]}`}
                        >
                          {REVOLVING_FUND_REPORT_STATUS_LABELS[report.status]}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Started: {formatDatePK(report.reportDate)} ·{" "}
                        {report.expenses.length} expense item(s) ·{" "}
                        <strong>{formatMoney(report.total)}</strong>
                      </p>
                      {report.notes && (
                        <p className="mt-1 text-xs text-slate-600">{report.notes}</p>
                      )}
                      {report.reviewNote && (
                        <p className="mt-1 text-xs text-slate-600">
                          Review note: {report.reviewNote}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {report.status !== "cancelled" && (
                          <a
                            href={`/api/reports/petty-cash/${report.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download Excel report
                          </a>
                      )}
                      {canWrite && report.status === "draft" && (
                        <button
                          type="button"
                          disabled={isPending || report.expenses.length === 0}
                          onClick={() =>
                            runReportAction(() =>
                              submitRevolvingFundReportAction(report.id)
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Mark sent to Finance
                        </button>
                      )}
                      {canWrite && report.status === "draft" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            runReportAction(() =>
                              cancelRevolvingFundReportAction(report.id)
                            )
                          }
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Cancel draft
                        </button>
                      )}
                      {canManage && report.status === "submitted" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            runReportAction(() =>
                              recordRevolvingFundReviewAction({
                                reportId: report.id,
                              })
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-50 disabled:opacity-50"
                        >
                          <BadgeCheck className="h-3.5 w-3.5" />
                          Record Finance review
                        </button>
                      )}
                      {canManage && report.status === "reviewed" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            runReportAction(() =>
                              recordRevolvingFundReimbursementAction({
                                reportId: report.id,
                                movementDate: getTodayISO(),
                              })
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          Record replenishment
                        </button>
                      )}
                    </div>
                  </div>

                  {report.expenses.length > 0 && (
                    <div className="mt-3 overflow-x-auto rounded-lg border border-slate-100">
                      <table className="w-full min-w-[680px] text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Date</th>
                            <th className="px-3 py-2">Category / details</th>
                            <th className="px-3 py-2">Vendor</th>
                            <th className="px-3 py-2">Receipt / reference</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.expenses.map((expense) => (
                            <tr key={expense.id}>
                              <td className="px-3 py-2 whitespace-nowrap">
                                {formatDatePK(expense.expenseDate)}
                              </td>
                              <td className="px-3 py-2">
                                {REVOLVING_FUND_EXPENSE_CATEGORIES.find(
                                  (category) => category.value === expense.category
                                )?.label ?? expense.category}
                                <span className="block text-slate-600">
                                  {expense.description}
                                </span>
                              </td>
                              <td className="px-3 py-2">{expense.vendorName ?? "—"}</td>
                              <td className="px-3 py-2">
                                {expense.receiptReference ?? "—"}
                              </td>
                              <td className="px-3 py-2 text-right font-mono">
                                {formatMoney(expense.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                </article>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
}
