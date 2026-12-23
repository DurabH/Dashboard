import { notFound } from "next/navigation";
import { requireActiveProfile } from "@/server/auth/guards";
import { ModulePlaceholder } from "@/shared/components/ModulePlaceholder";
import { canViewAllModules, isModuleKey } from "@/shared/types/roles";
import { getPettyCashData } from "@/modules/petty-cash/queries";
import { PettyCashView } from "@/modules/petty-cash/components/PettyCashView";
import { getMaintenanceData } from "@/modules/maintenance/queries";
import { MaintenanceView } from "@/modules/maintenance/components/MaintenanceView";
import { getStoreData } from "@/modules/store/queries";
import { StoreView } from "@/modules/store/components/StoreView";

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

    const data = await getPettyCashData();
    return <PettyCashView data={data} />;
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
    return <StoreView data={data} />;
  }

  return <ModulePlaceholder moduleKey={module} />;
}
