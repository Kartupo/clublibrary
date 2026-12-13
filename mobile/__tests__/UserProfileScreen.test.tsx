import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import type { ClubCard, PublicUser } from '../src/api/users';
import UserProfileScreen from '../src/screens/UserProfileScreen';
import { colors, tagColors } from '../src/theme';

const STUDENT: PublicUser = {
  id: 12,
  name: 'Can Demir',
  department: 'Industrial Engineering',
  study_year: 2,
  interests: 'Music, Hiking',
  photo_url: null,
  is_own_profile: false,
  clubs: [],
  clubs_hidden: false,
};

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

async function renderUserProfile(
  userId: number,
  overrides?: Partial<{ onOwnProfile: jest.Mock; onSessionEnded: jest.Mock; onBack: jest.Mock; onOpenClub: jest.Mock }>,
) {
  const onOwnProfile = overrides?.onOwnProfile ?? jest.fn();
  const onSessionEnded = overrides?.onSessionEnded ?? jest.fn();
  const onBack = overrides?.onBack ?? jest.fn();
  // Left out unless a test gives one, so the cards are not buttons by default
  const onOpenClub = overrides?.onOpenClub;
  await render(
    <UserProfileScreen
      userId={userId}
      onOwnProfile={onOwnProfile}
      onSessionEnded={onSessionEnded}
      onBack={onBack}
      onOpenClub={onOpenClub}
    />,
  );
  return { onOwnProfile, onSessionEnded, onBack, onOpenClub };
}

describe('UserProfileScreen (FR-22, WBS-5.2)', () => {
  it('shows only public profile fields with no Edit profile or Log out actions', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: STUDENT }));

    await renderUserProfile(12);

    expect(await screen.findByRole('header', { name: 'Can Demir' })).toBeOnTheScreen();
    expect(screen.getByText('Industrial Engineering, 2nd year')).toBeOnTheScreen();
    expect(screen.getByLabelText('Interests: Music, Hiking')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
    expect(screen.queryByRole('header', { name: 'My clubs' })).toBeNull();
  });

  it('outlines the interest tags in the tag colours by position, as on your own profile', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: STUDENT }));

    await renderUserProfile(12);

    const row = await screen.findByLabelText('Interests: Music, Hiking');
    expect(within(row).getByText('Music').parent).toHaveStyle({ borderColor: tagColors[0] });
    expect(within(row).getByText('Hiking').parent).toHaveStyle({ borderColor: tagColors[1] });
    expect(within(row).getByText('Hiking')).toHaveStyle({ color: colors.text });
  });

  it('calls onOwnProfile when the server marks the profile as your own', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: { ...STUDENT, id: 7, is_own_profile: true } }));

    const { onOwnProfile } = await renderUserProfile(7);

    await waitFor(() => expect(onOwnProfile).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('header', { name: 'Can Demir' })).toBeNull();
  });

  it('shows "This profile does not exist." on 404 or an invalid user id without crashing', async () => {
    await renderUserProfile(Number.NaN);
    expect(screen.getByText('This profile does not exist.')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(jsonResponse(404, { error: 'User not found.' }));
    await renderUserProfile(999);
    expect(await screen.findByText('This profile does not exist.')).toBeOnTheScreen();
  });

  it('ends the session on 401 and lets the user retry on transient errors', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { error: 'Your session has ended. Please log in again.' }));
    const { onSessionEnded } = await renderUserProfile(12);
    await waitFor(() =>
      expect(onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'),
    );

    fetchMock
      .mockResolvedValueOnce(jsonResponse(500, { error: 'Server busy.' }))
      .mockResolvedValueOnce(jsonResponse(200, { user: STUDENT }));
    await renderUserProfile(12);

    expect(await screen.findByText('Server busy.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('header', { name: 'Can Demir' })).toBeOnTheScreen();
  });
});

