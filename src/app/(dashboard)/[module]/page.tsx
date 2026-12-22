import { notFound } from "next/navigation";
import { requireActiveProfile } from "@/server/auth/guards";
import { ModulePlaceholder } from "@/shared/components/ModulePlaceholder";
import { canViewAllModules, isModuleKey } from "@/shared/types/roles";
import { getPettyCashData } from "@/modules/petty-cash/queries";
import { PettyCashView } from "@/modules/petty-cash/components/PettyCashView";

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

  return <ModulePlaceholder moduleKey={module} />;
}
