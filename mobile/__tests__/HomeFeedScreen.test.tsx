import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import type { TestInstance } from 'test-renderer';

import type { Post } from '../src/api/posts';
import type { MyClubs } from '../src/api/users';
import { announcePostDeleted, announcePostLiked } from '../src/postEvents';
import HomeFeedScreen from '../src/screens/HomeFeedScreen';

// Home feed (M-06): posts of the joined and followed clubs, newest first (FR-72), 20 at a
// time with the next page loading at the end of the list (FR-73), an empty state that points
// to Discover (FR-74) and "New post" for the Captain and Managers of a club (FR-63)

const ROBOTICS = { id: 2, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' } as const;

function makePost(id: number, body: string): Post {
  return {
    id,
    club_id: ROBOTICS.id,
    body,
    media: [],
    like_count: 0,
    comment_count: 0,
    liked: false,
    created_at: '2026-12-06T12:00:00Z',
    updated_at: '2026-12-06T12:00:00Z',
    club: ROBOTICS,
  };
}

const NEWEST = makePost(30, 'Rover passed its outdoor test!');
const OLDER = makePost(29, 'Team photo from the regional finals');
const OLDEST = makePost(28, 'Recruiting new members for the season');

const NO_CLUBS: MyClubs = { memberships: [], following: [], pending_requests: [] };

function clubsWithRole(role: 'captain' | 'manager' | 'member'): MyClubs {
  return {
    memberships: [{ club: ROBOTICS, role, joined_at: '2026-10-15T10:00:00Z' }],
    following: [{ club: { ...ROBOTICS, id: 3, name: 'İTÜ Satranç Kulübü' }, followed_at: '2026-10-20T10:00:00Z' }],
    pending_requests: [],
  };
}

function feedPage(page: number, posts: Post[], hasNext: boolean) {
  return { posts, total: 99, page, per_page: 20, total_pages: hasNext ? page + 1 : page, has_next: hasNext };
}

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

const requestKey = (input: RequestInfo | URL, init?: RequestInit) =>
  `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`;

function requests() {
  return fetchMock.mock.calls.map(([input, init]) => requestKey(input, init));
}

type Handler = () => Response | Promise<Response>;
let routes: Record<string, Handler>;

const PAGE = (page: number) => `GET /feed?page=${page}&per_page=20`;

// A request that answers only when the test says so
function deferred() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  routes = { 'GET /users/me/clubs': () => jsonResponse(200, NO_CLUBS) };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const handler = routes[requestKey(input, init)];
    if (!handler) throw new Error(`Unexpected request in test: ${requestKey(input, init)}`);
    return handler();
  });
  globalThis.fetch = fetchMock;
});

function feedScreen(props: { refreshKey?: number; isAdmin?: boolean } = {}, callbacks = makeCallbacks()): ReactElement {
  return <HomeFeedScreen {...callbacks} refreshKey={props.refreshKey} isAdmin={props.isAdmin} />;
}

function makeCallbacks() {
  return {
    onSessionEnded: jest.fn(),
    onOpenPost: jest.fn(),
    onOpenClub: jest.fn(),
    onNewPost: jest.fn(),
    onDiscover: jest.fn(),
  };
}

// The FlatList of the feed (the host scroll view it draws)
function feedList(): TestInstance {
  const [list] = screen.container.queryAll((node) => node.type === 'RCTScrollView');
  if (!list) throw new Error('The feed list is not on the screen');
  return list;
}

async function reachEnd() {
  await fireEvent(feedList(), 'endReached', { distanceFromEnd: 0 });
}

// The texts of the screen in reading order (top to bottom)
function textsInOrder(): string[] {
  return screen.container
    .queryAll((node) => node.type === 'Text')
    .map((node) => node.children.filter((child): child is string => typeof child === 'string').join(''));
}

