import { act, fireEvent, render, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, ScrollView, StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';

import type { ClubCard, ClubVisibility, MyClubs, UserProfile } from '../src/api/users';
import { clubInitials } from '../src/display';
import ProfileScreen from '../src/screens/ProfileScreen';
import { categoryColors, colors } from '../src/theme';

// Shaped like the backend answers (backend/api/routes/users.py, User.to_dict)
const PROFILE: UserProfile = {
  id: 7,
  email: 'elif.yilmaz@itu.edu.tr',
  name: 'Elif Yılmaz',
  verified: true,
  is_admin: false,
  department: 'Computer Engineering',
  study_year: 3,
  interests: ' AI ,robotics,, photography ',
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
  memberships: [
    { club: club(1, 'İTÜ Yapay Zeka Kulübü'), role: 'captain', joined_at: '2026-10-15T10:00:00Z' },
    { club: club(3, 'ITU Chess Club'), role: 'member', joined_at: '2026-11-02T09:30:00Z' },
  ],
  following: [{ club: club(2, 'ITU Robotics Team', 'project_team'), followed_at: '2026-10-20T10:00:00Z' }],
  pending_requests: [],
};

const SESSION_ENDED = 'Your session has ended. Please log in again.';
const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

// No status text, like answers over HTTP/2, so client.ts has nothing to fall back on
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

type Handler = () => Promise<Response>;

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

// Answers each API path with its handler; any other request fails the test
function answer(routes: Record<string, Handler>) {
  fetchMock.mockImplementation(async (input) => {
    const path = String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '');
    const handler = routes[path];
    if (!handler) throw new Error(`Unexpected request in test: ${String(input)}`);
    return handler();
  });
}

const ok = (body: unknown): Handler => async () => jsonResponse(200, body);
const profileRoutes = (profile: UserProfile = PROFILE, clubs: MyClubs = MY_CLUBS) => ({
  '/users/me': ok({ user: profile }),
  '/users/me/clubs': ok(clubs),
});

// Answers the first request to a path with the first handler, the second with the second, ...
function inTurn(...handlers: Handler[]): Handler {
  let calls = 0;
  return () => {
    const handler = handlers[calls];
    calls += 1;
    if (!handler) throw new Error(`Request number ${calls} to this path was not expected`);
    return handler();
  };
}

// An answer that arrives only when the test releases it
function heldAnswer() {
  let release!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { handler: (): Promise<Response> => response, release };
}

function requestedPaths() {
  return fetchMock.mock.calls.map(([input, init]) => `${init?.method} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`);
}

const onLogout = jest.fn<Promise<void>, []>();
const onSessionEnded = jest.fn<void, [string]>();

beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  onLogout.mockResolvedValue(undefined);
});

function renderProfile() {
  return render(<ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} />);
}

// The screen's ScrollView, which the user pulls down to refresh
function scrollView(): TestInstance {
  const [view] = screen.container.queryAll((node) => node.type === 'RCTScrollView');
  if (!view) throw new Error('The screen has no ScrollView');
  return view;
}

const pullToRefresh = () => userEvent.pullToRefresh(scrollView());

// Whether the pull-to-refresh spinner is showing
function isRefreshing(): boolean {
  return scrollView().props.refreshControl.props.refreshing;
}

// Whether `upper` is drawn above `lower`: the screen is one column, so tree order is screen order
function isAbove(upper: TestInstance, lower: TestInstance) {
  const order = screen.container.queryAll(() => true);
  const [upperIndex, lowerIndex] = [order.indexOf(upper), order.indexOf(lower)];
  return upperIndex !== -1 && lowerIndex !== -1 && upperIndex < lowerIndex;
}

