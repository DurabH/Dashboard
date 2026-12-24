"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { ModuleKey, UserRole } from "@/shared/types/roles";
import type { CustomDateRange, DatePreset } from "@/shared/lib/format";

export interface DashboardUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  assignedModule: ModuleKey | null;
  jobTitle: string | null;
  canWriteOwnModule: boolean;
}

interface DashboardContextValue {
  user: DashboardUser;
  datePreset: DatePreset;
  setDatePreset: (preset: DatePreset) => void;
  customRange: CustomDateRange;
  setCustomRange: (range: CustomDateRange) => void;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({
  user,
  children,
}: {
  user: DashboardUser;
  children: ReactNode;
}) {
  const [datePreset, setDatePreset] = useState<DatePreset>("today");
  const [customRange, setCustomRange] = useState<CustomDateRange>({
    from: "",
    to: "",
  });
  const [searchQuery, setSearchQuery] = useState("");

  function updateDatePreset(preset: DatePreset) {
    setDatePreset(preset);
  }

  useEffect(() => {
    const handleDateChange = (event: Event) => {
      const nextPreset = (event as CustomEvent<DatePreset>).detail;
      if (
        nextPreset === "today" ||
        nextPreset === "yesterday" ||
        nextPreset === "this_month" ||
        nextPreset === "last_month" ||
        nextPreset === "custom"
      ) {
        setDatePreset(nextPreset);
      }
    };
    window.addEventListener("dashboard-date-change", handleDateChange);
    return () =>
      window.removeEventListener("dashboard-date-change", handleDateChange);
  }, []);

  return (
    <DashboardContext.Provider
      value={{
        user,
        datePreset,
        setDatePreset: updateDatePreset,
        customRange,
        setCustomRange,
        searchQuery,
        setSearchQuery,
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error("useDashboard must be used inside DashboardProvider");
  }
  return ctx;
}
