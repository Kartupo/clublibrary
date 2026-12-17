import { ApiError, setAccessToken } from '../src/api/client';
import {
  clubVisibilityFrom,
  fetchMyClubs,
  fetchMyProfile,
  fetchUserProfile,
  PHOTO_MAX_BYTES,
  updateMyProfile,
  uploadProfilePhoto,
  validatePickedPhoto,
  type ClubCard,
  type ClubVisibility,
  type MyClubs,
  type PublicUser,
  type UserProfile,
} from '../src/api/users';

// src/api/users.ts checks the shape of a 200 answer before a screen uses it, so an answer that
// is not the expected JSON (a Wi-Fi log in page, a wrong EXPO_PUBLIC_API_URL) becomes a readable
// error instead of a crash (NFR-15)
const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';
const API_URL = process.env.EXPO_PUBLIC_API_URL;

// Shaped like the backend answers (backend/api/routes/users.py, User.to_dict)
const PROFILE: UserProfile = {
  id: 7,
  email: 'elif.yilmaz@itu.edu.tr',
  name: 'Elif Yılmaz',
  verified: true,
  is_admin: false,
  department: 'Computer Engineering',
  study_year: 3,
  interests: 'AI, robotics',
  photo_url: null,
  club_visibility: 'clubs_and_roles',
  created_at: '2026-10-15T10:00:00Z',
};

const club = (id: number, name: string, kind: ClubCard['kind'] = 'club'): ClubCard => ({
  id,
  name,
  kind,
  category: 'technology',
  logo_url: null,
});

const MY_CLUBS: MyClubs = {
  memberships: [{ club: club(1, 'İTÜ Yapay Zeka Kulübü'), role: 'captain', joined_at: '2026-10-15T10:00:00Z' }],
  following: [{ club: club(2, 'ITU Robotics Team', 'project_team'), followed_at: '2026-10-20T10:00:00Z' }],
  pending_requests: [
    { request_id: 31, status: 'pending', created_at: '2026-12-01T08:00:00Z', club: club(4, 'ITU Sailing Club') },
  ],
};

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

// An answer whose body is not JSON, e.g. the log in page of a Wi-Fi network
function notJsonResponse(status: number): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    json: async (): Promise<unknown> => {
      throw new SyntaxError('JSON Parse error: Unexpected character: <');
    },
  } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  // client.ts keeps the token in memory between tests of this file
  setAccessToken(null);
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

// The error a call fails with; fails the test when the call succeeds instead
function errorOf(call: Promise<unknown>): Promise<unknown> {
  return call.then(
    (value) => {
      throw new Error(`Expected the call to fail, but it returned ${JSON.stringify(value)}`);
    },
    (error: unknown) => error,
  );
}

