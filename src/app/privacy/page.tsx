import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-slate-800">
      <h1 className="text-2xl font-semibold text-slate-900">Privacy Policy</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">
        This Administration Department Dashboard is an internal system for
        Riphah International University. Operational records, financial
        references, and attachments belong to the university and are restricted
        to authorised staff, managers, and system administrators.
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