// Lets every waiting promise callback run (the mocked API answers without timers)
async function settle() {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

describe('ProfileScreen loading', () => {
  it('shows a busy skeleton card until the profile arrives', async () => {
    let releaseProfile!: () => void;
    const held = new Promise<void>((resolve) => {
      releaseProfile = resolve;
    });
    answer({
      '/users/me': async () => {
        await held;
        return jsonResponse(200, { user: PROFILE });
      },
      '/users/me/clubs': ok(MY_CLUBS),
    });

    await renderProfile();

    expect(screen.getByLabelText('Loading your profile')).toBeBusy();
    expect(screen.queryByRole('header', { name: 'Elif Yılmaz' })).toBeNull();
    // Log out works while the profile is still loading
    expect(screen.getByRole('button', { name: 'Log out' })).toBeEnabled();

    await act(async () => releaseProfile());

    expect(await screen.findByRole('header', { name: 'Elif Yılmaz' })).toBeOnTheScreen();
    expect(screen.queryByLabelText('Loading your profile')).toBeNull();
  });
});

describe('ProfileScreen profile card (FR-20, FR-48, WBS-5.2)', () => {
  it('shows name, department and year, interests, initials and club counts', async () => {
    answer(profileRoutes());

    await renderProfile();

    expect(await screen.findByRole('header', { name: 'Elif Yılmaz' })).toBeOnTheScreen();
    expect(screen.getByText('Computer Engineering, 3rd year')).toBeOnTheScreen();
    // Messy saved text becomes clean chips, read out as one list
    expect(screen.getByLabelText('Interests: AI, robotics, photography')).toBeOnTheScreen();
    for (const interest of ['AI', 'robotics', 'photography']) {
      expect(screen.getByText(interest)).toBeOnTheScreen();
    }
    // Each count in its own colour: clubs teal, following blue, waiting terracotta
    expect(within(screen.getByLabelText('2 clubs')).getByText('2')).toHaveStyle({ color: categoryColors.other });
    expect(within(screen.getByLabelText('1 following')).getByText('1')).toHaveStyle({ color: categoryColors.tech });
    // Nothing is waiting, so this one goes nowhere and is grey
    expect(within(screen.getByLabelText('0 waiting')).getByText('0')).toHaveStyle({ color: colors.text });
    // No photo: initials take its place, hidden from screen readers next to the name
    expect(screen.getByText('EY', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByText('EY')).toBeNull();

    expect(requestedPaths().sort()).toEqual(['GET /users/me', 'GET /users/me/clubs']);
  });

  it('shows the photo instead of the initials when the user has one', async () => {
    const photoUrl = 'https://res.cloudinary.com/clublibrary/image/upload/v1/users/7.jpg';
    answer(profileRoutes({ ...PROFILE, photo_url: photoUrl }));

    await renderProfile();
    await screen.findByRole('header', { name: 'Elif Yılmaz' });

    const photos = screen.container.queryAll((node) => node.type === 'Image' && node.props.source?.uri === photoUrl);
    expect(photos).toHaveLength(1);
    expect(screen.queryByText('EY', { includeHiddenElements: true })).toBeNull();
  });

  it('shows only what is filled in: prep year without a department, and no interests', async () => {
    answer(
      profileRoutes(
        { ...PROFILE, department: null, study_year: 0, interests: '  ' },
        { memberships: [], following: [], pending_requests: [] },
      ),
    );

    await renderProfile();
    await screen.findByRole('header', { name: 'Elif Yılmaz' });

    expect(screen.getByText('Prep year')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Interests:/)).toBeNull();
    expect(screen.getByLabelText('0 clubs')).toBeOnTheScreen();
    expect(screen.getByLabelText('0 following')).toBeOnTheScreen();
  });

  it('lists My clubs with role badges and expands Following when See all is pressed (FR-48)', async () => {
    const onOpenClub = jest.fn();
    answer(profileRoutes());

    await render(<ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} onOpenClub={onOpenClub} />);

    expect(await screen.findByRole('header', { name: 'My clubs' })).toBeOnTheScreen();
    expect(screen.getByText('İTÜ Yapay Zeka Kulübü')).toBeOnTheScreen();
    expect(screen.getByText('Captain')).toBeOnTheScreen();
    expect(screen.getAllByText('Club · Technology')).toHaveLength(2);
    expect(screen.getByText('ITU Chess Club')).toBeOnTheScreen();
    expect(screen.getByText('Member')).toBeOnTheScreen();
    // Edit profile is a button on the tab's header (app/(app)/(tabs)/profile.tsx), not on the card
    expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'İTÜ Yapay Zeka Kulübü, Club, Technology, Captain' }));
    expect(onOpenClub).toHaveBeenCalledWith(1);

    // Following summary expands to list each followed club
    expect(screen.getByRole('header', { name: 'Following 1 club' })).toBeOnTheScreen();
    const toggle = screen.getByRole('button', { name: 'See all followed clubs' });
    expect(toggle).not.toBeExpanded();

    await fireEvent.press(toggle);
    expect(screen.getByRole('button', { name: 'Hide followed clubs' })).toBeExpanded();
    expect(screen.getByText('Technology')).toBeOnTheScreen();
  });
});

