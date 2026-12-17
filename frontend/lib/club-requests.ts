// Asking for a new club or project team, and the administrator's side of it (WBS-6.2, 7.2).
// Endpoints of the Flask API (backend/api/routes/club_requests.py, admin.py):
//   POST /club-requests {name, kind, category, description, contact_info, proof_url, proof_public_id, proof_size_bytes}
//                                               -> 201 {club_request}  409 if an approved club has the name (FR-24)
//   GET  /club-requests/mine                    -> 200 {requests}      newest first (FR-26)
//   GET  /club-requests/<id>/proof              -> 200 {proof_signed_url, expires_in}   requester and administrators;
//                                                  the link works for 5 minutes, so it is asked for on a click (FR-25)
// Administrators only, everyone else gets 403:
//   GET  /admin/club-requests?status=pending    -> 200 {requests}      oldest first, same names marked (FR-27)
//   POST /admin/club-requests/<id>/approve      -> 200                 409 if an approved club has the name (FR-28)
//   POST /admin/club-requests/<id>/reject {reason} -> 200              a reason is required (FR-29)
//   GET  /admin/clubs                           -> 200 {clubs}         approved clubs with their Captain
//   POST /admin/clubs/<id>/captain {new_captain_id} -> 200             a current member only (FR-30, FR-31)

import { request, unexpectedAnswer } from "./api";
import type { ClubCard, ClubCategory, ClubKind } from "./profile";
import type { UploadedFile } from "./uploads";

export const CLUB_NAME_MAX = 150;
export const REJECTION_REASON_MAX = 500;

export type RequestStatus = "pending" | "approved" | "rejected";

export type ClubRequest = {
  id: number; // also the id of the club once the request is approved: the request becomes the club
  name: string;
  kind: ClubKind;
  category: ClubCategory;
  description: string | null;
  contact_info: string | null;
  status: RequestStatus;
  rejection_reason: string | null;
  created_at: string | null;
  reviewed_at: string | null;
};

export type AdminClubRequest = ClubRequest & {
  requester: {
    id: number;
    name: string;
    email: string;
    department: string | null;
    study_year: number | null;
    photo_url: string | null;
  } | null;
  has_proof: boolean;
  has_duplicate_pending_name: boolean;
};

export type AdminClub = ClubCard & {
  member_count: number;
  captain: { user_id: number; name: string; email: string } | null;
  created_at: string | null;
};

export type ClubRequestInput = {
  name: string;
  kind: ClubKind;
  category: ClubCategory;
  description: string | null;
  contact_info: string | null;
  proof: UploadedFile;
};

export async function createClubRequest(token: string, { proof, ...input }: ClubRequestInput): Promise<ClubRequest> {
  const body = {
    ...input,
    proof_url: proof.url,
    proof_public_id: proof.publicId,
    ...(proof.bytes ? { proof_size_bytes: proof.bytes } : {}),
  };
  const data = await request<{ club_request?: ClubRequest }>("/club-requests", { method: "POST", body, token });
  if (typeof data.club_request?.name !== "string") unexpectedAnswer();
  return data.club_request;
}

export async function getMyClubRequests(token: string): Promise<ClubRequest[]> {
  const { requests } = await request<{ requests?: ClubRequest[] }>("/club-requests/mine", { token });
  if (!Array.isArray(requests)) unexpectedAnswer();
  return requests;
}

export async function getProofLink(token: string, requestId: number): Promise<string> {
  const { proof_signed_url: url } = await request<{ proof_signed_url?: unknown }>(`/club-requests/${requestId}/proof`, { token });
  if (typeof url !== "string" || !url.startsWith("https://")) unexpectedAnswer();
  return url;
}

export async function getPendingClubRequests(token: string): Promise<AdminClubRequest[]> {
  const { requests } = await request<{ requests?: AdminClubRequest[] }>("/admin/club-requests?status=pending", { token });
  if (!Array.isArray(requests)) unexpectedAnswer();
  return requests;
}

export const approveClubRequest = (token: string, requestId: number) =>
  request(`/admin/club-requests/${requestId}/approve`, { method: "POST", token });

export const rejectClubRequest = (token: string, requestId: number, reason: string) =>
  request(`/admin/club-requests/${requestId}/reject`, { method: "POST", body: { reason }, token });

export async function getAdminClubs(token: string): Promise<AdminClub[]> {
  const { clubs } = await request<{ clubs?: AdminClub[] }>("/admin/clubs", { token });
  if (!Array.isArray(clubs)) unexpectedAnswer();
  return clubs;
}

export const changeClubCaptain = (token: string, clubId: number, newCaptainId: number) =>
  request(`/admin/clubs/${clubId}/captain`, { method: "POST", body: { new_captain_id: newCaptainId }, token });
