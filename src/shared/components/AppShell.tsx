"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Coins,
  Cpu,
  Database,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Package,
  Search,
  Users,
  Wrench,
  X,
} from "lucide-react";
import {
  canManageEmployees,
  canViewAllModules,
  canWriteRecords,
  MODULE_LIST,
  type ModuleKey,
} from "@/shared/types/roles";
import {
  cn,
  DATE_PRESET_LABELS,
  getDatePresetBounds,
  type DatePreset,
} from "@/shared/lib/format";
import {
  useDashboard,
  type StoreDatePreset,
} from "@/shared/components/DashboardContext";
import { signOutAction } from "@/modules/management/staff/actions";

const MODULE_ICONS: Record<ModuleKey, typeof Package> = {
  store: Package,
  dispatch: Mail,
  finance: FileSpreadsheet,
  "petty-cash": Coins,
  technical: Cpu,
  maintenance: Wrench,
};

function getPageTitle(pathname: string, role: string): string {
  if (pathname === "/") {
    return role === "developer" ? "Developer View" : "Management Overview";
  }
  if (pathname === "/employees") return "Staff & Access Control";
  if (pathname === "/lists") return "Shared Controlled Lists";
  const match = MODULE_LIST.find((m) => `/${m.key}` === pathname);
  return match ? match.title : "Administration Dashboard";
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    user,
    datePreset,
    setDatePreset,
    customRange,
    setCustomRange,
    searchQuery,
    setSearchQuery,
    storeDatePreset,
    setStoreDatePreset,
    storeCustomRange,
    setStoreCustomRange,
    storeSearchQuery,
    setStoreSearchQuery,
  } = useDashboard();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const showAll = canViewAllModules(user.role);
  const showEmployeesNav = canManageEmployees(user.role);
  const isReadOnly =
    !canWriteRecords(user.role, user.canWriteOwnModule) &&
    !(user.role === "employee" && user.assignedModule === "dispatch");
  const visibleModules = showAll
    ? MODULE_LIST
    : MODULE_LIST.filter((m) => m.key === user.assignedModule);

  const activeBounds = getDatePresetBounds(
    datePreset,
    new Date(),
    customRange
  );
  const activeFilterLabel = DATE_PRESET_LABELS[datePreset];

  function clearStoreFilters() {
    setStoreDatePreset("all");
    setStoreCustomRange({ from: "", to: "" });
    setStoreSearchQuery("");
    window.dispatchEvent(new Event("store-clear-filters"));
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F2942] text-slate-100">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white p-1.5">
          <Image
            src="/riphah-logo.png"
            alt="Riphah International University"
            width={40}
            height={40}
            className="h-9 w-9 object-contain"
          />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-white">
            Riphah Admin
          </p>
          <p className="truncate text-xs text-slate-300">
            Operations Dashboard
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {showAll && (
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              pathname === "/"
                ? "bg-white/15 text-white"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
            )}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>Overview</span>
          </Link>
        )}

        <div className="px-3 pt-4 pb-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
          {showAll ? "Department Modules" : "My Module"}
        </div>

        {visibleModules.map((mod) => {
          const Icon = MODULE_ICONS[mod.key];
          const href = `/${mod.key}`;
          const active = pathname === href;
          return (
            <Link
              key={mod.key}
              href={href}
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-white/15 text-white"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              )}
            >
              <span className="flex min-w-0 items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{mod.shortTitle}</span>
              </span>
              {!showAll && isReadOnly && (
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-amber-200">
                  Read-only
                </span>
              )}
            </Link>
          );
        })}

        {showEmployeesNav && (
          <>
            <div className="px-3 pt-4 pb-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Administration
            </div>
            <Link
              href="/employees"
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                pathname === "/employees"
                  ? "bg-white/15 text-white"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              )}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span>Staff &amp; Access</span>
            </Link>
            <Link
              href="/lists"
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                pathname === "/lists"
                  ? "bg-white/15 text-white"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              )}
            >
              <Database className="h-4 w-4 shrink-0" />
              <span>Shared Lists</span>
            </Link>
          </>
        )}
      </nav>

      <div className="border-t border-white/10 p-3 text-xs text-slate-300">
        <div className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate font-medium text-white">{user.fullName}</p>
            <p className="truncate text-[11px] text-slate-300 capitalize">
              {user.role.replace("_", " ")}
            </p>
          </div>
          <form action={signOutAction}>
            <button
              type="submit"
              title="Sign out"
              aria-label="Sign out"
              className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3 right-3 rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex h-screen min-w-0 flex-1 flex-col overflow-y-auto">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">
                {getPageTitle(pathname, user.role)}
              </h1>
              {pathname !== "/store" && (
                <p className="text-xs text-slate-500">
                  Active filter: {activeFilterLabel} · {activeBounds.from} to{" "}
                  {activeBounds.to} (PKT)
                </p>
              )}
            </div>
          </div>

          {pathname === "/store" ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Search Store records"
                  value={storeSearchQuery}
                  onChange={(event) => setStoreSearchQuery(event.target.value)}
                  placeholder="Search Store records..."
                  className="w-44 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none sm:w-52"
                />
              </div>

              <select
                aria-label="Store date range filter"
                value={storeDatePreset}
                onChange={(event) => {
                  setStoreDatePreset(event.target.value as StoreDatePreset);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 focus:border-[#0F2942] focus:outline-none"
              >
                <option value="all">All dates</option>
                {(Object.keys(DATE_PRESET_LABELS) as DatePreset[]).map((key) => (
                  <option key={key} value={key}>
                    {DATE_PRESET_LABELS[key]}
                  </option>
                ))}
              </select>

              {storeDatePreset === "custom" && (
                <div className="flex items-center gap-2">
                  <input
                    aria-label="Store custom range start date"
                    type="date"
                    value={storeCustomRange.from}
                    max={storeCustomRange.to || undefined}
                    onChange={(event) =>
                      setStoreCustomRange({
                        ...storeCustomRange,
                        from: event.target.value,
                      })
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-700"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    aria-label="Store custom range end date"
                    type="date"
                    value={storeCustomRange.to}
                    min={storeCustomRange.from || undefined}
                    onChange={(event) =>
                      setStoreCustomRange({
                        ...storeCustomRange,
                        to: event.target.value,
                      })
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-700"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={clearStoreFilters}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search reference or item..."
                  className="w-48 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none sm:w-56"
                />
              </div>

              <select
                key={datePreset}
                aria-label="Date preset filter"
                value={datePreset}
                onChange={(event) => {
                  const nextPreset = event.target.value as DatePreset;
                  setDatePreset(nextPreset);
                  window.dispatchEvent(
                    new CustomEvent<DatePreset>("dashboard-date-change", {
                      detail: nextPreset,
                    })
                  );
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 focus:border-[#0F2942] focus:outline-none"
              >
                {(Object.keys(DATE_PRESET_LABELS) as DatePreset[]).map((key) => (
                  <option key={key} value={key}>
                    {DATE_PRESET_LABELS[key]}
                  </option>
                ))}
              </select>

              {datePreset === "custom" && (
                <div className="flex items-center gap-2">
                  <input
                    aria-label="Custom filter start date"
                    type="date"
                    value={customRange.from}
                    max={customRange.to || undefined}
                    onChange={(event) =>
                      setCustomRange({
                        ...customRange,
                        from: event.target.value,
                      })
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-700"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    aria-label="Custom filter end date"
                    type="date"
                    value={customRange.to}
                    min={customRange.from || undefined}
                    onChange={(event) =>
                      setCustomRange({
                        ...customRange,
                        to: event.target.value,
                      })
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-700"
                  />
                </div>
              )}
            </div>
          )}
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