describe('HomeFeedScreen (M-06)', () => {
  it('shows the posts of joined and followed clubs newest first, ending with "You are all caught up" (FR-72)', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST, OLDER], false));
    const callbacks = makeCallbacks();
    await render(feedScreen({}, callbacks));

    expect(await screen.findByText(NEWEST.body as string)).toBeOnTheScreen();
    const texts = textsInOrder();
    expect(texts.indexOf(NEWEST.body as string)).toBeLessThan(texts.indexOf(OLDER.body as string));
    expect(screen.getByText('You are all caught up.')).toBeOnTheScreen();
    expect(requests()).toEqual(expect.arrayContaining([PAGE(1), 'GET /users/me/clubs']));

    await fireEvent.press(screen.getByRole('button', { name: `Open post: ${NEWEST.body}` }));
    expect(callbacks.onOpenPost).toHaveBeenCalledWith(NEWEST.id);
    await fireEvent.press(screen.getAllByRole('link', { name: /^ITU Robotics Team, / })[0]);
    expect(callbacks.onOpenClub).toHaveBeenCalledWith(ROBOTICS.id);
  });

  it('loads the next page when the list reaches its end and shows a post that moved pages only once (FR-73)', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST, OLDER], true));
    await render(feedScreen());
    await screen.findByText(NEWEST.body as string);
    // More pages to come: the end of the feed is not announced yet
    expect(screen.queryByText('You are all caught up.')).toBeNull();

    const page2 = deferred();
    routes[PAGE(2)] = () => page2.promise;
    await reachEnd();

    // The posts stay on the screen while the next page loads below them
    expect(screen.getByLabelText('Loading posts')).toBeBusy();
    expect(screen.getByText(NEWEST.body as string)).toBeOnTheScreen();

    // OLDER moved to page 2 because a new post was published meanwhile
    await act(async () => page2.resolve(jsonResponse(200, feedPage(2, [OLDER, OLDEST], false))));

    expect(await screen.findByText(OLDEST.body as string)).toBeOnTheScreen();
    expect(screen.getAllByText(OLDER.body as string)).toHaveLength(1);
    expect(screen.queryByLabelText('Loading posts')).toBeNull();
    expect(screen.getByText('You are all caught up.')).toBeOnTheScreen();

    // The last page was reached: the end of the list asks for nothing more
    await reachEnd();
    expect(requests().filter((key) => key.startsWith('GET /feed'))).toEqual([PAGE(1), PAGE(2)]);
  });

  it('asks for the next page only once while it is loading', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST], true));
    await render(feedScreen());
    await screen.findByText(NEWEST.body as string);

    const page2 = deferred();
    routes[PAGE(2)] = () => page2.promise;
    await reachEnd();
    await reachEnd();
    await reachEnd();
    expect(requests().filter((key) => key === PAGE(2))).toHaveLength(1);

    await act(async () => page2.resolve(jsonResponse(200, feedPage(2, [OLDER], false))));
    expect(await screen.findByText(OLDER.body as string)).toBeOnTheScreen();
  });

  it('shows "Your feed is empty" with a way to Discover when no club has posted (FR-74)', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [], false));
    const callbacks = makeCallbacks();
    await render(feedScreen({}, callbacks));

    expect(await screen.findByText('Your feed is empty')).toBeOnTheScreen();
    expect(
      screen.getByText('Join or follow clubs and project teams to see their posts here, newest first.'),
    ).toBeOnTheScreen();
    // Nothing was shown, so there is nothing to be caught up with
    expect(screen.queryByText('You are all caught up.')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Discover clubs' }));
    expect(callbacks.onDiscover).toHaveBeenCalledTimes(1);
  });

  it('shows a busy loading state until the first page answers', async () => {
    const page1 = deferred();
    routes[PAGE(1)] = () => page1.promise;
    await render(feedScreen());

    expect(screen.getByLabelText('Loading your feed')).toBeBusy();
    expect(screen.queryByText('Your feed is empty')).toBeNull();

    await act(async () => page1.resolve(jsonResponse(200, feedPage(1, [NEWEST], false))));
    expect(await screen.findByText(NEWEST.body as string)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Loading your feed')).toBeNull();
  });

  it.each(['captain', 'manager'] as const)('offers "New post" to the %s of a club (FR-63)', async (role) => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST], false));
    routes['GET /users/me/clubs'] = () => jsonResponse(200, clubsWithRole(role));
    const callbacks = makeCallbacks();
    await render(feedScreen({}, callbacks));

    const button = await screen.findByRole('button', { name: 'New post' });
    expect(within(button).getByText('Post')).toBeOnTheScreen();
    await fireEvent.press(button);
    expect(callbacks.onNewPost).toHaveBeenCalledTimes(1);
  });

  it('hides "New post" from a user who is only a Member or a follower (FR-40, FR-63)', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST], false));
    routes['GET /users/me/clubs'] = () => jsonResponse(200, clubsWithRole('member'));
    await render(feedScreen());

    await screen.findByText(NEWEST.body as string);
    await waitFor(() => expect(requests()).toContain('GET /users/me/clubs'));
    expect(screen.queryByRole('button', { name: 'New post' })).toBeNull();
  });

  it('keeps the feed working, without "New post", when the clubs of the user cannot be loaded', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST], false));
    routes['GET /users/me/clubs'] = () => jsonResponse(500, { error: 'Database unavailable.' });
    const callbacks = makeCallbacks();
    await render(feedScreen({}, callbacks));

    expect(await screen.findByText(NEWEST.body as string)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'New post' })).toBeNull();
    expect(screen.queryByText('Database unavailable.')).toBeNull();
    expect(callbacks.onSessionEnded).not.toHaveBeenCalled();
  });

  it('shows a failed refresh at the top, above the posts that are still shown, and retries page 1', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST, OLDER], false));
    const callbacks = makeCallbacks();
    const view = await render(feedScreen({ refreshKey: 0 }, callbacks));
    await screen.findByText(NEWEST.body as string);

    // Back on the tab: page 1 again, which fails this time
    routes[PAGE(1)] = () => jsonResponse(503, { error: 'The feed is not available right now.' });
    await view.rerender(feedScreen({ refreshKey: 1 }, callbacks));

    expect(await screen.findByText('The feed is not available right now.')).toBeOnTheScreen();
    expect(screen.getByText(NEWEST.body as string)).toBeOnTheScreen();
    const texts = textsInOrder();
    expect(texts.indexOf('The feed is not available right now.')).toBeLessThan(texts.indexOf(NEWEST.body as string));
    // Shown once, at the top only
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1);
    expect(screen.queryByText('You are all caught up.')).toBeNull();

    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST, OLDER], false));
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.queryByText('The feed is not available right now.')).toBeNull());
    expect(requests().filter((key) => key === PAGE(1))).toHaveLength(3);
    expect(screen.getByText('You are all caught up.')).toBeOnTheScreen();
  });

  it('shows a failed next page at the end of the list, and Try again loads that page', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST, OLDER], true));
    await render(feedScreen());
    await screen.findByText(NEWEST.body as string);

    routes[PAGE(2)] = () => jsonResponse(500, { error: 'Could not load more posts.' });
    await reachEnd();

    expect(await screen.findByText('Could not load more posts.')).toBeOnTheScreen();
    const texts = textsInOrder();
    expect(texts.indexOf('Could not load more posts.')).toBeGreaterThan(texts.indexOf(OLDER.body as string));
    // While the error is shown, reaching the end again does not ask again by itself
    await reachEnd();
    expect(requests().filter((key) => key === PAGE(2))).toHaveLength(1);

    routes[PAGE(2)] = () => jsonResponse(200, feedPage(2, [OLDEST], false));
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(OLDEST.body as string)).toBeOnTheScreen();
    expect(screen.queryByText('Could not load more posts.')).toBeNull();
    expect(requests().filter((key) => key === PAGE(2))).toHaveLength(2);
    expect(requests()).not.toContain(PAGE(3));
  });

  it('shows the error with Try again when the first page cannot load', async () => {
    routes[PAGE(1)] = async () => {
      throw new TypeError('Network request failed');
    };
    await render(feedScreen());

    expect(await screen.findByText('Could not reach the server. Try again.')).toBeOnTheScreen();
    expect(screen.queryByText('Your feed is empty')).toBeNull();

    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST], false));
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(NEWEST.body as string)).toBeOnTheScreen();
  });

  it('ends the session when the feed answers 401 (FR-15)', async () => {
    routes[PAGE(1)] = () => jsonResponse(401, { error: 'Your session has ended. Please log in again.' });
    const callbacks = makeCallbacks();
    await render(feedScreen({}, callbacks));

    await waitFor(() =>
      expect(callbacks.onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'),
    );
  });

  it('pull to refresh loads page 1 again and checks "New post" again', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [OLDER], false));
    await render(feedScreen());
    await screen.findByText(OLDER.body as string);
    expect(screen.queryByRole('button', { name: 'New post' })).toBeNull();

    // Meanwhile a new post was published and the user became a Manager
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST, OLDER], false));
    routes['GET /users/me/clubs'] = () => jsonResponse(200, clubsWithRole('manager'));
    const refreshControl = feedList().props.refreshControl as ReactElement<{ onRefresh: () => Promise<void> }>;
    await act(async () => refreshControl.props.onRefresh());

    expect(await screen.findByText(NEWEST.body as string)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'New post' })).toBeOnTheScreen();
  });

  it('keeps the place of a user who scrolled into later pages when the tab comes back into view', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST], true));
    routes[PAGE(2)] = () => jsonResponse(200, feedPage(2, [OLDER], false));
    const callbacks = makeCallbacks();
    const view = await render(feedScreen({ refreshKey: 0 }, callbacks));
    await screen.findByText(NEWEST.body as string);
    await reachEnd();
    await screen.findByText(OLDER.body as string);

    await view.rerender(feedScreen({ refreshKey: 1 }, callbacks));

    // "New post" is checked again, but the feed is not reloaded from page 1
    await waitFor(() => expect(requests().filter((key) => key === 'GET /users/me/clubs')).toHaveLength(2));
    expect(requests().filter((key) => key === PAGE(1))).toHaveLength(1);
    expect(screen.getByText(OLDER.body as string)).toBeOnTheScreen();
  });
});

