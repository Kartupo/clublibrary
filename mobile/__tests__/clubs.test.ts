import {
  canManageClub,
  canRemoveMember,
  createClubRequest,
  decideJoinRequest,
  fetchClub,
  fetchJoinRequests,
  fetchMyClubRequests,
  handOverCaptain,
  isClubMember,
  leaveClub,
  logoProblem,
  proofProblem,
  removeMember,
  requestToJoin,
  setMemberRole,
  updateClub,
  uploadClubLogo,
  uploadClubProof,
  type ClubDetail,
  type ClubPageEvent,
  type ClubRequest,
  type JoinRequest,
  type MemberRole,
} from '../src/api/clubs';
import { ApiError, setAccessToken } from '../src/api/client';
import type { MembershipRole } from '../src/api/discover';
import type { PickedFile } from '../src/api/uploads';

// src/api/clubs.ts against backend/api/routes/clubs.py, roles.py and club_requests.py
const API_URL = process.env.EXPO_PUBLIC_API_URL;
const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

const CLUB: ClubDetail = {
  id: 5,
  name: 'ITU Robotics Team',
  kind: 'project_team',
  category: 'engineering',
  description: 'Autonomous mobile robots.',
  logo_url: null,
  contact_info: 'robotics@itu.edu.tr',
  member_count: 2,
  my_role: 'captain',
  is_following: false,
  has_pending_membership_request: false,
  members: [
    { user_id: 7, name: 'Elif Yılmaz', photo_url: null, department: 'Computer Engineering', study_year: 3, role: 'captain', joined_at: '2026-10-15T10:00:00Z' },
    { user_id: 12, name: 'Can Demir', photo_url: null, department: null, study_year: null, role: 'member', joined_at: '2026-11-01T10:00:00Z' },
  ],
  upcoming_events: [],
  past_events: [],
};

const PAST_EVENTS: ClubPageEvent[] = [
  {
    id: 80,
    club_id: 5,
    title: 'Rover field test',
    event_type: 'meeting',
    starts_at: '2026-03-10T09:00:00Z',
    ends_at: '2026-03-10T12:00:00Z',
    location: 'Ayazağa campus',
    visibility: 'public',
    is_teaser: false,
    description: null,
  },
  // A non-member's teaser of a past member-only event: title, type and start only (FR-55)
  { id: 79, club_id: 5, title: 'Budget meeting', event_type: 'meeting', starts_at: '2025-11-20T15:00:00Z', visibility: 'members', is_teaser: true },
];

const JOIN_REQUEST: JoinRequest = {
  id: 31,
  user_id: 14,
  status: 'pending',
  created_at: '2026-12-01T08:00:00Z',
  user: { id: 14, name: 'Deniz Kaya', photo_url: null, department: 'Physics', study_year: 1 },
};

const CLUB_REQUEST: ClubRequest = {
  id: 40,
  name: 'ITU Sailing Club',
  kind: 'club',
  category: 'sports',
  description: null,
  contact_info: null,
  status: 'pending',
  rejection_reason: null,
  created_at: '2026-12-09T12:00:00Z',
  reviewed_at: null,
};

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  setAccessToken('saved-token');
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

// The one request the call made: method, path below the API URL, and JSON body
function sentRequest() {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [input, init] = fetchMock.mock.calls[0];
  return {
    method: init?.method,
    path: String(input).replace(API_URL ?? '', ''),
    body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    headers: init?.headers as Record<string, string>,
  };
}

// The error a call fails with; fails the test when the call succeeds instead
function errorOf(call: Promise<unknown>): Promise<unknown> {
  return call.then(
    (value) => {
      throw new Error(`Expected the call to fail, but it returned ${JSON.stringify(value)}`);
    },
    (error: unknown) => error,
  );
}

async function expectUnexpectedAnswer(call: Promise<unknown>) {
  const error = await errorOf(call);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 502, message: UNEXPECTED_ANSWER });
}

