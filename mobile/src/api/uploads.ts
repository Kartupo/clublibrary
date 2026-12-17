import { ApiError, request } from './client';

// Files go straight from the phone to Cloudinary with a one-time signature from the API
// (NFR-24: Vercel would refuse bodies over 4.5 MB). Policies: backend/api/services/media_service.py
export type UploadPurpose = 'club_logo' | 'club_proof' | 'post_image' | 'post_video';

type UploadSignature = {
  api_key: string;
  timestamp: number;
  signature: string;
  folder: string;
  upload_type: string;
  allowed_formats: string[];
  max_bytes: number;
  upload_url: string;
};

// A file chosen with expo-image-picker or expo-document-picker
export type PickedFile = {
  uri: string;
  name: string;
  mimeType: string;
  size: number | null;
  // On the web the pickers also give the browser's File
  file?: File;
};

export type UploadedFile = {
  url: string;
  publicId: string;
  format: string | null;
  bytes: number | null;
};

const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

export async function signUpload(purpose: UploadPurpose): Promise<UploadSignature> {
  const sign = await request<Partial<UploadSignature>>('/uploads/sign', { method: 'POST', body: { purpose } });
  if (
    typeof sign?.upload_url !== 'string' ||
    typeof sign.api_key !== 'string' ||
    typeof sign.timestamp !== 'number' ||
    typeof sign.signature !== 'string' ||
    typeof sign.folder !== 'string' ||
    typeof sign.upload_type !== 'string' ||
    !Array.isArray(sign.allowed_formats)
  ) {
    throw new ApiError(502, UNEXPECTED_ANSWER);
  }
  return sign as UploadSignature;
}

// Uploads one file and reports how much has been sent, from 0 to 1 (FR-65)
export function uploadFile(
  file: PickedFile,
  sign: UploadSignature,
  onProgress?: (fraction: number) => void,
): Promise<UploadedFile> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    if (file.file) {
      form.append('file', file.file);
    } else {
      form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
    }
    form.append('api_key', sign.api_key);
    form.append('timestamp', String(sign.timestamp));
    form.append('signature', sign.signature);
    form.append('folder', sign.folder);
    form.append('allowed_formats', sign.allowed_formats.join(','));
    // Club proofs are private ("authenticated"); the signature covers this field too
    if (sign.upload_type !== 'upload') form.append('type', sign.upload_type);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', sign.upload_url);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(Math.min(event.loaded / event.total, 1));
    };
    xhr.onload = () => {
      let data: { secure_url?: unknown; public_id?: unknown; format?: unknown; bytes?: unknown } = {};
      try {
        data = JSON.parse(xhr.responseText) as typeof data;
      } catch {
        // handled below
      }
      if (xhr.status >= 200 && xhr.status < 300 && typeof data.secure_url === 'string' && typeof data.public_id === 'string') {
        onProgress?.(1);
        resolve({
          url: data.secure_url,
          publicId: data.public_id,
          format: typeof data.format === 'string' ? data.format : null,
          bytes: typeof data.bytes === 'number' ? data.bytes : null,
        });
      } else {
        reject(new ApiError(xhr.status || 502, `${file.name} could not be uploaded. Try another file.`));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, 'Could not upload the file. Check your connection and try again.'));
    xhr.send(form);
  });
}

export function megabytes(bytes: number) {
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
}
