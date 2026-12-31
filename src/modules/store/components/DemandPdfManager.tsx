"use client";

import { useRouter } from "next/navigation";
import { AlertCircle, Check, FileText, Loader2, Upload, X } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  cancelStoreDemandImportAction,
  confirmStoreDemandImportAction,
  retryStoreDemandPdfExtractionAction,
  type StoreActionState,
} from "@/modules/store/actions";
import {
  canEditDemandImport,
  type StoreAccessProfile,
} from "@/modules/store/permissions";
import {
  emptyDemandPdfDraft,
  type DemandPdfDraft,
  type DemandPdfItem,
} from "@/modules/store/demand-pdf";
import type { StoreDemandImport } from "@/modules/store/queries";
import { cn, formatDatePK } from "@/shared/lib/format";

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none disabled:bg-slate-50 disabled:text-slate-600";
type DemandToast = StoreActionState & { id: number };

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="space-y-1 text-xs font-medium text-slate-600">
      <span>{label}</span>
      {children}
      {hint && <span className="block font-normal text-slate-500">{hint}</span>}
    </label>
  );
}

function Feedback({
  toast,
  onDismiss,
}: {
  toast: DemandToast | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  return (
    <div
      className="pointer-events-none fixed right-4 top-4 z-[100] w-[calc(100vw-2rem)] max-w-[420px]"
    >
      <div
        key={toast.id}
        className={cn(
          "pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg",
          toast.ok
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-red-200 bg-red-50 text-red-800"
        )}
        role={toast.ok ? "status" : "alert"}
        aria-live={toast.ok ? "polite" : "assertive"}
      >
        {toast.ok ? (
          <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <p className="flex-1">{toast.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded p-0.5 opacity-70 hover:bg-black/5 hover:opacity-100"
          aria-label="Dismiss notification"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function PdfPickerButton({
  label,
  disabled,
  onSelect,
  secondary = false,
}: {
  label: string;
  disabled: boolean;
  onSelect: (file: File) => void;
  secondary?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        aria-label="Choose a demand PDF"
        className="hidden"
        disabled={disabled}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) onSelect(file);
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2942] disabled:cursor-not-allowed disabled:opacity-50",
          secondary
            ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            : "bg-[#0F2942] text-white shadow-sm hover:bg-[#173b5c]"
        )}
      >
        <Upload className="h-4 w-4" aria-hidden="true" />
        {label}
      </button>
    </>
  );
}

function DemandDraftReview({
  draft,
  user,
  onFeedback,
  onDone,
}: {
  draft: StoreDemandImport;
  user: StoreAccessProfile;
  onFeedback: (result: StoreActionState | null) => void;
  onDone?: () => void;
}) {
  const router = useRouter();
  const canEdit = canEditDemandImport(user, draft.uploadedBy);
  const [values, setValues] = useState<DemandPdfDraft>(() => draft.extractedData);
  const [saving, startSaving] = useTransition();

  function cancelDraft() {
    if (!window.confirm("Cancel this unconfirmed demand? The original PDF will be retained for audit.")) {
      return;
    }
    onFeedback(null);
    startSaving(() => {
      void cancelStoreDemandImportAction(draft.id)
        .then((result) => {
          onFeedback(result);
          if (result.ok) {
            onDone?.();
            router.refresh();
          }
        })
        .catch((error: unknown) => {
          console.error("Demand cancellation failed:", {
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
          onFeedback({
            ok: false,
            message: "Could not cancel the demand. Check your connection and try again.",
          });
        });
    });
  }

  function updateValue<K extends keyof DemandPdfDraft>(
    key: K,
    value: DemandPdfDraft[K]
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function updateItem(
    index: number,
    key: keyof DemandPdfItem,
    value: string
  ) {
    setValues((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item
      ),
    }));
  }

  function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Validate: check if approvalProgress matches the actual approved count in history
    if (values.approvalProgress === null) {
      onFeedback({
        ok: false,
        message: "Select Approval progress before confirming the demand.",
      });
      return;
    }
    // Show validation feedback if mismatch
    if (values.approvalHistory.length > 0 && values.approvalProgress !== null) {
      const approvedCount = values.approvalHistory.filter(
        (entry) => entry.status.toLowerCase() === "approved"
      ).length;
      if (values.approvalProgress !== approvedCount) {
        onFeedback({
          ok: false,
          message: `Approval progress (${values.approvalProgress}/5) does not match the number of "approved" entries in history (${approvedCount}/5). Please adjust.`,
        });
        return;
      }
    }
    // Continue with form submission
    const formData = new FormData(event.currentTarget);
     formData.set("items", JSON.stringify(values.items));
     formData.set("approvalHistory", JSON.stringify(values.approvalHistory));
    startSaving(() => {
      void confirmStoreDemandImportAction(formData)
        .then((result) => {
          onFeedback(result);
          if (result.ok) {
            onDone?.();
            router.refresh();
          }
        })
        .catch((error: unknown) => {
          console.error("Demand confirmation failed:", {
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
          onFeedback({
            ok: false,
            message: "Could not save the review. Check your connection and try again.",
          });
        });
    });
  }

  function retryExtraction() {
    if (!window.confirm("Re-extract text from the original PDF? Unsaved form edits will be replaced.")) {
      return;
    }
    onFeedback(null);
    startSaving(() => {
      void retryStoreDemandPdfExtractionAction(draft.id)
        .then((result) => {
          onFeedback(result);
          if (result.ok) {
            onDone?.();
            router.refresh();
          }
        })
        .catch((error: unknown) => {
          console.error("Demand PDF extraction retry failed:", {
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
          const result = {
            ok: false,
            message: "Could not retry extraction. Check your connection and try again.",
          };
          onFeedback(result);
        });
    });
  }

  const editable = canEdit && draft.status === "needs_review";

  return (
    <article className="space-y-3 rounded-lg border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-medium text-slate-900">{draft.fileName}</h4>
          <p className="text-xs text-slate-500">
            Uploaded {formatDatePK(draft.createdAt.slice(0, 10))} ·{" "}
            {draft.status === "needs_review" ? "Needs review" : "Upload needs retry"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={cancelDraft}
              className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              {saving ? "Please wait..." : "Cancel draft"}
            </button>
          )}
          <a
            href={`/api/store/demand-files/${draft.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-[#0F2942] hover:bg-slate-50"
          >
            View original PDF
          </a>
        </div>
      </div>

      {draft.uploadError && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {draft.uploadError}
        </p>
      )}
      {draft.extractionWarning && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {draft.extractionWarning}
        </p>
      )}

      {draft.status === "needs_review" ? (
        editable ? (
          <form onSubmit={submitReview} className="space-y-4">
            <input type="hidden" name="importId" value={draft.id} />
            <button
              type="button"
              disabled={saving}
              onClick={retryExtraction}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {saving ? "Working..." : "Re-extract from original PDF"}
            </button>
            <fieldset disabled={saving} className="space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Request date">
                  <input
                    name="requestDate"
                    type="date"
                    required
                    value={values.requestDate}
                    onChange={(event) => updateValue("requestDate", event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Request ID">
                  <input
                    name="sourceRequestNumber"
                    maxLength={120}
                    value={values.sourceRequestNumber}
                    onChange={(event) => updateValue("sourceRequestNumber", event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Initiated by">
                  <input
                    name="requestedBy"
                    required
                    maxLength={120}
                    value={values.requestedBy}
                    onChange={(event) => updateValue("requestedBy", event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Designation">
                  <input
                    name="designation"
                    maxLength={120}
                    value={values.designation}
                    onChange={(event) => updateValue("designation", event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Delivery / service date">
                  <input
                    name="deliveryServiceDate"
                    type="date"
                    value={values.deliveryServiceDate}
                    onChange={(event) => updateValue("deliveryServiceDate", event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Location / department from form">
                  <input
                    name="locationDepartment"
                    maxLength={240}
                    value={values.locationDepartment}
                    onChange={(event) => updateValue("locationDepartment", event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field
                  label="Approval progress"
                  hint="Select the current approved count shown in the PDF. This is required."
                >
                  <select
                    name="approvalProgress"
                    required
                    value={values.approvalProgress === null ? "" : String(values.approvalProgress)}
                    onInvalid={(event) => {
                      if (event.currentTarget.validity.valueMissing) {
                        onFeedback({
                          ok: false,
                          message: "Select Approval progress before confirming the demand.",
                        });
                      }
                    }}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      onFeedback(null);
                      updateValue("approvalProgress", value === "" ? null : Number(value));
                    }}
                    className={inputClass}
                  >
                    <option value="">Select approval progress</option>
                    <option value={0}>Pending (0 of 5)</option>
                    <option value={1}>1 of 5 approved</option>
                    <option value={2}>2 of 5 approved</option>
                    <option value={3}>3 of 5 approved</option>
                    <option value={4}>4 of 5 approved</option>
                    <option value={5}>All (5 of 5)</option>
                  </select>
                 </Field>
                 <Field label="End user remarks">
                   <textarea
                     name="remarks"
                     rows={2}
                     maxLength={2000}
                     value={values.remarks}
                     onChange={(event) => updateValue("remarks", event.target.value)}
                     className={inputClass}
                   />
                 </Field>
               </div>

               <div className="space-y-3">
                 <h5 className="text-sm font-semibold text-slate-800">Approval History</h5>
                 <p className="text-xs text-slate-500">
                   Approvers and their decisions as parsed from the PDF.
                 </p>
                   {values.approvalHistory.length > 0 ? (
                     <div className="flex flex-wrap gap-2">
                       {values.approvalHistory.map((entry, index) => (
                         <div key={index} className="min-w-[160px] rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                           <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                             <span className="text-xs font-medium text-slate-800">{entry.approverName}</span>
                             <span className="text-[11px] text-slate-500">({entry.approverRole})</span>
                           </div>
                           <div className="mt-1 flex items-center gap-1.5">
                             <span className={cn("text-[11px] font-semibold uppercase", entry.status === "approved" ? "text-emerald-600" : entry.status === "pending" ? "text-amber-600" : "text-red-600")}>
                               {entry.status}
                             </span>
                             <span className="text-[11px] text-slate-400">·</span>
                             <span className="text-[11px] text-slate-500">{entry.dateTime}</span>
                           </div>
                           {entry.approvalRemarks && (
                             <p className="mt-1 text-[11px] text-slate-500">{entry.approvalRemarks}</p>
                           )}
                         </div>
                       ))}
                     </div>
                   ) : (
                     <p className="text-xs text-slate-500 italic">No approval history detected in the PDF.</p>
                   )}
               </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h5 className="text-sm font-semibold text-slate-800">Item details</h5>
                  <button
                    type="button"
                    disabled={values.items.length >= 100}
                    onClick={() => setValues((current) => ({
                      ...current,
                      items: [
                        ...current.items,
                        emptyDemandPdfDraft().items[0],
                      ],
                    }))}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 disabled:opacity-50"
                  >
                    Add item
                  </button>
                </div>
                {values.items.map((item, index) => (
                  <div key={index} className="grid gap-3 rounded-lg bg-slate-50 p-3 md:grid-cols-4">
                    <Field label="Item description">
                      <input
                        required
                        maxLength={300}
                        value={item.itemName}
                        onChange={(event) => updateItem(index, "itemName", event.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Quantity">
                      <input
                        required
                        inputMode="decimal"
                        value={item.quantity}
                        onChange={(event) => updateItem(index, "quantity", event.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Unit">
                      <input
                        required
                        maxLength={40}
                        value={item.unit}
                        onChange={(event) => updateItem(index, "unit", event.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Estimated cost (PKR)">
                      <input
                        inputMode="decimal"
                        value={item.estimatedCost}
                        onChange={(event) => updateItem(index, "estimatedCost", event.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Budget head">
                      <input
                        maxLength={160}
                        value={item.budgetHead}
                        onChange={(event) => updateItem(index, "budgetHead", event.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Available budget">
                      <input
                        maxLength={160}
                        value={item.availableBudget}
                        onChange={(event) => updateItem(index, "availableBudget", event.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Budget type">
                      <input
                        maxLength={120}
                        value={item.budgetType}
                        onChange={(event) => updateItem(index, "budgetType", event.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <div className="flex items-end">
                      <button
                        type="button"
                        disabled={values.items.length <= 1}
                        onClick={() => setValues((current) => ({
                          ...current,
                          items: current.items.filter((_, itemIndex) => itemIndex !== index),
                        }))}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 disabled:opacity-50"
                      >
                        Remove item
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Confirm and save demand"}
            </button>
          </form>
        ) : (
          <div className="text-sm text-slate-700">
            <p>
              {values.sourceRequestNumber || "Request ID not detected"} ·{" "}
              {values.requestedBy || "Requester not detected"} ·{" "}
              {values.items.length} item row(s)
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Only the uploader or Developer can edit and confirm this draft.
            </p>
          </div>
        )
      ) : null}
    </article>
  );
}

export function DemandPdfManager({
  imports,
  user,
  canWrite,
}: {
  imports: StoreDemandImport[];
  user: StoreAccessProfile;
  canWrite: boolean;
}) {
  const router = useRouter();
  const pendingImports = imports.filter(
    (item) => item.status !== "confirmed" && item.status !== "cancelled"
  );
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);
  const [modalImportId, setModalImportId] = useState<string | null>(null);
  const [toast, setToast] = useState<DemandToast | null>(null);
  const toastId = useRef(0);
  const activeUploadRef = useRef<{
    importId: string;
    controller: AbortController;
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!modalImportId) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && uploadingId === null) {
        setModalImportId(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modalImportId, uploadingId]);

  function showFeedback(result: StoreActionState | null) {
    if (!result?.message) {
      setToast(null);
      return;
    }
    toastId.current += 1;
    setToast({ ...result, id: toastId.current });
  }

  async function uploadPdf(file: File, retryId?: string) {
    const importId = retryId ?? crypto.randomUUID();
    const formData = new FormData();
    formData.set("file", file);
    formData.set("importId", importId);
    const controller = new AbortController();
    activeUploadRef.current = { importId, controller };
    setUploadingId(retryId ?? "new");
    setUploadingFileName(file.name);
    setModalImportId(importId);
    showFeedback(null);

    try {
      const response = await fetch("/api/store/demand-imports/upload", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      const result = await response.json() as { error?: string; warning?: string };
      if (!response.ok) {
        showFeedback({
          ok: false,
          message: result.error ?? "Upload failed. Try again.",
        });
        router.refresh();
        return;
      }
      showFeedback({
        ok: true,
        message: result.warning
          ? `PDF uploaded. Review needed: ${result.warning}`
          : "PDF uploaded. Review the extracted fields below.",
      });
      router.refresh();
    } catch (error) {
      if (controller.signal.aborted) {
        showFeedback({
          ok: true,
          message: "Upload cancelled. Any created draft is being marked cancelled.",
        });
        setModalImportId(null);
        router.refresh();
        return;
      }
      console.error("Demand PDF upload request failed:", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      showFeedback({
        ok: false,
        message: "Could not reach the upload service. Check your connection and try again.",
      });
    } finally {
      if (activeUploadRef.current?.controller === controller) {
        activeUploadRef.current = null;
      }
      setUploadingId(null);
      setUploadingFileName(null);
    }
  }

  async function cancelActiveUpload() {
    const activeUpload = activeUploadRef.current;
    if (!activeUpload) return;

    activeUpload.controller.abort();
    const result = await cancelStoreDemandImportAction(activeUpload.importId);
    setModalImportId(null);
    showFeedback(result);
    router.refresh();
  }

  const activeModalDraft = modalImportId
    ? pendingImports.find((item) => item.id === modalImportId) ?? null
    : null;

  return (
    <section className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div>
        <h3 className="font-semibold text-slate-900">Demand PDF uploads</h3>
        <p className="mt-1 text-sm text-slate-600">
          The original PDF stays private in Cloudinary. Extracted details remain a draft
          until reviewed and confirmed; requested quantities never update stock.
        </p>
      </div>

      {canWrite && (
        <div className="flex flex-wrap items-center gap-3">
          <PdfPickerButton
            label={uploadingId === "new" ? "Uploading and extracting..." : "Choose PDF and upload"}
            disabled={uploadingId !== null}
            onSelect={(file) => void uploadPdf(file)}
          />
          <p className="text-xs text-slate-500">
            Selecting a PDF opens a review popup automatically. Maximum size: 10 MB.
          </p>
        </div>
      )}

      <Feedback toast={toast} onDismiss={() => setToast(null)} />

      {pendingImports.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-sm font-semibold text-slate-800">
            Pending PDF reviews ({pendingImports.length})
          </h4>
          <div className="grid gap-3 md:grid-cols-2">
            {pendingImports.map((draft) => {
              const editable = canEditDemandImport(user, draft.uploadedBy);
              return (
                <div
                  key={`${draft.id}:${draft.updatedAt}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="rounded-lg bg-slate-100 p-2 text-[#0F2942]">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {draft.fileName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDatePK(draft.createdAt.slice(0, 10))} ·{" "}
                        {draft.status === "needs_review" ? "Needs review" : "Upload needs retry"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`/api/store/demand-files/${draft.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      View PDF
                    </a>
                    <button
                      type="button"
                      onClick={() => setModalImportId(draft.id)}
                      className="rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163a5c]"
                    >
                      {editable ? "Review & Confirm" : "View Draft"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Upload & Review Modal Popup */}
      {modalImportId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Demand PDF upload and review"
          onClick={() => {
            if (uploadingId === null) setModalImportId(null);
          }}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F2942] text-white">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {uploadingId !== null
                      ? "Uploading & Extracting Demand PDF"
                      : activeModalDraft?.fileName ?? "Demand PDF Review"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {uploadingId !== null
                      ? uploadingFileName ?? "Processing PDF..."
                      : "Review extracted details before saving to Department Requests"}
                  </p>
                </div>
              </div>

              {uploadingId === null && (
                <button
                  type="button"
                  onClick={() => setModalImportId(null)}
                  aria-label="Close popup"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="overflow-y-auto p-5">
              {uploadingId !== null ? (
                <div className="flex flex-col items-center justify-center space-y-4 py-10 text-center">
                  <Loader2
                    className="h-9 w-9 animate-spin text-[#0F2942]"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-slate-900">
                      Uploading PDF and extracting demand fields...
                    </p>
                    <p className="text-xs text-slate-500">
                      The review form will appear here automatically in a moment.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void cancelActiveUpload()}
                    className="rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    Cancel upload
                  </button>
                </div>
              ) : activeModalDraft ? (
                <div className="space-y-4">
                  {(activeModalDraft.status === "failed" ||
                    activeModalDraft.status === "uploading") &&
                    canEditDemandImport(user, activeModalDraft.uploadedBy) && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                        <p className="text-sm text-slate-700">
                          Retry upload for{" "}
                          <span className="font-medium">{activeModalDraft.fileName}</span>
                        </p>
                        <PdfPickerButton
                          secondary
                          label="Choose replacement PDF"
                          disabled={uploadingId !== null}
                          onSelect={(file) => void uploadPdf(file, activeModalDraft.id)}
                        />
                      </div>
                    )}
                  <DemandDraftReview
                    key={`${activeModalDraft.id}:${activeModalDraft.updatedAt}`}
                    draft={activeModalDraft}
                    user={user}
                    onFeedback={showFeedback}
                    onDone={() => setModalImportId(null)}
                  />
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-slate-500">
                  No pending draft selected. Close this popup to pick another file.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