describe('ProfileScreen counts', () => {
  const place = (element: TestInstance, y: number) => fireEvent(element, 'layout', { nativeEvent: { layout: { x: 0, y, width: 360, height: 200 } } });
  // The block that a list's title is in, which reports where it starts
  function blockOf(title: string): TestInstance {
    let node: TestInstance | null = screen.getByRole('header', { name: title });
    while (node && !node.props.onLayout) node = node.parent;
    if (!node) throw new Error(`Nothing measures ${title}`);
    return node;
  }

  it('go to their lists, and take a screen reader to the title', async () => {
    const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    const waiting = { request_id: 31, status: 'pending', created_at: null, club: MY_CLUBS.following[0].club } as const;
    answer(profileRoutes(PROFILE, { ...MY_CLUBS, pending_requests: [waiting] }));
    await render(<ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} />);
    await screen.findByRole('header', { name: 'My clubs' });
    await place(blockOf('My clubs'), 380);
    await place(blockOf('Following 1 club'), 700);
    await place(blockOf('1 request waiting'), 860);

    for (const [count, y] of [['2 clubs', 380], ['1 following', 700], ['1 waiting', 860]] as const) {
      scrollTo.mockClear();
      focus.mockClear();
      await fireEvent.press(screen.getByRole('button', { name: count }));
      expect(scrollTo).toHaveBeenCalledWith({ y, animated: true });
      expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
    }
  });

  it('is no button when nothing is waiting, and says "1 club" for one', async () => {
    answer(profileRoutes(PROFILE, { ...MY_CLUBS, memberships: MY_CLUBS.memberships.slice(0, 1) }));
    await render(<ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} />);

    expect(await screen.findByRole('button', { name: '1 club' })).toBeOnTheScreen();
    expect(screen.getByLabelText('0 waiting')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '0 waiting' })).toBeNull();
  });
});