describe('fetchMyProfile (FR-20)', () => {
  it('returns the user of GET /users/me unchanged, asked for with the session token', async () => {
    setAccessToken('saved-token');
    fetchMock.mockResolvedValue(jsonResponse(200, { user: PROFILE }));

    await expect(fetchMyProfile()).resolves.toEqual(PROFILE);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/users/me`,
      expect.objectContaining({ method: 'GET', headers: expect.objectContaining({ Authorization: 'Bearer saved-token' }) }),
    );
  });

  it.each<[string, () => Response]>([
    ['an empty object', () => jsonResponse(200, {})],
    ['null', () => jsonResponse(200, null)],
    ['user: null', () => jsonResponse(200, { user: null })],
    ['a user without a name', () => jsonResponse(200, { user: { id: 7, email: 'elif.yilmaz@itu.edu.tr' } })],
    ['a user whose name is not text', () => jsonResponse(200, { user: { ...PROFILE, name: null } })],
    ['the user without the {user} wrapper', () => jsonResponse(200, PROFILE)],
    ['a body that is not JSON', () => notJsonResponse(200)],
  ])('throws ApiError 502 "unexpected answer" for a 200 with %s (NFR-15)', async (_case, response) => {
    fetchMock.mockResolvedValue(response());

    const error = await errorOf(fetchMyProfile());

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, message: UNEXPECTED_ANSWER });
  });

  it('passes an error answer on with its own status and message', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, { error: 'Your session has ended. Please log in again.' }));

    const error = await errorOf(fetchMyProfile());

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, message: 'Your session has ended. Please log in again.' });
  });
});

describe('fetchMyClubs (FR-48)', () => {
  it.each<[string, MyClubs]>([
    ['memberships, followed clubs and waiting requests', MY_CLUBS],
    ['three empty lists', { memberships: [], following: [], pending_requests: [] }],
  ])('returns %s of GET /users/me/clubs unchanged, asked for with the session token', async (_case, clubs) => {
    setAccessToken('saved-token');
    fetchMock.mockResolvedValue(jsonResponse(200, clubs));

    await expect(fetchMyClubs()).resolves.toEqual(clubs);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/users/me/clubs`,
      expect.objectContaining({ method: 'GET', headers: expect.objectContaining({ Authorization: 'Bearer saved-token' }) }),
    );
  });

  it.each<[string, () => Response]>([
    ['an empty object', () => jsonResponse(200, {})],
    ['null', () => jsonResponse(200, null)],
    ['only memberships', () => jsonResponse(200, { memberships: [] })],
    ['memberships and following but no pending_requests', () => jsonResponse(200, { memberships: [], following: [] })],
    ['pending_requests: null', () => jsonResponse(200, { ...MY_CLUBS, pending_requests: null })],
    ['memberships that are not a list', () => jsonResponse(200, { ...MY_CLUBS, memberships: { count: 1 } })],
    ['a body that is not JSON', () => notJsonResponse(200)],
  ])('throws ApiError 502 "unexpected answer" for a 200 with %s (NFR-15)', async (_case, response) => {
    fetchMock.mockResolvedValue(response());

    const error = await errorOf(fetchMyClubs());

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, message: UNEXPECTED_ANSWER });
  });

  it('passes an error answer on with its own status and message', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, { error: 'Internal server error.' }));

    const error = await errorOf(fetchMyClubs());

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 500, message: 'Internal server error.' });
  });
});

describe('updateMyProfile (FR-21)', () => {
  it('sends PATCH /users/me with only the given changes and returns the updated user', async () => {
    setAccessToken('saved-token');
    const updated = { ...PROFILE, name: 'Elif Demir', study_year: 4 };
    fetchMock.mockResolvedValue(jsonResponse(200, { user: updated }));

    await expect(updateMyProfile({ name: 'Elif Demir', study_year: 4 })).resolves.toEqual(updated);

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/users/me`,
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({ Authorization: 'Bearer saved-token' }),
        body: JSON.stringify({ name: 'Elif Demir', study_year: 4 }),
      }),
    );
  });

  it('throws ApiError 502 "unexpected answer" when PATCH returns an invalid body', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));

    await expect(errorOf(updateMyProfile({ name: 'Elif Demir' }))).resolves.toMatchObject({
      status: 502,
      message: UNEXPECTED_ANSWER,
    });
  });

  it('sends club_visibility in PATCH /users/me and returns the saved setting (T-05, FR-80)', async () => {
    setAccessToken('saved-token');
    const updated: UserProfile = { ...PROFILE, club_visibility: 'hidden' };
    fetchMock.mockResolvedValue(jsonResponse(200, { user: updated }));

    await expect(updateMyProfile({ club_visibility: 'hidden' })).resolves.toEqual(updated);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/users/me`,
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({ Authorization: 'Bearer saved-token' }),
        body: JSON.stringify({ club_visibility: 'hidden' }),
      }),
    );
  });
});

describe('clubVisibilityFrom (T-05, FR-80)', () => {
  // The two switches of Edit profile make one setting: roles can never show while clubs are hidden
  it.each<[boolean, boolean, ClubVisibility]>([
    [false, false, 'hidden'],
    [false, true, 'hidden'],
    [true, false, 'clubs_only'],
    [true, true, 'clubs_and_roles'],
  ])('maps show clubs %s and show roles %s to "%s"', (showClubs, showRoles, expected) => {
    expect(clubVisibilityFrom(showClubs, showRoles)).toBe(expected);
  });
});