describe('fetchClub (FR-41)', () => {
  it('returns the club of GET /clubs/<id>, asked for with the session token', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { club: CLUB }));

    await expect(fetchClub(5)).resolves.toEqual(CLUB);

    expect(sentRequest()).toMatchObject({ method: 'GET', path: '/clubs/5', body: undefined });
    expect(sentRequest().headers).toMatchObject({ Authorization: 'Bearer saved-token' });
  });

  it('passes the past events of the club on, newest first as sent', async () => {
    const club = { ...CLUB, past_events: PAST_EVENTS };
    fetchMock.mockResolvedValue(jsonResponse(200, { club }));

    const result = await fetchClub(5);

    expect(result.past_events).toEqual(PAST_EVENTS);
    expect(result).toEqual(club);
  });

  it.each<[string, unknown]>([
    ['leaves past_events out', undefined],
    ['sends past_events as null', null],
    ['sends past_events that are not a list', { id: 80 }],
  ])('fills in no past events when an older API %s', async (_case, pastEvents) => {
    const { past_events: _omitted, ...withoutPast } = CLUB;
    const body = pastEvents === undefined ? withoutPast : { ...withoutPast, past_events: pastEvents };
    fetchMock.mockResolvedValue(jsonResponse(200, { club: body }));

    const result = await fetchClub(5);

    expect(result.past_events).toEqual([]);
    expect(result).toEqual({ ...CLUB, past_events: [] });
  });

  it.each<[string, unknown]>([
    ['no club', {}],
    ['a club without a name', { club: { ...CLUB, name: undefined } }],
    ['members that are not a list', { club: { ...CLUB, members: null } }],
    ['no upcoming_events', { club: { ...CLUB, upcoming_events: undefined } }],
    ['the club without the {club} wrapper', CLUB],
  ])('throws ApiError 502 for a 200 with %s (NFR-15)', async (_case, body) => {
    fetchMock.mockResolvedValue(jsonResponse(200, body));

    await expectUnexpectedAnswer(fetchClub(5));
  });

  it('passes a 404 for a club that is not approved on with its message', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, { error: 'Club not found.' }));

    await expect(fetchClub(99)).rejects.toMatchObject({ status: 404, message: 'Club not found.' });
  });
});

describe('updateClub (FR-42)', () => {
  it('PATCHes only the given changes to /clubs/<id>', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { club: { ...CLUB, description: null } }));

    await updateClub(5, { description: null, logo_url: 'https://res.cloudinary.com/x/logo.png', logo_public_id: 'clublibrary/logos/x' });

    expect(sentRequest()).toMatchObject({
      method: 'PATCH',
      path: '/clubs/5',
      body: { description: null, logo_url: 'https://res.cloudinary.com/x/logo.png', logo_public_id: 'clublibrary/logos/x' },
    });
  });

  it('sends remove_logo to take the logo away', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { club: CLUB }));

    await updateClub(5, { remove_logo: true });

    expect(sentRequest().body).toEqual({ remove_logo: true });
  });

  it('throws ApiError 502 when the answer has no club name', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'ok' }));

    await expectUnexpectedAnswer(updateClub(5, { contact_info: null }));
  });
});

describe('membership requests (FR-43 to FR-45)', () => {
  it('asks to join with POST /clubs/<id>/membership-requests and no body', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { membership_request: { id: 31 } }));

    await requestToJoin(5);

    expect(sentRequest()).toMatchObject({ method: 'POST', path: '/clubs/5/membership-requests', body: undefined });
  });

  it('passes the 409 of a second pending request on with its message (FR-44)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { error: 'You already have a pending membership request for this club.' }));

    await expect(requestToJoin(5)).rejects.toMatchObject({
      status: 409,
      message: 'You already have a pending membership request for this club.',
    });
  });

  it('lists the pending requests of GET /clubs/<id>/membership-requests', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { club_id: 5, requests: [JOIN_REQUEST] }));

    await expect(fetchJoinRequests(5)).resolves.toEqual([JOIN_REQUEST]);

    expect(sentRequest()).toMatchObject({ method: 'GET', path: '/clubs/5/membership-requests' });
  });

  it('throws ApiError 502 when the requests are not a list', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { club_id: 5 }));

    await expectUnexpectedAnswer(fetchJoinRequests(5));
  });

  it.each(['approve', 'reject'] as const)('decides with POST /clubs/<id>/membership-requests/<request>/%s', async (decision) => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'done' }));

    await decideJoinRequest(5, 31, decision);

    expect(sentRequest()).toMatchObject({ method: 'POST', path: `/clubs/5/membership-requests/31/${decision}`, body: undefined });
  });
});