describe('ProfileScreen club visibility pill (T-05, FR-80)', () => {
  const styleOf = (element: TestInstance) => StyleSheet.flatten(element.props.style) ?? {};

  it.each<[ClubVisibility, string, string]>([
    ['clubs_and_roles', 'Clubs and roles', colors.primary],
    ['clubs_only', 'Clubs only', colors.primary],
    ['hidden', 'Hidden', categoryColors.arts],
  ])('with club_visibility "%s" shows "%s" beside My clubs, and you still see your own roles', async (visibility, text, color) => {
    answer(profileRoutes({ ...PROFILE, club_visibility: visibility }));

    await render(
      <ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} onEditClubVisibility={jest.fn()} />,
    );

    const myClubs = await screen.findByRole('header', { name: 'My clubs' });
    const pill = screen.getByRole('button', { name: `Who can see my clubs: ${text}` });
    // In the title row: after the title, above the first club card
    expect(isAbove(myClubs, pill)).toBe(true);
    expect(isAbove(pill, screen.getByText('İTÜ Yapay Zeka Kulübü'))).toBe(true);
    // Text in the setting's colour, on a 12 % tint of it
    expect(within(pill).getByText(text)).toHaveStyle({ color });
    expect(pill).toHaveStyle({ backgroundColor: `${color}1F` });
    expect(screen.getAllByRole('button', { name: /^Who can see my clubs:/ })).toHaveLength(1);
    // The setting changes what others see, not your own profile: roles stay on your cards
    expect(screen.getByText('Captain')).toBeOnTheScreen();
    expect(screen.getByText('Member')).toBeOnTheScreen();
  });

  it('opens Edit profile at the setting when pressed, and is 48 px to touch although drawn smaller (NFR-13)', async () => {
    const onEditClubVisibility = jest.fn();
    answer(profileRoutes({ ...PROFILE, club_visibility: 'hidden' }));

    await render(
      <ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} onEditClubVisibility={onEditClubVisibility} />,
    );

    const pill = await screen.findByRole('button', { name: 'Who can see my clubs: Hidden' });
    expect(pill).toHaveProp('accessibilityHint', 'Opens Edit profile at this setting');
    const { top, bottom } = pill.props.hitSlop as Record<'top' | 'bottom', number>;
    expect(styleOf(pill).minHeight + top + bottom).toBeGreaterThanOrEqual(48);

    await fireEvent.press(pill);
    expect(onEditClubVisibility).toHaveBeenCalledTimes(1);
  });

  it('shows the setting without a button when there is nowhere to open it', async () => {
    answer(profileRoutes({ ...PROFILE, club_visibility: 'clubs_only' }));

    await renderProfile();
    await screen.findByRole('header', { name: 'My clubs' });

    expect(screen.getByLabelText('Who can see my clubs: Clubs only')).toBeOnTheScreen();
    expect(screen.getByText('Clubs only')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Who can see my clubs:/ })).toBeNull();
  });

  it('shows the pill even when you are not in a club yet', async () => {
    answer(
      profileRoutes({ ...PROFILE, club_visibility: 'clubs_only' }, { memberships: [], following: [], pending_requests: [] }),
    );

    await render(
      <ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} onEditClubVisibility={jest.fn()} />,
    );
    await screen.findByRole('header', { name: 'My clubs' });

    expect(screen.getByRole('button', { name: 'Who can see my clubs: Clubs only' })).toBeOnTheScreen();
  });

  it('shows no pill rather than a guess when the setting is unknown', async () => {
    answer(profileRoutes({ ...PROFILE, club_visibility: 'everyone' as unknown as ClubVisibility }));

    await render(
      <ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} onEditClubVisibility={jest.fn()} />,
    );
    await screen.findByRole('header', { name: 'My clubs' });

    expect(screen.queryByLabelText(/^Who can see my clubs:/)).toBeNull();
    expect(screen.getByText('İTÜ Yapay Zeka Kulübü')).toBeOnTheScreen();
  });
});

describe('ProfileScreen Find a club button', () => {
  const FIND = 'Find a club to join';

  it.each<[string, MyClubs]>([
    ['under your clubs', MY_CLUBS],
    ['when you are not in a club yet', { memberships: [], following: [], pending_requests: [] }],
  ])('is a terracotta button %s and opens Discover', async (_when, clubs) => {
    const onExploreClubs = jest.fn();
    answer(profileRoutes(PROFILE, clubs));

    await render(
      <ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} onExploreClubs={onExploreClubs} />,
    );

    const button = await screen.findByRole('button', { name: FIND });
    expect(button).toHaveStyle({ backgroundColor: colors.accent });
    // Said only to someone without clubs
    expect(screen.queryAllByText('You are not in a club yet')).toHaveLength(clubs.memberships.length === 0 ? 1 : 0);

    await fireEvent.press(button);
    expect(onExploreClubs).toHaveBeenCalledTimes(1);
  });
});

