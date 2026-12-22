import { Lock } from "lucide-react";
import { requireActiveProfile } from "@/server/auth/guards";
import { canManageEmployees } from "@/shared/types/roles";
import { getControlledLists } from "@/modules/management/lists/queries";
import { ControlledListsManager } from "@/modules/management/lists/components/ControlledListsManager";

export const dynamic = "force-dynamic";

export default async function ListsPage() {
  const actor = await requireActiveProfile();

  if (!canManageEmployees(actor.role)) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-amber-200 bg-white p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-amber-100 p-2 text-amber-800">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Restricted to Administration &amp; Management
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Only the Developer, Manager, and Deputy Manager can manage shared
              controlled lists.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const data = await getControlledLists();

  return <ControlledListsManager data={data} />;
}
