"use client";

import { useActionState, useState, useTransition } from "react";
import { AlertCircle, Ban, Plus, Trash2 } from "lucide-react";
import { useDashboard } from "@/shared/components/DashboardContext";
import { cn, formatDatePK, getDatePresetBounds } from "@/shared/lib/format";
import {
  canWriteRecords,
  getCrossModuleNotice,
} from "@/shared/types/roles";
import type {
  MaintenanceBill,
  MaintenanceData,
  MaintenanceWorkLog,
} from "@/modules/maintenance/queries";
import {
  MAINTENANCE_PURCHASE_TYPE_LABELS,
  MAINTENANCE_STATUSES,
  MAINTENANCE_STATUS_LABELS,
  MAINTENANCE_TRADE_LABELS,
  MAINTENANCE_TRADES,
  type MaintenanceStatus,
} from "@/modules/maintenance/schema";
import {
  cancelMaintenanceBillAction,
  createMaintenanceBillAction,
  createMaintenanceWorkLogAction,
  updateMaintenanceBillStatusAction,
  type MaintenanceActionState,
} from "@/modules/maintenance/actions";

const INITIAL_STATE: MaintenanceActionState = { ok: false, message: "" };

type NewBillItem = {
  key: number;
  description: string;
  category: string;
  locationId: string;
  quantity: string;
  unit: string;
  rate: string;
};

const STATUS_BADGE: Record<MaintenanceStatus, string> = {
  paid: "bg-emerald-100 text-emerald-900",
  pending: "bg-amber-100 text-amber-900",
  partially_paid: "bg-sky-100 text-sky-900",
  cancelled: "bg-slate-200 text-slate-600",
};

function getTodayPKISO(): string {
  return getDatePresetBounds("today").from;
}

function formatAmount(amount: number): string {
  return amount.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function matchesSearch(bill: MaintenanceBill, query: string): boolean {
  if (!query) return true;
  return (
    (bill.billNumber?.toLowerCase().includes(query) ?? false) ||
    bill.supplier.toLowerCase().includes(query) ||
    bill.purchasedBy.toLowerCase().includes(query) ||
    bill.items.some(
      (item) =>
        item.description.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.locationName?.toLowerCase().includes(query) ?? false)
    )
  );
}

function matchesWorkSearch(work: MaintenanceWorkLog, query: string): boolean {
  if (!query) return true;
  return (
    work.workDetails.toLowerCase().includes(query) ||
    MAINTENANCE_TRADE_LABELS[work.trade].toLowerCase().includes(query) ||
    (work.locationName?.toLowerCase().includes(query) ?? false) ||
    (work.workerNames?.toLowerCase().includes(query) ?? false) ||
    (work.remarks?.toLowerCase().includes(query) ?? false)
  );
}

