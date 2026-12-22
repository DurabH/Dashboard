"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { ModuleKey, UserRole } from "@/shared/types/roles";
import type { DatePreset } from "@/shared/lib/format";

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
  const [datePreset, setDatePreset] = useState<DatePreset>("this_month");
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <DashboardContext.Provider
      value={{
        user,
        datePreset,
        setDatePreset,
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
