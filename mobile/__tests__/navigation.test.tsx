import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import {
  act,
  fireEvent,
  getMockContext,
  renderRouter,
  screen,
  testRouter,
  waitFor,
} from 'expo-router/testing-library';
import { AccessibilityInfo, ScrollView, StyleSheet } from 'react-native';

import type { User } from '../src/api/auth';
import { setAccessToken } from '../src/api/client';
import type { ClubDetail } from '../src/api/clubs';
import type { EventDetail } from '../src/api/events';
import type { Post } from '../src/api/posts';
import { loadSession, saveSession } from '../src/api/session';
import type { MyClubs, UserProfile } from '../src/api/users';
import { colors } from '../src/theme';

// The real route files of the app (src/app), relative to mobile/ where Jest runs
const APP_DIR = './src/app';

// Secure storage is native; the tests keep it in memory (see beforeEach)
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const USER: User = { id: 7, email: 'elif.yilmaz@itu.edu.tr', name: 'Elif Yılmaz', verified: true };
const PROFILE: UserProfile = {
  ...USER,
  is_admin: false,
  department: 'Computer Engineering',
  study_year: 3,
  interests: 'AI, robotics',
  photo_url: null,
  club_visibility: 'clubs_and_roles',
  created_at: '2026-10-15T10:00:00Z',
};
const NO_CLUBS: MyClubs = { memberships: [], following: [], pending_requests: [] };
// The Home tab (HomeFeedScreen) asks for the first page of the feed and the user's clubs
const FEED_PAGE_1 = 'GET /feed?page=1&per_page=20';
const EMPTY_FEED = { posts: [], total: 0, page: 1, per_page: 20, total_pages: 0, has_next: false };
// What the Home tab shows once its (empty) feed has loaded
const HOME_FEED_EMPTY = 'Your feed is empty';
const SESSION_ENDED = 'Your session has ended. Please log in again.';
const TABS = ['Home, tab, 1 of 5', 'Discover, tab, 2 of 5', 'Calendar, tab, 3 of 5', 'Clubs, tab, 4 of 5', 'Profile, tab, 5 of 5'];

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

type Handler = () => Promise<Response>;
const ok = (body: unknown): Handler => async () => jsonResponse(200, body);

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();
let routes: Record<string, Handler>;
let stored: Map<string, string>;

const requestKey = (input: RequestInfo | URL, init?: RequestInit) =>
  `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`;

function requested() {
  return fetchMock.mock.calls.map(([input, init]) => requestKey(input, init));
}

function lastRequest(key: string) {
  const call = fetchMock.mock.calls.filter(([input, init]) => requestKey(input, init) === key).at(-1);
  if (!call) throw new Error(`No ${key} request was made`);
  const init = call[1];
  return {
    headers: init?.headers as Record<string, string>,
    body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  // client.ts keeps the token in memory between tests of this file
  setAccessToken(null);

  stored = new Map();
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => stored.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => {
    stored.set(key, value);
  });
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => {
    stored.delete(key);
  });

  // The log in screen checks GET /health and the Home tab loads an (empty) feed and the user's
  // clubs; anything a test does not answer fails it
  routes = {
    'GET /health': ok({ status: 'ok' }),
    [FEED_PAGE_1]: ok(EMPTY_FEED),
    'GET /users/me/clubs': ok(NO_CLUBS),
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const handler = routes[requestKey(input, init)];
    if (!handler) throw new Error(`Unexpected request in test: ${requestKey(input, init)}`);
    return handler();
  });
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  // renderRouter switches to fake timers
  jest.useRealTimers();
});

