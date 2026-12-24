"use client";

import { useActionState, useState, useTransition } from "react";
import {
  AlertCircle,
  ArrowRight,
  Ban,
  Eye,
  Plus,
  Receipt,
  Undo2,
} from "lucide-react";
import { useDashboard } from "@/shared/components/DashboardContext";
import {
  cn,
  formatDatePK,
  getDatePresetBounds,
} from "@/shared/lib/format";
import {
  canWriteRecords,
  getCrossModuleNotice,
} from "@/shared/types/roles";
import type {
  PettyCashEntryItem,
  PettyCashPageData,
} from "@/modules/petty-cash/queries";
import {
  PETTY_CASH_CATEGORIES,
  PETTY_CASH_CATEGORY_LABELS,
  PETTY_CASH_STATUS_LABELS,
  type PettyCashStatus,
} from "@/modules/petty-cash/schema";
import {
  addPettyCashMovementAction,
  cancelPettyCashEntryAction,
  createPettyCashEntryAction,
  markHandedToFinanceAction,
  type PettyCashActionState,
} from "@/modules/petty-cash/actions";

const INITIAL_STATE: PettyCashActionState = { ok: false, message: "" };

function formatMoney(currency: string, amount: number): string {
  return `${currency} ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getTodayPKISO(): string {
  return getDatePresetBounds("today").from;
}

const STATUS_BADGE: Record<PettyCashStatus, string> = {
  unbilled: "bg-amber-100 text-amber-900",
  settled: "bg-emerald-100 text-emerald-900",
  handed_to_finance: "bg-sky-100 text-sky-900",
  cancelled: "bg-slate-200 text-slate-600",
};

export function PettyCashView({ data }: { data: PettyCashPageData }) {
  const { user, datePreset, customRange, searchQuery } = useDashboard();
  const canWrite =
    user.role === "developer" ||
    (user.role === "employee" &&
      user.assignedModule === "petty-cash" &&
      canWriteRecords("employee", user.canWriteOwnModule));
  const isEmployee = user.role === "employee";

  const [createState, createAction, isCreating] = useActionState(
    createPettyCashEntryAction,
    INITIAL_STATE
  );
  const [statusTab, setStatusTab] = useState<"all" | PettyCashStatus>("all");
  const [feedback, setFeedback] = useState<PettyCashActionState | null>(null);
  const [isPending, startTransition] = useTransition();

  const [activeMove, setActiveMove] = useState<{
    entryId: string;
    type: "bill" | "return";
    referenceNo: string;
  } | null>(null);
  const [moveAmount, setMoveAmount] = useState("");
  const [moveDate, setMoveDate] = useState(getTodayPKISO());
  const [moveNote, setMoveNote] = useState("");

  const bounds = getDatePresetBounds(datePreset, new Date(), customRange);
  const q = searchQuery.trim().toLowerCase();

  const visibleEntries = data.entries.filter((entry) => {
    if (statusTab !== "all" && entry.status !== statusTab) return false;
    if (entry.entryDate < bounds.from || entry.entryDate > bounds.to) {
      return false;
    }
    if (!q) return true;
    return (
      entry.referenceNo.toLowerCase().includes(q) ||
      entry.recipientName.toLowerCase().includes(q) ||
      entry.purpose.toLowerCase().includes(q) ||
      (entry.departmentName?.toLowerCase().includes(q) ?? false) ||
      (entry.vendorName?.toLowerCase().includes(q) ?? false)
    );
  });

  function submitMovement(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMove) return;
    startTransition(async () => {
      const res = await addPettyCashMovementAction({
        entryId: activeMove.entryId,
        movementDate: moveDate,
        movementType: activeMove.type,
        amount: moveAmount,
        referenceNote: moveNote || undefined,
      });
      setFeedback(res);
      if (res.ok) {
        setActiveMove(null);
        setMoveAmount("");
        setMoveNote("");
      }
    });
  }

  function handleHandoff(entry: PettyCashEntryItem) {
    startTransition(async () => {
      const res = await markHandedToFinanceAction(entry.id);
      setFeedback(res);
    });
  }

  function handleCancel(entry: PettyCashEntryItem) {
    const reason = window.prompt(
      `Cancel ${entry.referenceNo}? Enter the reason (required):`
    );
    if (!reason || reason.trim().length < 3) return;
    startTransition(async () => {
      const res = await cancelPettyCashEntryAction({
        entryId: entry.id,
        reason: reason.trim(),
      });
      setFeedback(res);
    });
  }

  const displayMessage = feedback?.message || createState.message;
  const displayOk = feedback ? feedback.ok : createState.ok;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Other Petty Cash Entries
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              Assigned to: Khalil Ahmed
            </span>
          </div>
          <p className="max-w-2xl text-xs text-slate-600">
            One-off cash advances and historical entries are kept separate
            from Khalil&apos;s revolving refreshments fund above.
          </p>
        </div>

        {!canWrite && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            <Eye className="h-3.5 w-3.5" />
            Read-only view
          </span>
        )}
      </div>

      {data.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {data.error}
        </div>
      )}

      {displayMessage && (
        <div
          className={cn(
            "rounded-xl border px-4 py-3 text-sm",
            displayOk
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800"
          )}
        >
          {displayMessage}
        </div>
      )}

      {/* Summary Cards (PKR overall) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Total Given (PKR)
          </p>
          <p className="mt-1.5 text-xl font-semibold text-slate-900">
            {formatMoney("PKR", data.totals.givenPKR)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Billed / Approved (PKR)
          </p>
          <p className="mt-1.5 text-xl font-semibold text-emerald-800">
            {formatMoney("PKR", data.totals.billedPKR)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Returned (PKR)
          </p>
          <p className="mt-1.5 text-xl font-semibold text-slate-900">
            {formatMoney("PKR", data.totals.returnedPKR)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Pending Balance (PKR)
          </p>
          <p className="mt-1.5 text-xl font-semibold text-amber-800">
            {formatMoney("PKR", data.totals.pendingBalancePKR)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {data.totals.unbilledCount} unbilled &middot;{" "}
            {data.totals.settledCount} settled/handed
          </p>
        </div>
      </section>

      {/* New Entry Form (Writer only) */}
      {canWrite && (
        <form
          action={(fd) => {
            setFeedback(null);
            createAction(fd);
          }}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Plus className="h-4 w-4 text-[#0F2942]" />
            <span>New Petty Cash Entry (Given)</span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <input
              name="entryDate"
              type="date"
              defaultValue={getTodayPKISO()}
              required
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
            />
            <input
              name="recipientName"
              type="text"
              placeholder="To (recipient name)"
              required
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
            />
            <input
              name="purpose"
              type="text"
              placeholder="Purpose / item"
              required
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
            />
            <select
              name="category"
              defaultValue="refreshments"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
            >
              {PETTY_CASH_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {PETTY_CASH_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            <select
              name="departmentId"
              defaultValue=""
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
            >
              <option value="">Department (optional)</option>
              {data.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              name="vendorId"
              defaultValue=""
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
            >
              <option value="">Vendor (optional)</option>
              {data.vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <select
                name="currency"
                defaultValue="PKR"
                className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              >
                <option value="PKR">PKR</option>
                <option value="USD">USD</option>
              </select>
              <input
                name="amountGiven"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="Given amount"
                required
                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isCreating}
              className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163a5c] disabled:opacity-60"
            >
              {isCreating ? "Saving..." : "Save Entry"}
            </button>
          </div>
        </form>
      )}

      {/* Bill / Return Form Drawer */}
      {activeMove && canWrite && (
        <form
          onSubmit={submitMovement}
          className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">
              Record {activeMove.type === "bill" ? "Bill / Expense" : "Cash Return"}{" "}
              for <span className="font-mono">{activeMove.referenceNo}</span>
            </p>
            <button
              type="button"
              onClick={() => setActiveMove(null)}
              className="text-xs text-slate-600 hover:underline"
            >
              Close
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-4">
            <input
              type="date"
              value={moveDate}
              onChange={(e) => setMoveDate(e.target.value)}
              required
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.01"
              min="0.01"
              placeholder="Amount"
              value={moveAmount}
              onChange={(e) => setMoveAmount(e.target.value)}
              required
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Receipt / return note (optional)"
              value={moveNote}
              onChange={(e) => setMoveNote(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163a5c] disabled:opacity-60"
            >
              {isPending ? "Recording..." : "Save Movement"}
            </button>
          </div>
        </form>
      )}

      {/* Status Filter Tabs (separates unbilled from settled/billed) */}
      <div className="flex flex-wrap gap-2">
        {(
          ["all", "unbilled", "settled", "handed_to_finance", "cancelled"] as const
        ).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusTab(tab)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
              statusTab === tab
                ? "border-[#0F2942] bg-[#0F2942] text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            {tab === "all" ? "All" : PETTY_CASH_STATUS_LABELS[tab]}
          </button>
        ))}
      </div>

      {/* Records Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {visibleEntries.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No Petty Cash records match the selected date window ({bounds.from}{" "}
            to {bounds.to}) and status filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Ref / Date</th>
                  <th className="px-4 py-3">To / Purpose</th>
                  <th className="px-4 py-3 text-right">Given</th>
                  <th className="px-4 py-3 text-right">Billed</th>
                  <th className="px-4 py-3 text-right">Returned</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  {canWrite && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold text-slate-900">
                        {entry.referenceNo}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDatePK(entry.entryDate)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {entry.recipientName}
                      </p>
                      <p className="text-xs text-slate-600">{entry.purpose}</p>
                      <p className="text-[11px] text-slate-500">
                        {PETTY_CASH_CATEGORY_LABELS[entry.category]}
                        {entry.departmentName ? ` · ${entry.departmentName}` : ""}
                        {entry.vendorName ? ` · ${entry.vendorName}` : ""}
                      </p>
                      {entry.cancelReason && (
                        <p className="mt-1 text-[11px] text-red-700">
                          Cancelled: {entry.cancelReason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs whitespace-nowrap text-slate-900">
                      {formatMoney(entry.currency, entry.amountGiven)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs whitespace-nowrap text-emerald-800">
                      {formatMoney(entry.currency, entry.amountBilled)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs whitespace-nowrap text-slate-700">
                      {formatMoney(entry.currency, entry.amountReturned)}
                    </td>
                    <td
                      className={cn(
                        "px-4 py-3 text-right font-mono text-xs font-semibold whitespace-nowrap",
                        entry.balance > 0
                          ? "text-amber-800"
                          : entry.balance < 0
                            ? "text-red-700"
                            : "text-emerald-700"
                      )}
                    >
                      {formatMoney(entry.currency, entry.balance)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-medium",
                          STATUS_BADGE[entry.status]
                        )}
                      >
                        {PETTY_CASH_STATUS_LABELS[entry.status]}
                      </span>
                    </td>
                    {canWrite && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {entry.status !== "cancelled" && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              title="Add bill/expense"
                              onClick={() =>
                                setActiveMove({
                                  entryId: entry.id,
                                  type: "bill",
                                  referenceNo: entry.referenceNo,
                                })
                              }
                              className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                            >
                              <Receipt className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Record cash return"
                              onClick={() =>
                                setActiveMove({
                                  entryId: entry.id,
                                  type: "return",
                                  referenceNo: entry.referenceNo,
                                })
                              }
                              className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                            </button>
                            {entry.status !== "handed_to_finance" && (
                              <button
                                type="button"
                                disabled={isPending}
                                title="Mark submitted to the Finance Department"
                                onClick={() => handleHandoff(entry)}
                                className="rounded border border-sky-200 p-1.5 text-sky-800 hover:bg-sky-50"
                              >
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isPending}
                              title="Cancel entry with reason"
                              onClick={() => handleCancel(entry)}
                              className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cross-Module Handoff Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2942]" />
        <p>
          {isEmployee
            ? `Khalil's revolving-fund reports go to the Finance Department. ${getCrossModuleNotice("maintenance")}`
            : "Khalil's revolving-fund reports are reviewed by the Finance Department. This is separate from Adnan Majeed's utility/SAP logbook and Maintenance cash purchases."}
        </p>
      </div>
    </div>
  );
}
