import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import type { TestInstance } from 'test-renderer';

import type { ClubDetail, ClubMember, ClubPageEvent, JoinRequest } from '../src/api/clubs';
import type { MembershipRole } from '../src/api/discover';
import type { Post } from '../src/api/posts';
import { announcePostLiked } from '../src/postEvents';
import ClubScreen, { type ClubTab } from '../src/screens/ClubScreen';

// A club's page (M-14, FR-41): the actions the viewer's role allows (FR-40), its posts (FR-71),
// upcoming events with teasers of member-only events for non-members (FR-55), and members;
// the Captain and Managers also decide join requests (M-15, FR-45).

const ROBOTICS = { id: 2, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' } as const;

function member(user_id: number, name: string, role: ClubMember['role']): ClubMember {
  return { user_id, name, role, photo_url: null, department: 'Computer Engineering', study_year: 3, joined_at: '2026-10-15T10:00:00Z' };
}

const CAPTAIN = member(1, 'Mert Kaya', 'captain');
const MANAGER = member(5, 'Zeynep Arslan', 'manager');
const AYSE = member(9, 'Ayşe Demir', 'member');
const ELIF = member(7, 'Elif Yılmaz', 'member');

const PUBLIC_EVENT: ClubPageEvent = {
  id: 21,
  club_id: 2,
  title: 'ROS 2 Workshop',
  event_type: 'workshop',
  starts_at: '2026-12-15T15:00:00Z',
  ends_at: '2026-12-15T17:00:00Z',
  location: 'EEB 2104',
  visibility: 'public',
  is_teaser: false,
  description: null,
};

// What a non-member gets of a member-only event: title, type and start only (FR-55)
const TEASER: ClubPageEvent = {
  id: 22,
  club_id: 2,
  title: 'Team strategy meeting',
  event_type: 'meeting',
  starts_at: '2026-12-17T16:00:00Z',
  visibility: 'members',
  is_teaser: true,
};

// Past events, newest first: a public one this year and a member-only teaser from last year
const PAST_EVENT: ClubPageEvent = {
  id: 18,
  club_id: 2,
  title: 'Rover field test',
  event_type: 'social',
  starts_at: '2026-03-10T09:00:00Z',
  ends_at: '2026-03-10T12:00:00Z',
  location: 'Ayazağa campus',
  visibility: 'public',
  is_teaser: false,
  description: null,
};

const PAST_TEASER: ClubPageEvent = {
  id: 11,
  club_id: 2,
  title: 'Budget meeting',
  event_type: 'meeting',
  starts_at: '2025-11-20T15:00:00Z',
  visibility: 'members',
  is_teaser: true,
};

const JOIN_REQUEST: JoinRequest = {
  id: 61,
  user_id: 12,
  status: 'pending',
  created_at: '2026-12-08T10:00:00Z',
  user: { id: 12, name: 'Can Öztürk', photo_url: null, department: 'Physics', study_year: 1 },
};

function club(role: MembershipRole, overrides: Partial<ClubDetail> = {}): ClubDetail {
  return {
    ...ROBOTICS,
    description: 'Autonomous mobile robots and international competitions.',
    contact_info: 'robotics@itu.edu.tr',
    member_count: 4,
    my_role: role,
    is_following: false,
    has_pending_membership_request: false,
    members: [CAPTAIN, MANAGER, AYSE, ELIF],
    upcoming_events: [PUBLIC_EVENT, TEASER],
    past_events: [],
    ...overrides,
  };
}

function makePost(id: number, body: string): Post {
  return {
    id,
    club_id: 2,
    body,
    media: [],
    like_count: 2,
    comment_count: 1,
    liked: false,
    created_at: '2026-12-06T12:00:00Z',
    updated_at: '2026-12-06T12:00:00Z',
    club: ROBOTICS,
  };
}

const POST = makePost(70, 'Rover passed its outdoor test!');

function postsPage(page: number, posts: Post[], hasNext = false) {
  return { posts, total: posts.length, page, per_page: 20, total_pages: page, has_next: hasNext };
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

const POSTS_1 = 'GET /clubs/2/posts?page=1&per_page=20';

type Handler = () => Response;
let routes: Record<string, Handler>;

beforeEach(() => {
  routes = {
    [POSTS_1]: () => jsonResponse(200, postsPage(1, [POST])),
    'GET /clubs/2/membership-requests': () => jsonResponse(200, { requests: [JOIN_REQUEST] }),
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const handler = routes[requestKey(input, init)];
    if (!handler) throw new Error(`Unexpected request in test: ${requestKey(input, init)}`);
    return handler();
  });
  globalThis.fetch = fetchMock;
});

function makeCallbacks() {
  return {
    onBack: jest.fn(),
    onSessionEnded: jest.fn(),
    onOpenEvent: jest.fn(),
    onOpenPost: jest.fn(),
    onOpenUser: jest.fn(),
    onManageMember: jest.fn(),
    onEditClub: jest.fn(),
    onNewEvent: jest.fn(),
    onNewPost: jest.fn(),
  };
}

async function renderClub(
  role: MembershipRole,
  options: { viewerId?: number; initialTab?: ClubTab; club?: Partial<ClubDetail> } = {},
) {
  routes['GET /clubs/2'] = () => jsonResponse(200, { club: club(role, options.club) });
  const callbacks = makeCallbacks();
  await render(<ClubScreen clubId={2} viewerId={options.viewerId ?? ELIF.user_id} initialTab={options.initialTab} {...callbacks} />);
  await screen.findByText('Autonomous mobile robots and international competitions.');
  return callbacks;
}

// Opens the three dots in the header and presses one of its rows
async function choose(action: string) {
  await fireEvent.press(screen.getByRole('button', { name: 'Club options' }));
  await fireEvent.press(screen.getByRole('button', { name: action }));
}

function confirmButton(name: string) {
  const buttons = screen.getAllByRole('button', { name });
  return buttons[buttons.length - 1];
}

function panel(name: 'Posts' | 'Events' | 'Members'): TestInstance {
  const [found] = screen.container.queryAll((node) => node.props.role === 'tabpanel' && node.props['aria-label'] === name);
  if (!found) throw new Error(`The ${name} panel is not shown`);
  return found;
}

describe('ClubScreen for a Student who is not a member (M-14, FR-41)', () => {
  it('shows who the club is, with Request to join and Follow only', async () => {
    const { onBack } = await renderClub('student');

    // The name is said once, in the header, where it may take more lines
    expect(screen.getByRole('header', { name: 'ITU Robotics Team' })).toHaveProp('numberOfLines', 4);
    expect(screen.getAllByText('Project team · Engineering')).toHaveLength(2);
    expect(screen.getByText('4 members')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Your role/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Request to join' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Follow ITU Robotics Team' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Club options' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'New post' })).toBeNull();
    // Join requests are only loaded for the Captain and Managers
    await waitFor(() => expect(requests()).toEqual(['GET /clubs/2', POSTS_1]));

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('keeps the whole description and the contact behind More', async () => {
    await renderClub('student');
    const description = screen.getByText('Autonomous mobile robots and international competitions.');
    expect(description).toHaveProp('numberOfLines', 3);
    expect(screen.queryByText('robotics@itu.edu.tr')).toBeNull();

    const more = screen.getByRole('button', { name: 'More about the club' });
    expect(more).toBeCollapsed();
    await fireEvent.press(more);
    expect(screen.getByText('robotics@itu.edu.tr')).toBeOnTheScreen();
    expect(screen.getByText('Autonomous mobile robots and international competitions.').props.numberOfLines).toBeUndefined();

    await fireEvent.press(screen.getByRole('button', { name: 'Less about the club' }));
    expect(screen.queryByText('robotics@itu.edu.tr')).toBeNull();
  });

  it('offers More without a contact only when three lines cut the description', async () => {
    await renderClub('student', { club: { contact_info: null } });
    const [shown, full] = screen.getAllByText('Autonomous mobile robots and international competitions.', { includeHiddenElements: true });
    const size = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 300, height } } });

    await fireEvent(shown, 'layout', size(44));
    await fireEvent(full, 'layout', size(44));
    expect(screen.queryByRole('button', { name: 'More about the club' })).toBeNull();

    await fireEvent(shown, 'layout', size(66));
    await fireEvent(full, 'layout', size(110));
    expect(screen.getByRole('button', { name: 'More about the club' })).toBeOnTheScreen();
  });

  it('shows the contact at once when there is no description', async () => {
    routes['GET /clubs/2'] = () => jsonResponse(200, { club: club('student', { description: null }) });
    await render(<ClubScreen clubId={2} viewerId={ELIF.user_id} {...makeCallbacks()} />);

    expect(await screen.findByText('robotics@itu.edu.tr')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'More about the club' })).toBeNull();
  });

  it('sends a join request and then says it was sent (FR-43)', async () => {
    routes['POST /clubs/2/membership-requests'] = () => jsonResponse(201, { message: 'Request sent.' });
    await renderClub('student');

    await fireEvent.press(screen.getByRole('button', { name: 'Request to join' }));

    expect(await screen.findByText('Request sent. The Captain or a Manager will decide.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Request sent' })).toBeDisabled();
    expect(requests()).toContain('POST /clubs/2/membership-requests');
  });

  it('shows a request that is already waiting as sent', async () => {
    await renderClub('student', { club: { has_pending_membership_request: true } });

    expect(screen.getByRole('button', { name: 'Request sent' })).toBeDisabled();
  });

  it("shows the server's reason when the join request is refused", async () => {
    routes['POST /clubs/2/membership-requests'] = () =>
      jsonResponse(409, { error: 'You already have a pending request for this club.' });
    await renderClub('student');

    await fireEvent.press(screen.getByRole('button', { name: 'Request to join' }));

    expect(await screen.findByText('You already have a pending request for this club.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Request to join' })).toBeEnabled();
  });

  it('follows and unfollows the club, naming it for screen readers (FR-49, NFR-13)', async () => {
    routes['POST /clubs/2/follow'] = () => jsonResponse(201, { club_id: 2, is_following: true });
    routes['DELETE /clubs/2/follow'] = () => jsonResponse(200, { club_id: 2, is_following: false });
    await renderClub('student');

    const follow = screen.getByRole('button', { name: 'Follow ITU Robotics Team' });
    expect(within(follow).getByText('Follow')).toBeOnTheScreen();
    await fireEvent.press(follow);
    expect(
      await screen.findByText('You follow ITU Robotics Team. Its posts and public events now show in your feed and calendar.'),
    ).toBeOnTheScreen();

    const following = screen.getByRole('button', { name: 'Following ITU Robotics Team' });
    expect(within(following).getByText('Following')).toBeOnTheScreen();
    expect(following.props.accessibilityHint).toBe('Stops following the club');
    await fireEvent.press(following);
    expect(await screen.findByText('You no longer follow ITU Robotics Team.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Follow ITU Robotics Team' })).toBeOnTheScreen();
  });

  it('shows the teaser of a member-only event without its place, and it cannot be opened (FR-55)', async () => {
    const { onOpenEvent } = await renderClub('student');

    await fireEvent.press(screen.getByRole('tab', { name: 'Events (2)' }));
    expect(screen.getByRole('tab', { name: 'Events (2)' })).toBeSelected();

    const events = panel('Events');
    expect(within(events).getByText('Team strategy meeting')).toBeOnTheScreen();
    // 16:00 UTC is 19:00 in Istanbul; a teaser has no end time
    expect(within(events).getByText('Meeting · Thu 17 Dec, 19:00')).toBeOnTheScreen();
    expect(within(events).getByText('Members only')).toBeOnTheScreen();
    expect(within(events).getByText('Join the club to see details.')).toBeOnTheScreen();
    expect(within(events).queryByRole('button', { name: /Team strategy meeting/ })).toBeNull();

    // The public event shows its place and opens
    expect(within(events).getByText('EEB 2104')).toBeOnTheScreen();
    await fireEvent.press(within(events).getByRole('button', { name: /ROS 2 Workshop/ }));
    expect(onOpenEvent).toHaveBeenCalledWith(PUBLIC_EVENT.id);
    expect(screen.queryByRole('button', { name: 'New event' })).toBeNull();
  });

  it("lists the club's posts and opens one (FR-71)", async () => {
    const { onOpenPost } = await renderClub('student');

    const posts = panel('Posts');
    expect(await within(posts).findByText('Rover passed its outdoor test!')).toBeOnTheScreen();
    await fireEvent.press(within(posts).getByRole('button', { name: 'Open post: Rover passed its outdoor test!' }));
    expect(onOpenPost).toHaveBeenCalledWith(POST.id);
  });

  it('says the club has not posted yet, without a way to post', async () => {
    routes[POSTS_1] = () => jsonResponse(200, postsPage(1, []));
    await renderClub('student');

    expect(await screen.findByText('This club has not posted anything yet.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Write the first post' })).toBeNull();
  });

  it('opens the profile of any member from the member list', async () => {
    const { onOpenUser, onManageMember } = await renderClub('student');

    await fireEvent.press(screen.getByRole('tab', { name: 'Members (4)' }));
    expect(screen.queryByRole('header', { name: /^Join requests/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Ayşe Demir, member' }));

    expect(onOpenUser).toHaveBeenCalledWith(AYSE.user_id);
    expect(onManageMember).not.toHaveBeenCalled();
  });
});

describe('ClubScreen for members (FR-40, FR-46)', () => {
  it('shows a Member their role and Leave club, which asks first and then reloads the page', async () => {
    routes['POST /clubs/2/leave'] = () => {
      routes['GET /clubs/2'] = () => jsonResponse(200, { club: club('student') });
      return jsonResponse(200, { message: 'You left the club.' });
    };
    await renderClub('member');
    expect(screen.getByLabelText('Your role: Member')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Request to join' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Club options' }));
    expect(screen.queryByRole('button', { name: 'Edit club' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Leave club' }));
    expect(screen.getByRole('header', { name: 'Leave ITU Robotics Team?' })).toBeOnTheScreen();
    expect(requests()).not.toContain('POST /clubs/2/leave');
    await fireEvent.press(confirmButton('Leave club'));

    expect(await screen.findByText('You left ITU Robotics Team.')).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: 'Request to join' })).toBeOnTheScreen();
    expect(requests().filter((key) => key === 'GET /clubs/2')).toHaveLength(2);
  });

  it("stays in the club and shows the server's reason when leaving fails", async () => {
    routes['POST /clubs/2/leave'] = () => jsonResponse(400, { error: 'You are not a member of this club.' });
    await renderClub('manager', { viewerId: MANAGER.user_id });

    await choose('Leave club');
    await fireEvent.press(confirmButton('Leave club'));

    // In the question itself, which is in view wherever the page is scrolled to
    expect(await screen.findByText('You are not a member of this club.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Leave ITU Robotics Team?' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Your role: Manager', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('stays in the club when the Leave dialog is cancelled', async () => {
    await renderClub('member');

    await choose('Leave club');
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('header', { name: 'Leave ITU Robotics Team?' })).toBeNull());
    expect(screen.getByLabelText('Your role: Member')).toBeOnTheScreen();
    expect(requests()).not.toContain('POST /clubs/2/leave');
  });

  it('gives the Captain Edit club, New post and New event, and explains how to leave', async () => {
    const callbacks = await renderClub('captain', { viewerId: CAPTAIN.user_id });

    expect(screen.queryByRole('button', { name: 'Request to join' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Club options' }));
    expect(screen.queryByRole('button', { name: 'Leave club' })).toBeNull();
    expect(screen.getByText('To leave the club, hand over the Captain role to another member first.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit club' }));
    expect(callbacks.onEditClub).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'New post' }));
    expect(callbacks.onNewPost).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('tab', { name: 'Events (2)' }));
    await fireEvent.press(screen.getByRole('button', { name: 'New event' }));
    expect(callbacks.onNewEvent).toHaveBeenCalledTimes(1);
  });

  it('invites a Manager to write the first post of a club without posts', async () => {
    routes[POSTS_1] = () => jsonResponse(200, postsPage(1, []));
    const { onNewPost } = await renderClub('manager', { viewerId: MANAGER.user_id });

    await fireEvent.press(await screen.findByRole('button', { name: 'Write the first post' }));
    expect(onNewPost).toHaveBeenCalledTimes(1);
  });

  it('shows a Platform Administrator the club without any member actions (FR-40)', async () => {
    await renderClub('admin');

    expect(screen.queryByRole('button', { name: /^Follow/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Request to join' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Club options' })).toBeNull();
    expect(screen.queryByLabelText(/^Your role/)).toBeNull();
    expect(requests()).not.toContain('GET /clubs/2/membership-requests');
  });
});

