import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import type { TestInstance } from 'test-renderer';

import type { MyClubs } from '../src/api/users';
import ClubsScreen from '../src/screens/ClubsScreen';

// My clubs (M-13, WBS-10.2, FR-48): the clubs the user is in with their role, the clubs they
// follow and the join requests still waiting. The banner's round button opens the requests sent
// (M-18), where a new club is requested (M-17).

const AI = { id: 1, name: 'İTÜ Yapay Zeka Kulübü', kind: 'club', category: 'technology', logo_url: null } as const;
const ROBOTICS = { id: 2, name: 'ITU Robotics Team', kind: 'project_team', category: 'engineering', logo_url: null } as const;
const CHESS = { id: 3, name: 'İTÜ Satranç Kulübü', kind: 'club', category: 'social', logo_url: null } as const;
const MUSIC = { id: 4, name: 'İTÜ Müzik Kulübü', kind: 'club', category: 'music', logo_url: null } as const;

const MY_CLUBS: MyClubs = {
  memberships: [
    { club: AI, role: 'captain', joined_at: '2026-10-15T10:00:00Z' },
    { club: ROBOTICS, role: 'member', joined_at: '2026-10-18T10:00:00Z' },
  ],
  following: [{ club: CHESS, followed_at: '2026-10-20T10:00:00Z' }],
  pending_requests: [{ request_id: 41, status: 'pending', created_at: '2026-12-01T10:00:00Z', club: MUSIC }],
};

const NO_CLUBS: MyClubs = { memberships: [], following: [], pending_requests: [] };

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

const requestKey = (input: RequestInfo | URL, init?: RequestInit) =>
  `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`;

function requests() {
  return fetchMock.mock.calls.map(([input, init]) => requestKey(input, init));
}

let clubsAnswer: () => Response;

beforeEach(() => {
  clubsAnswer = () => jsonResponse(200, MY_CLUBS);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const key = requestKey(input, init);
    if (key === 'GET /users/me/clubs') return clubsAnswer();
    throw new Error(`Unexpected request in test: ${key}`);
  });
  globalThis.fetch = fetchMock;
});

function makeCallbacks() {
  return {
    onSessionEnded: jest.fn(),
    onOpenClub: jest.fn(),
    onOpenMyRequests: jest.fn(),
    onDiscover: jest.fn(),
  };
}

function clubsScreen(callbacks: ReturnType<typeof makeCallbacks>, refreshKey = 0): ReactElement {
  return <ClubsScreen {...callbacks} refreshKey={refreshKey} />;
}

async function renderClubs(callbacks = makeCallbacks()) {
  const view = await render(clubsScreen(callbacks));
  await screen.findByText(AI.name);
  return { ...callbacks, view };
}

// The section a header starts: the header and what is listed under it
function section(header: string): TestInstance {
  const parent = screen.getByRole('header', { name: header }).parent;
  if (!parent) throw new Error(`No section under ${header}`);
  return parent;
}

