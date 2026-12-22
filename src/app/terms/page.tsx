import Link from "next/link";

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-slate-800">
      <h1 className="text-2xl font-semibold text-slate-900">Terms of Use</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">
        Access to this dashboard is granted solely to authorised Administration
        Department personnel. All record updates and deletions are logged for
        audit accountability. Sensitive financial and salary records must not be
        shared outside authorised management channels.
      </p>
      <Link
        href="/"
        className="mt-6 inline-block text-sm font-medium text-[#0F2942] hover:underline"
      >
        &larr; Return to Dashboard
      </Link>
    </main>
  );
}
