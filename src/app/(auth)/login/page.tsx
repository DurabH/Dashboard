import Link from "next/link";
import { redirect } from "next/navigation";
import Image from "next/image";
import { getActiveProfile } from "@/server/auth/guards";
import { LoginForm } from "@/app/(auth)/login/LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const profile = await getActiveProfile();
  if (profile) {
    if (profile.role === "employee" && profile.assignedModule) {
      redirect(`/${profile.assignedModule}`);
    }
    redirect("/");
  }

  const { next } = await searchParams;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
        <div className="flex items-center gap-3">
          <Image
            src="/riphah-logo.png"
            alt="Riphah International University"
            width={48}
            height={48}
            className="h-12 w-12 shrink-0 rounded-lg object-contain"
          />
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Administration Dashboard
            </h1>
            <p className="text-xs text-slate-500">
              Riphah International University
            </p>
          </div>
        </div>

        <LoginForm nextPath={next} />

        <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span>Individual university accounts only</span>
          <div className="flex gap-3">
            <Link href="/privacy" className="hover:underline">
              Privacy
            </Link>
            <Link href="/terms" className="hover:underline">
              Terms
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
