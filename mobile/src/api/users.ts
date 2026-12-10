import { ApiError, request, USE_MOCK } from './client';
import type { ClubCategory, ClubKind } from './discover';

export const NAME_MAX = 100;
export const DEPARTMENT_MAX = 150;
export const INTERESTS_MAX = 500;
export const STUDY_YEARS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const; // 0 = prep year (hazırlık)
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024; // FR-21: 10 MB, same as the backend

// GET /users/me -> 200 {user} (backend/api/routes/users.py, User.to_dict)
export type UserProfile = {
  id: number;
  email: string;
  name: string;
  verified: boolean;
  is_admin: boolean;
  department: string | null;
  // 0 is the prep year
  study_year: number | null;
  // One text; commas separate the interests
  interests: string | null;
  photo_url: string | null;
  created_at: string | null;
};

// GET /users/<id> -> 200 {user} (FR-22): public fields only, plus whether it is the viewer
export type PublicUser = Pick<UserProfile, 'id' | 'name' | 'department' | 'study_year' | 'interests' | 'photo_url'> & {
  is_own_profile: boolean;
};

// PATCH /users/me -> 200 {user} (FR-21)
export type ProfileChanges = {
  name?: string;
  department?: string | null;
  study_year?: number | null;
  interests?: string | null;
  photo_url?: string;
  photo_public_id?: string | null;
  remove_photo?: boolean;
};

export type PickedPhoto = {
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  // Provided by expo-image-picker on web
  file?: File;
};

export type ClubCard = {
  id: number;
  name: string;
  kind: ClubKind;
  category: ClubCategory;
  logo_url: string | null;
};

// GET /users/me/clubs -> 200 (FR-48): clubs the user is a member of (with role),
// clubs they follow, and their join requests that are still waiting
export type MyClubs = {
  memberships: { club: ClubCard; role: 'captain' | 'manager' | 'member'; joined_at: string | null }[];
  following: { club: ClubCard; followed_at: string | null }[];
  pending_requests: { request_id: number; status: 'pending'; created_at: string | null; club: ClubCard }[];
};

type UploadSignature = {
  cloud_name: string;
  api_key: string;
  timestamp: number;
  signature: string;
  folder: string;
  allowed_formats: string[];
  max_bytes: number;
  upload_url: string;
};

const delay = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

let mockProfile: UserProfile = {
  id: 1,
  email: 'mock.user@itu.edu.tr',
  name: 'Mock User',
  verified: true,
  is_admin: false,
  department: 'Computer Engineering',
  study_year: 3,
  interests: 'AI, robotics, photography',
  photo_url: null,
  created_at: '2026-10-15T10:00:00Z',
};

const MOCK_CLUBS: MyClubs = {
  memberships: [
    {
      club: { id: 1, name: 'İTÜ Yapay Zeka Kulübü', kind: 'club', category: 'technology', logo_url: null },
      role: 'captain',
      joined_at: '2026-10-15T10:00:00Z',
    },
  ],
  following: [
    {
      club: { id: 2, name: 'ITU Robotics Team', kind: 'project_team', category: 'engineering', logo_url: null },
      followed_at: '2026-10-20T10:00:00Z',
    },
  ],
  pending_requests: [],
};

// A 200 answer that is not the expected JSON (for example a Wi-Fi log in page, or a wrong
// EXPO_PUBLIC_API_URL) becomes an error message instead of crashing the screen
const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

const EXT_TO_MIME: Record<string, (typeof PHOTO_TYPES)[number]> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const MIME_TO_EXT: Record<(typeof PHOTO_TYPES)[number], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function resolvePhotoMimeType(photo: PickedPhoto): string | null {
  const direct = (photo.mimeType || photo.file?.type || '').trim().toLowerCase();
  if (direct) return direct === 'image/jpg' ? 'image/jpeg' : direct;

  const dataMatch = /^data:(image\/[a-z0-9.+-]+);/i.exec(photo.uri);
  if (dataMatch) {
    const mime = dataMatch[1].toLowerCase();
    return mime === 'image/jpg' ? 'image/jpeg' : mime;
  }

  const nameOrUri = (photo.fileName || photo.uri).split('?')[0].split('#')[0];
  const ext = nameOrUri.split('.').pop()?.toLowerCase() ?? '';
  return EXT_TO_MIME[ext] ?? null;
}

// Checks format and file size locally before requesting an upload signature (FR-21)
export function validatePickedPhoto(photo: PickedPhoto): string | null {
  const mime = resolvePhotoMimeType(photo);
  if (!mime || !(PHOTO_TYPES as readonly string[]).includes(mime)) {
    return 'Use a JPG, PNG or WebP image.';
  }
  const size = photo.fileSize ?? photo.file?.size ?? null;
  if (typeof size === 'number' && size > PHOTO_MAX_BYTES) {
    return 'The photo must be 10 MB or smaller.';
  }
  return null;
}

