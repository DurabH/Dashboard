"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  Wallet,
} from "lucide-react";
import {
  canExportEmployeeReports,
  canViewAllModules,
  MODULE_DEFINITIONS,
  MODULE_LIST,
  type ModuleKey,
} from "@/shared/types/roles";
import { useDashboard } from "@/shared/components/DashboardContext";
import {
  DATE_PRESET_LABELS,
  formatDatePK,
  getDatePresetBounds,
} from "@/shared/lib/format";
const KPI_CARDS = [
  {
    label: "Spend This Month",
    value: "PKR 0.00",
    subtext: "Awaiting Phase 2 records",
    icon: Wallet,
  },
  {
    label: "Pending Items",
    value: "0",
    subtext: "Across all 6 modules",
    icon: Clock,
  },
  {
    label: "Work Completed",
    value: "0",
    subtext: "Server-verified counts",
    icon: CheckCircle2,
  },
  {
    label: "Overdue Items",
    value: "0",
    subtext: "Flagged automatically",
    icon: AlertTriangle,
  },
];

export default function OverviewPage() {
  const { user, datePreset, customRange, searchQuery } = useDashboard();
  const [exportingModuleKey, setExportingModuleKey] = useState<ModuleKey | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [exportRanges, setExportRanges] = useState<
    Partial<Record<ModuleKey, { from: string; to: string }>>
  >({});

  if (!canViewAllModules(user.role)) {
    const myMod = user.assignedModule
      ? MODULE_DEFINITIONS[user.assignedModule]
      : null;

    return (
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-900">
              Management Overview Restricted
            </h2>
            <p className="text-sm text-slate-600">
              Operational staff view only their own module dashboard.
            </p>
            {myMod && (
              <Link
                href={`/${myMod.key}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#163a5c]"
              >
                <span>Open {myMod.title}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const bounds = getDatePresetBounds(datePreset, new Date(), customRange);
  const canExport = canExportEmployeeReports(user.role);
  const filteredModules = MODULE_LIST.filter((mod) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      mod.title.toLowerCase().includes(q) ||
      mod.staffName.toLowerCase().includes(q) ||
      mod.summary.toLowerCase().includes(q)
    );
  });

  function downloadModulePdf(
    moduleKey: ModuleKey,
    from: string,
    to: string
  ) {
    if (!from || !to || from > to) {
      setExportFeedback({
        ok: false,
        message: "Select a valid export from date and export to date.",
      });
      return;
    }

    setExportingModuleKey(moduleKey);
    const downloadUrl =
      `/api/reports/${moduleKey}` +
      `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();

    setExportFeedback({
      ok: true,
      message: `PDF download started for ${from} to ${to}.`,
    });
    window.setTimeout(() => setExportingModuleKey(null), 1500);
  }

  return (
    <div className="space-y-6">
      {/* Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs">
        <span>
          Active filter: <strong>{DATE_PRESET_LABELS[datePreset]}</strong> (
          {bounds.from} to {bounds.to})
        </span>
        <span>
          Data entered up to: <strong>{formatDatePK(new Date())}</strong>
        </span>
      </div>
      {exportFeedback?.message && (
        <div
          className={
            exportFeedback.ok
              ? "rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
              : "rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          }
        >
          {exportFeedback.message}
        </div>
      )}

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {KPI_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  {card.label}
                </p>
                <Icon className="h-4 w-4 text-[#0F2942]" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-slate-900">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{card.subtext}</p>
            </div>
          );
        })}
      </section>

      {/* Per-Employee Modules & Filtered Download */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Employee Modules &amp; Filtered Downloads
            </h2>
            <p className="text-xs text-slate-500">
              Each module maps to one staff member&apos;s real workflow.
              Manager and Deputy Manager can download separate per-employee
              reports.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredModules.map((mod) => (
            <div
              key={mod.key}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {mod.title}
                    </h3>
                    <p className="text-xs font-medium text-[#0F2942]">
                      {mod.staffName} &middot; {mod.staffTitle}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-600">
                  {mod.summary}
                </p>
              </div>

              {canExport && (
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                  <label className="space-y-1 text-[11px] font-medium text-slate-600">
                    <span>Export from</span>
                    <input
                      type="date"
                      aria-label={`Export from date for ${mod.staffName}`}
                      value={exportRanges[mod.key]?.from ?? bounds.from}
                      max={exportRanges[mod.key]?.to ?? bounds.to}
                      onChange={(event) =>
                        setExportRanges((current) => ({
                          ...current,
                          [mod.key]: {
                            from: event.target.value,
                            to: current[mod.key]?.to ?? bounds.to,
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] font-medium text-slate-600">
                    <span>Export to</span>
                    <input
                      type="date"
                      aria-label={`Export to date for ${mod.staffName}`}
                      value={exportRanges[mod.key]?.to ?? bounds.to}
                      min={exportRanges[mod.key]?.from ?? bounds.from}
                      onChange={(event) =>
                        setExportRanges((current) => ({
                          ...current,
                          [mod.key]: {
                            from: current[mod.key]?.from ?? bounds.from,
                            to: event.target.value,
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700"
                    />
                  </label>
                </div>
              )}

              <div className="mt-3 flex items-center justify-between">
                <Link
                  href={`/${mod.key}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2942] hover:underline"
                >
                  <span>View module</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>

                {canExport && (
                  <button
                    type="button"
                    disabled={exportingModuleKey === mod.key}
                    onClick={() =>
                      downloadModulePdf(
                        mod.key,
                        exportRanges[mod.key]?.from ?? bounds.from,
                        exportRanges[mod.key]?.to ?? bounds.to
                      )
                    }
                    title={`Download ${mod.staffName} PDF (${exportRanges[mod.key]?.from ?? bounds.from} to ${exportRanges[mod.key]?.to ?? bounds.to})`}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0F2942] hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {exportingModuleKey === mod.key
                        ? "Generating..."
                        : "Export PDF"}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
