import { notFound } from "next/navigation";
import { requireActiveProfile } from "@/server/auth/guards";
import { ModulePlaceholder } from "@/shared/components/ModulePlaceholder";
import { getDatePresetBounds } from "@/shared/lib/format";
import { canViewAllModules, isModuleKey } from "@/shared/types/roles";
import { getRevolvingFundData } from "@/modules/petty-cash/revolving-fund-queries";
import { RevolvingFundView } from "@/modules/petty-cash/components/RevolvingFundView";
import { getMaintenanceData } from "@/modules/maintenance/queries";
import { MaintenanceView } from "@/modules/maintenance/components/MaintenanceView";
import { getStoreData } from "@/modules/store/queries";
import { StoreView } from "@/modules/store/components/StoreView";
import { getDispatchData } from "@/modules/dispatch/queries";
import { DispatchView } from "@/modules/dispatch/components/DispatchView";

export const dynamic = "force-dynamic";

export default async function ModulePage({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const { module } = await params;

  if (!isModuleKey(module)) {
    notFound();
  }

  const profile = await requireActiveProfile();

  if (module === "petty-cash") {
    const canAccess =
      canViewAllModules(profile.role) || profile.assignedModule === "petty-cash";

    if (!canAccess) {
      return <ModulePlaceholder moduleKey={module} />;
    }

    const fundData = await getRevolvingFundData();
    return <RevolvingFundView data={fundData} />;
  }

  if (module === "maintenance") {
    const canAccess =
      canViewAllModules(profile.role) || profile.assignedModule === "maintenance";

    if (!canAccess) {
      return <ModulePlaceholder moduleKey={module} />;
    }

    const data = await getMaintenanceData();
    return <MaintenanceView data={data} />;
  }

  if (module === "store") {
    const canAccess =
      canViewAllModules(profile.role) || profile.assignedModule === "store";

    if (!canAccess) {
      return <ModulePlaceholder moduleKey={module} />;
    }

    const data = await getStoreData();
    const today = getDatePresetBounds("today").from;
    return <StoreView data={data} today={today} />;
  }

  if (module === "dispatch") {
    const canAccess =
      canViewAllModules(profile.role) || profile.assignedModule === "dispatch";

    if (!canAccess) {
      return <ModulePlaceholder moduleKey={module} />;
    }

    const data = await getDispatchData();
    const today = getDatePresetBounds("today").from;
    return <DispatchView data={data} today={today} />;
  }

  return <ModulePlaceholder moduleKey={module} />;
}
