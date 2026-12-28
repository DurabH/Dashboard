import "server-only";

import { v2 as cloudinary } from "cloudinary";

export const MAX_DEMAND_PDF_BYTES = 10 * 1024 * 1024;

export class CloudinaryConfigurationError extends Error {
  constructor() {
    super("Cloudinary storage is not configured.");
    this.name = "CloudinaryConfigurationError";
  }
}

export class CloudinaryDeliveryError extends Error {
  constructor(readonly status: number) {
    super(`Cloudinary delivery failed with status ${status}.`);
    this.name = "CloudinaryDeliveryError";
  }
}

function configureCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new CloudinaryConfigurationError();
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  return cloudinary;
}

export function cloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );
}

export function demandPublicId(importId: string): string {
  return `demands/${importId}.pdf`;
}

export async function uploadPrivateDemandPdf(
  bytes: Buffer,
  publicId: string,
  originalFilename: string,
  signal?: AbortSignal
): Promise<void> {
  const client = configureCloudinary();
  if (signal?.aborted) {
    throw new Error("Demand PDF upload was cancelled.");
  }
  await new Promise<void>((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        resource_type: "raw",
        type: "authenticated",
        asset_folder: "Demands",
        public_id: publicId,
        overwrite: true,
        unique_filename: false,
        use_filename: false,
        filename: originalFilename,
      },
      (error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      }
    );
    signal?.addEventListener(
      "abort",
      () => stream.destroy(new Error("Demand PDF upload was cancelled.")),
      { once: true }
    );
    if (signal?.aborted) {
      stream.destroy(new Error("Demand PDF upload was cancelled."));
      return;
    }
    stream.end(bytes);
  });
}

export async function fetchPrivateDemandPdf(
  publicId: string
): Promise<Response> {
  const client = configureCloudinary();
  const signedUrl = client.utils.private_download_url(publicId, "pdf", {
    expires_at: Math.floor(Date.now() / 1000) + 60,
    resource_type: "raw",
    type: "authenticated",
  });
  const response = await fetch(signedUrl, { cache: "no-store" });
  if (!response.ok) {
    throw new CloudinaryDeliveryError(response.status);
  }
  return response;
}
