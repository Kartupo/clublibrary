import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ClubRequest } from '../src/api/clubs';
import MyRequestsScreen from '../src/screens/MyRequestsScreen';

// My requests (M-18, FR-26): every club request of the user with its status and, for a
// rejected one, the administrator's reason.

// Thursday 10 December 2026, 12:00 in Istanbul
const NOW = new Date('2026-12-10T09:00:00Z');

function makeRequest(overrides: Partial<ClubRequest> & Pick<ClubRequest, 'id' | 'name' | 'status'>): ClubRequest {
  return {
    kind: 'club',
    category: 'technology',
    description: null,
    contact_info: null,
    rejection_reason: null,
    created_at: '2026-12-08T09:00:00Z',
    reviewed_at: null,
    ...overrides,
  };
}

const PENDING = makeRequest({ id: 81, name: 'İTÜ Drone Takımı', status: 'pending', kind: 'project_team', category: 'engineering' });
const APPROVED = makeRequest({ id: 80, name: 'İTÜ Yapay Zeka Kulübü', status: 'approved', created_at: '2026-10-01T09:00:00Z' });
const REJECTED = makeRequest({
  id: 79,
  name: 'İTÜ Kahve Kulübü',
  status: 'rejected',
  category: 'social',
  rejection_reason: 'The proof is not signed by an advisor.',
  created_at: '2026-12-10T08:30:00Z',
});

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

const requestKey = (input: RequestInfo | URL, init?: RequestInit) =>
  `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`;

let answer: () => Response;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  answer = () => jsonResponse(200, { requests: [PENDING, APPROVED, REJECTED] });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const key = requestKey(input, init);
    if (key === 'GET /club-requests/mine') return answer();
    throw new Error(`Unexpected request in test: ${key}`);
  });
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  jest.useRealTimers();
});

function makeCallbacks() {
  return { onBack: jest.fn(), onSessionEnded: jest.fn(), onRequestClub: jest.fn(), onOpenClub: jest.fn() };
}

describe('MyRequestsScreen (M-18, FR-26)', () => {
  it('lists every request with its status, and the reason of a rejected one', async () => {
    await render(<MyRequestsScreen {...makeCallbacks()} />);

    expect(await screen.findByText('İTÜ Drone Takımı')).toBeOnTheScreen();
    expect(screen.getByText('Pending')).toBeOnTheScreen();
    expect(screen.getByText('Project team · Engineering · sent 2d ago')).toBeOnTheScreen();
    expect(screen.getByText('Approved')).toBeOnTheScreen();
    // Older than a week: the day and month
    expect(screen.getByText('Club · Technology · sent 1 Oct')).toBeOnTheScreen();
    expect(screen.getByText('Rejected')).toBeOnTheScreen();
    expect(screen.getByText('Reason: The proof is not signed by an advisor.')).toBeOnTheScreen();
    expect(screen.getAllByText(/^Reason:/)).toHaveLength(1);
  });

  it('reads each request out as one item, with the reason of a rejection', async () => {
    await render(<MyRequestsScreen {...makeCallbacks()} />);
    await screen.findByText('İTÜ Drone Takımı');

    expect(
      screen.getByLabelText('İTÜ Kahve Kulübü, Rejected. Club, Social. sent 30 min ago. Reason: The proof is not signed by an advisor.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('İTÜ Drone Takımı, Pending. Project team, Engineering. sent 2d ago')).toBeOnTheScreen();
  });

  it('opens the club of an approved request, and only of that one', async () => {
    const callbacks = makeCallbacks();
    await render(<MyRequestsScreen {...callbacks} />);
    await screen.findByText(APPROVED.name);

    expect(screen.getAllByRole('button', { name: /^Open club/ })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: `Open club ${APPROVED.name}` }));
    // The request became the club, so they have the same id
    expect(callbacks.onOpenClub).toHaveBeenCalledWith(APPROVED.id);
  });

  it('confirms a request that was just sent', async () => {
    await render(<MyRequestsScreen {...makeCallbacks()} justSent />);

    expect(
      screen.getByText('Request sent. An administrator will review it; you become the Captain once it is approved.'),
    ).toBeOnTheScreen();
    await screen.findByText('İTÜ Drone Takımı');
  });

  it('pins "Request a new club" under the list, with what happens to a request', async () => {
    const callbacks = makeCallbacks();
    await render(<MyRequestsScreen {...callbacks} />);
    await screen.findByText('İTÜ Drone Takımı');

    expect(screen.getByText('An administrator reviews each request')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Request a new club' }));
    expect(callbacks.onRequestClub).toHaveBeenCalledTimes(1);
  });

  it('keeps "Request a new club" usable while the requests load', async () => {
    fetchMock.mockImplementationOnce(() => new Promise<Response>(() => {}));
    const callbacks = makeCallbacks();
    await render(<MyRequestsScreen {...callbacks} />);

    expect(screen.getByLabelText('Loading your requests')).toBeBusy();
    await fireEvent.press(screen.getByRole('button', { name: 'Request a new club' }));
    expect(callbacks.onRequestClub).toHaveBeenCalledTimes(1);
  });

  it('shows "No club requests yet" and points at the one button that requests a club', async () => {
    answer = () => jsonResponse(200, { requests: [] });
    const callbacks = makeCallbacks();
    await render(<MyRequestsScreen {...callbacks} />);

    expect(await screen.findByText('No club requests yet')).toBeOnTheScreen();
    expect(screen.getByText('Ask to start a new club or project team with the button below.')).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: /request/i })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Request a new club' }));
    expect(callbacks.onRequestClub).toHaveBeenCalledTimes(1);
  });

  it('shows the error with Try again when the requests cannot load', async () => {
    answer = () => jsonResponse(500, { error: 'Could not load your requests.' });
    await render(<MyRequestsScreen {...makeCallbacks()} />);

    expect(await screen.findByText('Could not load your requests.')).toBeOnTheScreen();

    answer = () => jsonResponse(200, { requests: [PENDING] });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('İTÜ Drone Takımı')).toBeOnTheScreen();
  });

  it('loads the requests again, without the loading state, when the screen comes back into view', async () => {
    answer = () => jsonResponse(200, { requests: [APPROVED] });
    const callbacks = makeCallbacks();
    const view = await render(<MyRequestsScreen {...callbacks} refreshKey={0} />);
    expect(await screen.findByText('İTÜ Yapay Zeka Kulübü')).toBeOnTheScreen();

    // A request was sent meanwhile
    answer = () => jsonResponse(200, { requests: [PENDING, APPROVED] });
    await view.rerender(<MyRequestsScreen {...callbacks} refreshKey={1} />);

    expect(await screen.findByText('İTÜ Drone Takımı')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Loading your requests')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('ends the session for a 401 (FR-15), and goes back with Back', async () => {
    answer = () => jsonResponse(401, { error: 'Your session has ended. Please log in again.' });
    const callbacks = makeCallbacks();
    await render(<MyRequestsScreen {...callbacks} />);

    await waitFor(() =>
      expect(callbacks.onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(callbacks.onBack).toHaveBeenCalledTimes(1);
  });
});