export async function fetchMyProfile(): Promise<UserProfile> {
  if (USE_MOCK) {
    await delay();
    return mockProfile;
  }
  const data = await request<{ user?: UserProfile }>('/users/me');
  if (typeof data?.user?.name !== 'string') throw new ApiError(502, UNEXPECTED_ANSWER);
  return data.user;
}

export async function updateMyProfile(changes: ProfileChanges): Promise<UserProfile> {
  if (USE_MOCK) {
    await delay();
    const { remove_photo, photo_public_id: _ignored, ...rest } = changes;
    mockProfile = { ...mockProfile, ...rest, ...(remove_photo ? { photo_url: null } : {}) };
    return mockProfile;
  }
  const data = await request<{ user?: UserProfile }>('/users/me', { method: 'PATCH', body: changes });
  if (typeof data?.user?.name !== 'string') throw new ApiError(502, UNEXPECTED_ANSWER);
  return data.user;
}

export async function fetchMyClubs(): Promise<MyClubs> {
  if (USE_MOCK) {
    await delay();
    return MOCK_CLUBS;
  }
  const data = await request<Partial<MyClubs>>('/users/me/clubs');
  const { memberships, following, pending_requests } = data ?? {};
  if (!Array.isArray(memberships) || !Array.isArray(following) || !Array.isArray(pending_requests)) {
    throw new ApiError(502, UNEXPECTED_ANSWER);
  }
  return { memberships, following, pending_requests };
}

export async function fetchUserProfile(id: number): Promise<PublicUser> {
  if (USE_MOCK) {
    await delay();
    if (id === mockProfile.id) {
      return {
        id: mockProfile.id,
        name: mockProfile.name,
        department: mockProfile.department,
        study_year: mockProfile.study_year,
        interests: mockProfile.interests,
        photo_url: mockProfile.photo_url,
        is_own_profile: true,
      };
    }
    if (id > 50) throw new ApiError(404, 'User not found.');
    return {
      id,
      name: 'Another Student',
      department: 'Industrial Engineering',
      study_year: 2,
      interests: 'Music, Hiking',
      photo_url: null,
      is_own_profile: false,
    };
  }
  const data = await request<{ user?: PublicUser }>(`/users/${id}`);
  if (typeof data?.user?.name !== 'string' || typeof data?.user?.is_own_profile !== 'boolean') {
    throw new ApiError(502, UNEXPECTED_ANSWER);
  }
  return data.user;
}

// FR-21: uploads the picked photo straight to Cloudinary using a one-time signature from
// POST /uploads/sign, returning { url, publicId } for PATCH /users/me.
export async function uploadProfilePhoto(photo: PickedPhoto): Promise<{ url: string; publicId: string }> {
  const problem = validatePickedPhoto(photo);
  if (problem) throw new ApiError(400, problem);

  if (USE_MOCK) {
    await delay(500);
    return { url: photo.uri, publicId: 'mock' };
  }

  const sign = await request<Partial<UploadSignature>>('/uploads/sign', {
    method: 'POST',
    body: { purpose: 'profile_photo' },
  });
  if (
    typeof sign?.upload_url !== 'string' ||
    typeof sign?.api_key !== 'string' ||
    typeof sign?.timestamp !== 'number' ||
    typeof sign?.signature !== 'string' ||
    typeof sign?.folder !== 'string' ||
    !Array.isArray(sign?.allowed_formats)
  ) {
    throw new ApiError(502, UNEXPECTED_ANSWER);
  }

  const mime = resolvePhotoMimeType(photo) as (typeof PHOTO_TYPES)[number];
  const fallbackName = `profile.${MIME_TO_EXT[mime]}`;
  const form = new FormData();
  if (photo.file) {
    form.append('file', photo.file);
  } else {
    form.append('file', {
      uri: photo.uri,
      name: photo.fileName || fallbackName,
      type: mime,
    } as unknown as Blob);
  }
  form.append('api_key', sign.api_key);
  form.append('timestamp', String(sign.timestamp));
  form.append('signature', sign.signature);
  form.append('folder', sign.folder);
  form.append('allowed_formats', sign.allowed_formats.join(','));

  let response: Response;
  try {
    response = await fetch(sign.upload_url, { method: 'POST', body: form });
  } catch {
    throw new ApiError(0, 'Could not upload the photo. Check your connection and try again.');
  }
  const data = (await response.json().catch(() => ({}))) as { secure_url?: unknown; public_id?: unknown };
  if (!response.ok || typeof data.secure_url !== 'string' || typeof data.public_id !== 'string') {
    throw new ApiError(response.status || 502, 'The photo could not be uploaded. Try another image.');
  }
  return { url: data.secure_url, publicId: data.public_id };
}
