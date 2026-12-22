"use client";

import { useActionState, useState, useTransition } from "react";
import {
  Building,
  Database,
  Landmark,
  MapPin,
  Plus,
  Power,
  Store,
} from "lucide-react";
import { cn } from "@/shared/lib/format";
import { useDashboard } from "@/shared/components/DashboardContext";
import type { ControlledListsData } from "@/modules/management/lists/queries";
import {
  createCostCenterAction,
  createDepartmentAction,
  createLocationAction,
  createVendorAction,
  toggleListItemActiveAction,
  type ListActionState,
} from "@/modules/management/lists/actions";
import type { ListKind } from "@/modules/management/lists/schema";

const INITIAL_STATE: ListActionState = { ok: false, message: "" };

const TABS: Array<{ key: ListKind; label: string; icon: typeof Building }> = [
  { key: "departments", label: "Departments", icon: Building },
  { key: "cost_centers", label: "Cost Centers", icon: Landmark },
  { key: "locations", label: "Locations", icon: MapPin },
  { key: "vendors", label: "Vendors", icon: Store },
];

export function ControlledListsManager({
  data,
}: {
  data: ControlledListsData;
}) {
  const { searchQuery } = useDashboard();
  const [activeTab, setActiveTab] = useState<ListKind>("departments");
  const [feedback, setFeedback] = useState<ListActionState | null>(null);
  const [isPending, startTransition] = useTransition();

  const [deptState, deptAction, isAddingDept] = useActionState(
    createDepartmentAction,
    INITIAL_STATE
  );
  const [ccState, ccAction, isAddingCc] = useActionState(
    createCostCenterAction,
    INITIAL_STATE
  );
  const [locState, locAction, isAddingLoc] = useActionState(
    createLocationAction,
    INITIAL_STATE
  );
  const [vendorState, vendorAction, isAddingVendor] = useActionState(
    createVendorAction,
    INITIAL_STATE
  );

  const q = searchQuery.trim().toLowerCase();

  function handleToggle(kind: ListKind, id: string, currentActive: boolean) {
    startTransition(async () => {
      const res = await toggleListItemActiveAction({
        kind,
        id,
        nextActive: !currentActive,
      });
      setFeedback(res);
    });
  }

  const activeFormState =
    activeTab === "departments"
      ? deptState
      : activeTab === "cost_centers"
        ? ccState
        : activeTab === "locations"
          ? locState
          : vendorState;

  const displayMessage = feedback?.message || activeFormState.message;
  const displayOk = feedback ? feedback.ok : activeFormState.ok;

  const filteredDepartments = data.departments.filter(
    (d) =>
      !q ||
      d.name.toLowerCase().includes(q) ||
      (d.code?.toLowerCase().includes(q) ?? false)
  );
  const filteredCostCenters = data.costCenters.filter(
    (c) =>
      !q ||
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      (c.departmentName?.toLowerCase().includes(q) ?? false)
  );
  const filteredLocations = data.locations.filter(
    (l) =>
      !q ||
      l.name.toLowerCase().includes(q) ||
      (l.area?.toLowerCase().includes(q) ?? false)
  );
  const filteredVendors = data.vendors.filter(
    (v) =>
      !q ||
      v.name.toLowerCase().includes(q) ||
      (v.contactInfo?.toLowerCase().includes(q) ?? false) ||
      (v.notes?.toLowerCase().includes(q) ?? false)
  );

  const counts: Record<ListKind, number> = {
    departments: data.departments.filter((d) => d.isActive).length,
    cost_centers: data.costCenters.filter((c) => c.isActive).length,
    locations: data.locations.filter((l) => l.isActive).length,
    vendors: data.vendors.filter((v) => v.isActive).length,
  };

  return (
    <div className="space-y-6">
      {/* Intro Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-xs">
        <Database className="mt-0.5 h-5 w-5 shrink-0 text-[#0F2942]" />
        <div className="space-y-1">
          <p className="font-semibold text-slate-900">
            Shared Controlled Lists
          </p>
          <p className="text-xs text-slate-600">
            Manage clean dropdown options shared across all 6 department
            modules. Items are deactivated instead of deleted so old records
            keep their history intact.
          </p>
        </div>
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key);
                setFeedback(null);
              }}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "border-[#0F2942] bg-[#0F2942] text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px]",
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                )}
              >
                {counts[tab.key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Departments Tab */}
      {activeTab === "departments" && (
        <div className="space-y-4">
          <form
            action={(fd) => {
              setFeedback(null);
              deptAction(fd);
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-[#0F2942]" />
              <span>Add Department</span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              <input
                name="name"
                type="text"
                placeholder="Department name (e.g. Administration)"
                required
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              />
              <input
                name="code"
                type="text"
                placeholder="Short code (optional)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isAddingDept}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163a5c] disabled:opacity-60"
              >
                {isAddingDept ? "Adding..." : "Add Department"}
              </button>
            </div>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {filteredDepartments.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No departments found. Add your first department above.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-5 py-3">Name</th>
                      <th className="px-5 py-3">Code</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDepartments.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {d.name}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {d.code || "—"}
                        </td>
                        <td className="px-5 py-3 text-xs">
                          <span
                            className={
                              d.isActive
                                ? "rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700"
                                : "rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600"
                            }
                          >
                            {d.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              handleToggle("departments", d.id, d.isActive)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{d.isActive ? "Deactivate" : "Reactivate"}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cost Centers Tab */}
      {activeTab === "cost_centers" && (
        <div className="space-y-4">
          <form
            action={(fd) => {
              setFeedback(null);
              ccAction(fd);
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-[#0F2942]" />
              <span>Add Cost Center</span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
              <input
                name="code"
                type="text"
                placeholder="SAP / Cost center code"
                required
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              />
              <input
                name="name"
                type="text"
                placeholder="Cost center name"
                required
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              />
              <select
                name="departmentId"
                defaultValue=""
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              >
                <option value="">No department link (optional)</option>
                {data.departments
                  .filter((d) => d.isActive)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
              <button
                type="submit"
                disabled={isAddingCc}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163a5c] disabled:opacity-60"
              >
                {isAddingCc ? "Adding..." : "Add Cost Center"}
              </button>
            </div>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {filteredCostCenters.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No cost centers found. Add your first cost center above.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-5 py-3">Code</th>
                      <th className="px-5 py-3">Name</th>
                      <th className="px-5 py-3">Department</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCostCenters.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono text-xs font-medium text-slate-900">
                          {c.code}
                        </td>
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {c.name}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {c.departmentName || "—"}
                        </td>
                        <td className="px-5 py-3 text-xs">
                          <span
                            className={
                              c.isActive
                                ? "rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700"
                                : "rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600"
                            }
                          >
                            {c.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              handleToggle("cost_centers", c.id, c.isActive)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{c.isActive ? "Deactivate" : "Reactivate"}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Locations Tab */}
      {activeTab === "locations" && (
        <div className="space-y-4">
          <form
            action={(fd) => {
              setFeedback(null);
              locAction(fd);
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-[#0F2942]" />
              <span>Add Location</span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              <input
                name="name"
                type="text"
                placeholder="Location (e.g. Main Auditorium)"
                required
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              />
              <input
                name="area"
                type="text"
                placeholder="Building / Floor / Area (optional)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isAddingLoc}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163a5c] disabled:opacity-60"
              >
                {isAddingLoc ? "Adding..." : "Add Location"}
              </button>
            </div>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {filteredLocations.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No locations found. Add your first location above.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-5 py-3">Location</th>
                      <th className="px-5 py-3">Area / Building</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLocations.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {l.name}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {l.area || "—"}
                        </td>
                        <td className="px-5 py-3 text-xs">
                          <span
                            className={
                              l.isActive
                                ? "rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700"
                                : "rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600"
                            }
                          >
                            {l.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              handleToggle("locations", l.id, l.isActive)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{l.isActive ? "Deactivate" : "Reactivate"}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Vendors Tab */}
      {activeTab === "vendors" && (
        <div className="space-y-4">
          <form
            action={(fd) => {
              setFeedback(null);
              vendorAction(fd);
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-[#0F2942]" />
              <span>Add Vendor</span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
              <input
                name="name"
                type="text"
                placeholder="Vendor / supplier name"
                required
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              />
              <input
                name="contactInfo"
                type="text"
                placeholder="Phone or email (optional)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              />
              <input
                name="notes"
                type="text"
                placeholder="Category / notes (optional)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isAddingVendor}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163a5c] disabled:opacity-60"
              >
                {isAddingVendor ? "Adding..." : "Add Vendor"}
              </button>
            </div>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {filteredVendors.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No vendors found. Add your first vendor above.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-5 py-3">Vendor</th>
                      <th className="px-5 py-3">Contact</th>
                      <th className="px-5 py-3">Notes</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredVendors.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {v.name}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {v.contactInfo || "—"}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {v.notes || "—"}
                        </td>
                        <td className="px-5 py-3 text-xs">
                          <span
                            className={
                              v.isActive
                                ? "rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700"
                                : "rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600"
                            }
                          >
                            {v.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              handleToggle("vendors", v.id, v.isActive)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{v.isActive ? "Deactivate" : "Reactivate"}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