export function MaintenanceView({ data }: { data: MaintenanceData }) {
  const { user, datePreset, customRange, searchQuery } = useDashboard();
  const canWrite =
    user.role === "developer" ||
    (user.role === "employee" &&
      user.assignedModule === "maintenance" &&
      canWriteRecords("employee", user.canWriteOwnModule));
  const [createState, createAction, isCreating] = useActionState(
    createMaintenanceBillAction,
    INITIAL_STATE
  );
  const [workLogState, createWorkLogAction, isRecordingWork] = useActionState(
    createMaintenanceWorkLogAction,
    INITIAL_STATE
  );
  const [feedback, setFeedback] = useState<MaintenanceActionState | null>(null);
  const [isPending, startTransition] = useTransition();
  const [statusFilter, setStatusFilter] = useState<"all" | MaintenanceStatus>(
    "all"
  );
  const [items, setItems] = useState<NewBillItem[]>([
    {
      key: 0,
      description: "",
      category: "",
      locationId: "",
      quantity: "",
      unit: "",
      rate: "",
    },
  ]);
  const [nextItemKey, setNextItemKey] = useState(1);

  const bounds = getDatePresetBounds(datePreset, new Date(), customRange);
  const query = searchQuery.trim().toLowerCase();
  const visibleBills = data.bills.filter((bill) => {
    if (statusFilter !== "all" && bill.status !== statusFilter) return false;
    if (bill.billDate < bounds.from || bill.billDate > bounds.to) return false;
    return matchesSearch(bill, query);
  });
  const visibleWorkLogs = data.workLogs.filter(
    (work) =>
      work.workDate >= bounds.from &&
      work.workDate <= bounds.to &&
      matchesWorkSearch(work, query)
  );

  function updateItem(
    key: number,
    field: keyof Omit<NewBillItem, "key">,
    value: string
  ) {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, [field]: value } : item))
    );
  }

  function addItem() {
    setItems((current) => [
      ...current,
      {
        key: nextItemKey,
        description: "",
        category: "",
        locationId: "",
        quantity: "",
        unit: "",
        rate: "",
      },
    ]);
    setNextItemKey((key) => key + 1);
  }

  function handleStatusChange(bill: MaintenanceBill, status: string) {
    startTransition(async () => {
      const result = await updateMaintenanceBillStatusAction(bill.id, status);
      setFeedback(result);
    });
  }

  function handleCancel(bill: MaintenanceBill) {
    const reason = window.prompt(
      `Cancel bill ${bill.billNumber || bill.supplier}? Enter a reason (required):`
    );
    if (!reason || reason.trim().length < 3) return;

    startTransition(async () => {
      const result = await cancelMaintenanceBillAction(bill.id, reason.trim());
      setFeedback(result);
    });
  }

  const message = feedback?.message || createState.message;
  const messageOk = feedback ? feedback.ok : createState.ok;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Maintenance &amp; Cash Purchases
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              Assigned to: Ehsan ul Haq Qureshi
            </span>
          </div>
          <p className="max-w-3xl text-xs text-slate-600">
            Completed work done without a bill is recorded separately from
            itemized cash purchases. Complaint tracking and work assignments
            are not included yet.
          </p>
        </div>
        {!canWrite && (
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            Read-only view
          </span>
        )}
      </header>

      {data.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {data.error}
        </div>
      )}
      {message && (
        <div
          className={cn(
            "rounded-xl border px-4 py-3 text-sm",
            messageOk
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800"
          )}
        >
          {message}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="Recorded Total" value={formatAmount(data.totalAmount)} />
        <SummaryCard label="Active Bills" value={String(data.billCount)} />
        <SummaryCard label="Pending Bills" value={String(data.pendingCount)} />
        <SummaryCard
          label="Partially Paid / Cancelled"
          value={`${data.partialCount} / ${data.cancelledCount}`}
        />
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Completed Work — No Bill Required
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            Use this for completed maintenance such as fixing a pipe or chair.
            No supplier, bill number, or cost is required.
          </p>
        </div>

        {canWrite && (
          <form
            action={createWorkLogAction}
            className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
          >
            <Field label="Work date">
              <input
                name="workDate"
                type="date"
                defaultValue={getTodayPKISO()}
                required
                className={inputClass}
              />
            </Field>
            <Field label="Trade">
              <select name="trade" defaultValue="plumbing" className={inputClass}>
                {MAINTENANCE_TRADES.map((trade) => (
                  <option key={trade} value={trade}>
                    {MAINTENANCE_TRADE_LABELS[trade]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Location (optional)">
              <select name="locationId" defaultValue="" className={inputClass}>
                <option value="">Select a location</option>
                {data.locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            </Field>
            <label className="space-y-1 text-xs font-medium text-slate-600 md:col-span-2 xl:col-span-3">
              <span>Work completed</span>
              <textarea
                name="workDetails"
                required
                minLength={2}
                maxLength={600}
                rows={2}
                placeholder="Describe the completed repair or maintenance work"
                className={inputClass}
              />
            </label>
            <Field label="Workers / attendants (optional)">
              <input
                name="workerNames"
                maxLength={240}
                placeholder="Names, separated by commas"
                className={inputClass}
              />
            </Field>
            <Field label="Remarks (optional)">
              <input name="remarks" maxLength={500} className={inputClass} />
            </Field>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={isRecordingWork}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163a5c] disabled:opacity-60"
              >
                {isRecordingWork ? "Saving work..." : "Record completed work"}
              </button>
            </div>
          </form>
        )}

        {workLogState.message && (
          <div
            className={cn(
              "rounded-xl border px-4 py-3 text-sm",
              workLogState.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-800"
            )}
          >
            {workLogState.message}
          </div>
        )}

        {visibleWorkLogs.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">
            No completed work matches the selected date and search filters.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Date / Trade</th>
                  <th className="px-4 py-3">Work completed</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Workers / attendants</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleWorkLogs.map((work) => (
                  <tr key={work.id} className="align-top hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {formatDatePK(work.workDate)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {MAINTENANCE_TRADE_LABELS[work.trade]}
                      </p>
                    </td>
                    <td className="min-w-64 px-4 py-3 text-slate-800">
                      {work.workDetails}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {work.locationName || "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {work.workerNames || "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {work.remarks || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canWrite && (
        <form
          action={(formData) => {
            setFeedback(null);
            formData.set(
              "items",
              JSON.stringify(
                items.map((item) => ({
                  description: item.description,
                  category: item.category,
                  locationId: item.locationId || undefined,
                  quantity: item.quantity,
                  unit: item.unit,
                  rate: item.rate,
                }))
              )
            );
            createAction(formData);
          }}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Plus className="h-4 w-4 text-[#0F2942]" />
            <span>Record a Cash Purchase Bill</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Field label="Bill date">
              <input
                name="billDate"
                type="date"
                defaultValue={getTodayPKISO()}
                required
                className={inputClass}
              />
            </Field>
            <Field label="Bill number">
              <input name="billNumber" maxLength={80} className={inputClass} />
            </Field>
            <Field label="Supplier">
              <input name="supplier" required maxLength={160} className={inputClass} />
            </Field>
            <Field label="Purchase type">
              <select
                name="purchaseType"
                defaultValue="repair_consumable"
                className={inputClass}
              >
                {Object.entries(MAINTENANCE_PURCHASE_TYPE_LABELS).map(
                  ([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  )
                )}
              </select>
            </Field>
            <Field label="Tax / other charges">
              <input
                name="taxCharges"
                type="number"
                min="0"
                step="0.01"
                defaultValue="0"
                required
                className={inputClass}
              />
            </Field>
            <Field label="Payment mode">
              <input name="paymentMode" maxLength={80} className={inputClass} />
            </Field>
            <Field label="Payment status">
              <select name="status" defaultValue="pending" className={inputClass}>
                <option value="pending">Pending</option>
                <option value="partially_paid">Partially Paid</option>
                <option value="paid">Paid</option>
              </select>
            </Field>
            <Field label="Purchased by">
              <input
                name="purchasedBy"
                required
                maxLength={120}
                className={inputClass}
              />
            </Field>
            <Field label="Remarks">
              <input name="remarks" maxLength={500} className={inputClass} />
            </Field>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-800">Bill items</h3>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add item
              </button>
            </div>
            {items.map((item) => (
              <div
                key={item.key}
                className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2 xl:grid-cols-7"
              >
                <input
                  aria-label="Description"
                  placeholder="Description"
                  value={item.description}
                  onChange={(event) =>
                    updateItem(item.key, "description", event.target.value)
                  }
                  required
                  maxLength={240}
                  className={inputClass}
                />
                <input
                  aria-label="Category / trade"
                  placeholder="Category / trade"
                  value={item.category}
                  onChange={(event) =>
                    updateItem(item.key, "category", event.target.value)
                  }
                  required
                  maxLength={120}
                  className={inputClass}
                />
                <select
                  aria-label="Location"
                  value={item.locationId}
                  onChange={(event) =>
                    updateItem(item.key, "locationId", event.target.value)
                  }
                  className={inputClass}
                >
                  <option value="">Location (optional)</option>
                  {data.locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Quantity"
                  type="number"
                  min="0.001"
                  step="0.001"
                  placeholder="Quantity"
                  value={item.quantity}
                  onChange={(event) =>
                    updateItem(item.key, "quantity", event.target.value)
                  }
                  required
                  className={inputClass}
                />
                <input
                  aria-label="Unit"
                  placeholder="Unit"
                  value={item.unit}
                  onChange={(event) => updateItem(item.key, "unit", event.target.value)}
                  required
                  maxLength={40}
                  className={inputClass}
                />
                <input
                  aria-label="Rate"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Rate"
                  value={item.rate}
                  onChange={(event) => updateItem(item.key, "rate", event.target.value)}
                  required
                  className={inputClass}
                />
                <button
                  type="button"
                  aria-label="Remove item"
                  disabled={items.length === 1}
                  onClick={() =>
                    setItems((current) =>
                      current.filter((entry) => entry.key !== item.key)
                    )
                  }
                  className="inline-flex items-center justify-center rounded-lg border border-red-200 p-2 text-red-700 hover:bg-red-50 disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={isCreating}
            className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163a5c] disabled:opacity-60"
          >
            {isCreating ? "Saving bill..." : "Save bill"}
          </button>
        </form>
      )}

      <section className="grid gap-4 xl:grid-cols-3">
        <TotalsList title="Daily totals" rows={data.dailyTotals.slice(0, 7)} />
        <TotalsList title="Monthly totals" rows={data.monthlyTotals.slice(0, 6)} />
        <TotalsList title="Trade / category totals" rows={data.tradeTotals.slice(0, 8)} />
      </section>

      <div className="flex flex-wrap gap-2">
        {(["all", ...MAINTENANCE_STATUSES] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-medium",
              statusFilter === status
                ? "border-[#0F2942] bg-[#0F2942] text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            {status === "all" ? "All statuses" : MAINTENANCE_STATUS_LABELS[status]}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {visibleBills.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No Maintenance bills match the selected date, status, and search filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Bill / Date</th>
                  <th className="px-4 py-3">Supplier / Purchase type</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3 text-right">Subtotal</th>
                  <th className="px-4 py-3 text-right">Charges</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                  {canWrite && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleBills.map((bill) => (
                  <tr key={bill.id} className="align-top hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {bill.billNumber || "No bill number"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDatePK(bill.billDate)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{bill.supplier}</p>
                      <p className="text-xs text-slate-500">
                        {MAINTENANCE_PURCHASE_TYPE_LABELS[bill.purchaseType]}
                      </p>
                      {bill.paymentMode && (
                        <p className="text-xs text-slate-500">{bill.paymentMode}</p>
                      )}
                    </td>
                    <td className="min-w-64 px-4 py-3">
                      <ul className="space-y-1">
                        {bill.items.map((item) => (
                          <li key={item.id} className="text-xs text-slate-700">
                            <span className="font-medium">{item.description}</span>
                            <span className="text-slate-500">
                              {" "}
                              · {item.category} · {item.quantity} {item.unit} ×{" "}
                              {formatAmount(item.rate)}
                              {item.locationName ? ` · ${item.locationName}` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Purchased by {bill.purchasedBy}
                        {bill.remarks ? ` · ${bill.remarks}` : ""}
                      </p>
                      {bill.cancelReason && (
                        <p className="mt-1 text-[11px] text-red-700">
                          Cancelled: {bill.cancelReason}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs">
                      {formatAmount(bill.subtotal)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs">
                      {formatAmount(bill.taxCharges)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900">
                      {formatAmount(bill.total)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {canWrite && bill.status !== "cancelled" ? (
                        <select
                          aria-label={`Payment status for ${bill.billNumber || bill.supplier}`}
                          value={bill.status}
                          disabled={isPending}
                          onChange={(event) =>
                            handleStatusChange(bill, event.target.value)
                          }
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          <option value="pending">Pending</option>
                          <option value="partially_paid">Partially Paid</option>
                          <option value="paid">Paid</option>
                        </select>
                      ) : (
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-medium",
                            STATUS_BADGE[bill.status]
                          )}
                        >
                          {MAINTENANCE_STATUS_LABELS[bill.status]}
                        </span>
                      )}
                    </td>
                    {canWrite && (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {bill.status !== "cancelled" && (
                          <button
                            type="button"
                            disabled={isPending}
                            title="Cancel bill with reason"
                            onClick={() => handleCancel(bill)}
                            className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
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

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2942]" />
        <p>{getCrossModuleNotice("petty-cash")} {getCrossModuleNotice("finance")}</p>
      </div>
    </div>
  );
}

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="space-y-1 text-xs font-medium text-slate-600">
      <span>{label}</span>
      {children}
    </label>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <p className="text-xs font-medium text-slate-500 uppercase">{label}</p>
      <p className="mt-1.5 text-xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function TotalsList({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; total: number }>;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {rows.length ? (
        <ul className="mt-3 space-y-2">
          {rows.map((row) => (
            <li
              key={row.label}
              className="flex items-center justify-between gap-3 text-xs"
            >
              <span className="truncate text-slate-600">{row.label}</span>
              <span className="whitespace-nowrap font-mono text-slate-900">
                {formatAmount(row.total)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-slate-500">No totals yet.</p>
      )}
    </div>
  );
}