describe('logged out (FR-35)', () => {
  it('sends a logged-out user from / to the log in screen', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/' });

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    expect(screen.queryByRole('button', { name: TABS[0] })).toBeNull();
  });

  it.each(['/discover', '/calendar', '/clubs', '/profile', '/profile/edit', '/users/12'])(
    'sends a logged-out user from %s to the log in screen',
    async (url) => {
      await renderRouter(APP_DIR, { initialUrl: url });

      expect(await screen.findByRole('button', { name: 'Log in' })).toBeOnTheScreen();
      expect(screen).toHavePathname('/login');
      // No protected screen was mounted, so nothing asked the API for user data
      expect(requested().filter((key) => key !== 'GET /health')).toEqual([]);
    },
  );

  it('sends /verify-email without an e-mail address to the log in screen', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/verify-email' });

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });

  it('opens /verify-email with the address from the link', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/verify-email?email=elif.yilmaz%40itu.edu.tr' });

    expect(await screen.findByText('Check your e-mail')).toBeOnTheScreen();
    expect(screen).toHavePathname('/verify-email');
    expect(screen.getByText('elif.yilmaz@itu.edu.tr')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Resend e-mail (30s)' })).toBeDisabled();
  });

  it('opens /verify-email?sent=0 ready to send, without claiming an e-mail was sent (FR-12)', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/verify-email?email=elif.yilmaz%40itu.edu.tr&sent=0' });

    expect(await screen.findByText('Verify your e-mail')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send verification e-mail' })).toBeEnabled();
  });

  it('sends a log in refused as unverified to /verify-email with sent=0 (FR-12)', async () => {
    routes['POST /auth/login'] = async () => jsonResponse(403, { error: 'Please verify your e-mail first' });
    await renderRouter(APP_DIR, { initialUrl: '/login' });

    await fireEvent.changeText(await screen.findByLabelText('University e-mail'), 'elif.yilmaz@itu.edu.tr');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'correct-password');
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Verify your e-mail')).toBeOnTheScreen();
    expect(screen).toHavePathname('/verify-email');
    expect(screen.getByRole('button', { name: 'Send verification e-mail' })).toBeEnabled();
  });

  it('opens /reset-password with a field for the code from the e-mail (FR-18)', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/reset-password' });

    expect(await screen.findByLabelText('Reset code')).toBeOnTheScreen();
  });

  it('opens /reset-password?token=... without the code field: the link carries the code (FR-18)', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/reset-password?token=abc123' });

    expect(await screen.findByLabelText('New password')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Reset code')).toBeNull();
  });

  it('sends /verify-email with an address from outside the university to the log in screen', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/verify-email?email=someone%40example.com' });

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    // The text of the link is not shown anywhere, and nothing was sent to that address
    expect(screen.queryByText(/someone@example\.com/)).toBeNull();
    expect(requested().filter((key) => key !== 'GET /health')).toEqual([]);
  });
});

