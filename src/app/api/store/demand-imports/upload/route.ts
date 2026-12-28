import { NextResponse } from "next/server";
import { getActiveProfile } from "@/server/auth/guards";
import { writeAuditLog } from "@/server/audit/log";
import { createSupabaseServerClient } from "@/server/supabase/server";
import {
  cloudinaryConfigured,
  demandPublicId,
  MAX_DEMAND_PDF_BYTES,
  uploadPrivateDemandPdf,
} from "@/server/storage/cloudinary";
import { canEditDemandImport, canWriteStore } from "@/modules/store/permissions";
import {
  emptyDemandPdfDraft,
  extractDemandPdfText,
} from "@/modules/store/demand-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

function hasTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const expectedOrigin = new URL(
      process.env.NEXT_PUBLIC_APP_URL ?? request.url
    ).origin;
    return new URL(origin).origin === expectedOrigin;
  } catch {
    return false;
  }
}

function safeFilename(value: string): string {
  return value
    .replace(/[\\/\u0000-\u001f\u007f]/g, "_")
    .trim()
    .slice(0, 255);
}

class UploadBodyTooLargeError extends Error {}

async function readLimitedBody(request: Request, limit: number): Promise<Uint8Array> {
  if (!request.body) throw new Error("Upload request has no body.");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        try {
          await reader.cancel();
        } catch (error) {
          console.error("Could not stop oversized demand upload:", {
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
        }
        throw new UploadBodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) {
    return jsonError("Upload requests must come from this dashboard.", 403);
  }

  const actor = await getActiveProfile();
  if (!actor) return jsonError("Sign in to upload a demand PDF.", 401);
  if (!canWriteStore(actor)) return jsonError("You have read-only access to Store.", 403);
  if (!cloudinaryConfigured()) {
    return jsonError(
      "Cloudinary is not configured. Add its server-only credentials to .env.local first.",
      503
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_DEMAND_PDF_BYTES + 256 * 1024) {
    return jsonError("PDF exceeds the 10 MB upload limit.", 413);
  }
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
    return jsonError("Upload the PDF using the dashboard form.", 415);
  }

  let formData: FormData;
  try {
    const body = await readLimitedBody(
      request,
      MAX_DEMAND_PDF_BYTES + 256 * 1024
    );
    const bodyArrayBuffer = new ArrayBuffer(body.byteLength);
    new Uint8Array(bodyArrayBuffer).set(body);
    formData = await new Response(bodyArrayBuffer, {
      headers: { "Content-Type": contentType },
    }).formData();
  } catch (error) {
    if (request.signal.aborted) {
      return jsonError("Upload cancelled.", 499);
    }
    if (error instanceof UploadBodyTooLargeError) {
      return jsonError("PDF exceeds the 10 MB upload limit.", 413);
    }
    return jsonError("The upload request could not be read. Choose a PDF and try again.", 400);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) return jsonError("Choose a PDF file to upload.", 400);

  const filename = safeFilename(file.name);
  if (
    !filename.toLowerCase().endsWith(".pdf") ||
    (file.type && !["application/pdf", "application/octet-stream"].includes(file.type))
  ) {
    return jsonError("Only PDF files are accepted.", 415);
  }
  if (file.size < 5 || file.size > MAX_DEMAND_PDF_BYTES) {
    return jsonError("PDF must be between 5 bytes and 10 MB.", 413);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!bytes.subarray(0, 1024).includes("%PDF-")) {
    return jsonError("The selected file is not a valid PDF.", 415);
  }
  if (request.signal.aborted) return jsonError("Upload cancelled.", 499);

  const supabase = await createSupabaseServerClient();
  const requestedImportId = formData.get("importId");
  if (
    typeof requestedImportId === "string" &&
    requestedImportId.trim() &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedImportId.trim())
  ) {
    return jsonError("Invalid demand PDF draft.", 400);
  }

  const importId =
    typeof requestedImportId === "string" && requestedImportId.trim()
      ? requestedImportId.trim()
      : crypto.randomUUID();
  let publicId = demandPublicId(importId);

  const cancelImport = async () => {
    const { error } = await supabase.rpc("cancel_store_demand_import", {
      p_import_id: importId,
    });
    if (error) {
      console.error("Could not cancel interrupted Store demand upload:", {
        importId,
        code: error.code,
      });
    }
  };

  const { data: existing, error: lookupError } = await supabase
    .from("store_demand_imports")
    .select("id, uploaded_by, cloudinary_public_id, status")
    .eq("id", importId)
    .maybeSingle();
  if (lookupError) {
    console.error("Could not load Store demand import:", {
      importId,
      code: lookupError.code,
    });
    return jsonError("Could not load the demand PDF draft.", 500);
  }

  if (request.signal.aborted) return jsonError("Upload cancelled.", 499);

  if (existing) {
    if (!canEditDemandImport(actor, existing.uploaded_by)) {
      return jsonError("You cannot retry another employee's upload.", 403);
    }
    if (existing.status !== "failed" && existing.status !== "uploading") {
      return jsonError("This demand PDF is not awaiting an upload.", 409);
    }
    publicId = existing.cloudinary_public_id;
    const { error: resetError } = await supabase
      .from("store_demand_imports")
      .update({
        status: "uploading",
        source_file_name: filename,
        upload_error: null,
        extraction_warning: null,
      })
      .eq("id", importId);
    if (resetError) return jsonError("Could not restart this PDF upload.", 500);
  } else {
    const { error } = await supabase.from("store_demand_imports").insert({
      id: importId,
      source_file_name: filename,
      cloudinary_public_id: publicId,
      uploaded_by: actor.id,
      status: "uploading",
    });
    if (error) {
      console.error("Could not create Store demand import:", { code: error.code });
      return jsonError("Could not create a demand PDF draft.", 500);
    }
  }

  if (request.signal.aborted) {
    await cancelImport();
    return jsonError("Upload cancelled.", 499);
  }

  try {
    await uploadPrivateDemandPdf(bytes, publicId, filename, request.signal);
  } catch (error) {
    if (request.signal.aborted) {
      await cancelImport();
      return jsonError("Upload cancelled.", 499);
    }
    console.error("Cloudinary demand PDF upload failed:", {
      importId,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    const { error: updateError } = await supabase
      .from("store_demand_imports")
      .update({
        status: "failed",
        upload_error: "Cloudinary upload failed. Select the PDF again to retry.",
      })
      .eq("id", importId);
    if (updateError) {
      console.error("Could not mark Store demand import as failed:", {
        importId,
        code: updateError.code,
      });
    }
    return jsonError("Cloudinary could not store the PDF. You can retry this draft.", 502);
  }

  if (request.signal.aborted) {
    await cancelImport();
    return jsonError("Upload cancelled.", 499);
  }

  let extraction = {
    data: emptyDemandPdfDraft(),
    warning: null as string | null,
  };
  try {
    extraction = await extractDemandPdfText(bytes, request.signal);
  } catch (error) {
    if (request.signal.aborted) {
      await cancelImport();
      return jsonError("Upload cancelled.", 499);
    }
    console.error("Demand PDF text extraction failed:", {
      importId,
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : "Unknown error",
    });
    extraction.warning =
      "Automatic text extraction failed. Complete the review form manually.";
  }

  if (request.signal.aborted) {
    await cancelImport();
    return jsonError("Upload cancelled.", 499);
  }

  const { error: saveError } = await supabase
    .from("store_demand_imports")
    .update({
      status: "needs_review",
      extracted_data: extraction.data,
      extraction_warning: extraction.warning,
      upload_error: null,
    })
    .eq("id", importId);
  if (saveError) {
    console.error("Could not save extracted Store demand data:", {
      importId,
      code: saveError.code,
    });
    return NextResponse.json(
      {
        id: importId,
        error: "The PDF was stored, but its review data could not be saved. Retry this draft.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store_demand_pdf_uploaded",
    entityType: "store_demand_imports",
    entityId: importId,
    newValue: { source_file_name: filename },
  });

  return NextResponse.json(
    { id: importId, status: "needs_review", warning: extraction.warning },
    { headers: { "Cache-Control": "no-store" } }
  );
}
