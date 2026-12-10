import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';

import type { DiscoverClub, DiscoverEvent, DiscoverPost } from '../src/api/discover';
import { announcePostDeleted } from '../src/postEvents';
import { forgetKnownPreferences } from '../src/preferences';
import DiscoverScreen, { DISCOVER_FILTERS_KEY } from '../src/screens/DiscoverScreen';
import { colors } from '../src/theme';

// The device store that keeps the Discover filters between visits, emptied before each test
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
const stored = new Map<string, string>();

const CLUB_1: DiscoverClub = {
  id: 1,
  name: 'İTÜ Yapay Zeka Kulübü',
  kind: 'club',
  category: 'technology',
  description: 'Seminars and AI competition teams.',
  logo_url: null,
  contact_info: 'ai@itu.edu.tr',
  member_count: 120,
  follower_count: 84,
  my_role: 'student',
  is_following: false,
  created_at: '2026-10-15T10:00:00Z',
};

const CLUB_2: DiscoverClub = {
  id: 2,
  name: 'ITU Robotics Team',
  kind: 'project_team',
  category: 'engineering',
  description: 'Autonomous mobile robots.',
  logo_url: null,
  contact_info: null,
  member_count: 42,
  follower_count: 10,
  my_role: 'captain',
  is_following: true,
  created_at: '2026-10-18T10:00:00Z',
};

const EVENT_1: DiscoverEvent = {
  id: 101,
  club_id: 1,
  title: 'LLM & RAG Architecture Talk',
  description: 'Open technical seminar.',
  event_type: 'lecture',
  starts_at: '2026-12-15T15:00:00Z',
  ends_at: '2026-12-15T17:00:00Z',
  location: 'MED A-101',
  visibility: 'public',
  created_at: '2026-12-01T09:00:00Z',
  club: { id: 1, name: 'İTÜ Yapay Zeka Kulübü', logo_url: null, kind: 'club', category: 'technology' },
  rsvp_counts: { going: 48, not_going: 4 },
  my_rsvp: 'going',
};