describe('leaving, removing and roles (FR-37, FR-38, FR-46, FR-47)', () => {
  it('leaves with POST /clubs/<id>/leave', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'You have left the club.' }));

    await leaveClub(5);

    expect(sentRequest()).toMatchObject({ method: 'POST', path: '/clubs/5/leave' });
  });

  it("passes the server's reason on when the Captain tries to leave", async () => {
    const reason = 'You must hand over the Captain role to another member before leaving the club.';
    fetchMock.mockResolvedValue(jsonResponse(400, { error: reason }));

    await expect(leaveClub(5)).rejects.toMatchObject({ status: 400, message: reason });
  });

  it('removes a member with DELETE /clubs/<id>/members/<user>', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'Member removed from the club.' }));

    await removeMember(5, 12);

    expect(sentRequest()).toMatchObject({ method: 'DELETE', path: '/clubs/5/members/12' });
  });

  it.each(['manager', 'member'] as const)('sets the role %s with PATCH /clubs/<id>/members/<user>/role', async (role) => {
    fetchMock.mockResolvedValue(jsonResponse(200, { membership: { user_id: 12, role } }));

    await setMemberRole(5, 12, role);

    expect(sentRequest()).toMatchObject({ method: 'PATCH', path: '/clubs/5/members/12/role', body: { role } });
  });

  it('hands the Captain role over with POST /clubs/<id>/captain-handover and the new captain id', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { captain_id: 12, previous_captain_id: 7 }));

    await handOverCaptain(5, 12);

    expect(sentRequest()).toMatchObject({ method: 'POST', path: '/clubs/5/captain-handover', body: { new_captain_id: 12 } });
  });
});

describe('who may do what in a club (FR-40, FR-47)', () => {
  it.each<[MembershipRole | null | undefined, boolean, boolean]>([
    ['captain', true, true],
    ['manager', true, true],
    ['member', false, true],
    ['student', false, false],
    ['admin', false, false],
    [null, false, false],
    [undefined, false, false],
  ])('role %s: manages the club %s, is a member %s', (role, manages, member) => {
    expect(canManageClub(role)).toBe(manages);
    expect(isClubMember(role)).toBe(member);
  });

  it.each<[MembershipRole, MemberRole, boolean]>([
    ['captain', 'member', true],
    ['captain', 'manager', true],
    ['captain', 'captain', false],
    ['manager', 'member', true],
    ['manager', 'manager', false],
    ['manager', 'captain', false],
    ['member', 'member', false],
    ['student', 'member', false],
    ['admin', 'member', false],
  ])('a %s removing a %s: %s', (viewer, target, allowed) => {
    expect(canRemoveMember(viewer, target)).toBe(allowed);
  });
});

