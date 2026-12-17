import { ApiError, request } from './client';
import type { ClubCategory, ClubKind, EventType, MembershipRole } from './discover';
import { megabytes, signUpload, uploadFile, type PickedFile, type UploadedFile } from './uploads';

// Club page, membership, roles and club requests (backend/api/routes/clubs.py, roles.py,
// club_requests.py). Every reply is checked, so a wrong answer becomes a message, not a crash.

export type MemberRole = 'captain' | 'manager' | 'member';

export type ClubMember = {
  user_id: number;
  name: string;
  photo_url: string | null;
  department: string | null;
  study_year: number | null;
  // Left out when the member shows their clubs without roles (T-05, FR-80). The Captain, the
  // Managers and the member themselves always get it.
  role?: MemberRole;
  // Sent only to those who see this member although others do not
  hidden_from_others?: boolean;
  joined_at: string | null;
};

// Upcoming or past event on the club page. Non-members get only a teaser of a member-only
// event: title, type and start (FR-55), with is_teaser true and no other fields.
export type ClubPageEvent = {
  id: number;
  club_id: number;
  title: string;
  event_type: EventType;
  starts_at: string;
  visibility: 'public' | 'members';
  is_teaser: boolean;
  description?: string | null;
  ends_at?: string | null;
  location?: string;
};

export type ClubDetail = {
  id: number;
  name: string;
  kind: ClubKind;
  category: ClubCategory;
  description: string | null;
  logo_url: string | null;
  contact_info: string | null;
  member_count: number;
  // How many of them keep their clubs private and are not in `members`; missing on older API versions
  hidden_member_count?: number;
  // student: not a member; admin: Platform Administrator
  my_role: MembershipRole;
  is_following: boolean;
  has_pending_membership_request: boolean;
  members: ClubMember[];
  upcoming_events: ClubPageEvent[];
  // Newest first, same teaser rule; an older API leaves it out, so fetchClub fills in []
  past_events: ClubPageEvent[];
};

export type JoinRequest = {
  id: number;
  user_id: number;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string | null;
  user: { id: number; name: string; photo_url: string | null; department: string | null; study_year: number | null };
};

export type ClubRequest = {
  // Also the id of the club once the request is approved: the request becomes the club
  id: number;
  name: string;
  kind: ClubKind;
  category: ClubCategory;
  description: string | null;
  contact_info: string | null;
  status: 'pending' | 'approved' | 'rejected';
  rejection_reason: string | null;
  created_at: string | null;
  reviewed_at: string | null;
};

export const CLUB_NAME_MAX = 150;
export const CLUB_DESCRIPTION_MAX = 5000;
export const CLUB_CONTACT_MAX = 255;
// FR-23, FR-24: the proof is a PDF, JPEG or PNG of at most 10 MB
export const PROOF_MAX_BYTES = 10 * 1024 * 1024;
export const PROOF_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
// FR-42: logos are JPEG, PNG or WebP, at most 10 MB
export const LOGO_MAX_BYTES = 10 * 1024 * 1024;
export const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

function unexpected(): never {
  throw new ApiError(502, UNEXPECTED_ANSWER);
}

export function canManageClub(role: MembershipRole | null | undefined) {
  return role === 'captain' || role === 'manager';
}

export function isClubMember(role: MembershipRole | null | undefined) {
  return role === 'captain' || role === 'manager' || role === 'member';
}

// FR-47: Captains and Managers remove Members; only the Captain removes a Manager; nobody removes the Captain.
export function canRemoveMember(viewer: MembershipRole, target: MemberRole | undefined) {
  if (target === 'captain') return false;
  if (viewer === 'captain') return true;
  return viewer === 'manager' && target === 'member';
}

export async function fetchClub(clubId: number): Promise<ClubDetail> {
  const data = await request<{ club?: Partial<ClubDetail> }>(`/clubs/${clubId}`);
  const club = data?.club;
  if (typeof club?.name !== 'string' || !Array.isArray(club.members) || !Array.isArray(club.upcoming_events)) {
    unexpected();
  }
  return { ...club, past_events: Array.isArray(club.past_events) ? club.past_events : [] } as ClubDetail;
}

export type ClubChanges = {
  description?: string | null;
  contact_info?: string | null;
  logo_url?: string;
  logo_public_id?: string;
  remove_logo?: true;
};

