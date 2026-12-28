import { NextResponse } from "next/server";
import { getActiveProfile } from "@/server/auth/guards";
import { createSupabaseServerClient } from "@/server/supabase/server";
import {
  CloudinaryConfigurationError,
  CloudinaryDeliveryError,
  fetchPrivateDemandPdf,
} from "@/server/storage/cloudinary";
import { canViewDemandPdf } from "@/modules/store/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

function inlineFilename(value: string): string {
  return value.replace(/[\r\n"]/g, "_").slice(0, 255) || "demand.pdf";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getActiveProfile();
  if (!actor) return errorResponse("Sign in to view this document.", 401);

  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return errorResponse("Document not found.", 404);
  }

  const supabase = await createSupabaseServerClient();
  const { data: record, error } = await supabase
    .from("store_demand_imports")
    .select("cloudinary_public_id, source_file_name, uploaded_by")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Could not load Store demand PDF metadata:", { id, code: error.code });
    return errorResponse("Could not load this document.", 500);
  }
  if (!record || !canViewDemandPdf(actor, record.uploaded_by)) {
    return errorResponse("Document not found.", 404);
  }

  try {
    const upstream = await fetchPrivateDemandPdf(record.cloudinary_public_id);
    const headers = new Headers({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="demand.pdf"; filename*=UTF-8''${encodeURIComponent(inlineFilename(record.source_file_name))}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
    });
    const length = upstream.headers.get("content-length");
    if (length && /^\d+$/.test(length)) headers.set("Content-Length", length);
    return new Response(upstream.body, { status: 200, headers });
  } catch (error) {
    if (error instanceof CloudinaryConfigurationError) {
      return errorResponse("Cloudinary storage is not configured.", 503);
    }
    if (error instanceof CloudinaryDeliveryError) {
      console.error("Cloudinary demand PDF delivery failed:", {
        id,
        status: error.status,
      });
      return errorResponse(
        "Cloudinary could not deliver this PDF. Check that PDF delivery is enabled for the account.",
        502
      );
    }
    console.error("Unexpected Store demand PDF delivery failure:", {
      id,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return errorResponse("Could not retrieve this document.", 502);
  }
}