describe('ClubScreen past events on the Events tab', () => {
  const PAST_TOGGLE = 'Past events, 2';

  it('keeps past events folded below the upcoming ones until the viewer opens them, and folds them again', async () => {
    const { onOpenEvent } = await renderClub('member', { club: { past_events: [PAST_EVENT, PAST_TEASER] } });

    // The tab still counts upcoming events only
    await fireEvent.press(screen.getByRole('tab', { name: 'Events (2)' }));
    const events = panel('Events');
    expect(within(events).getByText('ROS 2 Workshop')).toBeOnTheScreen();

    const toggle = within(events).getByRole('button', { name: PAST_TOGGLE });
    expect(toggle).toBeCollapsed();
    expect(toggle.props.accessibilityHint).toBe('Shows past events');
    expect(within(events).queryByText('Rover field test')).toBeNull();
    expect(within(events).queryByText('Budget meeting')).toBeNull();

    await fireEvent.press(toggle);

    const opened = within(panel('Events')).getByRole('button', { name: PAST_TOGGLE });
    expect(opened).toBeExpanded();
    expect(opened.props.accessibilityHint).toBe('Hides past events');
    // Past rows carry the year, since they can be from an earlier one (09:00 UTC is 12:00 in Istanbul)
    expect(within(panel('Events')).getByText('Rover field test')).toBeOnTheScreen();
    expect(within(panel('Events')).getByText('Social · Tue 10 Mar 2026, 12:00–15:00')).toBeOnTheScreen();
    expect(within(panel('Events')).getByText('Budget meeting')).toBeOnTheScreen();
    expect(within(panel('Events')).getByText('Meeting · Thu 20 Nov 2025, 18:00')).toBeOnTheScreen();
    // Upcoming rows keep their schedule without a year
    expect(within(panel('Events')).getByText('Workshop · Tue 15 Dec, 18:00–20:00')).toBeOnTheScreen();

    await fireEvent.press(within(panel('Events')).getByRole('button', { name: /Rover field test/ }));
    expect(onOpenEvent).toHaveBeenCalledWith(PAST_EVENT.id);

    await fireEvent.press(within(panel('Events')).getByRole('button', { name: PAST_TOGGLE }));

    expect(within(panel('Events')).getByRole('button', { name: PAST_TOGGLE })).toBeCollapsed();
    expect(within(panel('Events')).queryByText('Rover field test')).toBeNull();
    expect(within(panel('Events')).queryByText('Budget meeting')).toBeNull();
    expect(within(panel('Events')).getByText('ROS 2 Workshop')).toBeOnTheScreen();
  });

  it('shows a non-member only the teaser of a past member-only event, which cannot be opened (FR-55)', async () => {
    await renderClub('student', { club: { past_events: [PAST_EVENT, PAST_TEASER] } });

    await fireEvent.press(screen.getByRole('tab', { name: 'Events (2)' }));
    await fireEvent.press(within(panel('Events')).getByRole('button', { name: PAST_TOGGLE }));

    const events = panel('Events');
    expect(within(events).getByText('Budget meeting')).toBeOnTheScreen();
    expect(within(events).queryByRole('button', { name: /Budget meeting/ })).toBeNull();
    // Only the upcoming teaser invites to join; the past one is over
    expect(within(events).getAllByText('Join the club to see details.')).toHaveLength(1);
    expect(within(events).getByRole('button', { name: /Rover field test/ })).toBeOnTheScreen();
  });

  it('shows the past events of a club with no upcoming ones under the empty state', async () => {
    await renderClub('member', { club: { upcoming_events: [], past_events: [PAST_EVENT] } });

    await fireEvent.press(screen.getByRole('tab', { name: 'Events (0)' }));
    const events = panel('Events');
    expect(within(events).getByText('No upcoming events')).toBeOnTheScreen();

    await fireEvent.press(within(events).getByRole('button', { name: 'Past events, 1' }));
    expect(within(panel('Events')).getByText('Rover field test')).toBeOnTheScreen();
  });

  it.each<[string, Partial<ClubDetail>]>([
    ['with upcoming events', {}],
    ['without any events', { upcoming_events: [] }],
  ])('has no Past events button when the club has none, %s', async (_case, overrides) => {
    await renderClub('member', { club: { ...overrides, past_events: [] } });

    await fireEvent.press(screen.getByRole('tab', { name: /^Events \(\d+\)$/ }));

    expect(within(panel('Events')).queryByRole('button', { name: /^Past events/ })).toBeNull();
    expect(within(panel('Events')).queryByText('Past events')).toBeNull();
  });
});

