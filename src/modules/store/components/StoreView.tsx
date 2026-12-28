"use client";

import { useActionState, useState } from "react";
import { useDashboard } from "@/shared/components/DashboardContext";
import { cn, formatDatePK, getDatePresetBounds } from "@/shared/lib/format";
import type { StoreData } from "@/modules/store/queries";
import { canWriteStore } from "@/modules/store/permissions";
import { DemandPdfManager } from "@/modules/store/components/DemandPdfManager";
import {
  STORE_PHYSICAL_ISSUE_STATUS_LABELS,
  type StorePhysicalIssueStatus,
} from "@/modules/store/schema";
import {
  createStoreGRNAction,
  createStorePRAction,
  createStoreRequestAction,
  updateStorePhysicalIssueStatusAction,
  type StoreActionState,
} from "@/modules/store/actions";

const INITIAL_STATE: StoreActionState = { ok: false, message: "" };
const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none";
const UNIT_OPTIONS = [
  ["pcs", "Pieces (pcs)"],
  ["box", "Box"],
  ["pack", "Pack"],
  ["set", "Set"],
  ["pair", "Pair"],
  ["kg", "Kilogram (kg)"],
  ["g", "Gram (g)"],
  ["litre", "Litre"],
  ["ml", "Millilitre (ml)"],
  ["metre", "Metre"],
  ["roll", "Roll"],
] as const;
const GRN_TYPE_OPTIONS = [
  ["Routine", "Routine"],
  ["Services", "Services"],
  ["Asset", "Asset"],
  ["Advanc Adj", "Advance Adjustment"],
] as const;
const ISSUE_STATUSES: StorePhysicalIssueStatus[] = [
  "not_issued",
  "partially_issued",
  "issued",
];

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="space-y-1 text-xs font-medium text-slate-600">
      <span>{label}</span>
      {children}
      {hint && <span className="block font-normal text-slate-500">{hint}</span>}
    </label>
  );
}