// FR-42: description, contact information and logo (Captain and Managers)
export async function updateClub(clubId: number, changes: ClubChanges) {
  const data = await request<{ club?: { name?: unknown } }>(`/clubs/${clubId}`, { method: 'PATCH', body: changes });
  if (typeof data?.club?.name !== 'string') unexpected();
}

export function logoProblem(file: PickedFile): string | null {
  if (!(LOGO_TYPES as readonly string[]).includes(file.mimeType)) return 'Choose a JPEG, PNG or WebP image.';
  if (file.size !== null && file.size > LOGO_MAX_BYTES) {
    return `The logo is ${megabytes(file.size)}. Choose an image of at most 10 MB.`;
  }
  return null;
}

export async function uploadClubLogo(file: PickedFile): Promise<UploadedFile> {
  const problem = logoProblem(file);
  if (problem) throw new ApiError(400, problem);
  return uploadFile(file, await signUpload('club_logo'));
}

// FR-43: a Student asks to join
export async function requestToJoin(clubId: number) {
  await request(`/clubs/${clubId}/membership-requests`, { method: 'POST' });
}

// FR-45: the pending requests, for the Captain and Managers
export async function fetchJoinRequests(clubId: number): Promise<JoinRequest[]> {
  const data = await request<{ requests?: unknown }>(`/clubs/${clubId}/membership-requests`);
  if (!Array.isArray(data?.requests)) unexpected();
  return data.requests as JoinRequest[];
}

export async function decideJoinRequest(clubId: number, requestId: number, decision: 'approve' | 'reject') {
  await request(`/clubs/${clubId}/membership-requests/${requestId}/${decision}`, { method: 'POST' });
}

// FR-46: Members and Managers leave; the Captain hands over the role first
export async function leaveClub(clubId: number) {
  await request(`/clubs/${clubId}/leave`, { method: 'POST' });
}

// FR-47
export async function removeMember(clubId: number, userId: number) {
  await request(`/clubs/${clubId}/members/${userId}`, { method: 'DELETE' });
}

// FR-37: the Captain makes a Member a Manager, or a Manager a Member again
export async function setMemberRole(clubId: number, userId: number, role: 'manager' | 'member') {
  await request(`/clubs/${clubId}/members/${userId}/role`, { method: 'PATCH', body: { role } });
}

// FR-38: the Captain hands the role over and becomes a Member in the same change
export async function handOverCaptain(clubId: number, newCaptainId: number) {
  await request(`/clubs/${clubId}/captain-handover`, { method: 'POST', body: { new_captain_id: newCaptainId } });
}

export function proofProblem(file: PickedFile): string | null {
  if (!(PROOF_TYPES as readonly string[]).includes(file.mimeType)) return 'The proof must be a PDF, JPEG or PNG file.';
  if (file.size !== null && file.size > PROOF_MAX_BYTES) {
    return `The proof is ${megabytes(file.size)}. Choose a file of at most 10 MB.`;
  }
  return null;
}

export async function uploadClubProof(file: PickedFile, onProgress?: (fraction: number) => void): Promise<UploadedFile> {
  const problem = proofProblem(file);
  if (problem) throw new ApiError(400, problem);
  return uploadFile(file, await signUpload('club_proof'), onProgress);
}

export type ClubRequestInput = {
  name: string;
  kind: ClubKind;
  category: ClubCategory;
  description: string | null;
  contact_info: string | null;
  proof: UploadedFile;
};

// FR-23: a new club or project team waits for a Platform Administrator
export async function createClubRequest(input: ClubRequestInput): Promise<ClubRequest> {
  const data = await request<{ club_request?: Partial<ClubRequest> }>('/club-requests', {
    method: 'POST',
    body: {
      name: input.name,
      kind: input.kind,
      category: input.category,
      description: input.description,
      contact_info: input.contact_info,
      proof_url: input.proof.url,
      proof_public_id: input.proof.publicId,
      ...(input.proof.bytes ? { proof_size_bytes: input.proof.bytes } : {}),
    },
  });
  if (typeof data?.club_request?.name !== 'string') unexpected();
  return data.club_request as ClubRequest;
}

// FR-26: every request of the user with its status and, when rejected, the reason
export async function fetchMyClubRequests(): Promise<ClubRequest[]> {
  const data = await request<{ requests?: unknown }>('/club-requests/mine');
  if (!Array.isArray(data?.requests)) unexpected();
  return data.requests as ClubRequest[];
}