describe('ProfileScreen waiting requests card (FR-48)', () => {
  const MEMBERSHIP_SENT = 'Membership request sent. The Captain or a Manager will decide.';
  const pending = (requestId: number, pendingClub: ClubCard): MyClubs['pending_requests'][number] => ({
    request_id: requestId,
    status: 'pending',
    created_at: '2026-12-01T08:00:00Z',
    club: pendingClub,
  });
  const WAITING: MyClubs = {
    ...MY_CLUBS,
    pending_requests: [pending(31, club(4, 'ITU Sailing Club')), pending(32, club(5, 'ITU Drone Team', 'project_team'))],
  };

  it('counts pending requests as waiting and starts closed, naming the clubs on one line below Following', async () => {
    answer(profileRoutes(PROFILE, WAITING));

    await renderProfile();

    expect(await screen.findByLabelText('2 waiting')).toBeOnTheScreen();
    const heading = screen.getByRole('header', { name: '2 requests waiting' });
    expect(isAbove(screen.getByRole('header', { name: 'Following 1 club' }), heading)).toBe(true);
    expect(screen.getByText('ITU Sailing Club, ITU Drone Team')).toBeOnTheScreen();
    // Closed: no rows yet
    expect(screen.queryByText(MEMBERSHIP_SENT)).toBeNull();
    const toggle = screen.getByRole('button', { name: 'See all waiting requests' });
    expect(toggle).not.toBeExpanded();
    expect(within(toggle).getByText('See all')).toBeOnTheScreen();
  });

  it('lists the requests when See all is pressed, opens a club from its row, and closes with Hide', async () => {
    const onOpenClub = jest.fn();
    answer(profileRoutes(PROFILE, WAITING));

    await render(<ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} onOpenClub={onOpenClub} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'See all waiting requests' }));

    const hide = screen.getByRole('button', { name: 'Hide waiting requests' });
    expect(hide).toBeExpanded();
    expect(within(hide).getByText('Hide')).toBeOnTheScreen();
    expect(screen.getAllByText(MEMBERSHIP_SENT)).toHaveLength(2);
    // Following stays closed: each card opens on its own
    expect(screen.getByRole('button', { name: 'See all followed clubs' })).not.toBeExpanded();

    await fireEvent.press(screen.getByRole('button', { name: /ITU Drone Team/ }));
    expect(onOpenClub).toHaveBeenCalledWith(5);

    await fireEvent.press(hide);
    expect(screen.getByRole('button', { name: 'See all waiting requests' })).not.toBeExpanded();
    expect(screen.queryByText(MEMBERSHIP_SENT)).toBeNull();
  });

  it('puts the text and the toggle on one row under the rings, the same as in Following', async () => {
    answer(profileRoutes(PROFILE, WAITING));

    await renderProfile();

    const rowOf = async (toggleName: string) => (await screen.findByRole('button', { name: toggleName })).parent!;
    const waitingRow = await rowOf('See all waiting requests');
    const followingRow = await rowOf('See all followed clubs');
    expect(within(waitingRow).getByRole('header', { name: '2 requests waiting' })).toBeOnTheScreen();
    expect(within(followingRow).getByRole('header', { name: 'Following 1 club' })).toBeOnTheScreen();
    // The rings (initials here, these clubs have no logo) are in the card but not on that row
    const ring = [clubInitials('ITU Sailing Club'), { includeHiddenElements: true }] as const;
    expect(within(waitingRow.parent!).getByText(...ring)).toBeTruthy();
    expect(within(waitingRow).queryByText(...ring)).toBeNull();
  });

  it('says "1 request waiting" for a single request', async () => {
    answer(profileRoutes(PROFILE, { ...MY_CLUBS, pending_requests: [pending(31, club(4, 'ITU Sailing Club'))] }));

    await renderProfile();

    expect(await screen.findByRole('header', { name: '1 request waiting' })).toBeOnTheScreen();
    expect(screen.getByLabelText('1 waiting')).toBeOnTheScreen();
  });

  it('comes back closed after the open card went away with its last request', async () => {
    const show = (refreshKey: number) => (
      <ProfileScreen onLogout={onLogout} onSessionEnded={onSessionEnded} refreshKey={refreshKey} />
    );
    answer(profileRoutes(PROFILE, WAITING));
    const { rerender } = await render(show(0));
    await fireEvent.press(await screen.findByRole('button', { name: 'See all waiting requests' }));
    expect(screen.getAllByText(MEMBERSHIP_SENT)).toHaveLength(2);

    // The captains answered: nothing is waiting any more
    answer(profileRoutes());
    await rerender(show(1));
    await waitFor(() => expect(screen.queryByRole('header', { name: /waiting$/ })).toBeNull());

    // Later, new requests
    answer(profileRoutes(PROFILE, WAITING));
    await rerender(show(2));
    expect(await screen.findByRole('button', { name: 'See all waiting requests' })).not.toBeExpanded();
    expect(screen.queryByText(MEMBERSHIP_SENT)).toBeNull();
  });

  it('is not shown when no request is waiting', async () => {
    answer(profileRoutes());

    await renderProfile();
    await screen.findByRole('header', { name: 'My clubs' });

    expect(screen.queryByRole('header', { name: /waiting$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'See all waiting requests' })).toBeNull();
  });
});

