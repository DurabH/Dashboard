import { Lock } from "lucide-react";
import { requireActiveProfile } from "@/server/auth/guards";
import { canManageEmployees } from "@/shared/types/roles";
import { getStaffDirectory } from "@/modules/management/staff/queries";
import { StaffManager } from "@/modules/management/staff/components/StaffManager";

export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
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
              Only the Developer, Manager, and Deputy Manager can view and
              manage employee accounts.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const { items, error } = await getStaffDirectory();

  return (
    <StaffManager
      currentUserId={actor.id}
      currentUserRole={actor.role}
      staff={items}
      loadError={error}
    />
  );
}