describe('start-up with a saved session (FR-13, FR-35)', () => {
  it('shows a loading indicator, not the log in screen, while the saved session is read', async () => {
    await saveSession('saved-token', USER);
    let releaseRead!: () => void;
    const readHeld = new Promise<void>((resolve) => {
      releaseRead = resolve;
    });
    jest.mocked(SecureStore.getItemAsync).mockImplementationOnce(async (key) => {
      await readHeld;
      return stored.get(key) ?? null;
    });

    await renderRouter(APP_DIR, { initialUrl: '/' });

    expect(screen.getByLabelText('Loading')).toBeBusy();
    expect(screen.queryByRole('button', { name: 'Log in' })).toBeNull();

    await act(async () => releaseRead());

    expect(await screen.findByText(HOME_FEED_EMPTY)).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('opens the Home tab with the five bottom tabs', async () => {
    await saveSession('saved-token', USER);

    await renderRouter(APP_DIR, { initialUrl: '/' });

    expect(await screen.findByText(HOME_FEED_EMPTY)).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    // The feed was loaded with the saved session
    expect(lastRequest(FEED_PAGE_1).headers).toMatchObject({ Authorization: 'Bearer saved-token' });
    for (const tab of TABS) {
      expect(screen.getByRole('button', { name: tab })).toBeOnTheScreen();
    }
    expect(screen.getByRole('button', { name: 'Home, tab, 1 of 5' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Profile, tab, 5 of 5' })).not.toBeSelected();
  });

  it.each(['/login', '/signup'])('sends a logged-in user from %s to Home', async (url) => {
    await saveSession('saved-token', USER);

    await renderRouter(APP_DIR, { initialUrl: url });

    expect(await screen.findByText(HOME_FEED_EMPTY)).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });
});

describe('logging in (FR-13, FR-35)', () => {
  it('opens Home after a successful log in, and later requests carry the new token', async () => {
    routes['POST /auth/login'] = ok({ access_token: 'fresh-token', user: USER });
    routes['GET /users/me'] = ok({ user: PROFILE });
    routes['GET /users/me/clubs'] = ok(NO_CLUBS);
    await renderRouter(APP_DIR, { initialUrl: '/' });
    await screen.findByRole('button', { name: 'Log in' });

    // The fields are found by the names screen readers announce (their visible labels)
    await fireEvent.changeText(screen.getByLabelText('University e-mail'), '  Elif.Yilmaz@ITU.edu.tr ');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'correct horse battery');
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText(HOME_FEED_EMPTY)).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    // Back does not return to the log in screen
    expect(testRouter.canGoBack()).toBe(false);
    expect(lastRequest('POST /auth/login').body).toEqual({
      email: 'elif.yilmaz@itu.edu.tr',
      password: 'correct horse battery',
    });
    await expect(loadSession()).resolves.toEqual({ token: 'fresh-token', user: USER });

    await fireEvent.press(screen.getByRole('button', { name: 'Profile, tab, 5 of 5' }));

    expect(await screen.findByRole('header', { name: 'Elif Yılmaz' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/profile');
    expect(lastRequest('GET /users/me').headers).toMatchObject({ Authorization: 'Bearer fresh-token' });
  });
});

describe('ending the session (FR-15)', () => {
  it('Log out on the Profile tab returns to the log in screen and forgets the session on this device', async () => {
    await saveSession('saved-token', USER);
    routes['GET /users/me'] = ok({ user: PROFILE });
    routes['GET /users/me/clubs'] = ok(NO_CLUBS);
    await renderRouter(APP_DIR, { initialUrl: '/' });
    await screen.findByText(HOME_FEED_EMPTY);

    await fireEvent.press(screen.getByRole('button', { name: 'Profile, tab, 5 of 5' }));
    expect(await screen.findByRole('header', { name: 'Elif Yılmaz' })).toBeOnTheScreen();
    expect(lastRequest('GET /users/me').headers).toMatchObject({ Authorization: 'Bearer saved-token' });

    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    // A user who chose to log out gets no "session ended" notice
    expect(screen.queryByText(SESSION_ENDED)).toBeNull();
    await expect(loadSession()).resolves.toBeNull();
    // The tabs are gone from the history, so Back cannot return to them...
    expect(testRouter.canGoBack()).toBe(false);
    // ...and opening one again leads back to the log in screen without loading any user data
    const profileRequests = requested().filter((key) => key === 'GET /users/me').length;
    await act(() => router.navigate('/profile'));
    expect(screen).toHavePathname('/login');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeOnTheScreen();
    expect(requested().filter((key) => key === 'GET /users/me')).toHaveLength(profileRequests);
  });

  it('a 401 on the Profile tab ends the session and the log in screen says why (NFR-03)', async () => {
    await saveSession('expired-token', USER);
    const refused: Handler = async () => jsonResponse(401, { error: SESSION_ENDED });
    routes['GET /users/me'] = refused;
    routes['GET /users/me/clubs'] = refused;

    await renderRouter(APP_DIR, { initialUrl: '/profile' });

    expect(await screen.findByText(SESSION_ENDED)).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    await expect(loadSession()).resolves.toBeNull();
    expect(testRouter.canGoBack()).toBe(false);
    // Only the profile requests went out: the session ended on this device without a server call
    expect(requested().filter((key) => key !== 'GET /health').sort()).toEqual(['GET /users/me', 'GET /users/me/clubs']);
  });
});

describe('links to a screen the app does not have', () => {
  const NOT_FOUND_MESSAGE = 'This link does not lead to a screen in Clublibrary.';

  it('shows Page not found to a logged-out user, and Go to the start page opens the log in screen', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/no-such-page' });

    expect(await screen.findByRole('header', { name: 'Page not found' })).toBeOnTheScreen();
    expect(screen.getByText(NOT_FOUND_MESSAGE)).toBeOnTheScreen();
    expect(screen).toHavePathname('/no-such-page');

    await fireEvent.press(screen.getByRole('button', { name: 'Go to the start page' }));

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    // The start page took the place of Page not found, so Back does not return to it
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('shows Page not found to a logged-in user, and Go to the start page opens Home', async () => {
    await saveSession('saved-token', USER);

    await renderRouter(APP_DIR, { initialUrl: '/no-such-page' });

    expect(await screen.findByRole('header', { name: 'Page not found' })).toBeOnTheScreen();
    expect(screen.getByText(NOT_FOUND_MESSAGE)).toBeOnTheScreen();
    expect(screen).toHavePathname('/no-such-page');

    await fireEvent.press(screen.getByRole('button', { name: 'Go to the start page' }));

    expect(await screen.findByText(HOME_FEED_EMPTY)).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    expect(screen.getByRole('button', { name: 'Home, tab, 1 of 5' })).toBeSelected();
    expect(testRouter.canGoBack()).toBe(false);
  });
});

describe('club, event and post pages over the tabs (FR-35)', () => {
  const ROBOTICS = { id: 2, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' } as const;
  const WORKSHOP = {
    id: 21,
    club_id: 2,
    title: 'ROS 2 Workshop',
    event_type: 'workshop',
    // Far ahead, so the event is upcoming whenever the test runs
    starts_at: '2099-12-15T15:00:00Z',
    ends_at: '2099-12-15T17:00:00Z',
    location: 'EEB 2104',
    visibility: 'public',
    description: null,
  } as const;
  const CLUB: ClubDetail = {
    ...ROBOTICS,
    description: 'Autonomous mobile robots.',
    contact_info: null,
    member_count: 1,
    my_role: 'captain',
    is_following: false,
    has_pending_membership_request: false,
    members: [],
    upcoming_events: [{ ...WORKSHOP, is_teaser: false }],
    past_events: [],
  };
  const EVENT: EventDetail = {
    ...WORKSHOP,
    club: ROBOTICS,
    my_rsvp: null,
    rsvp_counts: { going: 0, not_going: 0 },
    going: [],
    not_going: [],
  };
  const POST: Post = {
    id: 7,
    club_id: 2,
    body: 'Rover passed its outdoor test!',
    media: [],
    like_count: 3,
    comment_count: 0,
    liked: false,
    created_at: '2026-12-06T12:00:00Z',
    updated_at: '2026-12-06T12:00:00Z',
    club: ROBOTICS,
  };

  beforeEach(() => {
    Object.assign(routes, {
      'GET /clubs/2': ok({ club: CLUB }),
      'GET /clubs/2/my-role': ok({ role: 'captain' }),
      'GET /clubs/2/membership-requests': ok({ requests: [] }),
      'GET /clubs/2/posts?page=1&per_page=20': ok({ ...EMPTY_FEED, posts: [POST], total: 1, total_pages: 1 }),
      'GET /events/21': ok({ event: EVENT }),
      'GET /posts/7': ok({ post: POST }),
      'GET /posts/7/comments?page=1&per_page=20': ok({
        comments: [],
        comment_count: 0,
        page: 1,
        per_page: 20,
        total_pages: 0,
        has_next: false,
      }),
    });
  });

  it.each(['/clubs/2', '/events/21', '/posts/7', '/posts/new?clubId=2'])(
    'sends a logged-out user from %s to the log in screen without asking for its data',
    async (url) => {
      await renderRouter(APP_DIR, { initialUrl: url });

      expect(await screen.findByRole('button', { name: 'Log in' })).toBeOnTheScreen();
      expect(screen).toHavePathname('/login');
      expect(testRouter.canGoBack()).toBe(false);
      expect(requested().filter((key) => key !== 'GET /health')).toEqual([]);
    },
  );

  it('opens /clubs/2 on its posts, and Back leads to the Clubs tab when the link opened it directly', async () => {
    await saveSession('saved-token', USER);
    await renderRouter(APP_DIR, { initialUrl: '/clubs/2' });

    expect(await screen.findByText('Autonomous mobile robots.')).toBeOnTheScreen();
    expect(screen).toHaveSegments(['(app)', 'clubs', '[id]']);
    expect(screen.getByRole('tab', { name: 'Posts' })).toBeSelected();
    expect(await screen.findByText('Rover passed its outdoor test!')).toBeOnTheScreen();
    expect(testRouter.canGoBack()).toBe(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

    expect(screen).toHavePathname('/clubs');
    expect(await screen.findByRole('button', { name: 'Clubs, tab, 4 of 5' })).toBeSelected();
  });

  it('opens /clubs/2?tab=events on its events, an event from there, and Back returns to the same tab', async () => {
    await saveSession('saved-token', USER);
    await renderRouter(APP_DIR, { initialUrl: '/clubs/2?tab=events' });

    expect(await screen.findByRole('tab', { name: 'Events (1)' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: /ROS 2 Workshop/ }));

    expect(await screen.findByRole('radio', { name: /Not going$/ })).toBeOnTheScreen();
    expect(screen).toHavePathname('/events/21');
    expect(screen).toHaveSegments(['(app)', 'events', '[id]']);

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen).toHavePathname('/clubs/2');
    expect(screen.getByRole('tab', { name: 'Events (1)' })).toBeSelected();
  });

  it('opens /posts/7, and its club from there', async () => {
    await saveSession('saved-token', USER);
    await renderRouter(APP_DIR, { initialUrl: '/posts/7' });

    expect(await screen.findByText('Rover passed its outdoor test!')).toBeOnTheScreen();
    expect(screen).toHaveSegments(['(app)', 'posts', '[id]']);

    await fireEvent.press(screen.getByRole('link', { name: /Open the club$/ }));
    expect(await screen.findByText('Autonomous mobile robots.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/clubs/2');
  });

  it('posts as the club of /posts/new?clubId=2, and the new post takes the place of the form', async () => {
    const AI = { id: 1, name: 'İTÜ Yapay Zeka Kulübü', logo_url: null, kind: 'club', category: 'technology' } as const;
    routes['GET /users/me/clubs'] = ok({
      ...NO_CLUBS,
      memberships: [
        { club: AI, role: 'manager', joined_at: null },
        { club: ROBOTICS, role: 'captain', joined_at: null },
      ],
    });
    routes['POST /clubs/2/posts'] = async () => jsonResponse(201, { post: { id: 7 } });
    await saveSession('saved-token', USER);
    await renderRouter(APP_DIR, { initialUrl: '/clubs/2' });
    await screen.findByText('Rover passed its outdoor test!');

    await fireEvent.press(screen.getByRole('button', { name: 'New post' }));
    const text = await screen.findByLabelText('Text');
    expect(screen).toHavePathname('/posts/new');

    await fireEvent.changeText(text, 'Rover passed its outdoor test!');
    await fireEvent.press(screen.getByRole('button', { name: 'Publish' }));

    // The club came from the address, although this user manages two
    expect(await screen.findByLabelText('Add a comment')).toBeOnTheScreen();
    expect(lastRequest('POST /clubs/2/posts').body).toEqual({ body: 'Rover passed its outdoor test!', media: [] });
    expect(screen).toHavePathname('/posts/7');

    // Back does not return to the sent form
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen).toHavePathname('/clubs/2');
  });
});

describe('club requests (FR-23, FR-26)', () => {
  it('loads My requests again on Back from the request form', async () => {
    const request = { id: 81, name: 'ITU Drone Team', status: 'pending', kind: 'project_team', category: 'engineering', description: null };
    routes['GET /club-requests/mine'] = ok({ requests: [] });
    await saveSession('saved-token', USER);
    await renderRouter(APP_DIR, { initialUrl: '/clubs/requests' });
    expect(await screen.findByText('No club requests yet')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Request a new club' }));
    expect(screen).toHavePathname('/clubs/request');
    routes['GET /club-requests/mine'] = ok({ requests: [request] });
    await fireEvent.press(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen).toHavePathname('/clubs/requests');
    expect(await screen.findByText('ITU Drone Team')).toBeOnTheScreen();
  });
});

describe('tab bar on iOS 26 and later (Liquid Glass, StyleGuide §5)', () => {
  // jest-expo's native module mock says Liquid Glass is available and Jest runs as iOS, so the app
  // in this file draws the Liquid Glass bar. GlassTabBar.test.tsx covers the bar of older devices.
  const GLASS_VIEW = 'ViewManagerAdapter_ExpoGlassEffect';
  const BLUR_VIEW = 'ViewManagerAdapter_ExpoBlur';
  const hostViews = (type: string) => screen.container.queryAll((node) => node.type === type);
  function tabBar() {
    const [bar] = screen.container.queryAll((node) => node.props.role === 'tablist');
    if (!bar) throw new Error('The screen has no tab bar');
    return bar;
  }

  afterEach(() => {
    // Back to the answer of React Native's jest mock for the tests that follow
    jest.mocked(AccessibilityInfo.isReduceTransparencyEnabled).mockResolvedValue(false);
  });

  it('draws the bar on Liquid Glass, without the hairline edge of the blurred bar', async () => {
    await saveSession('saved-token', USER);

    await renderRouter(APP_DIR, { initialUrl: '/' });

    expect(await screen.findByText(HOME_FEED_EMPTY)).toBeOnTheScreen();
    expect(hostViews(GLASS_VIEW)).toHaveLength(1);
    expect(hostViews(BLUR_VIEW)).toHaveLength(0);
    expect(tabBar()).not.toHaveStyle({ borderWidth: 1 });
  });

  it('draws a solid white bar instead of Liquid Glass when Reduce Transparency is on', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(true);
    await saveSession('saved-token', USER);

    await renderRouter(APP_DIR, { initialUrl: '/' });

    expect(await screen.findByText(HOME_FEED_EMPTY)).toBeOnTheScreen();
    await waitFor(() => expect(hostViews(GLASS_VIEW)).toHaveLength(0));
    expect(hostViews(BLUR_VIEW)).toHaveLength(0);
    const solid = tabBar().queryAll(
      (node) => node.type === 'View' && StyleSheet.flatten(node.props.style)?.backgroundColor === colors.surface,
    );
    expect(solid).toHaveLength(1);
  });
});

describe('editing profile and viewing user profiles (WBS-5.2, FR-21, FR-22)', () => {
  it('opens /profile/edit from Profile, saves changes, updates the session, and reloads Profile', async () => {
    await saveSession('saved-token', USER);
    let currentProfile = PROFILE;
    routes['GET /users/me'] = async () => jsonResponse(200, { user: currentProfile });
    routes['GET /users/me/clubs'] = ok(NO_CLUBS);
    routes['PATCH /users/me'] = async () => {
      currentProfile = { ...currentProfile, name: 'Elif Demir' };
      return jsonResponse(200, { user: currentProfile });
    };

    await renderRouter(APP_DIR, { initialUrl: '/profile' });
    expect(await screen.findByRole('header', { name: 'Elif Yılmaz' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit profile' }));
    expect(await screen.findByRole('header', { name: 'Edit profile' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/profile/edit');

    await fireEvent.changeText(await screen.findByLabelText('Full name'), 'Elif Demir');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('header', { name: 'Elif Demir' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/profile');
    await expect(loadSession()).resolves.toEqual({
      token: 'saved-token',
      // The admin flag from the profile is kept with the session (FR-40)
      user: { ...USER, name: 'Elif Demir', is_admin: false },
    });
  });

  it('opens /profile/edit at the club visibility setting from the pill beside My clubs (T-05)', async () => {
    await saveSession('saved-token', USER);
    routes['GET /users/me'] = ok({ user: PROFILE });

    await renderRouter(APP_DIR, { initialUrl: '/profile' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Who can see my clubs: Clubs and roles' }));

    const section = (await screen.findByRole('header', { name: 'Who can see my clubs' })).parent!.parent!;
    expect(screen).toHavePathname('/profile/edit');
    expect(screen).toHaveSearchParams({ section: 'visibility' });

    // The form understood the parameter: once its layout is known, it scrolls to the setting
    const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
    scrollTo.mockClear();
    await fireEvent.layout(section, { y: 600, width: 320, height: 190 });
    await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1));
  });

  it('opens another student profile at /users/12 and redirects /users/7 (own id) to /profile', async () => {
    await saveSession('saved-token', USER);
    routes['GET /users/12'] = ok({
      user: {
        id: 12,
        name: 'Can Demir',
        department: 'Industrial Engineering',
        study_year: 2,
        interests: 'Music',
        photo_url: null,
        is_own_profile: false,
        clubs: [],
        clubs_hidden: false,
      },
    });
    routes['GET /users/7'] = ok({
      user: {
        id: 7,
        name: 'Elif Yılmaz',
        department: 'Computer Engineering',
        study_year: 3,
        interests: 'AI',
        photo_url: null,
        is_own_profile: true,
        clubs: [],
        clubs_hidden: false,
      },
    });
    routes['GET /users/me'] = ok({ user: PROFILE });
    routes['GET /users/me/clubs'] = ok(NO_CLUBS);

    await renderRouter(APP_DIR, { initialUrl: '/users/12' });
    expect(await screen.findByRole('header', { name: 'Can Demir' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/users/12');

    await act(() => router.navigate('/users/7'));
    expect(await screen.findByRole('header', { name: 'Elif Yılmaz' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/profile');
  });
});

describe('route files', () => {
  it('has no administrator screens in the mobile app (FR-34)', () => {
    const routeFiles = getMockContext(APP_DIR).keys();

    expect(routeFiles).toContain('./(app)/(tabs)/profile.tsx');
    expect(routeFiles.filter((file) => /admin/i.test(file))).toEqual([]);
  });
});
