// Files go straight from the browser to Cloudinary with a one-time signature from our API
// (NFR-24: Vercel would refuse bodies over 4.5 MB). Same as mobile/src/api/uploads.ts.
//   POST /uploads/sign (Bearer) {purpose} -> 200 signed values, 503 if uploads are not set up
// The limits of each purpose are in backend/api/services/media_service.py. The signature does not
// cover the file size, so every size is checked here before the upload starts.

import { ApiError, errorMessage, request, unexpectedAnswer } from "./api";

export type UploadPurpose = "profile_photo" | "club_logo" | "club_proof" | "post_image" | "post_video";

type UploadSignature = {
  api_key: string;
  timestamp: number;
  signature: string;
  folder: string;
  upload_type?: string;
  allowed_formats: string[];
  upload_url: string;
};

export type UploadedFile = {
  url: string;
  publicId: string;
  format: string | null;
  bytes: number | null;
};

const MB = 1024 * 1024;

// "2.4 MB", and "48 KB" for a file that would be "0 MB"
export function megabytes(bytes: number) {
  if (bytes < MB / 10) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${Math.round((bytes / MB) * 10) / 10} MB`;
}

type FileRule = { types: readonly string[]; maxBytes: number; wrongType: string; tooLarge: (size: string) => string };

// FR-21 (photo), FR-42 (logo), FR-23 and FR-24 (proof), FR-64 (post photos and videos)
export const FILE_RULES: Record<UploadPurpose, FileRule> = {
  profile_photo: {
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 10 * MB,
    wrongType: "Use a JPG, PNG or WebP image.",
    tooLarge: () => "The photo must be 10 MB or smaller.",
  },
  club_logo: {
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 10 * MB,
    wrongType: "Use a JPG, PNG or WebP image.",
    tooLarge: (size) => `The logo is ${size}. Choose an image of at most 10 MB.`,
  },
  club_proof: {
    types: ["application/pdf", "image/jpeg", "image/png"],
    maxBytes: 10 * MB,
    wrongType: "The proof must be a PDF, JPEG or PNG file.",
    tooLarge: (size) => `The proof is ${size}. Choose a file of at most 10 MB.`,
  },
  post_image: {
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 10 * MB,
    wrongType: "Photos must be JPEG, PNG or WebP.",
    tooLarge: (size) => `This photo is ${size}. Photos can be at most 10 MB.`,
  },
  post_video: {
    types: ["video/mp4", "video/quicktime"],
    maxBytes: 50 * MB,
    wrongType: "Videos must be MP4 or MOV.",
    tooLarge: (size) => `This video is ${size}. Videos can be at most 50 MB.`,
  },
};

// What to tell the user when saving with a new picture failed: 503 means that uploads are not set up
export function saveErrorMessage(err: unknown) {
  return err instanceof ApiError && err.status === 503
    ? "Photo uploads are not available right now. Save without a new photo, or try again later."
    : errorMessage(err);
}

// The same where the file is required
export function sendErrorMessage(err: unknown) {
  return err instanceof ApiError && err.status === 503 ? "Files cannot be uploaded right now. Try again later." : errorMessage(err);
}

// Why a chosen file cannot be used, or null when it is fine
export function fileProblem(purpose: UploadPurpose, file: { type: string; size: number }): string | null {
  const rule = FILE_RULES[purpose];
  if (!rule.types.includes(file.type)) return rule.wrongType;
  if (file.size > rule.maxBytes) return rule.tooLarge(megabytes(file.size));
  return null;
}

async function signUpload(token: string, purpose: UploadPurpose): Promise<UploadSignature> {
  const sign = await request<Partial<UploadSignature>>("/uploads/sign", { method: "POST", body: { purpose }, token });
  if (
    typeof sign.upload_url !== "string" ||
    typeof sign.api_key !== "string" ||
    typeof sign.timestamp !== "number" ||
    typeof sign.signature !== "string" ||
    typeof sign.folder !== "string" ||
    !Array.isArray(sign.allowed_formats)
  ) {
    unexpectedAnswer();
  }
  return sign as UploadSignature;
}

// Checks, signs and uploads one file. onProgress says how much has been sent, from 0 to 1 (FR-65);
// fetch() cannot report that, so this uses XMLHttpRequest.
export async function uploadFile(
  token: string,
  purpose: UploadPurpose,
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<UploadedFile> {
  const problem = fileProblem(purpose, file);
  if (problem) throw new ApiError(400, problem);
  const sign = await signUpload(token, purpose);

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sign.api_key);
  form.append("timestamp", String(sign.timestamp));
  form.append("signature", sign.signature);
  form.append("folder", sign.folder);
  form.append("allowed_formats", sign.allowed_formats.join(","));
  // Club proofs are private ("authenticated"); the signature covers this field too
  if (sign.upload_type && sign.upload_type !== "upload") form.append("type", sign.upload_type);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", sign.upload_url);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(Math.min(event.loaded / event.total, 1));
    };
    xhr.onload = () => {
      let data: { secure_url?: unknown; public_id?: unknown; format?: unknown; bytes?: unknown } = {};
      try {
        data = JSON.parse(xhr.responseText) ?? {};
      } catch {
        // Not an answer we can read: handled as a failed upload below
      }
      if (xhr.status >= 200 && xhr.status < 300 && typeof data.secure_url === "string" && typeof data.public_id === "string") {
        onProgress?.(1);
        resolve({
          url: data.secure_url,
          publicId: data.public_id,
          format: typeof data.format === "string" ? data.format : null,
          bytes: typeof data.bytes === "number" ? data.bytes : null,
        });
      } else {
        // Never 401 here: that would log the user out, although only Cloudinary refused the file
        reject(new ApiError(502, `${file.name} could not be uploaded. Try another file.`));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, "Could not upload the file. Check your connection and try again."));
    xhr.send(form);
  });
}
