// Club page calls for the web app (WBS-9.2, WBS-10.2, WBS-11.2).
// Endpoints of the Flask clubs API (backend/api/routes/clubs.py, follows.py, roles.py):
//   GET    /clubs/<id>                                   -> 200 {club}  profile, members, upcoming and past events,
//                                                           my_role, is_following, has_pending_membership_request
//   PATCH  /clubs/<id>   {description?, contact_info?, logo_url?, logo_public_id?, remove_logo?}
//                                                        -> 200 {club}  Captain and Managers (FR-42)
//   GET    /clubs/<id>/my-role                           -> 200 {role}  the same words as my_role above
//   POST   /clubs/<id>/follow                            -> 201/200     students only (FR-49)
//   DELETE /clubs/<id>/follow                            -> 200
//   POST   /clubs/<id>/membership-requests               -> 201         409 if already a member or waiting (FR-43, FR-44)
//   GET    /clubs/<id>/membership-requests               -> 200 {requests}  Captain and Managers (FR-45)
//   POST   /clubs/<id>/membership-requests/<rid>/approve -> 200
//   POST   /clubs/<id>/membership-requests/<rid>/reject  -> 200
//   POST   /clubs/<id>/leave                             -> 200         400 for the Captain (FR-46)
//   DELETE /clubs/<id>/members/<uid>                     -> 200         Managers remove Members only (FR-47)
//   PATCH  /clubs/<id>/members/<uid>/role {role}         -> 200         Captain only, member <-> manager (FR-37)
//   POST   /clubs/<id>/captain-handover {new_captain_id} -> 200         Captain only (FR-38)
// A 404 means the club does not exist or is not approved yet; 403 means no permission.

import { ApiError, request, unexpectedAnswer } from "./api";
import type { EventType } from "./events";
import type { ClubCategory, ClubKind, MembershipRole } from "./profile";
import { uploadFile } from "./uploads";

export const DESCRIPTION_MAX = 5000;
export const CONTACT_MAX = 255;

export type ClubMember = {
  user_id: number;
  name: string;
  photo_url: string | null;
  department: string | null;
  study_year: number | null;
  role?: MembershipRole; // left out when the member hides their role (T-05, FR-80)
  joined_at: string | null;
};

export type ClubEvent = {
  id: number;
  title: string;
  event_type: EventType;
  starts_at: string;
  visibility: "public" | "members";
  is_teaser: boolean; // member-only event seen by a non-member: only title, type and time
  description?: string | null;
  ends_at?: string | null;
  location?: string | null;
};

export type ClubDetail = {
  id: number;
  name: string;
  kind: ClubKind;
  category: ClubCategory;
  description: string | null;
  logo_url: string | null;
  contact_info: string | null;
  created_at: string | null;
  member_count: number; // hidden members included
  hidden_member_count?: number; // how many of them are not in `members`; missing on older API versions
  my_role: MembershipRole | "student" | "admin"; // "student" = not a member
  is_following: boolean;
  has_pending_membership_request: boolean;
  members: ClubMember[];
  upcoming_events: ClubEvent[];
  past_events?: ClubEvent[]; // newest first; missing on older API versions
};

export type JoinRequest = {
  id: number;
  user_id: number;
  created_at: string | null;
  user: { id: number; name: string; department: string | null; study_year: number | null; photo_url: string | null };
};

const base = (id: number) => `/clubs/${id}`;

export async function getClub(token: string, id: number) {
  const { club } = await request<{ club?: ClubDetail }>(base(id), { token });
  if (typeof club?.name !== "string" || !Array.isArray(club.members) || !Array.isArray(club.upcoming_events)) unexpectedAnswer();
  return club;
}

// For a page that shows something of the club, but not the club itself: a post, an event
export async function getMyClubRole(token: string, id: number): Promise<ClubDetail["my_role"]> {
  const { role } = await request<{ role?: ClubDetail["my_role"] }>(`${base(id)}/my-role`, { token });
  if (typeof role !== "string") unexpectedAnswer();
  return role;
}

// The same for a page that only needs the role for its menu: it shows without it too
export async function roleIn(token: string, clubId: number): Promise<ClubDetail["my_role"]> {
  try {
    return await getMyClubRole(token, clubId);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) throw err;
    return "student";
  }
}

export type ClubChanges = {
  description?: string | null;
  contact_info?: string | null;
  logo_url?: string;
  logo_public_id?: string;
  remove_logo?: true;
};

// FR-42: JPEG, PNG or WebP, at most 10 MB. The address is then saved with updateClub.
export const uploadClubLogo = (token: string, file: File) => uploadFile(token, "club_logo", file);

// What the Captain and Managers may do with a club (T-08)
export const canManage = (role: ClubDetail["my_role"]) => role === "captain" || role === "manager";

export async function updateClub(token: string, id: number, changes: ClubChanges) {
  return request<{ club: Partial<ClubDetail> }>(base(id), { method: "PATCH", body: changes, token });
}

export const followClub = (token: string, id: number) => request(`${base(id)}/follow`, { method: "POST", token });
export const unfollowClub = (token: string, id: number) => request(`${base(id)}/follow`, { method: "DELETE", token });
export const requestToJoin = (token: string, id: number) => request(`${base(id)}/membership-requests`, { method: "POST", token });
export const leaveClub = (token: string, id: number) => request(`${base(id)}/leave`, { method: "POST", token });

export async function getJoinRequests(token: string, id: number) {
  const { requests } = await request<{ requests?: JoinRequest[] }>(`${base(id)}/membership-requests`, { token });
  if (!Array.isArray(requests)) unexpectedAnswer();
  return requests;
}

export const decideJoinRequest = (token: string, id: number, requestId: number, decision: "approve" | "reject") =>
  request(`${base(id)}/membership-requests/${requestId}/${decision}`, { method: "POST", token });

export const removeMember = (token: string, id: number, userId: number) =>
  request(`${base(id)}/members/${userId}`, { method: "DELETE", token });

export const setMemberRole = (token: string, id: number, userId: number, role: "member" | "manager") =>
  request(`${base(id)}/members/${userId}/role`, { method: "PATCH", body: { role }, token });

export const handOverCaptain = (token: string, id: number, newCaptainId: number) =>
  request(`${base(id)}/captain-handover`, { method: "POST", body: { new_captain_id: newCaptainId }, token });
