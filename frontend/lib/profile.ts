// Profile calls for the web app (WBS-5.2, FR-20..22, FR-48).
// Endpoints of the Flask users API (backend/api/routes/users.py, WBS-5.1):
//   GET   /users/me                (Bearer) -> 200 {user}            own profile, all fields
//   PATCH /users/me                (Bearer) {name?, department?, study_year?, interests?,
//                                            photo_url?, photo_public_id?, remove_photo?, club_visibility?}
//                                           -> 200 {user}            400 with a message if a field is wrong
//   GET   /users/me/clubs          (Bearer) -> 200 {memberships, following, pending_requests}
//   GET   /users/<id>              (Bearer) -> 200 {user}            public fields only (FR-22), 404 if not found;
//                                           user.clubs / user.clubs_hidden are already filtered by the
//                                           owner's club_visibility on the server (T-05)
//   POST  /uploads/sign            (Bearer) {purpose: "profile_photo"}
//                                           -> 200 signed Cloudinary upload values, 503 if uploads are not set up
// A 401 means the session ended (logged out elsewhere, or the 7-day token expired).

import { ApiError, request, USE_MOCK } from "./api";
import type { ClubVisibility, User } from "./auth";

export type { ClubVisibility };

export const NAME_MAX = 100;
export const DEPARTMENT_MAX = 150;
export const INTERESTS_MAX = 500;
export const STUDY_YEARS = [0, 1, 2, 3, 4, 5, 6, 7, 8]; // 0 = prep year (hazırlık)

export type ClubKind = "club" | "project_team";
export type ClubCategory =
  | "technology" | "engineering" | "science" | "arts" | "music" | "sports"
  | "culture" | "social" | "career" | "entrepreneurship" | "other";
export type MembershipRole = "member" | "manager" | "captain";

export type ClubCard = {
  id: number;
  name: string;
  kind: ClubKind;
  category: ClubCategory;
  logo_url: string | null;
};

export type MyClubs = {
  memberships: { club: ClubCard; role: MembershipRole; joined_at: string | null }[];
  following: { club: ClubCard; followed_at: string | null }[];
  pending_requests: { request_id: number; status: string; created_at: string | null; club: ClubCard }[];
};

// A club on someone's profile; `role` is missing when the owner shows clubs only
export type ProfileClub = ClubCard & { role?: MembershipRole };

export type PublicUser = Pick<User, "id" | "name" | "department" | "study_year" | "interests" | "photo_url"> & {
  is_own_profile: boolean;
  // null with clubs_hidden = true when the owner keeps their clubs private
  clubs: ProfileClub[] | null;
  clubs_hidden: boolean;
};

export type ProfileChanges = {
  name?: string;
  department?: string | null;
  study_year?: number | null;
  interests?: string | null;
  photo_url?: string;
  photo_public_id?: string | null;
  remove_photo?: boolean;
  club_visibility?: ClubVisibility;
};

// The "Visible to others" line on your own profile
export const CLUB_VISIBILITY_LABEL: Record<ClubVisibility, string> = {
  clubs_and_roles: "clubs and roles",
  clubs_only: "clubs only",
  hidden: "hidden",
};

// The two switches of the edit form map to one setting, so roles can never be
// shown while the clubs are hidden.
export function clubVisibilityFrom(showClubs: boolean, showRoles: boolean): ClubVisibility {
  if (!showClubs) return "hidden";
  return showRoles ? "clubs_and_roles" : "clubs_only";
}

// ---- mock data (NEXT_PUBLIC_USE_MOCK=true) ----
const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));
let mockUser: User = {
  id: 1,
  email: "test@itu.edu.tr",
  name: "Test Student",
  verified: true,
  is_admin: false,
  department: "Computer Engineering",
  study_year: 3,
  interests: "Robotics, Photography, Volleyball",
  photo_url: null,
  club_visibility: "clubs_and_roles",
  created_at: null,
};
const mockClubs: MyClubs = {
  memberships: [
    { club: { id: 1, name: "ITU ACM", kind: "club", category: "technology", logo_url: null }, role: "captain", joined_at: "2024-10-01T10:00:00Z" },
    { club: { id: 2, name: "Solar car team", kind: "project_team", category: "engineering", logo_url: null }, role: "member", joined_at: "2025-03-01T10:00:00Z" },
  ],
  following: [
    { club: { id: 3, name: "Tennis", kind: "club", category: "sports", logo_url: null }, followed_at: null },
    { club: { id: 4, name: "Art club", kind: "club", category: "arts", logo_url: null }, followed_at: null },
  ],
  pending_requests: [
    { request_id: 1, status: "pending", created_at: null, club: { id: 5, name: "ATA UAV team", kind: "project_team", category: "engineering", logo_url: null } },
  ],
};

