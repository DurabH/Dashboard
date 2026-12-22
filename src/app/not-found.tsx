import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
        404
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-slate-900">
        Page not found
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        The requested dashboard page or module does not exist or you do not have
        access to it.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163a5c]"
      >
        Back to Dashboard
      </Link>
    </div>
  );
}
