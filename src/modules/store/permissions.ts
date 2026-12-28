import { canViewAllModules, canWriteRecords, type UserRole } from "@/shared/types/roles";

export interface StoreAccessProfile {
  id: string;
  role: UserRole;
  assignedModule: string | null;
  canWriteOwnModule: boolean;
}

export function canWriteStore(profile: StoreAccessProfile): boolean {
  return (
    profile.role === "developer" ||
    (
      profile.role === "employee" &&
      profile.assignedModule === "store" &&
      canWriteRecords("employee", profile.canWriteOwnModule)
    )
  );
}

export function canViewDemandPdf(
  profile: StoreAccessProfile,
  uploadedBy: string
): boolean {
  return profile.id === uploadedBy || canViewAllModules(profile.role);
}

export function canEditDemandImport(
  profile: StoreAccessProfile,
  uploadedBy: string
): boolean {
  return (
    canWriteStore(profile) &&
    (profile.role === "developer" || profile.id === uploadedBy)
  );
}