// The server sends only what the owner's club_visibility allows (T-05): clubs with roles,
// clubs without a role key, or clubs null with clubs_hidden true
describe('UserProfileScreen clubs (T-05, FR-80)', () => {
  const club = (id: number, name: string, category: ClubCard['category'], kind: ClubCard['kind'] = 'club'): ClubCard => ({
    id,
    name,
    kind,
    category,
    logo_url: null,
  });
  const AI_CLUB = club(1, 'İTÜ Yapay Zeka Kulübü', 'technology');
  const ROBOTICS = club(2, 'ITU Robotics Team', 'engineering', 'project_team');
  const TENNIS = club(3, 'ITU Tennis Club', 'sports');

  const WITH_ROLES: PublicUser = {
    ...STUDENT,
    clubs: [
      { ...AI_CLUB, role: 'captain' },
      { ...ROBOTICS, role: 'manager' },
      { ...TENNIS, role: 'member' },
    ],
    clubs_hidden: false,
  };
  const CLUBS_ONLY: PublicUser = { ...STUDENT, clubs: [AI_CLUB, ROBOTICS, TENNIS], clubs_hidden: false };
  const HIDDEN: PublicUser = { ...STUDENT, clubs: null, clubs_hidden: true };

  const PRIVATE = 'This user keeps their clubs private';
  const NO_CLUBS = 'Not a member of any club yet';
  const ROLE_LABELS = ['Captain', 'Manager', 'Member'];

  // Opens clubs like the app's route does, unless onOpenClub is null
  async function showProfile(user: unknown, onOpenClub: jest.Mock | null = jest.fn()) {
    fetchMock.mockResolvedValue(jsonResponse(200, { user }));
    const rendered = await renderUserProfile(12, { onOpenClub: onOpenClub ?? undefined });
    await screen.findByRole('header', { name: 'Can Demir' });
    return rendered;
  }

  it('shows each club with its role chip when the owner shows clubs and roles', async () => {
    await showProfile(WITH_ROLES);

    expect(screen.getByRole('header', { name: 'Clubs' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'İTÜ Yapay Zeka Kulübü, Club, Technology, Captain' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'ITU Robotics Team, Project team, Engineering, Manager' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'ITU Tennis Club, Club, Sports, Member' })).toBeOnTheScreen();
    for (const label of ROLE_LABELS) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expect(screen.getByText('Club · Technology')).toBeOnTheScreen();
    expect(screen.getByText('Project team · Engineering')).toBeOnTheScreen();
    expect(screen.getByText('Club · Sports')).toBeOnTheScreen();
    expect(screen.queryByText(PRIVATE)).toBeNull();
    expect(screen.queryByText(NO_CLUBS)).toBeNull();
  });

  it('shows the clubs with no role chip at all when the owner shows clubs only', async () => {
    await showProfile(CLUBS_ONLY);

    for (const [name, kind] of [
      ['İTÜ Yapay Zeka Kulübü', 'Club, Technology'],
      ['ITU Robotics Team', 'Project team, Engineering'],
      ['ITU Tennis Club', 'Club, Sports'],
    ]) {
      expect(screen.getByText(name)).toBeOnTheScreen();
      // Read out with no role after it
      expect(screen.getByRole('button', { name: `${name}, ${kind}` })).toBeOnTheScreen();
    }
    for (const label of ROLE_LABELS) {
      expect(screen.queryByText(label, { includeHiddenElements: true })).toBeNull();
    }
    expect(screen.queryByRole('button', { name: /, (Captain|Manager|Member)$/ })).toBeNull();
    expect(screen.queryByText(PRIVATE)).toBeNull();
    expect(screen.queryByText(NO_CLUBS)).toBeNull();
  });

  it('says the user keeps their clubs private when the owner hides them', async () => {
    await showProfile(HIDDEN);

    expect(screen.getByRole('header', { name: 'Clubs' })).toBeOnTheScreen();
    expect(screen.getByText(PRIVATE)).toBeOnTheScreen();
    expect(screen.queryByText(NO_CLUBS)).toBeNull();
    expect(screen.queryByText('İTÜ Yapay Zeka Kulübü')).toBeNull();
    for (const label of ROLE_LABELS) {
      expect(screen.queryByText(label, { includeHiddenElements: true })).toBeNull();
    }
  });

  it.each<[string, Record<string, unknown>]>([
    ['has no clubs field', { clubs: undefined, clubs_hidden: undefined }],
    ['sends clubs as text', { clubs: 'İTÜ Yapay Zeka Kulübü', clubs_hidden: false }],
  ])('treats the clubs as private, not as an empty list, when the server %s', async (_case, clubFields) => {
    await showProfile({ ...STUDENT, ...clubFields });

    expect(screen.getByText(PRIVATE)).toBeOnTheScreen();
    expect(screen.queryByText(NO_CLUBS)).toBeNull();
  });

  it('says the user is not in a club yet when the list is empty', async () => {
    await showProfile({ ...STUDENT, clubs: [], clubs_hidden: false });

    expect(screen.getByRole('header', { name: 'Clubs' })).toBeOnTheScreen();
    expect(screen.getByText(NO_CLUBS)).toBeOnTheScreen();
    expect(screen.queryByText(PRIVATE)).toBeNull();
  });

  it.each<[string, PublicUser, string, number]>([
    ['clubs and roles', WITH_ROLES, 'ITU Robotics Team, Project team, Engineering, Manager', 2],
    ['clubs only', CLUBS_ONLY, 'ITU Tennis Club, Club, Sports', 3],
  ])('opens the pressed club by its id when the owner shows %s', async (_case, user, cardName, clubId) => {
    const onOpenClub = jest.fn();
    await showProfile(user, onOpenClub);

    await fireEvent.press(screen.getByRole('button', { name: cardName }));

    expect(onOpenClub).toHaveBeenCalledTimes(1);
    expect(onOpenClub).toHaveBeenCalledWith(clubId);
  });

  it('shows the clubs as plain cards, not buttons, when there is no way to open a club', async () => {
    await showProfile(WITH_ROLES, null);

    expect(screen.getByText('İTÜ Yapay Zeka Kulübü')).toBeOnTheScreen();
    expect(screen.getByText('Captain')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /İTÜ Yapay Zeka Kulübü/ })).toBeNull();
  });
});
