import { notFound } from "next/navigation";
import { requireActiveProfile } from "@/server/auth/guards";
import { ModulePlaceholder } from "@/shared/components/ModulePlaceholder";
import { isModuleKey } from "@/shared/types/roles";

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

  // Ensures the user has an active session before rendering module content.
  await requireActiveProfile();

  return <ModulePlaceholder moduleKey={module} />;
}