// The server leaves hidden members and hidden roles out (backend/api/routes/clubs.py)
describe('ClubScreen members who keep their clubs private (T-05, FR-80)', () => {
  it.each([
    [1, '1 member keeps their clubs private.'],
    [2, '2 members keep their clubs private.'],
  ])('says under the list how many members are not shown (%i)', async (hidden, text) => {
    await renderClub('student', { initialTab: 'members', club: { member_count: 4 + hidden, hidden_member_count: hidden } });

    const members = panel('Members');
    expect(within(members).getByText(text)).toBeOnTheScreen();
    // The size of the club without the two listed above, not the length of the list
    expect(within(members).getByRole('header', { name: `Members (${2 + hidden})` })).toBeOnTheScreen();
  });

  it('lists the Captain and Managers first, then the other members, each under its own title', async () => {
    const { role: _role, ...noRole } = AYSE;
    await renderClub('student', { initialTab: 'members', club: { members: [CAPTAIN, MANAGER, noRole, ELIF] } });

    const inOrder = within(panel('Members'))
      .getAllByText(/^(Captain and Managers|Members) \(|^(Mert Kaya|Zeynep Arslan|Ayşe Demir|Elif Yılmaz)/)
      .map((text) => text.children.join(''));
    // Someone who hides only the role is listed with the members
    expect(inOrder).toEqual(['Captain and Managers (2)', 'Mert Kaya', 'Zeynep Arslan', 'Members (2)', 'Ayşe Demir', 'Elif Yılmaz (you)']);
  });

  it('names only the Captain, and no members, in a club of one', async () => {
    await renderClub('student', { initialTab: 'members', club: { members: [CAPTAIN], member_count: 1 } });

    expect(within(panel('Members')).getAllByRole('header').map((header) => header.props.children)).toEqual(['Captain']);
  });

  it.each([[0], [undefined]])('says nothing when nobody is hidden (%s)', async (hidden) => {
    await renderClub('student', { initialTab: 'members', club: { hidden_member_count: hidden } });
    expect(within(panel('Members')).queryByText(/clubs private/)).toBeNull();
  });

  it('lists a member who hides only the role without a badge, and still opens the profile', async () => {
    const { role: _role, ...noRole } = AYSE;
    const { onOpenUser } = await renderClub('student', { initialTab: 'members', club: { members: [CAPTAIN, MANAGER, noRole] } });

    const row = within(panel('Members')).getByRole('button', { name: AYSE.name });
    expect(within(row).queryByText(/^(Captain|Manager|Member)$/)).toBeNull();

    await fireEvent.press(row);
    expect(onOpenUser).toHaveBeenCalledWith(AYSE.user_id);
  });

  it('marks a hidden member for the Captain, who can still manage them', async () => {
    const { onManageMember } = await renderClub('captain', {
      viewerId: CAPTAIN.user_id,
      initialTab: 'members',
      club: { members: [CAPTAIN, MANAGER, { ...AYSE, hidden_from_others: true }] },
    });

    const row = within(panel('Members')).getByRole('button', { name: `${AYSE.name}, member, hidden from others` });
    expect(within(row).getByText('Hidden from others')).toBeOnTheScreen();
    expect(within(panel('Members')).getAllByText('Hidden from others')).toHaveLength(1);

    await fireEvent.press(row);
    expect(onManageMember).toHaveBeenCalledWith(AYSE.user_id);
  });
});

describe('ClubScreen join requests and member list for the Captain and Managers (M-15, FR-45)', () => {
  it('counts the requests waiting on the Members tab and approves one, then reloads the club', async () => {
    routes['POST /clubs/2/membership-requests/61/approve'] = () => jsonResponse(200, { message: 'Approved.' });
    await renderClub('captain', { viewerId: CAPTAIN.user_id });

    // The number on the pill is seen from every tab
    expect(within(screen.getByRole('tab', { name: 'Members (4) · 1 waiting' })).getByText('1')).toBeOnTheScreen();
    expect(within(screen.getByRole('tab', { name: 'Events (2)' })).getByText('2')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Members (4) · 1 waiting' }));
    const members = panel('Members');
    expect(within(members).getByRole('header', { name: 'Join requests (1)' })).toBeOnTheScreen();
    expect(within(members).getByText('Can Öztürk')).toBeOnTheScreen();
    expect(within(members).getByText('Physics, 1st year')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByText('Can Öztürk is now a member.')).toBeOnTheScreen();
    await waitFor(() => expect(requests().filter((key) => key === 'GET /clubs/2')).toHaveLength(2));
    expect(requests()).toContain('POST /clubs/2/membership-requests/61/approve');
  });

  it('opens the profile of someone who wants to join, to decide about them', async () => {
    const { onOpenUser } = await renderClub('manager', { viewerId: MANAGER.user_id, initialTab: 'members' });

    await fireEvent.press(screen.getByRole('button', { name: 'Can Öztürk, Physics, 1st year' }));
    expect(onOpenUser).toHaveBeenCalledWith(JOIN_REQUEST.user.id);
  });

  it('rejects a request and takes it off the list', async () => {
    routes['POST /clubs/2/membership-requests/61/reject'] = () => jsonResponse(200, { message: 'Rejected.' });
    await renderClub('manager', { viewerId: MANAGER.user_id, initialTab: 'members' });

    await fireEvent.press(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByText('Request from Can Öztürk rejected.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Join requests (0)' })).toBeOnTheScreen();
    expect(screen.getByText('No requests waiting.')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Members (4)' })).toBeSelected();
    // A rejection changes no member, so the club is not loaded again
    expect(requests().filter((key) => key === 'GET /clubs/2')).toHaveLength(1);
  });

  it('keeps the request and says why when the decision fails', async () => {
    routes['POST /clubs/2/membership-requests/61/approve'] = () =>
      jsonResponse(409, { error: 'This request has already been decided.' });
    await renderClub('captain', { viewerId: CAPTAIN.user_id, initialTab: 'members' });

    await fireEvent.press(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByText('This request has already been decided.')).toBeOnTheScreen();
    expect(screen.getByText('Can Öztürk')).toBeOnTheScreen();
  });

  it('lets the Captain manage every other member, and opens their own profile for their own row (FR-37)', async () => {
    const { onManageMember, onOpenUser } = await renderClub('captain', { viewerId: CAPTAIN.user_id, initialTab: 'members' });

    expect(screen.getByText('Mert Kaya (you)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ayşe Demir, member' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Zeynep Arslan, manager' }));
    expect(onManageMember.mock.calls).toEqual([[AYSE.user_id], [MANAGER.user_id]]);

    await fireEvent.press(screen.getByRole('button', { name: 'Mert Kaya, captain' }));
    expect(onOpenUser).toHaveBeenCalledWith(CAPTAIN.user_id);
  });

  it('lets a Manager manage Members only; the Captain and other Managers open their profile (FR-47)', async () => {
    const { onManageMember, onOpenUser } = await renderClub('manager', {
      viewerId: MANAGER.user_id,
      initialTab: 'members',
      club: { members: [CAPTAIN, MANAGER, member(6, 'Deniz Şahin', 'manager'), AYSE] },
    });

    // Screen readers say what pressing the row does
    expect(screen.getByRole('button', { name: 'Ayşe Demir, member' }).props.accessibilityHint).toBe('Opens the member actions');
    expect(screen.getByRole('button', { name: 'Mert Kaya, captain' }).props.accessibilityHint).toBe('Opens the profile');
    await fireEvent.press(screen.getByRole('button', { name: 'Ayşe Demir, member' }));
    expect(onManageMember).toHaveBeenCalledWith(AYSE.user_id);

    await fireEvent.press(screen.getByRole('button', { name: 'Mert Kaya, captain' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Deniz Şahin, manager' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Zeynep Arslan, manager' }));
    expect(onOpenUser.mock.calls).toEqual([[CAPTAIN.user_id], [6], [MANAGER.user_id]]);
    expect(onManageMember).toHaveBeenCalledTimes(1);
  });
});

describe('ClubScreen loading and errors', () => {
  it('says the club does not exist for a 404', async () => {
    routes['GET /clubs/2'] = () => jsonResponse(404, { error: 'Club not found.' });
    await render(<ClubScreen clubId={2} viewerId={7} {...makeCallbacks()} />);

    expect(await screen.findByText('This club does not exist.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(requests()).toEqual(['GET /clubs/2']);
  });

  it('shows a placeholder while the club loads', async () => {
    let release!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    await render(<ClubScreen clubId={2} viewerId={7} {...makeCallbacks()} />);
    expect(screen.getByLabelText('Loading the club')).toBeBusy();

    await act(async () => release(jsonResponse(200, { club: club('student') })));
    expect(await screen.findByRole('button', { name: 'Request to join' })).toBeOnTheScreen();
    expect(screen.queryByLabelText('Loading the club')).toBeNull();
  });

  it('offers Try again when the club cannot be loaded, which loads it', async () => {
    routes['GET /clubs/2'] = () => jsonResponse(500, { error: 'The server is busy.' });
    await render(<ClubScreen clubId={2} viewerId={7} {...makeCallbacks()} />);
    expect(await screen.findByText('The server is busy.')).toBeOnTheScreen();

    routes['GET /clubs/2'] = () => jsonResponse(200, { club: club('student') });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Request to join' })).toBeOnTheScreen();
    expect(screen.queryByText('The server is busy.')).toBeNull();
  });

  // The gesture itself is native; the test calls what it starts
  async function pullToRefresh() {
    const [list] = screen.container.queryAll((node) => node.type === 'RCTScrollView');
    const refreshControl = list.props.refreshControl as ReactElement<{ onRefresh: () => Promise<void> }>;
    await act(async () => refreshControl.props.onRefresh());
  }

  it('loads the club and its posts again when the page is pulled down', async () => {
    await renderClub('student');
    await screen.findByText('Rover passed its outdoor test!');

    routes['GET /clubs/2'] = () => jsonResponse(200, { club: club('student', { member_count: 5 }) });
    routes[POSTS_1] = () => jsonResponse(200, postsPage(1, [makePost(71, 'Our new sponsor')]));
    await pullToRefresh();

    expect(await screen.findByText('Our new sponsor')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Members (5)' })).toBeOnTheScreen();
    expect(screen.queryByText('Rover passed its outdoor test!')).toBeNull();
  });

  it('keeps the club on the screen and says why when pulling down fails', async () => {
    await renderClub('student');
    await screen.findByText('Rover passed its outdoor test!');

    routes['GET /clubs/2'] = () => jsonResponse(500, { error: 'The server is busy.' });
    await pullToRefresh();

    expect(await screen.findByText('The server is busy.')).toBeOnTheScreen();
    expect(screen.getByText('Autonomous mobile robots and international competitions.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Request to join' })).toBeOnTheScreen();
    expect(await screen.findByText('Rover passed its outdoor test!')).toBeOnTheScreen();
  });

  it('shows a failed posts page with Try again, which loads it again', async () => {
    routes[POSTS_1] = () => jsonResponse(500, { error: 'Posts are not available right now.' });
    await renderClub('member');

    expect(await screen.findByText('Posts are not available right now.')).toBeOnTheScreen();

    routes[POSTS_1] = () => jsonResponse(200, postsPage(1, [POST]));
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Rover passed its outdoor test!')).toBeOnTheScreen();
    expect(requests().filter((key) => key === POSTS_1)).toHaveLength(2);
  });

  it('asks for page 1 again when the quiet reload of the posts fails on coming back', async () => {
    routes['GET /clubs/2'] = () => jsonResponse(200, { club: club('member') });
    const callbacks = makeCallbacks();
    const view = await render(<ClubScreen clubId={2} viewerId={ELIF.user_id} refreshKey={0} {...callbacks} />);
    expect(await screen.findByText('Rover passed its outdoor test!')).toBeOnTheScreen();

    // Back on the page: page 1 reloads and fails
    routes[POSTS_1] = () => jsonResponse(500, { error: 'Posts are not available right now.' });
    await view.rerender(<ClubScreen clubId={2} viewerId={ELIF.user_id} refreshKey={1} {...callbacks} />);
    expect(await screen.findByText('Posts are not available right now.')).toBeOnTheScreen();

    routes[POSTS_1] = () => jsonResponse(200, postsPage(1, [POST]));
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Posts are not available right now.')).toBeNull());
    expect(requests().filter((key) => key === POSTS_1)).toHaveLength(3);
    expect(requests().some((key) => key.includes('?page=2'))).toBe(false);
  });

  it('keeps a like when the Posts tab is closed and opened again (FR-68)', async () => {
    routes['POST /posts/70/like'] = () => jsonResponse(201, { post_id: 70, liked: true, like_count: 3 });
    await renderClub('member');

    await fireEvent.press(await screen.findByRole('button', { name: 'Like post by ITU Robotics Team. 2 likes' }));
    const liked = await screen.findByRole('button', { name: 'Unlike post by ITU Robotics Team. 3 likes' });
    await waitFor(() => expect(liked).not.toBeBusy());
    await fireEvent.press(screen.getByRole('tab', { name: /^Members/ }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Posts' }));

    expect(screen.getByRole('button', { name: 'Unlike post by ITU Robotics Team. 3 likes' })).toBeSelected();
    // Kept in the list, not loaded again
    expect(requests().filter((key) => key === POSTS_1)).toHaveLength(1);
  });

  it("shows a like given on the post's own page (FR-68)", async () => {
    await renderClub('member');
    await screen.findByRole('button', { name: 'Like post by ITU Robotics Team. 2 likes' });

    await act(async () => announcePostLiked(POST.id, true, 3));
    expect(screen.getByRole('button', { name: 'Unlike post by ITU Robotics Team. 3 likes' })).toBeSelected();

    // Another post's like changes nothing here
    await act(async () => announcePostLiked(999, false, 0));
    expect(screen.getByRole('button', { name: 'Unlike post by ITU Robotics Team. 3 likes' })).toBeSelected();
  });

  it('loads the posts only when the Posts tab is shown', async () => {
    await renderClub('member', { initialTab: 'events' });
    expect(requests()).toEqual(['GET /clubs/2']);

    await fireEvent.press(screen.getByRole('tab', { name: 'Posts' }));
    expect(await screen.findByText('Rover passed its outdoor test!')).toBeOnTheScreen();
    expect(requests()).toEqual(['GET /clubs/2', POSTS_1]);
  });

  it('loads the next page of posts near the end of the page and shows a post that moved pages once (FR-73)', async () => {
    const second = makePost(69, 'Our new sponsor');
    routes[POSTS_1] = () => jsonResponse(200, postsPage(1, [POST], true));
    routes['GET /clubs/2/posts?page=2&per_page=20'] = () => jsonResponse(200, postsPage(2, [POST, second]));
    await renderClub('member');
    await screen.findByText('Rover passed its outdoor test!');
    const [page] = screen.container.queryAll((node) => node.type === 'RCTScrollView');

    // Far from the end: nothing more is loaded
    await fireEvent.scroll(page, {
      nativeEvent: { contentOffset: { x: 0, y: 0 }, layoutMeasurement: { width: 400, height: 800 }, contentSize: { width: 400, height: 3000 } },
    });
    expect(requests()).not.toContain('GET /clubs/2/posts?page=2&per_page=20');

    await fireEvent.scroll(page, {
      nativeEvent: { contentOffset: { x: 0, y: 1900 }, layoutMeasurement: { width: 400, height: 800 }, contentSize: { width: 400, height: 3000 } },
    });

    expect(await screen.findByText('Our new sponsor')).toBeOnTheScreen();
    expect(screen.getAllByText('Rover passed its outdoor test!')).toHaveLength(1);
  });

  it('ends the session when the club answers 401 (FR-15)', async () => {
    routes['GET /clubs/2'] = () => jsonResponse(401, { error: 'Your session has ended. Please log in again.' });
    const callbacks = makeCallbacks();
    await render(<ClubScreen clubId={2} viewerId={7} {...callbacks} />);

    await waitFor(() =>
      expect(callbacks.onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'),
    );
  });
});

describe('ClubScreen for a Platform Administrator (FR-40)', () => {
  it('shows like counts without Like buttons, and a teaser that does not invite them to join', async () => {
    await renderClub('admin');
    expect(await screen.findByText('Rover passed its outdoor test!')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^(Like|Unlike)/ })).toBeNull();
    expect(screen.getByRole('text', { name: /^\d+ likes?$/ })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'Events (2)' }));
    const events = panel('Events');
    expect(within(events).getByText('Only members see the details.')).toBeOnTheScreen();
    expect(within(events).queryByText('Join the club to see details.')).toBeNull();
  });
});