function ChoiceOrOtherField({
  name,
  options,
  defaultValue,
  otherLabel,
}: {
  name: string;
  options: readonly (readonly [string, string])[];
  defaultValue: string;
  otherLabel: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const isCustom = !options.some(([option]) => option === value);

  return (
    <>
      <select
        value={isCustom ? "__other__" : value}
        onChange={(event) =>
          setValue(event.target.value === "__other__" ? "" : event.target.value)
        }
        className={inputClass}
      >
        {options.map(([option, label]) => (
          <option key={option} value={option}>{label}</option>
        ))}
        <option value="__other__">Other</option>
      </select>
      {isCustom && (
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          required
          maxLength={80}
          placeholder={otherLabel}
          className={inputClass}
        />
      )}
      <input type="hidden" name={name} value={value} />
    </>
  );
}

function formatQuantity(value: number): string {
  return value.toLocaleString("en-PK", { maximumFractionDigits: 3 });
}

function formatMoney(value: number): string {
  return `PKR ${value.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`;
}

export function StoreView({ data, today }: { data: StoreData; today: string }) {
  const { user, datePreset, customRange, searchQuery } = useDashboard();
  const canWrite = canWriteStore(user);
  const [tab, setTab] = useState<"requests" | "pr" | "grn">("requests");
  const [requestState, requestAction, requestPending] = useActionState(
    createStoreRequestAction,
    INITIAL_STATE
  );
  const [issueState, issueAction, issuePending] = useActionState(
    updateStorePhysicalIssueStatusAction,
    INITIAL_STATE
  );
  const [prState, prAction, prPending] = useActionState(
    createStorePRAction,
    INITIAL_STATE
  );
  const [grnState, grnAction, grnPending] = useActionState(
    createStoreGRNAction,
    INITIAL_STATE
  );
  const bounds = getDatePresetBounds(datePreset, new Date(), customRange);
  const q = searchQuery.trim().toLowerCase();

  const visibleRequests = data.requests.filter((item) =>
    item.requestDate >= bounds.from &&
    item.requestDate <= bounds.to &&
    (!q ||
      item.referenceNo.toLowerCase().includes(q) ||
      item.requestedBy.toLowerCase().includes(q) ||
      item.sourceRequestNumber?.toLowerCase().includes(q) ||
      item.departmentName?.toLowerCase().includes(q) ||
      item.locationDepartment?.toLowerCase().includes(q) ||
      item.items.some((line) => line.itemName.toLowerCase().includes(q)))
  );
  const visiblePRs = data.prs.filter((item) =>
    item.demandReceivedDate >= bounds.from &&
    item.demandReceivedDate <= bounds.to &&
    (!q ||
      item.referenceNo.toLowerCase().includes(q) ||
      item.prNumber?.toLowerCase().includes(q) ||
      item.departmentName?.toLowerCase().includes(q) ||
      item.itemsDescription?.toLowerCase().includes(q))
  );
  const visibleGRNs = data.grns.filter((item) =>
    item.invoiceReceivedDate >= bounds.from &&
    item.invoiceReceivedDate <= bounds.to &&
    (!q ||
      item.referenceNo.toLowerCase().includes(q) ||
      item.grnNumber?.toLowerCase().includes(q) ||
      item.poNumber?.toLowerCase().includes(q) ||
      item.linkedPRNumber?.toLowerCase().includes(q) ||
      item.departmentName?.toLowerCase().includes(q) ||
      item.itemsDescription?.toLowerCase().includes(q))
  );

  function requestItemJson(formData: FormData): string {
    const get = (name: string) => String(formData.get(name) ?? "");
    return JSON.stringify([{
      itemName: get("requestItemName"),
      quantity: get("requestQuantity"),
      unit: get("requestUnit"),
    }]);
  }

  function actionFeedback(state: StoreActionState) {
    if (!state.message) return null;
    return (
      <div
        className={cn(
          "rounded-lg border px-4 py-3 text-sm",
          state.ok
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-red-200 bg-red-50 text-red-800"
        )}
      >
        {state.message}
      </div>
    );
  }

  const requestCount = data.requests.filter((item) => item.status !== "cancelled").length;
  const pendingIssueCount = data.requests.filter(
    (item) => item.status !== "cancelled" && item.physicalIssueStatus !== "issued"
  ).length;

  return (
    <main className="space-y-5">
      {data.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {data.error}
        </div>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          ["Department requests", requestCount],
          ["Awaiting full issue", pendingIssueCount],
          ["PR / GRN records", data.prs.length + data.grns.length],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-2">
        {(["requests", "pr", "grn"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={cn(
              "rounded-lg px-3 py-2 text-sm",
              tab === item
                ? "bg-[#0F2942] text-white"
                : "border border-slate-200 bg-white text-slate-700"
            )}
          >
            {item === "requests"
              ? "Department Requests"
              : item === "pr"
                ? "PR Initiating"
                : "GRN"}
          </button>
        ))}
      </div>

      {tab === "requests" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-600">
            This register records the requesting department and whether the Store
            physically issued the requested items. Changing issue status does not
            adjust inventory.
          </p>
          {data.demandImportsError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {data.demandImportsError}
            </div>
          )}
          <DemandPdfManager
            imports={data.demandImports}
            user={user}
            canWrite={canWrite}
          />
          {canWrite && (
            <form
              action={(formData) => {
                formData.set("items", requestItemJson(formData));
                return requestAction(formData);
              }}
              className="grid gap-3 md:grid-cols-3"
            >
              <Field label="Request date">
                <input name="requestDate" type="date" defaultValue={today} required className={inputClass} />
              </Field>
              <Field label="Requested by">
                <input name="requestedBy" required className={inputClass} />
              </Field>
              <Field
                label="Department"
                hint="Initial choices: FC, Islamic, and DELL. Management can add more under Lists."
              >
                <select name="departmentId" defaultValue="" required className={inputClass}>
                  <option value="">Select department</option>
                  {data.departments.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Requested item">
                <input name="requestItemName" required className={inputClass} />
              </Field>
              <Field label="Quantity" hint="Enter the number only.">
                <input name="requestQuantity" required inputMode="decimal" className={inputClass} />
              </Field>
              <Field label="Unit of measure" hint="Choose a common unit or select Other.">
                <ChoiceOrOtherField
                  name="requestUnit"
                  options={UNIT_OPTIONS}
                  defaultValue="pcs"
                  otherLabel="Enter unit"
                />
              </Field>
              <Field label="Remarks (optional)">
                <input name="remarks" placeholder="Optional note" className={inputClass} />
              </Field>
              <button
                disabled={requestPending}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white md:col-span-3 md:justify-self-start"
              >
                {requestPending ? "Saving..." : "Record request"}
              </button>
            </form>
          )}
          {actionFeedback(requestState)}
          {actionFeedback(issueState)}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Dashboard ref / date</th>
                  <th>Demand form / approvals</th>
                  <th>Location / department</th>
                  <th>Requested by</th>
                  <th>Items</th>
                  <th>Original PDF</th>
                  <th>Physical issue status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRequests.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <strong>{item.referenceNo}</strong><br />
                      {formatDatePK(item.requestDate)}
                    </td>
                    <td>
                      {item.sourceRequestNumber ?? "—"}<br />
                      <span className="text-xs text-slate-500">
                        Approvals: {item.approvalProgress}/5
                      </span>
                    </td>
                    <td>{item.locationDepartment ?? item.departmentName ?? "—"}</td>
                    <td>{item.requestedBy}</td>
                    <td>
                      {item.items.map((line) => {
                        const details = [
                          line.estimatedCost === null ? "" : `Estimated cost ${formatMoney(line.estimatedCost)}`,
                          line.budgetHead ? `Budget head ${line.budgetHead}` : "",
                          line.availableBudget ? `Available ${line.availableBudget}` : "",
                          line.budgetType,
                        ].filter(Boolean);

                        return (
                          <div key={line.id} className="mb-2 last:mb-0">
                            <div>
                              {line.itemName}: {formatQuantity(line.quantity)} {line.unit}
                            </div>
                            {details.length > 0 && (
                              <div className="text-xs text-slate-500">
                                {details.join(" · ")}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </td>
                    <td>
                      {item.sourcePdf ? (
                        <a
                          href={`/api/store/demand-files/${item.sourcePdf.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-[#0F2942] underline"
                        >
                          View PDF
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="pr-3">
                      {canWrite && item.status !== "cancelled" ? (
                        <form action={issueAction} className="flex min-w-52 items-center gap-2">
                          <input type="hidden" name="requestId" value={item.id} />
                          <select
                            name="issueStatus"
                            defaultValue={item.physicalIssueStatus}
                            className={inputClass}
                          >
                            {ISSUE_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {STORE_PHYSICAL_ISSUE_STATUS_LABELS[status]}
                              </option>
                            ))}
                          </select>
                          <button
                            disabled={issuePending}
                            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 disabled:opacity-50"
                          >
                            Save
                          </button>
                        </form>
                      ) : item.status === "cancelled" ? (
                        "Cancelled"
                      ) : (
                        STORE_PHYSICAL_ISSUE_STATUS_LABELS[item.physicalIssueStatus]
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "pr" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          {canWrite && (
            <form action={prAction} className="grid gap-3 md:grid-cols-3">
              <Field label="Demand received date from Procurement">
                <input name="demandReceivedDate" type="date" defaultValue={today} required className={inputClass} />
              </Field>
              <Field label="Required for department">
                <select name="departmentId" defaultValue="" required className={inputClass}>
                  <option value="">Select department</option>
                  {data.departments.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="PR Cost Center" hint="Enter the code shown on the Procurement paperwork.">
                <input name="costCenterCode" placeholder="e.g. 2001001" className={inputClass} />
              </Field>
              <Field label="PR GL">
                <input name="glAccount" className={inputClass} />
              </Field>
              <Field label="Items">
                <textarea name="itemsDescription" required rows={2} className={inputClass} />
              </Field>
              <Field label="PR Amount">
                <input name="amount" required inputMode="decimal" className={inputClass} />
              </Field>
              <Field label="PR Number (when assigned)">
                <input name="prNumber" className={inputClass} />
              </Field>
              <Field label="Demand sent back to Procurement on (optional)">
                <input name="sentBackDate" type="date" className={inputClass} />
              </Field>
              <Field label="Remarks (optional)">
                <input name="remarks" className={inputClass} />
              </Field>
              <button
                disabled={prPending}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white md:col-span-3 md:justify-self-start"
              >
                {prPending ? "Saving..." : "Record PR"}
              </button>
            </form>
          )}
          {actionFeedback(prState)}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Dashboard ref / date</th>
                  <th>Department</th>
                  <th>Cost center</th>
                  <th>GL</th>
                  <th>Items</th>
                  <th>Amount</th>
                  <th>PR number</th>
                  <th>Sent back</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiblePRs.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <strong>{item.referenceNo}</strong><br />
                      {formatDatePK(item.demandReceivedDate)}
                    </td>
                    <td>{item.departmentName ?? "—"}</td>
                    <td>{item.costCenterCode ?? "—"}</td>
                    <td>{item.glAccount ?? "—"}</td>
                    <td>{item.itemsDescription ?? "—"}</td>
                    <td>{formatMoney(item.amount)}</td>
                    <td>{item.prNumber ?? "Pending"}</td>
                    <td>{item.sentBackDate ? formatDatePK(item.sentBackDate) : "—"}</td>
                    <td>{item.remarks ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "grn" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          {canWrite && (
            <form action={grnAction} className="grid gap-3 md:grid-cols-3">
              <Field label="Invoice received for GRN on">
                <input name="invoiceReceivedDate" type="date" defaultValue={today} required className={inputClass} />
              </Field>
              <Field label="Required for department (optional)">
                <select name="departmentId" defaultValue="" className={inputClass}>
                  <option value="">Not specified</option>
                  {data.departments.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Related PR (optional)">
                <select name="purchaseRequisitionId" defaultValue="" className={inputClass}>
                  <option value="">Not linked</option>
                  {data.prs.map((item) => (
                    <option key={item.id} value={item.id}>
                      PR {item.prNumber ?? "pending"} — {item.referenceNo}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="GRN Type">
                <ChoiceOrOtherField
                  name="grnType"
                  options={GRN_TYPE_OPTIONS}
                  defaultValue="Routine"
                  otherLabel="Enter GRN type"
                />
              </Field>
              <Field label="Items">
                <textarea name="itemsDescription" required rows={2} className={inputClass} />
              </Field>
              <Field label="GRN Number">
                <input name="grnNumber" className={inputClass} />
              </Field>
              <Field label="GRN Amount">
                <input name="amount" required inputMode="decimal" className={inputClass} />
              </Field>
              <Field label="PO Number">
                <input name="poNumber" className={inputClass} />
              </Field>
              <Field label="Invoice sent back to Procurement on (optional)">
                <input name="sentBackDate" type="date" className={inputClass} />
              </Field>
              <Field label="Remarks (optional)">
                <input name="remarks" className={inputClass} />
              </Field>
              <button
                disabled={grnPending}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white md:col-span-3 md:justify-self-start"
              >
                {grnPending ? "Saving..." : "Record GRN"}
              </button>
            </form>
          )}
          {actionFeedback(grnState)}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Dashboard ref / invoice date</th>
                  <th>Department</th>
                  <th>Type</th>
                  <th>Items</th>
                  <th>GRN number</th>
                  <th>Amount</th>
                  <th>PO number</th>
                  <th>Related PR</th>
                  <th>Sent back</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleGRNs.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <strong>{item.referenceNo}</strong><br />
                      {formatDatePK(item.invoiceReceivedDate)}
                    </td>
                    <td>{item.departmentName ?? "—"}</td>
                    <td>{item.grnType}</td>
                    <td>{item.itemsDescription ?? "—"}</td>
                    <td>{item.grnNumber ?? "—"}</td>
                    <td>{formatMoney(item.amount)}</td>
                    <td>{item.poNumber ?? "—"}</td>
                    <td>{item.linkedPRNumber ?? "—"}</td>
                    <td>{item.sentBackDate ? formatDatePK(item.sentBackDate) : "—"}</td>
                    <td>{item.remarks ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
