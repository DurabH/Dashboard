"use client";

import { useActionState, useState } from "react";
import { useDashboard } from "@/shared/components/DashboardContext";
import { cn, formatDatePK, getDatePresetBounds } from "@/shared/lib/format";
import { canWriteRecords } from "@/shared/types/roles";
import type { StoreData } from "@/modules/store/queries";
import {
  STORE_REQUEST_STATUS_LABELS,
  STORE_PR_STATUS_LABELS,
  type StoreRequestStatus,
} from "@/modules/store/schema";
import {
  createStoreGRNAction,
  createStoreInventoryItemAction,
  createStoreIssueAction,
  createStorePRAction,
  createStoreRequestAction,
  type StoreActionState,
} from "@/modules/store/actions";

const INITIAL_STATE: StoreActionState = { ok: false, message: "" };
const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="space-y-1 text-xs font-medium text-slate-600">
      <span>{label}</span>
      {children}
    </label>
  );
}

function formatQuantity(value: number): string {
  return value.toLocaleString("en-PK", { maximumFractionDigits: 3 });
}

export function StoreView({ data }: { data: StoreData }) {
  const { user, datePreset, customRange, searchQuery } = useDashboard();
  const canWrite =
    user.role === "developer" ||
    (user.role === "employee" &&
      user.assignedModule === "store" &&
      canWriteRecords("employee", user.canWriteOwnModule));
  const [tab, setTab] = useState<"inventory" | "requests" | "pr" | "grn" | "issues">("inventory");
  const [inventoryState, inventoryAction, inventoryPending] = useActionState(createStoreInventoryItemAction, INITIAL_STATE);
  const [requestState, requestAction, requestPending] = useActionState(createStoreRequestAction, INITIAL_STATE);
  const [prState, prAction, prPending] = useActionState(createStorePRAction, INITIAL_STATE);
  const [grnState, grnAction, grnPending] = useActionState(createStoreGRNAction, INITIAL_STATE);
  const [issueState, issueAction, issuePending] = useActionState(createStoreIssueAction, INITIAL_STATE);
  const bounds = getDatePresetBounds(datePreset, new Date(), customRange);
  const q = searchQuery.trim().toLowerCase();

  const visibleInventory = data.inventory.filter((item) =>
    !q || item.name.toLowerCase().includes(q) || (item.category?.toLowerCase().includes(q) ?? false)
  );
  const visibleRequests = data.requests.filter((item) =>
    item.requestDate >= bounds.from && item.requestDate <= bounds.to &&
    (!q ||
      item.referenceNo.toLowerCase().includes(q) ||
      item.requestedBy.toLowerCase().includes(q) ||
      item.items.some((line) => line.itemName.toLowerCase().includes(q)))
  );
  const visiblePRs = data.prs.filter((item) =>
    item.demandReceivedDate >= bounds.from && item.demandReceivedDate <= bounds.to &&
    (!q || item.referenceNo.toLowerCase().includes(q) || item.prNumber?.toLowerCase().includes(q) ||
      item.departmentName?.toLowerCase().includes(q))
  );
  const visibleGRNs = data.grns.filter((item) =>
    item.invoiceReceivedDate >= bounds.from && item.invoiceReceivedDate <= bounds.to &&
    (!q || item.referenceNo.toLowerCase().includes(q) || item.grnNumber?.toLowerCase().includes(q) ||
      item.poNumber?.toLowerCase().includes(q) || item.departmentName?.toLowerCase().includes(q))
  );
  const visibleIssues = data.issues.filter((item) =>
    item.issueDate >= bounds.from && item.issueDate <= bounds.to &&
    (!q || item.referenceNo.toLowerCase().includes(q) || item.issuedTo.toLowerCase().includes(q) ||
      item.departmentName?.toLowerCase().includes(q))
  );

  function requestItemJson(formData: FormData): string {
    const get = (name: string) => String(formData.get(name) ?? "");
    return JSON.stringify([{
      inventoryItemId: get("requestInventoryItemId") || undefined,
      itemName: get("requestItemName"),
      quantity: get("requestQuantity"),
      unit: get("requestUnit"),
    }]);
  }

  function prItemJson(formData: FormData): string {
    const get = (name: string) => String(formData.get(name) ?? "");
    return JSON.stringify([{
      itemName: get("prItemName"),
      quantity: get("prQuantity"),
      unit: get("prUnit"),
      amount: get("prAmount"),
    }]);
  }

  function grnItemJson(formData: FormData): string {
    const get = (name: string) => String(formData.get(name) ?? "");
    return JSON.stringify([{
      inventoryItemId: get("grnInventoryItemId"),
      quantity: get("grnQuantity"),
      unit: get("grnUnit"),
      unitCost: get("grnUnitCost"),
    }]);
  }

  function actionFeedback(state: StoreActionState) {
    if (!state.message) return null;
    return (
      <div className={cn("rounded-lg border px-4 py-3 text-sm", state.ok
        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
        : "border-red-200 bg-red-50 text-red-800")}>
        {state.message}
      </div>
    );
  }

  return (
    <main className="space-y-5">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Inventory Items", data.inventory.filter((item) => item.isActive).length],
          ["Open Requests", data.requests.filter((item) => item.status !== "issued" && item.status !== "cancelled").length],
          ["Purchase Requisitions", data.prs.filter((item) => item.status !== "cancelled").length],
          ["Low Stock", data.inventory.filter((item) => item.isActive && item.onHand <= item.reorderLevel).length],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-2">
        {(["inventory", "requests", "pr", "grn", "issues"] as const).map((item) => (
          <button key={item} type="button" onClick={() => setTab(item)}
            className={cn("rounded-lg px-3 py-2 text-sm", tab === item ? "bg-[#0F2942] text-white" : "border border-slate-200 bg-white text-slate-700")}>
            {item === "pr" ? "Purchase Requisitions" : item === "grn" ? "Goods Received" : item[0].toUpperCase() + item.slice(1)}
          </button>
        ))}
      </div>

      {tab === "inventory" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          {canWrite && (
            <form action={inventoryAction} className="grid gap-3 md:grid-cols-4">
              <Field label="Item name"><input name="name" required className={inputClass} /></Field>
              <Field label="Category (optional)"><input name="category" className={inputClass} /></Field>
              <Field label="Unit"><input name="unit" required placeholder="pcs / box / litre" className={inputClass} /></Field>
              <Field label="Reorder level"><input name="reorderLevel" defaultValue="0" required pattern="^\d+(\.\d{1,3})?$" className={inputClass} /></Field>
              <button disabled={inventoryPending} className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white md:col-span-4 md:justify-self-start">
                {inventoryPending ? "Adding..." : "Add inventory item"}
              </button>
            </form>
          )}
          {actionFeedback(inventoryState)}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase"><tr><th className="px-4 py-3">Item</th><th>Category</th><th>On hand</th><th>Reorder</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{visibleInventory.map((item) => (
                <tr key={item.id} className={cn("hover:bg-slate-50", item.onHand <= item.reorderLevel && "text-red-700")}>
                  <td className="px-4 py-3 font-medium">{item.name}</td><td>{item.category ?? "-"}</td>
                  <td>{formatQuantity(item.onHand)} {item.unit}</td><td>{formatQuantity(item.reorderLevel)} {item.unit}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "requests" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          {canWrite && (
            <form action={(formData) => {
              formData.set("items", requestItemJson(formData));
              return requestAction(formData);
            }} className="grid gap-3 md:grid-cols-3">
              <Field label="Request date"><input name="requestDate" type="date" required className={inputClass} /></Field>
              <Field label="Requested by"><input name="requestedBy" required className={inputClass} /></Field>
              <Field label="Department"><select name="departmentId" defaultValue="" className={inputClass}><option value="">Select department</option>{data.departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
              <Field label="Cost center"><select name="costCenterId" defaultValue="" className={inputClass}><option value="">Select cost center</option>{data.costCenters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
              <Field label="Inventory item (optional)"><select name="requestInventoryItemId" defaultValue="" className={inputClass}><option value="">Not linked</option>{data.inventory.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
              <Field label="Requested item"><input name="requestItemName" required className={inputClass} /></Field>
              <Field label="Quantity"><input name="requestQuantity" required className={inputClass} /></Field>
              <Field label="Unit"><input name="requestUnit" required placeholder="pcs" className={inputClass} /></Field>
              <Field label="Remarks"><input name="remarks" className={inputClass} /></Field>
              <button disabled={requestPending} className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white md:col-span-3 md:justify-self-start">{requestPending ? "Saving..." : "Record request"}</button>
            </form>
          )}
          {actionFeedback(requestState)}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500 uppercase"><tr><th className="px-4 py-3">Reference / Date</th><th>Department</th><th>Requested by</th><th>Items</th><th>Status</th></tr></thead>
              <tbody className="divide-y">{visibleRequests.map((item) => <tr key={item.id} className="hover:bg-slate-50"><td className="px-4 py-3"><strong>{item.referenceNo}</strong><br />{formatDatePK(item.requestDate)}</td><td>{item.departmentName ?? "-"}</td><td>{item.requestedBy}</td><td>{item.items.map((line) => `${line.itemName}: ${formatQuantity(line.issuedQuantity)}/${formatQuantity(line.quantity)} ${line.unit}`).join("; ")}</td><td>{STORE_REQUEST_STATUS_LABELS[item.status as StoreRequestStatus]}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "pr" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          {canWrite && (
            <form action={(formData) => { formData.set("items", prItemJson(formData)); return prAction(formData); }} className="grid gap-3 md:grid-cols-3">
              <Field label="Demand received date"><input name="demandReceivedDate" type="date" required className={inputClass} /></Field>
              <Field label="Department"><select name="departmentId" defaultValue="" className={inputClass}><option value="">Select department</option>{data.departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
              <Field label="Cost center"><select name="costCenterId" defaultValue="" className={inputClass}><option value="">Select cost center</option>{data.costCenters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
              <Field label="GL account"><input name="glAccount" className={inputClass} /></Field>
              <Field label="PR number"><input name="prNumber" className={inputClass} /></Field>
              <Field label="Sent back to Procurement"><input name="sentBackDate" type="date" className={inputClass} /></Field>
              <Field label="Item"><input name="prItemName" required className={inputClass} /></Field>
              <Field label="Quantity"><input name="prQuantity" required className={inputClass} /></Field>
              <Field label="Unit"><input name="prUnit" required className={inputClass} /></Field>
              <Field label="Amount"><input name="prAmount" defaultValue="0" required className={inputClass} /></Field>
              <Field label="Remarks"><input name="remarks" className={inputClass} /></Field>
              <button disabled={prPending} className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white md:col-span-3 md:justify-self-start">{prPending ? "Saving..." : "Record PR"}</button>
            </form>
          )}
          {actionFeedback(prState)}
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500 uppercase"><tr><th className="px-4 py-3">PR / Date</th><th>Department</th><th>GL / PR no.</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody className="divide-y">{visiblePRs.map((item) => <tr key={item.id}><td className="px-4 py-3"><strong>{item.referenceNo}</strong><br />{formatDatePK(item.demandReceivedDate)}</td><td>{item.departmentName ?? "-"}</td><td>{item.glAccount ?? "-"} / {item.prNumber ?? "-"}</td><td>PKR {item.amount.toLocaleString("en-PK", { minimumFractionDigits: 2 })}</td><td>{STORE_PR_STATUS_LABELS[item.status]}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}

      {tab === "grn" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          {canWrite && (
            <form action={(formData) => { formData.set("items", grnItemJson(formData)); return grnAction(formData); }} className="grid gap-3 md:grid-cols-3">
              <Field label="Invoice received date"><input name="invoiceReceivedDate" type="date" required className={inputClass} /></Field>
              <Field label="Department"><select name="departmentId" defaultValue="" className={inputClass}><option value="">Select department</option>{data.departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
              <Field label="GRN number"><input name="grnNumber" className={inputClass} /></Field>
              <Field label="GRN type"><input name="grnType" defaultValue="goods" required className={inputClass} /></Field>
              <Field label="PO number"><input name="poNumber" className={inputClass} /></Field>
              <Field label="Invoice amount"><input name="amount" defaultValue="0" required className={inputClass} /></Field>
              <Field label="Status"><select name="status" defaultValue="received" className={inputClass}><option value="received">Fully Received</option><option value="partial">Partial Delivery</option></select></Field>
              <Field label="Inventory item"><select name="grnInventoryItemId" required className={inputClass}><option value="">Select item</option>{data.inventory.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
              <Field label="Quantity received"><input name="grnQuantity" required className={inputClass} /></Field>
              <Field label="Unit"><input name="grnUnit" required className={inputClass} /></Field>
              <Field label="Unit cost"><input name="grnUnitCost" defaultValue="0" required className={inputClass} /></Field>
              <Field label="Sent back to Procurement"><input name="sentBackDate" type="date" className={inputClass} /></Field>
              <Field label="Remarks"><input name="remarks" className={inputClass} /></Field>
              <button disabled={grnPending} className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white md:col-span-3 md:justify-self-start">{grnPending ? "Receiving..." : "Record GRN"}</button>
            </form>
          )}
          {actionFeedback(grnState)}
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500 uppercase"><tr><th className="px-4 py-3">GRN / Date</th><th>Department</th><th>PO / GRN no.</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody className="divide-y">{visibleGRNs.map((item) => <tr key={item.id}><td className="px-4 py-3"><strong>{item.referenceNo}</strong><br />{formatDatePK(item.invoiceReceivedDate)}</td><td>{item.departmentName ?? "-"}</td><td>{item.poNumber ?? "-"} / {item.grnNumber ?? "-"}</td><td>PKR {item.amount.toLocaleString("en-PK", { minimumFractionDigits: 2 })}</td><td>{item.status}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}

      {tab === "issues" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          {canWrite && (
            <form action={issueAction} className="grid gap-3 md:grid-cols-3">
              <Field label="Issue date"><input name="issueDate" type="date" required className={inputClass} /></Field>
              <Field label="Issued to"><input name="issuedTo" required className={inputClass} /></Field>
              <Field label="Department"><select name="departmentId" defaultValue="" className={inputClass}><option value="">Select department</option>{data.departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
              <Field label="Linked request"><select name="requestId" defaultValue="" className={inputClass}><option value="">No linked request</option>{data.requests.filter((item) => item.status !== "issued" && item.status !== "cancelled").map((item) => <option key={item.id} value={item.id}>{item.referenceNo}</option>)}</select></Field>
              <Field label="Inventory item"><select name="inventoryItemId" required className={inputClass}><option value="">Select item</option>{data.inventory.filter((item) => item.isActive).map((item) => <option key={item.id} value={item.id}>{item.name} ({formatQuantity(item.onHand)} {item.unit})</option>)}</select></Field>
              <Field label="Quantity"><input name="quantity" required className={inputClass} /></Field>
              <Field label="Unit"><input name="unit" required className={inputClass} /></Field>
              <Field label="Remarks"><input name="remarks" className={inputClass} /></Field>
              <button disabled={issuePending} className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white md:col-span-3 md:justify-self-start">{issuePending ? "Issuing..." : "Issue inventory"}</button>
            </form>
          )}
          {actionFeedback(issueState)}
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500 uppercase"><tr><th className="px-4 py-3">Issue / Date</th><th>Department</th><th>Issued to</th><th>Item lines</th></tr></thead>
            <tbody className="divide-y">{visibleIssues.map((item) => <tr key={item.id}><td className="px-4 py-3"><strong>{item.referenceNo}</strong><br />{formatDatePK(item.issueDate)}</td><td>{item.departmentName ?? "-"}</td><td>{item.issuedTo}</td><td>{item.quantityCount}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}
    </main>
  );
}
