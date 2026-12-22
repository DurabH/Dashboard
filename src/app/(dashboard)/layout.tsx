import type { ReactNode } from "react";
import { requireActiveProfile } from "@/server/auth/guards";
import { AppShell } from "@/shared/components/AppShell";
import { DashboardProvider } from "@/shared/components/DashboardContext";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const profile = await requireActiveProfile();

  return (
    <DashboardProvider
      user={{
        id: profile.id,
        email: profile.email,
        fullName: profile.fullName,
        role: profile.role,
        assignedModule: profile.assignedModule,
        jobTitle: profile.jobTitle,
        canWriteOwnModule: profile.canWriteOwnModule,
      }}
    >
      <AppShell>{children}</AppShell>
    </DashboardProvider>
  );
}
