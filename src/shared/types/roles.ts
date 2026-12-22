export type UserRole = "developer" | "manager" | "deputy_manager" | "employee";

export type ModuleKey =
  | "store"
  | "dispatch"
  | "finance"
  | "petty-cash"
  | "technical"
  | "maintenance";

export interface ModuleDefinition {
  key: ModuleKey;
  title: string;
  shortTitle: string;
  staffName: string;
  staffTitle: string;
  summary: string;
  /** Modules that frequently hand off or link work to this module. */
  linkedTo: Array<{
    moduleKey: ModuleKey;
    reason: string;
  }>;
}

export const MODULE_DEFINITIONS: Record<ModuleKey, ModuleDefinition> = {
  store: {
    key: "store",
    title: "Store & Inventory",
    shortTitle: "Store",
    staffName: "Shakeel Ahmed",
    staffTitle: "Store Officer",
    summary:
      "Item requests, stock checks, issuing, purchase requisitions (PR), and goods received notes (GRN).",
    linkedTo: [
      {
        moduleKey: "finance",
        reason: "Invoice and SAP FICO processing",
      },
    ],
  },
  dispatch: {
    key: "dispatch",
    title: "Dispatch & Mail",
    shortTitle: "Dispatch",
    staffName: "Abdul Rehman",
    staffTitle: "Dispatch Assistant",
    summary:
      "Incoming and outgoing letters, parcels, courier tracking references, and delivery records.",
    linkedTo: [
      {
        moduleKey: "finance",
        reason: "Courier billing and vendor payments",
      },
    ],
  },
  finance: {
    key: "finance",
    title: "FICO, Invoices & Utilities",
    shortTitle: "Finance",
    staffName: "Adnan Majeed",
    staffTitle: "FICO & Invoices Coordinator",
    summary:
      "Direct invoices, SAP FICO references, utility bills, visiting salaries, and cash/vendor handoffs.",
    linkedTo: [
      {
        moduleKey: "petty-cash",
        reason: "Petty cash and vendor bill handoffs",
      },
    ],
  },
  "petty-cash": {
    key: "petty-cash",
    title: "Petty Cash & Refreshments",
    shortTitle: "Petty Cash",
    staffName: "Khalil Ahmed",
    staffTitle: "Petty Cash & Refreshments Coordinator",
    summary:
      "Internal cash requests, refreshments, worker coordination, and Given / To / Returned settlement tracking.",
    linkedTo: [
      {
        moduleKey: "finance",
        reason: "Settled bills and vendor handoff to FICO",
      },
      {
        moduleKey: "maintenance",
        reason: "Maintenance cash purchases",
      },
    ],
  },
  technical: {
    key: "technical",
    title: "Technical & Auditorium",
    shortTitle: "Technical",
    staffName: "Farooq ur Rasheed",
    staffTitle: "Technical & Auditorium Supervisor",
    summary:
      "CCTV, projectors, sound systems, fiber, electrical repair attempts, and event support.",
    linkedTo: [
      {
        moduleKey: "maintenance",
        reason: "Facility or civil/electrical support",
      },
    ],
  },
  maintenance: {
    key: "maintenance",
    title: "Maintenance & Cash Purchases",
    shortTitle: "Maintenance",
    staffName: "Ehsan ul Haq Qureshi",
    staffTitle: "Maintenance & Cash Purchase Supervisor",
    summary:
      "Trade maintenance, attendant coordination, itemized bills, and repair consumables vs. asset purchases.",
    linkedTo: [
      {
        moduleKey: "petty-cash",
        reason: "Petty cash advance and return",
      },
      {
        moduleKey: "finance",
        reason: "Final bill and SAP posting",
      },
    ],
  },
};

export const MODULE_LIST: ModuleDefinition[] = Object.values(MODULE_DEFINITIONS);

export function isModuleKey(value: string): value is ModuleKey {
  return value in MODULE_DEFINITIONS;
}

export function canViewAllModules(role: UserRole): boolean {
  return role === "developer" || role === "manager" || role === "deputy_manager";
}

export function canManageEmployees(role: UserRole): boolean {
  return role === "developer" || role === "manager" || role === "deputy_manager";
}

export function canExportEmployeeReports(role: UserRole): boolean {
  return role === "developer" || role === "manager" || role === "deputy_manager";
}

export function canWriteRecords(
  role: UserRole,
  canWriteOwnModule = false
): boolean {
  // Operational employees remain read-only until Phase 3 enables canWriteOwnModule.
  return role === "developer" || (role === "employee" && canWriteOwnModule);
}

export function getCrossModuleNotice(targetModule: ModuleKey): string {
  const target = MODULE_DEFINITIONS[targetModule];
  return `This linked record belongs to ${target.title}. Please go to ${target.staffName} (${target.staffTitle}) for details.`;
}