export async function getMe(token: string): Promise<User> {
  if (USE_MOCK) {
    await delay();
    return mockUser;
  }
  return (await request<{ user: User }>("/users/me", { token })).user;
}

export async function updateMe(token: string, changes: ProfileChanges): Promise<User> {
  if (USE_MOCK) {
    await delay();
    const { remove_photo, ...rest } = changes;
    delete rest.photo_public_id;
    mockUser = { ...mockUser, ...rest, ...(remove_photo ? { photo_url: null } : {}) };
    return mockUser;
  }
  return (await request<{ user: User }>("/users/me", { method: "PATCH", body: changes, token })).user;
}

export async function getMyClubs(token: string): Promise<MyClubs> {
  if (USE_MOCK) {
    await delay();
    return mockClubs;
  }
  return request<MyClubs>("/users/me/clubs", { token });
}

export async function getUser(token: string, id: number): Promise<PublicUser> {
  if (USE_MOCK) {
    await delay();
    if (id === mockUser.id) {
      const clubs = mockClubs.memberships.map(({ club, role }) => ({ ...club, role }));
      return { ...mockUser, is_own_profile: true, clubs, clubs_hidden: false };
    }
    if (id > 50) throw new ApiError(404, "User not found.");
    // Mock ids show the three settings: 2 clubs and roles, 3 clubs only, 4 hidden
    const clubs: PublicUser["clubs"] =
      id === 4 ? null
        : id === 3 ? [{ id: 3, name: "Tennis", kind: "club", category: "sports", logo_url: null }]
          : [{ id: 3, name: "Tennis", kind: "club", category: "sports", logo_url: null, role: "manager" }];
    return { id, name: "Another Student", department: "Industrial Engineering", study_year: 2, interests: "Music, Hiking", photo_url: null, is_own_profile: false, clubs, clubs_hidden: clubs === null };
  }
  const user = (await request<{ user: PublicUser }>(`/users/${id}`, { token })).user;
  // A missing or odd clubs field (e.g. an API without T-05 yet) counts as private, as on mobile
  const clubs = Array.isArray(user.clubs) ? user.clubs : null;
  return { ...user, clubs, clubs_hidden: clubs === null || user.clubs_hidden === true };
}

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

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024; // FR-21: 10 MB, same as the backend

// FR-21: the photo goes straight from the browser to Cloudinary with a one-time
// signature from our backend, then the backend saves its address with PATCH /users/me.
export async function uploadProfilePhoto(token: string, file: File): Promise<{ url: string; publicId: string }> {
  if (!PHOTO_TYPES.includes(file.type)) throw new ApiError(400, "Use a JPG, PNG or WebP image.");
  if (file.size > PHOTO_MAX_BYTES) throw new ApiError(400, "The photo must be 10 MB or smaller.");
  if (USE_MOCK) {
    await delay(700);
    return { url: URL.createObjectURL(file), publicId: "mock" };
  }

  const sign = await request<UploadSignature>("/uploads/sign", {
    method: "POST",
    body: { purpose: "profile_photo" },
    token,
  });
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sign.api_key);
  form.append("timestamp", String(sign.timestamp));
  form.append("signature", sign.signature);
  form.append("folder", sign.folder);
  form.append("allowed_formats", sign.allowed_formats.join(","));

  let response: Response;
  try {
    response = await fetch(sign.upload_url, { method: "POST", body: form });
  } catch {
    throw new ApiError(0, "Could not upload the photo. Check your connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.secure_url) {
    throw new ApiError(response.status, "The photo could not be uploaded. Try another image.");
  }
  return { url: data.secure_url as string, publicId: data.public_id as string };
}