describe('HomeFeedScreen for a Platform Administrator and after a delete', () => {
  it('shows an administrator the like counts without Like buttons (FR-40)', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST], false));
    await render(feedScreen({ isAdmin: true }));
    await screen.findByText(NEWEST.body as string);

    expect(screen.queryByRole('button', { name: /^(Like|Unlike)/ })).toBeNull();
    expect(screen.getByRole('text', { name: `${NEWEST.like_count} ${NEWEST.like_count === 1 ? 'like' : 'likes'}` })).toBeOnTheScreen();
  });

  it('does not ask an administrator to join clubs when the feed is empty', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [], false));
    await render(feedScreen({ isAdmin: true }));

    expect(await screen.findByText('Posts of the clubs you follow show up here, newest first.')).toBeOnTheScreen();
    expect(screen.queryByText(/Join or follow/)).toBeNull();
  });

  it("shows a like given on the post's own page, also for a post on a later page (FR-68)", async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST], true));
    routes[PAGE(2)] = () => jsonResponse(200, feedPage(2, [OLDER], false));
    await render(feedScreen());
    await screen.findByText(NEWEST.body as string);
    await reachEnd();
    await screen.findByText(OLDER.body as string);

    await act(async () => announcePostLiked(OLDER.id, true, 5));

    expect(screen.getByRole('button', { name: 'Unlike post by ITU Robotics Team. 5 likes' })).toBeSelected();
    expect(screen.getAllByRole('button', { name: 'Like post by ITU Robotics Team. 0 likes' })).toHaveLength(1);
  });

  it('drops a post deleted on its own page, also from a later page (FR-66)', async () => {
    routes[PAGE(1)] = () => jsonResponse(200, feedPage(1, [NEWEST], true));
    routes[PAGE(2)] = () => jsonResponse(200, feedPage(2, [OLDER], false));
    await render(feedScreen());
    await screen.findByText(NEWEST.body as string);
    await reachEnd();
    await screen.findByText(OLDER.body as string);

    await act(async () => announcePostDeleted(OLDER.id));

    expect(screen.queryByText(OLDER.body as string)).toBeNull();
    expect(screen.getByText(NEWEST.body as string)).toBeOnTheScreen();
  });
});
