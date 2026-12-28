"use client";

import { useActionState, useState, useTransition, type FormEvent } from "react";
import { Check, Eye, Mail, Package, Plus } from "lucide-react";
import type { DispatchData, DispatchRecord } from "@/modules/dispatch/queries";
import {
  confirmIncomingDispatchDeliveryAction,
  createIncomingDispatchAction,
  createOutgoingDispatchAction,
  type DispatchActionState,
} from "@/modules/dispatch/actions";
import { formatDatePK, getDatePresetBounds } from "@/shared/lib/format";
import { useDashboard } from "@/shared/components/DashboardContext";

const INITIAL_STATE: DispatchActionState = { ok: false, message: "" };
const FIELD_CLASS =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0F2942] focus:outline-none";

function itemTypeLabel(itemType: DispatchRecord["itemType"]): string {
  if (itemType === "envelope") return "Envelope";
  if (itemType === "parcel") return "Parcel";
  if (itemType === "other") return "Other";
  return "Letter";
}

function getToday(): string {
  return getDatePresetBounds("today").from;
}

export function DispatchView({
  data,
  today,
}: {
  data: DispatchData;
  today: string;
}) {
  const { user, datePreset, customRange, searchQuery } = useDashboard();
  const canWrite =
    user.role === "developer" ||
    (user.role === "employee" && user.assignedModule === "dispatch");
  const [activeTab, setActiveTab] = useState<"incoming" | "outgoing">(
    "incoming"
  );
  const [feedback, setFeedback] = useState<DispatchActionState | null>(null);
  const [isPending, startTransition] = useTransition();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deliveredTo, setDeliveredTo] = useState("");
  const [handoffDate, setHandoffDate] = useState(today);
  const [incomingState, incomingAction, isCreatingIncoming] = useActionState(
    createIncomingDispatchAction,
    INITIAL_STATE
  );
  const [outgoingState, outgoingAction, isCreatingOutgoing] = useActionState(
    createOutgoingDispatchAction,
    INITIAL_STATE
  );

  const bounds = getDatePresetBounds(datePreset, new Date(), customRange);
  const query = searchQuery.trim().toLowerCase();
  const matches = (record: DispatchRecord) => {
    if (record.recordDate < bounds.from || record.recordDate > bounds.to) {
      return false;
    }
    if (!query) return true;
    return [
      record.itemType,
      record.trackingNumber,
      record.sender,
      record.recipient,
      record.departmentName,
      record.city,
      record.receivedBy,
      record.paymentDetails,
      record.signature,
      record.deliveredTo,
    ].some((value) => value?.toLowerCase().includes(query));
  };

  const incoming = data.incoming.filter(matches);
  const outgoing = data.outgoing.filter(matches);
  const pendingCount = data.incoming.filter(
    (record) => record.handoffStatus === "pending"
  ).length;

  function openDeliveryConfirmation(record: DispatchRecord) {
    setConfirmingId(record.id);
    setDeliveredTo(record.recipient);
    setHandoffDate(getToday());
    setFeedback(null);
  }

  function submitDeliveryConfirmation(
    event: FormEvent<HTMLFormElement>,
    record: DispatchRecord
  ) {
    event.preventDefault();
    if (
      !window.confirm(
        `Confirm this ${itemTypeLabel(record.itemType).toLowerCase()} was delivered to ${deliveredTo.trim()}?`
      )
    ) {
      return;
    }

    startTransition(async () => {
      const result = await confirmIncomingDispatchDeliveryAction({
        recordId: record.id,
        deliveredTo,
        handoffDate,
      });
      setFeedback(result);
      if (result.ok) setConfirmingId(null);
    });
  }

  const currentState = activeTab === "incoming" ? incomingState : outgoingState;
  const message = feedback?.message || currentState.message;
  const messageOk = feedback ? feedback.ok : currentState.ok;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Dispatch &amp; Mail Register
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              Assigned to: Abdul Rehman
            </span>
          </div>
          <p className="max-w-3xl text-xs text-slate-600">
            Record incoming and outgoing letters and parcels. Incoming items
            stay pending until the dispatcher confirms handoff to the intended
            person.
          </p>
        </div>
        {!canWrite && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            <Eye className="h-3.5 w-3.5" />
            Read-only view
          </span>
        )}
      </section>

      {data.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {data.error}
        </div>
      )}
      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            messageOk
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
          role="status"
        >
          {message}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Incoming records", value: data.incoming.length, icon: Mail },
          { label: "Pending handoff", value: pendingCount, icon: Package },
          { label: "Outgoing records", value: data.outgoing.length, icon: Check },
        ].map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4"
          >
            <span className="rounded-lg bg-slate-100 p-2 text-[#0F2942]">
              <Icon className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs text-slate-500">{label}</p>
              <p className="text-lg font-semibold text-slate-900">{value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ["incoming", "Incoming", data.incoming.length],
          ["outgoing", "Outgoing", data.outgoing.length],
        ] as const).map(([tab, label, count]) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              setActiveTab(tab);
              setFeedback(null);
              setConfirmingId(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium ${
              activeTab === tab
                ? "border-[#0F2942] bg-[#0F2942] text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {label}
            <span className="rounded-full bg-black/10 px-2 py-0.5 text-xs">
              {count}
            </span>
          </button>
        ))}
      </div>

      {canWrite && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-[#0F2942]" />
            <h3 className="text-sm font-semibold text-slate-900">
              {activeTab === "incoming"
                ? "Record incoming mail"
                : "Record outgoing mail"}
            </h3>
          </div>
          {activeTab === "incoming" ? (
            <form action={incomingAction} className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Type
                <select name="itemType" className={FIELD_CLASS} defaultValue="letter">
                  <option value="letter">Letter</option>
                  <option value="envelope">Envelope</option>
                  <option value="parcel">Parcel</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Date received
                <input
                  type="date"
                  name="recordDate"
                  defaultValue={today}
                  required
                  className={FIELD_CLASS}
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Tracking number
                <input
                  name="trackingNumber"
                  required
                  className={FIELD_CLASS}
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                From
                <input name="sender" required minLength={2} className={FIELD_CLASS} />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                To / intended recipient
                <input name="recipient" required minLength={2} className={FIELD_CLASS} />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Department
                <select name="departmentId" className={FIELD_CLASS} defaultValue="">
                  <option value="">Select department (optional)</option>
                  {data.departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600 sm:col-span-2">
                Signature / received mark (optional)
                <input name="signature" className={FIELD_CLASS} />
              </label>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={isCreatingIncoming}
                  className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#173b5e] disabled:opacity-60"
                >
                  {isCreatingIncoming ? "Saving..." : "Save as pending handoff"}
                </button>
              </div>
            </form>
          ) : (
            <form action={outgoingAction} className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Type
                <select name="itemType" className={FIELD_CLASS} defaultValue="letter">
                  <option value="letter">Letter</option>
                  <option value="envelope">Envelope</option>
                  <option value="parcel">Parcel</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Date
                <input
                  type="date"
                  name="recordDate"
                  defaultValue={today}
                  required
                  className={FIELD_CLASS}
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Tracking number (optional)
                <input name="trackingNumber" className={FIELD_CLASS} />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                From
                <input name="sender" required minLength={2} className={FIELD_CLASS} />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                To
                <input name="recipient" required minLength={2} className={FIELD_CLASS} />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                City
                <input name="city" className={FIELD_CLASS} />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Department
                <select name="departmentId" className={FIELD_CLASS} defaultValue="">
                  <option value="">Select department (optional)</option>
                  {data.departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Received by
                <input name="receivedBy" className={FIELD_CLASS} />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Delivery date
                <input type="date" name="deliveryDate" className={FIELD_CLASS} />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">
                Courier payment details (optional)
                <input name="paymentDetails" className={FIELD_CLASS} />
              </label>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={isCreatingOutgoing}
                  className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#173b5e] disabled:opacity-60"
                >
                  {isCreatingOutgoing ? "Saving..." : "Save outgoing record"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <section className="space-y-3">
        {(activeTab === "incoming" ? incoming : outgoing).length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No {activeTab} records match the selected date range and search.
          </div>
        ) : (
          (activeTab === "incoming" ? incoming : outgoing).map((record) => (
            <article
              key={record.id}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-900">
                      {itemTypeLabel(record.itemType)}
                    </h3>
                    {record.trackingNumber && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                        {record.trackingNumber}
                      </span>
                    )}
                    {activeTab === "incoming" && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          record.handoffStatus === "delivered"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {record.handoffStatus === "delivered"
                          ? "Delivered / confirmed"
                          : "Pending handoff"}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {activeTab === "incoming" ? "Received" : "Recorded"}{" "}
                    {formatDatePK(record.recordDate)}
                    {record.departmentName ? ` · ${record.departmentName}` : ""}
                  </p>
                </div>
                {record.city && (
                  <span className="text-xs text-slate-500">{record.city}</span>
                )}
              </div>

              <div className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <p className="text-slate-700">
                  <span className="text-slate-500">From: </span>
                  {record.sender}
                </p>
                <p className="text-slate-700">
                  <span className="text-slate-500">To: </span>
                  {record.recipient}
                </p>
                {record.signature && (
                  <p className="text-slate-700">
                    <span className="text-slate-500">Signature: </span>
                    {record.signature}
                  </p>
                )}
                {record.receivedBy && (
                  <p className="text-slate-700">
                    <span className="text-slate-500">Received by: </span>
                    {record.receivedBy}
                  </p>
                )}
                {record.deliveryDate && (
                  <p className="text-slate-700">
                    <span className="text-slate-500">Delivery date: </span>
                    {formatDatePK(record.deliveryDate)}
                  </p>
                )}
                {record.paymentDetails && (
                  <p className="text-slate-700">
                    <span className="text-slate-500">Courier payment: </span>
                    {record.paymentDetails}
                  </p>
                )}
                {record.handoffStatus === "delivered" && (
                  <p className="text-emerald-800 sm:col-span-2">
                    Confirmed delivered to {record.deliveredTo} on{" "}
                    {record.handoffDate
                      ? formatDatePK(record.handoffDate)
                      : "missing handoff date"}
                  </p>
                )}
              </div>

              {canWrite &&
                activeTab === "incoming" &&
                record.handoffStatus === "pending" &&
                (confirmingId === record.id ? (
                  <form
                    onSubmit={(event) =>
                      submitDeliveryConfirmation(event, record)
                    }
                    className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_180px_auto_auto]"
                  >
                    <label className="space-y-1 text-xs font-medium text-slate-600">
                      Delivered to
                      <input
                        value={deliveredTo}
                        onChange={(event) => setDeliveredTo(event.target.value)}
                        required
                        minLength={2}
                        className={FIELD_CLASS}
                      />
                    </label>
                    <label className="space-y-1 text-xs font-medium text-slate-600">
                      Handoff date
                      <input
                        type="date"
                        value={handoffDate}
                        onChange={(event) => setHandoffDate(event.target.value)}
                        required
                        className={FIELD_CLASS}
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={isPending}
                      className="self-end rounded-lg bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {isPending ? "Saving..." : "Confirm delivered"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingId(null)}
                      className="self-end rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => openDeliveryConfirmation(record)}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100"
                  >
                    Mark delivered / confirm handoff
                  </button>
                ))}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