describe('ProfileScreen errors', () => {
  it('ends the session with the server message on 401 and shows no error (FR-15, NFR-03)', async () => {
    const refused: Handler = async () => jsonResponse(401, { error: SESSION_ENDED });
    answer({ '/users/me': refused, '/users/me/clubs': refused });

    await renderProfile();

    expect(onSessionEnded).toHaveBeenCalledTimes(1);
    expect(onSessionEnded).toHaveBeenCalledWith(SESSION_ENDED);
    expect(screen.queryByText(SESSION_ENDED)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('shows the server message for other errors (NFR-15)', async () => {
    answer({
      '/users/me': async () => jsonResponse(500, { error: 'Internal server error.' }),
      '/users/me/clubs': ok(MY_CLUBS),
    });

    await renderProfile();

    expect(await screen.findByText('Internal server error.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it('says the server cannot be reached when the network fails, and Try again loads the profile', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    await renderProfile();

    expect(await screen.findByText('Could not reach the server. Try again.')).toBeOnTheScreen();
    expect(onSessionEnded).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    answer(profileRoutes());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('header', { name: 'Elif Yılmaz' })).toBeOnTheScreen();
    expect(screen.queryByText('Could not reach the server. Try again.')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it.each<[string, () => Response]>([
    ['no error field', () => jsonResponse(401, {})],
    ['a body that is not JSON', () => notJsonResponse(401)],
  ])('ends the session with the default message when a 401 has %s (FR-15, NFR-03)', async (_case, refusal) => {
    answer({ '/users/me': async () => refusal(), '/users/me/clubs': async () => refusal() });

    await renderProfile();

    await waitFor(() => expect(onSessionEnded).toHaveBeenCalled());
    await settle();
    // Both requests are refused, but the session ends once
    expect(onSessionEnded).toHaveBeenCalledTimes(1);
    expect(onSessionEnded).toHaveBeenCalledWith(SESSION_ENDED);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it.each<[string, Record<string, Handler>]>([
    ['the profile answer is not JSON', { '/users/me': async () => notJsonResponse(200), '/users/me/clubs': ok(MY_CLUBS) }],
    ['the profile answer is an empty object', { '/users/me': ok({}), '/users/me/clubs': ok(MY_CLUBS) }],
    ['the clubs answer is not JSON', { '/users/me': ok({ user: PROFILE }), '/users/me/clubs': async () => notJsonResponse(200) }],
    ['the clubs answer is an empty object', { '/users/me': ok({ user: PROFILE }), '/users/me/clubs': ok({}) }],
  ])('shows an error and Try again instead of crashing when %s (NFR-15)', async (_case, routes) => {
    answer(routes);

    await renderProfile();

    expect(await screen.findByText(UNEXPECTED_ANSWER)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(screen.queryByLabelText('Loading your profile')).toBeNull();
    expect(screen.queryByRole('header', { name: 'Elif Yılmaz' })).toBeNull();
    expect(onSessionEnded).not.toHaveBeenCalled();
  });
});

describe('ProfileScreen pull-to-refresh (FR-20, NFR-15)', () => {
  it('keeps the profile when a refresh fails and says why above it; a later refresh removes the message', async () => {
    const failingRefresh = heldAnswer();
    answer({
      '/users/me': inTurn(ok({ user: PROFILE }), failingRefresh.handler, ok({ user: PROFILE })),
      '/users/me/clubs': ok(MY_CLUBS),
    });

    await renderProfile();
    await screen.findByRole('header', { name: 'Elif Yılmaz' });
    expect(isRefreshing()).toBe(false);

    await pullToRefresh();
    expect(isRefreshing()).toBe(true);
    await act(async () => failingRefresh.release(jsonResponse(500, { error: 'Internal server error.' })));

    const message = await screen.findByText('Internal server error.');
    expect(message).toHaveProp('accessibilityLiveRegion', 'polite');
    // The profile that loaded before stays on screen, below the message...
    const name = screen.getByRole('header', { name: 'Elif Yılmaz' });
    expect(isAbove(message, name)).toBe(true);
    expect(screen.getByLabelText('2 clubs')).toBeOnTheScreen();
    expect(screen.getByLabelText('1 following')).toBeOnTheScreen();
    expect(screen.getByLabelText('0 waiting')).toBeOnTheScreen();
    // ...instead of the error box of a failed first load
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(isRefreshing()).toBe(false);

    await pullToRefresh();

    await waitFor(() => expect(screen.queryByText('Internal server error.')).toBeNull());
    expect(screen.getByRole('header', { name: 'Elif Yılmaz' })).toBeOnTheScreen();
    expect(screen.getByLabelText('2 clubs')).toBeOnTheScreen();
    expect(isRefreshing()).toBe(false);
    expect(requestedPaths().filter((path) => path === 'GET /users/me')).toHaveLength(3);
  });

  it.each<[string, () => Response]>([
    ['fails', () => jsonResponse(500, { error: 'Internal server error.' })],
    ['brings the older profile', () => jsonResponse(200, { user: PROFILE })],
  ])('ignores the first load when it %s after a newer refresh has finished', async (_case, lateAnswer) => {
    const firstLoad = heldAnswer();
    answer({
      '/users/me': inTurn(firstLoad.handler, ok({ user: { ...PROFILE, name: 'Elif Demir' } })),
      '/users/me/clubs': ok(MY_CLUBS),
    });

    await renderProfile();
    expect(screen.getByLabelText('Loading your profile')).toBeBusy();

    // The user pulls to refresh while the first load is still on its way
    await pullToRefresh();
    expect(await screen.findByRole('header', { name: 'Elif Demir' })).toBeOnTheScreen();

    firstLoad.release(lateAnswer());
    await settle();

    expect(screen.getByRole('header', { name: 'Elif Demir' })).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Elif Yılmaz' })).toBeNull();
    expect(screen.queryByText('Internal server error.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(isRefreshing()).toBe(false);
    expect(requestedPaths().filter((path) => path === 'GET /users/me')).toHaveLength(2);
  });
});

describe('ProfileScreen Log out (FR-15)', () => {
  it('calls onLogout and shows the button as busy until the session ends', async () => {
    answer(profileRoutes());
    let finishLogout!: () => void;
    onLogout.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishLogout = resolve;
        }),
    );

    await renderProfile();
    await screen.findByRole('header', { name: 'Elif Yılmaz' });
    // fireEvent resolves when the press handler does, so it is awaited only after the release
    const pressing = fireEvent.press(screen.getByRole('button', { name: 'Log out' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Log out' })).toBeBusy());
    expect(screen.getByRole('button', { name: 'Log out' })).toBeDisabled();
    expect(onLogout).toHaveBeenCalledTimes(1);

    await act(async () => finishLogout());
    await pressing;
  });

  it('lets the user press Log out again when logging out fails', async () => {
    answer(profileRoutes());
    onLogout.mockRejectedValueOnce(new Error('Network request failed'));

    await renderProfile();
    await screen.findByRole('header', { name: 'Elif Yılmaz' });
    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));

    const button = screen.getByRole('button', { name: 'Log out' });
    expect(button).toBeEnabled();
    expect(button).not.toBeBusy();

    await fireEvent.press(button);
    expect(onLogout).toHaveBeenCalledTimes(2);
  });
});
