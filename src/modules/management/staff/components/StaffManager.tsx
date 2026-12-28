"use client";

import { useActionState, useState, useTransition } from "react";
import {
  Check,
  Plus,
  ShieldAlert,
  UserMinus,
  Users,
  XCircle,
} from "lucide-react";
import {
  MODULE_DEFINITIONS,
  MODULE_LIST,
  type ModuleKey,
  type UserRole,
} from "@/shared/types/roles";
import type { StaffListItem } from "@/modules/management/staff/queries";
import {
  cancelDeactivationRequestAction,
  createEmployeeAction,
  requestOrApproveDeactivationAction,
  type ActionState,
} from "@/modules/management/staff/actions";

const INITIAL_ACTION_STATE: ActionState = { ok: false, message: "" };

export function StaffManager({
  currentUserId,
  currentUserRole,
  staff,
  loadError,
}: {
  currentUserId: string;
  currentUserRole: UserRole;
  staff: StaffListItem[];
  loadError: string | null;
}) {
  const [formState, formAction, isAdding] = useActionState(
    createEmployeeAction,
    INITIAL_ACTION_STATE
  );
  const [selectedModule, setSelectedModule] = useState<ModuleKey>("store");
  const [feedback, setFeedback] = useState<ActionState | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleDeactivate(targetProfileId: string, fullName: string) {
    const promptText =
      currentUserRole === "developer"
        ? `Deactivate ${fullName}'s account? Historical records remain preserved.`
        : `Record your approval to deactivate ${fullName}? Both Manager and Deputy Manager must approve.`;

    if (!window.confirm(promptText)) return;

    startTransition(async () => {
      const res = await requestOrApproveDeactivationAction({ targetProfileId });
      setFeedback(res);
    });
  }

  function handleCancelRequest(requestId: string) {
    startTransition(async () => {
      const res = await cancelDeactivationRequestAction(requestId);
      setFeedback(res);
    });
  }

  const activeCount = staff.filter((s) => s.status === "active").length;

  return (
    <div className="space-y-6">
      {/* Rule Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-xs">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#0F2942]" />
        <div className="space-y-1">
          <p className="font-semibold text-slate-900">
            Staff Account &amp; Dual-Approval Rules
          </p>
          <p className="text-xs text-slate-600">
            Both <strong>Manager</strong> and <strong>Deputy Manager</strong>{" "}
            can add new employees. Removing an account requires{" "}
            <strong>both</strong> Manager and Deputy Manager approvals on the
            dashboard (accounts are soft-deactivated to preserve audit history).
            The Project Owner/Developer holds overall authority.
          </p>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {loadError}
        </div>
      )}

      {(feedback?.message || formState.message) && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            (feedback ? feedback.ok : formState.ok)
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback?.message || formState.message}
        </div>
      )}

      {/* Add Employee Form */}
      <form
        action={(fd) => {
          setFeedback(null);
          formAction(fd);
        }}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Plus className="h-4 w-4 text-[#0F2942]" />
          <span>Add New Employee (Read-only Own Module)</span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          <input
            name="fullName"
            type="text"
            placeholder="Full name"
            required
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
          />
          <input
            name="email"
            type="email"
            placeholder="name@riphah.edu.pk"
            required
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
          />
          <select
            name="moduleKey"
            value={selectedModule}
            onChange={(e) => setSelectedModule(e.target.value as ModuleKey)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
          >
            {MODULE_LIST.map((mod) => (
              <option key={mod.key} value={mod.key}>
                {mod.title}
              </option>
            ))}
          </select>
          <input
            name="temporaryPassword"
            type="password"
            placeholder="Initial password (min 8)"
            minLength={8}
            required
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isAdding}
            className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163a5c] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isAdding ? "Adding..." : "Add Employee"}
          </button>
        </div>
      </form>

      {/* Staff List */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#0F2942]" />
            <h2 className="text-sm font-semibold text-slate-900">
              Accounts ({activeCount} active / {staff.length} total)
            </h2>
          </div>
        </div>

        {staff.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No staff profiles found yet. Add an employee using the form above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3">Name &amp; Role</th>
                  <th className="px-5 py-3">Assigned Module</th>
                  <th className="px-5 py-3">Access</th>
                  <th className="px-5 py-3">Account Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((row) => {
                  const isSelf = row.id === currentUserId;
                  const isProtectedDeveloper = row.role === "developer";
                  const canActOnRow =
                    row.status === "active" &&
                    !isSelf &&
                    !isProtectedDeveloper &&
                    (currentUserRole === "developer" || row.role === "employee");
                  const alreadyApprovedByMe =
                    (currentUserRole === "manager" &&
                      row.pendingDeletion?.managerApproved) ||
                    (currentUserRole === "deputy_manager" &&
                      row.pendingDeletion?.deputyManagerApproved);

                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {row.fullName}
                          {isSelf && (
                            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-normal text-slate-600">
                              You
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">
                          {row.email} &middot;{" "}
                          <span className="capitalize">
                            {row.role.replace("_", " ")}
                          </span>
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium text-slate-700">
                        {row.assignedModule
                          ? MODULE_DEFINITIONS[row.assignedModule].title
                          : "All modules"}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">
                          {row.role === "developer"
                            ? "Full Authority"
                            : row.role === "employee"
                              ? row.assignedModule === "dispatch"
                                ? "Read / Write (Dispatch)"
                                : row.canWriteOwnModule
                                ? "Read / Write (own)"
                                : "Read-only (own)"
                              : "Oversight + Staff"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        {row.status === "deactivated" ? (
                          <span className="rounded bg-slate-200 px-2 py-0.5 font-medium text-slate-700">
                            Deactivated
                          </span>
                        ) : !row.pendingDeletion ? (
                          <span className="text-emerald-700">Active</span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${
                                row.pendingDeletion.managerApproved
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              <Check className="h-3 w-3" />
                              Manager:{" "}
                              {row.pendingDeletion.managerApproved
                                ? "Approved"
                                : "Pending"}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${
                                row.pendingDeletion.deputyManagerApproved
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              <Check className="h-3 w-3" />
                              DM:{" "}
                              {row.pendingDeletion.deputyManagerApproved
                                ? "Approved"
                                : "Pending"}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {row.pendingDeletion && (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() =>
                                handleCancelRequest(row.pendingDeletion!.id)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Cancel</span>
                            </button>
                          )}

                          {isProtectedDeveloper && (
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                              Protected
                            </span>
                          )}

                          {canActOnRow && (
                            <button
                              type="button"
                              disabled={isPending || Boolean(alreadyApprovedByMe)}
                              onClick={() =>
                                handleDeactivate(row.id, row.fullName)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                              <span>
                                {currentUserRole === "developer"
                                  ? "Deactivate"
                                  : alreadyApprovedByMe
                                    ? "Approved"
                                    : row.pendingDeletion
                                      ? "Approve Delete"
                                      : "Request Delete"}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