const POST_1: DiscoverPost = {
  id: 201,
  club_id: 2,
  author_id: 5,
  body: 'Rover passed its outdoor test!',
  media: [],
  like_count: 64,
  comment_count: 9,
  liked: false,
  created_at: '2026-12-06T12:00:00Z',
  updated_at: '2026-12-06T12:00:00Z',
  club: { id: 2, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' },
};

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

function requestedPaths() {
  return fetchMock.mock.calls.map(
    ([input, init]) => `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  stored.clear();
  forgetKnownPreferences();
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => stored.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => {
    stored.set(key, value);
  });
});

// The type, event type and category chips sit in the dropdown under the Filters button
async function openFilters() {
  await fireEvent.press(screen.getByRole('button', { name: /^Filters/ }));
}

async function renderDiscover(overrides?: Partial<{ onSessionEnded: jest.Mock; onOpenClub: jest.Mock }>) {
  const onSessionEnded = overrides?.onSessionEnded ?? jest.fn();
  const onOpenClub = overrides?.onOpenClub ?? jest.fn();
  await render(
    <DiscoverScreen
      onSessionEnded={onSessionEnded}
      onOpenClub={onOpenClub}
      searchDebounceMs={0}
    />,
  );
  return { onSessionEnded, onOpenClub };
}

describe('DiscoverScreen (M-09, WBS-18.2, FR-75..79)', () => {
  it('loads approved clubs, filters by search and category, and toggles Follow inline', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, {
          clubs: [CLUB_1],
          total: 2,
          page: 1,
          per_page: 1,
          total_pages: 2,
          has_next: true,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          clubs: [CLUB_2],
          total: 2,
          page: 2,
          per_page: 1,
          total_pages: 2,
          has_next: false,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(201, { club_id: 1, is_following: true }))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          clubs: [CLUB_2],
          total: 1,
          page: 1,
          per_page: 20,
          total_pages: 1,
          has_next: false,
        }),
      );

    await renderDiscover();

    expect(await screen.findByText('İTÜ Yapay Zeka Kulübü')).toBeOnTheScreen();
    expect(screen.getByText('120 members · 84 followers')).toBeOnTheScreen();

    // Load page 2 (FR-79 pagination)
    await fireEvent.press(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('ITU Robotics Team')).toBeOnTheScreen();
    expect(screen.getByText('Captain')).toBeOnTheScreen();

    // Follow CLUB_1 inline
    await fireEvent.press(screen.getByRole('button', { name: 'Follow İTÜ Yapay Zeka Kulübü' }));
    expect(await screen.findByText('120 members · 85 followers')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Unfollow İTÜ Yapay Zeka Kulübü' })).toBeOnTheScreen();

    // Filter by category chip
    await openFilters();
    await fireEvent.press(screen.getByRole('button', { name: 'Category: Engineering' }));
    await waitFor(() => expect(requestedPaths()).toContain('GET /discover/clubs?category=engineering&page=1'));
  });

  it('switches to Events and Posts tabs, formats UTC schedules, and toggles post Likes', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, { clubs: [CLUB_1], total: 1, page: 1, per_page: 20, total_pages: 1, has_next: false }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, { events: [EVENT_1], total: 1, page: 1, per_page: 20, total_pages: 1, has_next: false }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, { posts: [POST_1], total: 1, page: 1, per_page: 20, total_pages: 1, has_next: false }),
      )
      .mockResolvedValueOnce(jsonResponse(201, { post_id: 201, liked: true, like_count: 65 }));

    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');

    // Switch to Events tab
    await fireEvent.press(screen.getByRole('tab', { name: 'Events' }));
    expect(await screen.findByText('LLM & RAG Architecture Talk')).toBeOnTheScreen();
    // 15:00-17:00 UTC displays as 18:00-20:00 on a device in Istanbul (UTC+3, see jest.global-setup.js)
    expect(screen.getByText('Tue 15 Dec, 18:00–20:00 · MED A-101')).toBeOnTheScreen();
    expect(screen.getByText('Going')).toBeOnTheScreen();
    expect(screen.getByText('48 going')).toBeOnTheScreen();

    // Switch to Posts tab (popular posts ranked by likes)
    await fireEvent.press(screen.getByRole('tab', { name: 'Posts' }));
    expect(await screen.findByText('Rover passed its outdoor test!')).toBeOnTheScreen();
    expect(screen.getByText('64')).toBeOnTheScreen();

    // Like post inline
    await fireEvent.press(screen.getByRole('button', { name: 'Like post by ITU Robotics Team' }));
    expect(await screen.findByText('65')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Unlike post by ITU Robotics Team' })).toBeOnTheScreen();
  });

  it('shows a resettable empty state when filters match nothing, and ends session on 401', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, { clubs: [CLUB_1], total: 1, page: 1, per_page: 20, total_pages: 1, has_next: false }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, { clubs: [], total: 0, page: 1, per_page: 20, total_pages: 0, has_next: false }),
      )
      .mockResolvedValueOnce(jsonResponse(401, { error: 'Your session has ended. Please log in again.' }));

    const { onSessionEnded } = await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');

    await fireEvent.changeText(screen.getByLabelText('Search clubs and project teams...'), 'nonexistent');
    expect(await screen.findByRole('header', { name: 'No matching clubs or project teams' })).toBeOnTheScreen();

    // Reset filters triggers a fresh load, which returns 401 here
    // (the button of the empty state; the one under the chips is named "Reset active Discover filters")
    await fireEvent.press(screen.getByRole('button', { name: 'Reset filters' }));

    await waitFor(() =>
      expect(onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'),
    );
  });
});

// Everything that can be pressed is at least 48 px tall to touch, also where the chip or pill
// drawn inside it is smaller (NFR-13)
describe('DiscoverScreen touch targets and states (NFR-13)', () => {
  const page = (key: 'clubs' | 'events' | 'posts', items: unknown[]) =>
    jsonResponse(200, { [key]: items, total: items.length, page: 1, per_page: 20, total_pages: 1, has_next: false });

  // Answers every list request of the screen, whatever the filters are
  function answerLists(lists: { clubs?: DiscoverClub[]; events?: DiscoverEvent[]; posts?: DiscoverPost[] }) {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/discover/clubs')) return page('clubs', lists.clubs ?? []);
      if (url.includes('/discover/events')) return page('events', lists.events ?? []);
      if (url.includes('/discover/posts')) return page('posts', lists.posts ?? []);
      throw new Error(`Unexpected request in test: ${url}`);
    });
  }

  const styleOf = (element: TestInstance) => StyleSheet.flatten(element.props.style) ?? {};

  function expectTouchTarget(element: TestInstance) {
    expect(styleOf(element).minHeight).toBeGreaterThanOrEqual(48);
  }

  it('keeps the tabs 48 px tall, with their role, name and selected state', async () => {
    answerLists({ clubs: [CLUB_1], events: [EVENT_1] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    tabs.forEach(expectTouchTarget);
    expect(screen.getByRole('tab', { name: 'Clubs' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Events' })).not.toBeSelected();
    expect(screen.getByRole('tab', { name: 'Posts' })).not.toBeSelected();

    await fireEvent.press(screen.getByRole('tab', { name: 'Events' }));
    expect(await screen.findByText('LLM & RAG Architecture Talk')).toBeOnTheScreen();

    expect(screen.getByRole('tab', { name: 'Events' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Clubs' })).not.toBeSelected();
    screen.getAllByRole('tab').forEach(expectTouchTarget);
  });

  it('keeps every filter chip 48 px tall, as a button named after its filter that says when it is selected', async () => {
    answerLists({ clubs: [CLUB_1, CLUB_2] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    await openFilters();

    // Type: All, Clubs, Project teams. Category: All and the eleven categories.
    const chips = screen.getAllByRole('button', { name: /^(Type|Category): / });
    expect(chips).toHaveLength(3 + 12);
    chips.forEach(expectTouchTarget);
    expect(screen.getByRole('button', { name: 'Type: All' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Category: All' })).toBeSelected();
    expect(chips.filter((chip) => chip.props.accessibilityState.selected === true)).toHaveLength(2);

    await fireEvent.press(screen.getByRole('button', { name: 'Type: Project teams' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Category: Engineering' }));
    await waitFor(() =>
      expect(requestedPaths()).toContain('GET /discover/clubs?category=engineering&kind=project_team&page=1'),
    );

    expect(screen.getByRole('button', { name: 'Type: Project teams' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Type: All' })).not.toBeSelected();
    expect(screen.getByRole('button', { name: 'Type: Clubs' })).not.toBeSelected();
    expect(screen.getByRole('button', { name: 'Category: Engineering' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Category: All' })).not.toBeSelected();
    expect(screen.getByRole('button', { name: 'Category: Technology' })).not.toBeSelected();
    // A selected chip is still 48 px tall, and its label is white on the fill
    const selectedChip = screen.getByRole('button', { name: 'Category: Engineering' });
    expectTouchTarget(selectedChip);
    expect(within(selectedChip).getByText('Engineering')).toHaveStyle({ color: colors.onPrimary });

    // Pressing the selected chip again takes the filter off
    await fireEvent.press(selectedChip);
    expect(screen.getByRole('button', { name: 'Category: Engineering' })).not.toBeSelected();
    expect(screen.getByRole('button', { name: 'Category: All' })).toBeSelected();
  });

  it('keeps the event type chips 48 px tall on the Events tab', async () => {
    answerLists({ clubs: [CLUB_1], events: [EVENT_1] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    await fireEvent.press(screen.getByRole('tab', { name: 'Events' }));
    await screen.findByText('LLM & RAG Architecture Talk');
    await openFilters();

    // Event type: All and the four types. Category: All and the eleven categories.
    const chips = screen.getAllByRole('button', { name: /^(Event type|Category): / });
    expect(chips).toHaveLength(5 + 12);
    chips.forEach(expectTouchTarget);

    await fireEvent.press(screen.getByRole('button', { name: 'Event type: Workshop' }));
    expect(screen.getByRole('button', { name: 'Event type: Workshop' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Event type: All' })).not.toBeSelected();
  });

  it('keeps Clear in the search box and Reset filters 48 px tall, as named buttons that do their job', async () => {
    answerLists({ clubs: [CLUB_1] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    // Nothing to clear or reset yet
    expect(screen.queryByRole('button', { name: 'Clear search text' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reset active Discover filters' })).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Search clubs and project teams...'), 'yapay');
    await waitFor(() => expect(requestedPaths()).toContain('GET /discover/clubs?q=yapay&page=1'));

    const clear = screen.getByRole('button', { name: 'Clear search text' });
    expectTouchTarget(clear);
    expect(within(clear).getByText('Clear')).toBeOnTheScreen();
    const reset = screen.getByRole('button', { name: 'Reset active Discover filters' });
    expectTouchTarget(reset);
    expect(within(reset).getByText('Reset filters')).toBeOnTheScreen();

    await fireEvent.press(clear);
    expect(screen.getByLabelText('Search clubs and project teams...')).toHaveDisplayValue('');
    expect(screen.queryByRole('button', { name: 'Clear search text' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reset active Discover filters' })).toBeNull();

    // Reset filters takes off the search word and the chips together
    await fireEvent.changeText(screen.getByLabelText('Search clubs and project teams...'), 'yapay');
    await openFilters();
    await fireEvent.press(screen.getByRole('button', { name: 'Category: Technology' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Reset active Discover filters' }));

    expect(screen.getByLabelText('Search clubs and project teams...')).toHaveDisplayValue('');
    expect(screen.getByRole('button', { name: 'Category: All' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Category: Technology' })).not.toBeSelected();
    expect(screen.queryByRole('button', { name: 'Reset active Discover filters' })).toBeNull();
    await waitFor(() => expect(requestedPaths().at(-1)).toBe('GET /discover/clubs?page=1'));
  });

  it('keeps Reset filters of the empty state 48 px tall', async () => {
    answerLists({ clubs: [] });
    await renderDiscover();
    expect(await screen.findByRole('header', { name: 'No clubs available yet' })).toBeOnTheScreen();
    // Without filters there is nothing to reset
    expect(screen.queryByRole('button', { name: 'Reset filters' })).toBeNull();

    await openFilters();
    await fireEvent.press(screen.getByRole('button', { name: 'Category: Sports' }));

    expect(await screen.findByRole('header', { name: 'No matching clubs or project teams' })).toBeOnTheScreen();
    expectTouchTarget(screen.getByRole('button', { name: 'Reset filters' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Reset filters' }));
    expect(await screen.findByRole('header', { name: 'No clubs available yet' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Category: All' })).toBeSelected();
  });

  it('keeps Follow 48 px tall, named after the club, and selected only when the user follows it', async () => {
    answerLists({ clubs: [CLUB_1, CLUB_2] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');

    const follow = screen.getByRole('button', { name: 'Follow İTÜ Yapay Zeka Kulübü' });
    expectTouchTarget(follow);
    expect(follow).not.toBeSelected();
    expect(follow).toBeEnabled();
    expect(within(follow).getByText('Follow')).toBeOnTheScreen();

    const following = screen.getByRole('button', { name: 'Unfollow ITU Robotics Team' });
    expectTouchTarget(following);
    expect(following).toBeSelected();
    expect(within(following).getByText('Following')).toBeOnTheScreen();
  });

  it('is busy and cannot be pressed twice while a Follow request is on its way', async () => {
    answerLists({ clubs: [CLUB_1] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    let answer!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Follow İTÜ Yapay Zeka Kulübü' }));
    const busy = screen.getByRole('button', { name: 'Follow İTÜ Yapay Zeka Kulübü' });
    expect(busy).toBeBusy();
    expect(busy).toBeDisabled();
    expectTouchTarget(busy);
    await fireEvent.press(busy);
    expect(requestedPaths().filter((path) => path === 'POST /clubs/1/follow')).toHaveLength(1);

    await act(async () => answer(jsonResponse(201, { club_id: 1, is_following: true })));
    const following = await screen.findByRole('button', { name: 'Unfollow İTÜ Yapay Zeka Kulübü' });
    expect(following).toBeSelected();
    expect(following).toBeEnabled();
    expect(following).not.toBeBusy();
    expect(screen.getByText('120 members · 85 followers')).toBeOnTheScreen();
  });

  it('keeps Like 48 px tall, named after the club, and selected only on a liked post', async () => {
    const likedPost: DiscoverPost = { ...POST_1, id: 202, body: 'Open day photos', like_count: 12, liked: true };
    answerLists({ clubs: [CLUB_1], posts: [POST_1, likedPost] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    await fireEvent.press(screen.getByRole('tab', { name: 'Posts' }));
    await screen.findByText('Open day photos');

    const like = screen.getByRole('button', { name: 'Like post by ITU Robotics Team' });
    expectTouchTarget(like);
    expect(like).not.toBeSelected();
    expect(like).toBeEnabled();
    expect(within(like).getByText('64')).toHaveStyle({ color: colors.text });

    const unlike = screen.getByRole('button', { name: 'Unlike post by ITU Robotics Team' });
    expectTouchTarget(unlike);
    expect(unlike).toBeSelected();
    expect(within(unlike).getByText('12')).toBeOnTheScreen();
  });

  it('draws the pill of a liked post as an accent fill with white on it: accent is never a text colour (StyleGuide §1)', async () => {
    const likedPost: DiscoverPost = { ...POST_1, liked: true };
    answerLists({ clubs: [CLUB_1], posts: [likedPost] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    await fireEvent.press(screen.getByRole('tab', { name: 'Posts' }));
    await screen.findByText('Rover passed its outdoor test!');

    const unlike = screen.getByRole('button', { name: 'Unlike post by ITU Robotics Team' });
    const accentFills = unlike.queryAll(
      (node) => node.type === 'View' && styleOf(node).backgroundColor === colors.accent,
    );
    expect(accentFills).toHaveLength(1);
    // The count is white, and it is drawn inside the accent pill
    const count = within(unlike).getByText('64');
    expect(count).toHaveStyle({ color: colors.onPrimary });
    expect(within(accentFills[0]).getByText('64')).toBe(count);
    // Nothing in the button is written in the accent colour: neither the count nor the heart icon
    expect(unlike.queryAll((node) => styleOf(node).color === colors.accent)).toHaveLength(0);
    const texts = within(unlike).getAllByText(/./, { includeHiddenElements: true });
    expect(texts).toHaveLength(2);
    texts.forEach((text) => expect(text).toHaveStyle({ color: colors.onPrimary }));
  });

  it('turns the pill into the accent fill with a white count when a post is liked, and back when unliked', async () => {
    answerLists({ clubs: [CLUB_1], posts: [POST_1] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    await fireEvent.press(screen.getByRole('tab', { name: 'Posts' }));
    await screen.findByText('Rover passed its outdoor test!');
    const accentFillsIn = (button: TestInstance) =>
      button.queryAll((node) => node.type === 'View' && styleOf(node).backgroundColor === colors.accent);
    expect(accentFillsIn(screen.getByRole('button', { name: 'Like post by ITU Robotics Team' }))).toHaveLength(0);

    fetchMock.mockResolvedValueOnce(jsonResponse(201, { post_id: 201, liked: true, like_count: 65 }));
    await fireEvent.press(screen.getByRole('button', { name: 'Like post by ITU Robotics Team' }));

    const unlike = await screen.findByRole('button', { name: 'Unlike post by ITU Robotics Team' });
    expect(unlike).toBeSelected();
    expectTouchTarget(unlike);
    expect(accentFillsIn(unlike)).toHaveLength(1);
    expect(within(unlike).getByText('65')).toHaveStyle({ color: colors.onPrimary });

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { post_id: 201, liked: false, like_count: 64 }));
    await fireEvent.press(unlike);

    const like = await screen.findByRole('button', { name: 'Like post by ITU Robotics Team' });
    expect(like).not.toBeSelected();
    expect(accentFillsIn(like)).toHaveLength(0);
    expect(within(like).getByText('64')).toHaveStyle({ color: colors.text });
  });
});

describe('DiscoverScreen Filters dropdown and saved selection', () => {
  const page = (key: 'clubs' | 'events' | 'posts', items: unknown[]) =>
    jsonResponse(200, { [key]: items, total: items.length, page: 1, per_page: 20, total_pages: 1, has_next: false });

  function answerLists(lists: { clubs?: DiscoverClub[]; events?: DiscoverEvent[]; posts?: DiscoverPost[] }) {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/discover/clubs')) return page('clubs', lists.clubs ?? []);
      if (url.includes('/discover/events')) return page('events', lists.events ?? []);
      if (url.includes('/discover/posts')) return page('posts', lists.posts ?? []);
      throw new Error(`Unexpected request in test: ${url}`);
    });
  }

  it('keeps the chips in a dropdown opened by a 48 px icon button in the header, which counts the choices in use', async () => {
    answerLists({ clubs: [CLUB_1, CLUB_2] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');

    // Closed: no chips on the page, only the button
    expect(screen.queryByRole('button', { name: /^(Type|Category): / })).toBeNull();
    const button = screen.getByRole('button', { name: 'Filters' });
    expect(StyleSheet.flatten(button.props.style).minHeight).toBeGreaterThanOrEqual(48);
    // An icon only, in the teal header beside the title. The header and the Clubs / Events /
    // Posts tabs on its edge stay in place; the search box scrolls with the list.
    expect(within(button).queryByText(/./)).toBeNull();
    expect(screen.getByRole('header', { name: 'Discover' })).toBeOnTheScreen();
    const inList = (node: TestInstance) => {
      for (let parent = node.parent; parent; parent = parent.parent) if (parent.type === 'RCTScrollView') return true;
      return false;
    };
    expect(inList(button)).toBe(false);
    expect(inList(screen.getByRole('tab', { name: 'Clubs' }))).toBe(false);
    expect(inList(screen.getByLabelText('Search clubs and project teams...'))).toBe(true);
    expect(button).toBeCollapsed();

    await fireEvent.press(button);
    expect(screen.getByRole('button', { name: 'Filters' })).toBeExpanded();
    await fireEvent.press(screen.getByRole('button', { name: 'Type: Project teams' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Category: Engineering' }));
    await waitFor(() =>
      expect(requestedPaths()).toContain('GET /discover/clubs?category=engineering&kind=project_team&page=1'),
    );

    // Done closes the dropdown; the button says what is chosen, and Reset stays on the page
    await fireEvent.press(screen.getByRole('button', { name: 'Done, hide the filter options' }));
    expect(screen.queryByRole('button', { name: /^(Type|Category): / })).toBeNull();
    const closed = screen.getByRole('button', { name: 'Filters, 2 selected: Project teams, Engineering' });
    expect(closed).toBeCollapsed();
    expect(within(closed).getByText('2')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Reset active Discover filters' }));
    await waitFor(() => expect(requestedPaths().at(-1)).toBe('GET /discover/clubs?page=1'));
    expect(screen.getByRole('button', { name: 'Filters' })).toBeOnTheScreen();
  });

  it('remembers the tab and the dropdown choices for the next visit, but not the search word', async () => {
    answerLists({ clubs: [CLUB_1], events: [EVENT_1] });
    const first = await render(<DiscoverScreen onSessionEnded={jest.fn()} searchDebounceMs={0} />);
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    await fireEvent.press(screen.getByRole('tab', { name: 'Events' }));
    await screen.findByText('LLM & RAG Architecture Talk');
    await openFilters();
    await fireEvent.press(screen.getByRole('button', { name: 'Event type: Workshop' }));
    await fireEvent.changeText(screen.getByLabelText('Search public events...'), 'rag');
    await waitFor(() => expect(requestedPaths()).toContain('GET /discover/events?q=rag&event_type=workshop&page=1'));
    await waitFor(() =>
      expect(JSON.parse(stored.get(DISCOVER_FILTERS_KEY) ?? '{}')).toEqual({
        tab: 'events',
        category: null,
        kind: null,
        eventType: 'workshop',
      }),
    );
    await first.unmount();

    // A new run of the app reads the choices from the device before loading anything
    forgetKnownPreferences();
    fetchMock.mockClear();
    await render(<DiscoverScreen onSessionEnded={jest.fn()} searchDebounceMs={0} />);
    expect(await screen.findByText('LLM & RAG Architecture Talk')).toBeOnTheScreen();
    expect(requestedPaths()).toEqual(['GET /discover/events?event_type=workshop&page=1']);
    expect(screen.getByRole('tab', { name: 'Events' })).toBeSelected();
    expect(screen.getByLabelText('Search public events...')).toHaveDisplayValue('');
    expect(screen.getByRole('button', { name: 'Filters, 1 selected: Workshop' })).toBeOnTheScreen();
  });

  it('starts from All when the saved choices are damaged or unknown', async () => {
    stored.set(DISCOVER_FILTERS_KEY, JSON.stringify({ tab: 'people', category: 'cooking', kind: 'club', eventType: 7 }));
    answerLists({ clubs: [CLUB_1] });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    // Only the known value (Type: Clubs) is kept
    expect(requestedPaths()).toEqual(['GET /discover/clubs?kind=club&page=1']);
    expect(screen.getByRole('tab', { name: 'Clubs' })).toBeSelected();
  });

  it('refreshes the first page quietly when the tab comes back into view', async () => {
    answerLists({ clubs: [CLUB_1] });
    const onSessionEnded = jest.fn();
    const view = await render(<DiscoverScreen onSessionEnded={onSessionEnded} searchDebounceMs={0} refreshKey={0} />);
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    expect(requestedPaths()).toEqual(['GET /discover/clubs?page=1']);

    answerLists({ clubs: [{ ...CLUB_1, is_following: true, follower_count: 85 }] });
    await view.rerender(<DiscoverScreen onSessionEnded={onSessionEnded} searchDebounceMs={0} refreshKey={1} />);
    expect(await screen.findByRole('button', { name: 'Unfollow İTÜ Yapay Zeka Kulübü' })).toBeOnTheScreen();
    // The list stayed on the screen meanwhile (no loading state)
    expect(requestedPaths()).toEqual(['GET /discover/clubs?page=1', 'GET /discover/clubs?page=1']);
  });
});

describe('DiscoverScreen staying up to date, and for a Platform Administrator', () => {
  const clubsPage = (page: number, clubs: DiscoverClub[], hasNext: boolean) =>
    jsonResponse(200, { clubs, total: 2, page, per_page: 1, total_pages: 2, has_next: hasNext });
  const onePage = (key: 'clubs' | 'posts', items: unknown[]) =>
    jsonResponse(200, { [key]: items, total: items.length, page: 1, per_page: 20, total_pages: 1, has_next: false });

  it('loads every page shown again when the tab comes back, keeping the list as long (FR-75)', async () => {
    let following = false;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/discover/clubs?page=1')) return clubsPage(1, [{ ...CLUB_1, is_following: following }], true);
      if (url.endsWith('/discover/clubs?page=2')) return clubsPage(2, [CLUB_2], false);
      throw new Error(`Unexpected request in test: ${url}`);
    });
    const onSessionEnded = jest.fn();
    const view = await render(<DiscoverScreen onSessionEnded={onSessionEnded} searchDebounceMs={0} refreshKey={0} />);
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    await fireEvent.press(screen.getByRole('button', { name: 'Load more' }));
    await screen.findByText('ITU Robotics Team');

    // Followed on the club page meanwhile
    following = true;
    await view.rerender(<DiscoverScreen onSessionEnded={onSessionEnded} searchDebounceMs={0} refreshKey={1} />);

    expect(await screen.findByRole('button', { name: 'Unfollow İTÜ Yapay Zeka Kulübü' })).toBeOnTheScreen();
    expect(screen.getByText('ITU Robotics Team')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Loading Discover results')).toBeNull();
    expect(requestedPaths()).toEqual([
      'GET /discover/clubs?page=1',
      'GET /discover/clubs?page=2',
      'GET /discover/clubs?page=1',
      'GET /discover/clubs?page=2',
    ]);
  });

  it('drops a post deleted on its own page from the Posts list', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/discover/clubs')) return onePage('clubs', [CLUB_1]);
      if (url.includes('/discover/posts')) return onePage('posts', [POST_1]);
      throw new Error(`Unexpected request in test: ${url}`);
    });
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    await fireEvent.press(screen.getByRole('tab', { name: 'Posts' }));
    await screen.findByText('Rover passed its outdoor test!');

    await act(async () => announcePostDeleted(POST_1.id));

    expect(screen.queryByText('Rover passed its outdoor test!')).toBeNull();
    expect(screen.getByText('0 results')).toBeOnTheScreen();
  });

  it('shows an administrator the like count of a post without a Like button (FR-40)', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/discover/clubs')) return onePage('clubs', [CLUB_1]);
      if (url.includes('/discover/posts')) return onePage('posts', [POST_1]);
      throw new Error(`Unexpected request in test: ${url}`);
    });
    await render(<DiscoverScreen onSessionEnded={jest.fn()} searchDebounceMs={0} isAdmin />);
    await screen.findByText('İTÜ Yapay Zeka Kulübü');
    await fireEvent.press(screen.getByRole('tab', { name: 'Posts' }));
    await screen.findByText('Rover passed its outdoor test!');

    expect(screen.queryByRole('button', { name: /Like post by/ })).toBeNull();
    expect(screen.getByLabelText('64 likes')).toBeOnTheScreen();
  });

  it('colours the chosen tab with its gradient and keeps the others white', async () => {
    fetchMock.mockImplementation(async () => onePage('clubs', [CLUB_1]));
    await renderDiscover();
    await screen.findByText('İTÜ Yapay Zeka Kulübü');

    const chosen = StyleSheet.flatten(screen.getByRole('tab', { name: 'Clubs' }).props.style);
    expect(chosen.backgroundImage).toMatch(/^linear-gradient\(/);
    const other = StyleSheet.flatten(screen.getByRole('tab', { name: 'Events' }).props.style);
    expect(other.backgroundImage).toBeUndefined();
    expect(other.backgroundColor).toBe(colors.surface);
  });
});
