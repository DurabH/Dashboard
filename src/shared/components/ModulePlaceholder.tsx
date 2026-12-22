"use client";

import Link from "next/link";
import { AlertCircle, ArrowRight, Eye, Lock } from "lucide-react";
import {
  canViewAllModules,
  canWriteRecords,
  getCrossModuleNotice,
  MODULE_DEFINITIONS,
  type ModuleKey,
} from "@/shared/types/roles";
import { useDashboard } from "@/shared/components/DashboardContext";
import { DATE_PRESET_LABELS } from "@/shared/lib/format";

export function ModulePlaceholder({ moduleKey }: { moduleKey: ModuleKey }) {
  const { user, datePreset } = useDashboard();
  const mod = MODULE_DEFINITIONS[moduleKey];

  const isEmployee = user.role === "employee";
  const isAuthorizedForThisModule =
    canViewAllModules(user.role) || user.assignedModule === moduleKey;
  const canWrite = canWriteRecords(user.role, user.canWriteOwnModule);

  if (!isAuthorizedForThisModule) {
    const myMod = user.assignedModule
      ? MODULE_DEFINITIONS[user.assignedModule]
      : null;

    return (
      <div className="mx-auto max-w-xl rounded-xl border border-amber-200 bg-white p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-amber-100 p-2 text-amber-800">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-900">
              Restricted to {mod.staffName}
            </h2>
            <p className="text-sm text-slate-600">
              You only have view access to your own module. To check records in{" "}
              <strong>{mod.title}</strong>, please go to{" "}
              <strong>{mod.staffName}</strong> ({mod.staffTitle}).
            </p>
            {myMod && (
              <Link
                href={`/${myMod.key}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#163a5c]"
              >
                <span>Return to {myMod.title}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              {mod.title}
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              Assigned to: {mod.staffName}
            </span>
          </div>
          <p className="max-w-2xl text-sm text-slate-600">{mod.summary}</p>
        </div>

        <div className="flex items-center gap-2">
          {canWrite ? (
            <button
              type="button"
              disabled
              title="Available once module tables are added in Phase 2"
              className="cursor-not-allowed rounded-lg bg-[#0F2942]/60 px-3.5 py-2 text-sm font-medium text-white"
            >
              + New Entry (Phase 2)
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
              <Eye className="h-3.5 w-3.5" />
              Read-only view (entered by Administrator)
            </span>
          )}
        </div>
      </div>

      {/* Empty State for Records */}
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="text-sm font-medium text-slate-900">
          No records yet for {DATE_PRESET_LABELS[datePreset]}
        </p>
        <p className="mt-1 text-sm text-slate-500">
          Once this module&apos;s tables are added in Phase 2, {mod.staffName}
          &apos;s records entered by the administrator will appear here
          automatically.
        </p>
      </div>

      {/* Cross-Module Handoff Behavior */}
      {mod.linkedTo.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900">
            Linked Department Handoffs
          </h3>
          <div className="mt-3 space-y-2.5">
            {mod.linkedTo.map((link) => (
              <div
                key={link.moduleKey}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-sm"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2942]" />
                  <div>
                    <p className="font-medium text-slate-800">{link.reason}</p>
                    <p className="text-xs text-slate-600">
                      {isEmployee
                        ? getCrossModuleNotice(link.moduleKey)
                        : `Linked to ${MODULE_DEFINITIONS[link.moduleKey].title} (${MODULE_DEFINITIONS[link.moduleKey].staffName}).`}
                    </p>
                  </div>
                </div>
                {!isEmployee && (
                  <Link
                    href={`/${link.moduleKey}`}
                    className="text-xs font-medium text-[#0F2942] hover:underline"
                  >
                    Open module &rarr;
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