describe('fetchUserProfile (FR-22)', () => {
  const PUBLIC_USER: PublicUser = {
    id: 12,
    name: 'Can Demir',
    department: 'Industrial Engineering',
    study_year: 2,
    interests: 'Music, Hiking',
    photo_url: null,
    is_own_profile: false,
    clubs: [{ ...club(1, 'İTÜ Yapay Zeka Kulübü'), role: 'captain' }],
    clubs_hidden: false,
  };

  it('returns the public user of GET /users/<id>', async () => {
    setAccessToken('saved-token');
    fetchMock.mockResolvedValue(jsonResponse(200, { user: PUBLIC_USER }));

    await expect(fetchUserProfile(12)).resolves.toEqual(PUBLIC_USER);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/users/12`,
      expect.objectContaining({ method: 'GET', headers: expect.objectContaining({ Authorization: 'Bearer saved-token' }) }),
    );
  });

  it.each<[string, () => Response]>([
    ['an empty object', () => jsonResponse(200, {})],
    ['missing is_own_profile flag', () => jsonResponse(200, { user: { id: 12, name: 'Can Demir' } })],
    ['non-JSON body', () => notJsonResponse(200)],
  ])('throws ApiError 502 for %s', async (_case, response) => {
    fetchMock.mockResolvedValue(response());

    await expect(errorOf(fetchUserProfile(12))).resolves.toMatchObject({
      status: 502,
      message: UNEXPECTED_ANSWER,
    });
  });
});

// GET /users/<id> filters the clubs by the owner's club_visibility on the server
// (backend/api/services/profile_service.py, visible_clubs_for); the app only passes them on,
// and never guesses clubs it was not sent.
describe('fetchUserProfile clubs (T-05, FR-80)', () => {
  const PUBLIC_FIELDS = {
    id: 12,
    name: 'Can Demir',
    department: 'Industrial Engineering',
    study_year: 2,
    interests: 'Music, Hiking',
    photo_url: null,
    is_own_profile: false,
  };
  const AI_CLUB = club(1, 'İTÜ Yapay Zeka Kulübü');
  const ROBOTICS = club(2, 'ITU Robotics Team', 'project_team');

  it('passes on each club with its role when the owner shows clubs and roles', async () => {
    const user: PublicUser = {
      ...PUBLIC_FIELDS,
      clubs: [
        { ...AI_CLUB, role: 'captain' },
        { ...ROBOTICS, role: 'member' },
      ],
      clubs_hidden: false,
    };
    fetchMock.mockResolvedValue(jsonResponse(200, { user }));

    const profile = await fetchUserProfile(12);

    expect(profile).toEqual(user);
    expect(profile.clubs?.map((item) => item.role)).toEqual(['captain', 'member']);
  });

  it('passes on the clubs without a role key when the owner shows clubs only', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { user: { ...PUBLIC_FIELDS, clubs: [AI_CLUB, ROBOTICS], clubs_hidden: false } }),
    );

    const profile = await fetchUserProfile(12);

    expect(profile.clubs).toEqual([AI_CLUB, ROBOTICS]);
    expect(profile.clubs_hidden).toBe(false);
    for (const item of profile.clubs ?? []) {
      expect(item).not.toHaveProperty('role');
    }
  });

  it('returns clubs null and clubs_hidden true when the owner hides their clubs', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: { ...PUBLIC_FIELDS, clubs: null, clubs_hidden: true } }));

    await expect(fetchUserProfile(12)).resolves.toEqual({ ...PUBLIC_FIELDS, clubs: null, clubs_hidden: true });
  });

  it('returns an empty list, not hidden, for a user who is in no club', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: { ...PUBLIC_FIELDS, clubs: [], clubs_hidden: false } }));

    await expect(fetchUserProfile(12)).resolves.toEqual({ ...PUBLIC_FIELDS, clubs: [], clubs_hidden: false });
  });

  it('treats a list without a clubs_hidden flag as visible', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: { ...PUBLIC_FIELDS, clubs: [AI_CLUB] } }));

    await expect(fetchUserProfile(12)).resolves.toEqual({ ...PUBLIC_FIELDS, clubs: [AI_CLUB], clubs_hidden: false });
  });

  it('keeps the clubs private when the server says clubs_hidden even if a list came with it', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: { ...PUBLIC_FIELDS, clubs: [], clubs_hidden: true } }));

    await expect(fetchUserProfile(12)).resolves.toMatchObject({ clubs_hidden: true });
  });

  it.each<[string, Record<string, unknown>]>([
    ['no clubs field at all', {}],
    ['clubs: null without clubs_hidden', { clubs: null }],
    ['clubs: null with clubs_hidden false', { clubs: null, clubs_hidden: false }],
    ['clubs as text', { clubs: 'İTÜ Yapay Zeka Kulübü', clubs_hidden: false }],
    ['clubs as an object', { clubs: { 0: AI_CLUB }, clubs_hidden: false }],
    ['clubs as a number', { clubs: 2, clubs_hidden: false }],
  ])('treats %s as private: clubs null and clubs_hidden true', async (_case, clubFields) => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: { ...PUBLIC_FIELDS, ...clubFields } }));

    await expect(fetchUserProfile(12)).resolves.toEqual({ ...PUBLIC_FIELDS, clubs: null, clubs_hidden: true });
  });
});

describe('validatePickedPhoto & uploadProfilePhoto (FR-21)', () => {
  const SIGNATURE = {
    cloud_name: 'clublibrary',
    api_key: 'key-123',
    timestamp: 1765324800,
    signature: 'sig-abc',
    folder: 'clublibrary/profiles',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    max_bytes: PHOTO_MAX_BYTES,
    upload_url: 'https://api.cloudinary.com/v1_1/clublibrary/image/upload',
  };

  it('rejects unsupported formats and oversized files locally without calling the server', async () => {
    expect(validatePickedPhoto({ uri: 'file:///photo.gif', mimeType: 'image/gif' })).toBe(
      'Use a JPG, PNG or WebP image.',
    );
    expect(
      validatePickedPhoto({ uri: 'file:///photo.jpg', mimeType: 'image/jpeg', fileSize: PHOTO_MAX_BYTES + 1 }),
    ).toBe('The photo must be 10 MB or smaller.');

    await expect(errorOf(uploadProfilePhoto({ uri: 'file:///photo.gif', mimeType: 'image/gif' }))).resolves.toMatchObject(
      { status: 400, message: 'Use a JPG, PNG or WebP image.' },
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requests a signature from POST /uploads/sign and uploads directly to Cloudinary', async () => {
    setAccessToken('saved-token');
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, SIGNATURE))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          secure_url: 'https://res.cloudinary.com/clublibrary/image/upload/v1/profiles/u7.jpg',
          public_id: 'clublibrary/profiles/u7',
        }),
      );

    await expect(
      uploadProfilePhoto({ uri: 'file:///avatar.png', mimeType: 'image/png', fileName: 'avatar.png', fileSize: 4096 }),
    ).resolves.toEqual({
      url: 'https://res.cloudinary.com/clublibrary/image/upload/v1/profiles/u7.jpg',
      publicId: 'clublibrary/profiles/u7',
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${API_URL}/uploads/sign`);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(SIGNATURE.upload_url);
  });

  it('returns a readable message when Cloudinary upload fails', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, SIGNATURE))
      .mockResolvedValueOnce(jsonResponse(400, { error: { message: 'Invalid signature' } }));

    await expect(
      errorOf(uploadProfilePhoto({ uri: 'file:///avatar.jpg', mimeType: 'image/jpeg' })),
    ).resolves.toMatchObject({
      status: 400,
      message: 'The photo could not be uploaded. Try another image.',
    });
  });
});