describe('proof and logo files (FR-23, FR-24, FR-42)', () => {
  const file = (mimeType: string, size: number | null): PickedFile => ({ uri: 'file:///cache/f', name: 'f', mimeType, size });
  const TEN_MB = 10 * 1024 * 1024;

  it.each<[string, PickedFile, string | null]>([
    ['a PDF', file('application/pdf', 1000), null],
    ['a JPEG', file('image/jpeg', TEN_MB), null],
    ['a PNG of unknown size', file('image/png', null), null],
    ['a Word file', file('application/msword', 1000), 'The proof must be a PDF, JPEG or PNG file.'],
    ['a WebP', file('image/webp', 1000), 'The proof must be a PDF, JPEG or PNG file.'],
    ['a PDF over 10 MB', file('application/pdf', TEN_MB + 1), 'The proof is 10 MB. Choose a file of at most 10 MB.'],
  ])('proof: %s', (_case, picked, problem) => {
    expect(proofProblem(picked)).toBe(problem);
  });

  it.each<[string, PickedFile, string | null]>([
    ['a WebP', file('image/webp', 1000), null],
    ['a GIF', file('image/gif', 1000), 'Choose a JPEG, PNG or WebP image.'],
    ['a PNG of 12 MB', file('image/png', 12 * 1024 * 1024), 'The logo is 12 MB. Choose an image of at most 10 MB.'],
  ])('logo: %s', (_case, picked, problem) => {
    expect(logoProblem(picked)).toBe(problem);
  });

  it('refuses a wrong proof or logo before asking for an upload signature', async () => {
    const proofError = await errorOf(uploadClubProof(file('application/zip', 1000)));
    const logoError = await errorOf(uploadClubLogo(file('image/png', TEN_MB + 1)));

    expect(proofError).toBeInstanceOf(ApiError);
    expect(proofError).toMatchObject({ status: 400, message: 'The proof must be a PDF, JPEG or PNG file.' });
    expect(logoError).toMatchObject({ status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('club requests (FR-23 to FR-26)', () => {
  const UPLOADED = { url: 'https://res.cloudinary.com/clublibrary/raw/authenticated/proofs/a.pdf', publicId: 'clublibrary/proofs/a', format: 'pdf', bytes: 245760 };

  it('sends the request with the uploaded proof to POST /club-requests', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { club_request: CLUB_REQUEST }));

    await expect(
      createClubRequest({
        name: 'ITU Sailing Club',
        kind: 'club',
        category: 'sports',
        description: 'Sailing on the Bosphorus.',
        contact_info: null,
        proof: UPLOADED,
      }),
    ).resolves.toEqual(CLUB_REQUEST);

    expect(sentRequest()).toMatchObject({
      method: 'POST',
      path: '/club-requests',
      body: {
        name: 'ITU Sailing Club',
        kind: 'club',
        category: 'sports',
        description: 'Sailing on the Bosphorus.',
        contact_info: null,
        proof_url: UPLOADED.url,
        proof_public_id: 'clublibrary/proofs/a',
        proof_size_bytes: 245760,
      },
    });
  });

  it('leaves proof_size_bytes out when the upload did not report a size', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { club_request: CLUB_REQUEST }));

    await createClubRequest({ name: 'X', kind: 'club', category: 'other', description: null, contact_info: null, proof: { ...UPLOADED, bytes: null } });

    expect(sentRequest().body).not.toHaveProperty('proof_size_bytes');
  });

  it('passes the 409 for the name of an approved club on (FR-24)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { error: 'An approved club or project team with this name already exists.' }));

    await expect(
      createClubRequest({ name: 'ITU Robotics Team', kind: 'project_team', category: 'engineering', description: null, contact_info: null, proof: UPLOADED }),
    ).rejects.toMatchObject({ status: 409, message: 'An approved club or project team with this name already exists.' });
  });

  it('throws ApiError 502 when the answer has no club_request', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { id: 40 }));

    await expectUnexpectedAnswer(
      createClubRequest({ name: 'X', kind: 'club', category: 'other', description: null, contact_info: null, proof: UPLOADED }),
    );
  });

  it("lists the user's own requests from GET /club-requests/mine", async () => {
    const rejected: ClubRequest = { ...CLUB_REQUEST, id: 41, status: 'rejected', rejection_reason: 'Duplicate of an existing club.' };
    fetchMock.mockResolvedValue(jsonResponse(200, { requests: [CLUB_REQUEST, rejected] }));

    await expect(fetchMyClubRequests()).resolves.toEqual([CLUB_REQUEST, rejected]);

    expect(sentRequest()).toMatchObject({ method: 'GET', path: '/club-requests/mine' });
  });

  it('throws ApiError 502 when the list is missing', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { club_requests: [] }));

    await expectUnexpectedAnswer(fetchMyClubRequests());
  });
});