describe('ClubsScreen (M-13, FR-48)', () => {
  it('lists the joined clubs with the role, the followed clubs and the requests waiting for approval', async () => {
    await renderClubs();

    expect(requests()).toEqual(['GET /users/me/clubs']);
    const joined = section('Joined');
    expect(within(joined).getByText(AI.name)).toBeOnTheScreen();
    expect(within(joined).getByText('Club · Technology')).toBeOnTheScreen();
    expect(within(joined).getByText('Captain')).toBeOnTheScreen();
    expect(within(joined).getByText(ROBOTICS.name)).toBeOnTheScreen();
    expect(within(joined).getByText('Project team · Engineering')).toBeOnTheScreen();
    expect(within(joined).getByText('Member')).toBeOnTheScreen();
    expect(within(joined).queryByText(CHESS.name)).toBeNull();

    const following = section('Following');
    expect(within(following).getByText(CHESS.name)).toBeOnTheScreen();
    expect(within(following).getByText('Club · Social')).toBeOnTheScreen();

    const waiting = section('Waiting for approval');
    expect(within(waiting).getByText(MUSIC.name)).toBeOnTheScreen();
    expect(within(waiting).getByText('Pending')).toBeOnTheScreen();
    expect(
      within(waiting).getByText('Waiting for the club to answer'),
    ).toBeOnTheScreen();
  });

  it('puts the role under the name, which gets the full width and a second line', async () => {
    await renderClubs();

    const row = screen.getByRole('button', { name: `${AI.name}, Club, Technology, Captain` });
    const texts = within(row).getAllByText(/./).map((text) => text.children.join(''));
    expect(texts).toEqual([AI.name, 'Club · Technology', 'Captain']);
    expect(within(row).getByText(AI.name)).toHaveProp('numberOfLines', 2);
    expect(screen.getByRole('button', { name: `${MUSIC.name}, Club, Music, Waiting for the club to answer` })).toBeOnTheScreen();
  });

  it('opens the club page of a row that is pressed', async () => {
    const { onOpenClub } = await renderClubs();

    await fireEvent.press(within(section('Following')).getByRole('button', { name: new RegExp(CHESS.name) }));
    expect(onOpenClub).toHaveBeenCalledWith(CHESS.id);

    await fireEvent.press(within(section('Waiting for approval')).getByRole('button', { name: new RegExp(MUSIC.name) }));
    expect(onOpenClub).toHaveBeenLastCalledWith(MUSIC.id);
  });

  it('puts "My requests" in the banner as a round button, which says a new club is requested there', async () => {
    const { onOpenMyRequests } = await renderClubs();

    // The banner's title, then the lists: no section at the foot of the page any more
    expect(screen.getAllByRole('header').map((header) => header.props.children)).toEqual([
      'Clubs',
      'Joined',
      'Following',
      'Waiting for approval',
    ]);
    // Requesting a club starts from My requests (M-18), so the banner has no button of its own for it
    expect(screen.queryByRole('button', { name: 'Request a club' })).toBeNull();
    const myRequests = screen.getByRole('button', { name: 'My requests' });
    expect(myRequests).toHaveProp(
      'accessibilityHint',
      'Your club requests and what was decided. You can request a new club there.',
    );

    await fireEvent.press(myRequests);
    expect(onOpenMyRequests).toHaveBeenCalledTimes(1);
  });

  it('shows only the sections that have clubs', async () => {
    clubsAnswer = () => jsonResponse(200, { ...NO_CLUBS, following: MY_CLUBS.following });
    await render(clubsScreen(makeCallbacks()));
    await screen.findByText(CHESS.name);

    expect(screen.getAllByRole('header').map((header) => header.props.children)).toEqual(['Clubs', 'Following']);
  });

  it('shows "No clubs yet" with a way to Discover, and keeps "My requests" in the banner', async () => {
    clubsAnswer = () => jsonResponse(200, NO_CLUBS);
    const callbacks = makeCallbacks();
    await render(clubsScreen(callbacks));

    expect(await screen.findByText('No clubs yet')).toBeOnTheScreen();
    expect(screen.getByText('Join or follow clubs and project teams to see them here.')).toBeOnTheScreen();
    expect(screen.getAllByRole('header').map((header) => header.props.children)).toEqual(['Clubs', 'No clubs yet']);
    expect(screen.getByRole('button', { name: 'My requests' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Discover clubs' }));
    expect(callbacks.onDiscover).toHaveBeenCalledTimes(1);
  });

  it('keeps "My requests" usable while the lists load', async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const callbacks = makeCallbacks();
    await render(clubsScreen(callbacks));

    expect(screen.getByLabelText('Loading your clubs')).toBeBusy();
    await fireEvent.press(screen.getByRole('button', { name: 'My requests' }));
    expect(callbacks.onOpenMyRequests).toHaveBeenCalledTimes(1);

    await act(async () => answer(jsonResponse(200, MY_CLUBS)));
    expect(await screen.findByText(AI.name)).toBeOnTheScreen();
  });

  it('shows the error with Try again when the clubs cannot load', async () => {
    clubsAnswer = () => jsonResponse(500, { error: 'The server could not load your clubs.' });
    await render(clubsScreen(makeCallbacks()));

    expect(await screen.findByText('The server could not load your clubs.')).toBeOnTheScreen();
    expect(screen.queryByText('No clubs yet')).toBeNull();

    clubsAnswer = () => jsonResponse(200, MY_CLUBS);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(AI.name)).toBeOnTheScreen();
  });

  it('ends the session when the clubs answer 401 (FR-15)', async () => {
    clubsAnswer = () => jsonResponse(401, { error: 'Your session has ended. Please log in again.' });
    const callbacks = makeCallbacks();
    await render(clubsScreen(callbacks));

    await waitFor(() =>
      expect(callbacks.onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'),
    );
  });

  it('reloads when the tab comes back into view, and keeps the lists when that fails', async () => {
    const callbacks = makeCallbacks();
    const { view } = await renderClubs(callbacks);

    clubsAnswer = () =>
      jsonResponse(200, { ...MY_CLUBS, following: [...MY_CLUBS.following, { club: { ...CHESS, id: 5, name: 'İTÜ Dans Kulübü' }, followed_at: null }] });
    await view.rerender(clubsScreen(callbacks, 1));
    expect(await screen.findByText('İTÜ Dans Kulübü')).toBeOnTheScreen();

    clubsAnswer = () => jsonResponse(503, { error: 'Service unavailable.' });
    await view.rerender(clubsScreen(callbacks, 2));
    expect(await screen.findByText('Service unavailable.')).toBeOnTheScreen();
    expect(screen.getByText(AI.name)).toBeOnTheScreen();
    expect(requests()).toHaveLength(3);
  });
});

describe('ClubsScreen for a Platform Administrator', () => {
  it('has no My requests button in the banner: the server refuses club requests from administrators (FR-40)', async () => {
    await render(<ClubsScreen {...makeCallbacks()} isAdmin />);
    await screen.findByText(AI.name);

    expect(screen.queryByRole('button', { name: 'Request a club' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'My requests' })).toBeNull();
  });
});
