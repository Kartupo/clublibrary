import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { TestInstance } from 'test-renderer';

import type { Attendee, EventDetail } from '../src/api/events';
import EventScreen from '../src/screens/EventScreen';

// An event's page (M-11, FR-54): details, going / not going until the start (FR-57, FR-58),
// both counts and lists (FR-59), and Edit and Delete for the Captain and Managers (FR-53).
// A member-only event is refused to non-members (FR-54, FR-55).

// Thursday 10 December 2026, 12:00 in Istanbul
const NOW = new Date('2026-12-10T09:00:00Z');

const ROBOTICS = { id: 2, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' } as const;

const AYSE: Attendee = {
  user_id: 11,
  name: 'Ayşe Demir',
  photo_url: null,
  department: 'Computer Engineering',
  study_year: 3,
  responded_at: '2026-12-05T10:00:00Z',
};
const CAN: Attendee = { user_id: 12, name: 'Can Öztürk', photo_url: null, department: null, study_year: 0, responded_at: null };
const ELIF: Attendee = { user_id: 7, name: 'Elif Yılmaz', photo_url: null, department: null, study_year: null, responded_at: null };

// 18:00 to 20:00 on Tuesday 15 December in Istanbul
const EVENT: EventDetail = {
  id: 9,
  club_id: ROBOTICS.id,
  title: 'ROS 2 Workshop',
  description: 'Bring a laptop with ROS 2 installed.',
  event_type: 'workshop',
  starts_at: '2026-12-15T15:00:00Z',
  ends_at: '2026-12-15T17:00:00Z',
  location: 'EEB 2104 Robotics Lab',
  visibility: 'public',
  club: ROBOTICS,
  my_rsvp: null,
  rsvp_counts: { going: 2, not_going: 0 },
  going: [AYSE, CAN],
  not_going: [],
};

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

const requestKey = (input: RequestInfo | URL, init?: RequestInit) =>
  `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`;

function requests() {
  return fetchMock.mock.calls.map(([input, init]) => requestKey(input, init));
}

function sentBody(key: string): unknown {
  const call = fetchMock.mock.calls.filter(([input, init]) => requestKey(input, init) === key).at(-1);
  if (!call) throw new Error(`No ${key} request was made`);
  return JSON.parse(String(call[1]?.body));
}

type Handler = () => Response | Promise<Response>;
let routes: Record<string, Handler>;
let event: EventDetail;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  event = EVENT;
  routes = {
    'GET /events/9': () => jsonResponse(200, { event }),
    'GET /clubs/2/my-role': () => jsonResponse(200, { role: 'member' }),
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
  jest.useRealTimers();
});

function makeCallbacks() {
  return {
    onBack: jest.fn(),
    onSessionEnded: jest.fn(),
    onOpenClub: jest.fn(),
    onOpenUser: jest.fn(),
    onEdit: jest.fn(),
    onDeleted: jest.fn(),
  };
}

async function renderEvent(role = 'member', callbacks = makeCallbacks()) {
  routes['GET /clubs/2/my-role'] = () => jsonResponse(200, { role });
  await render(<EventScreen eventId={9} {...callbacks} />);
  await screen.findByRole('header', { name: 'ROS 2 Workshop' });
  // The role decides the buttons, and arrives with the event
  return callbacks;
}

// Opens the three dots in the header and presses one of its rows
async function choose(action: string) {
  await fireEvent.press(screen.getByRole('button', { name: 'Event options' }));
  await fireEvent.press(screen.getByRole('button', { name: action }));
}

function confirmButton(name: string) {
  const buttons = screen.getAllByRole('button', { name });
  return buttons[buttons.length - 1];
}

// The Going / Not going answer. A chosen answer also draws a check icon, whose font glyph the
// test library counts in the name, hence the pattern.
function rsvp(answer: 'Going' | 'Not going') {
  return screen.getByRole('radio', { name: new RegExp(`^\\W*${answer}$`) });
}

// Whether the element is drawn inside the scrolling part of the screen
function insideScrollView(element: TestInstance) {
  for (let node: TestInstance | null = element.parent; node; node = node.parent) {
    if (node.type === 'RCTScrollView') return true;
  }
  return false;
}

function deferred() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('EventScreen (M-11, FR-54)', () => {
  it('shows the club, title, type, visibility, time in the device time zone, place and details', async () => {
    const callbacks = await renderEvent();

    expect(requests()).toEqual(['GET /events/9', 'GET /clubs/2/my-role']);
    expect(screen.getByText('Workshop')).toBeOnTheScreen();
    expect(screen.getByText('Public')).toBeOnTheScreen();
    expect(screen.getByText('Tue 15 Dec, 18:00–20:00')).toBeOnTheScreen();
    expect(screen.getByText('EEB 2104 Robotics Lab')).toBeOnTheScreen();
    expect(screen.getByText('Bring a laptop with ROS 2 installed.')).toBeOnTheScreen();
    // Each count is said once, on its list
    expect(screen.getByRole('button', { name: 'Going, 2 people' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Not going, 0 people' })).toBeOnTheScreen();
    expect(screen.queryByText(/\d+ going · /)).toBeNull();

    await fireEvent.press(screen.getByRole('link', { name: 'Organised by ITU Robotics Team' }));
    expect(callbacks.onOpenClub).toHaveBeenCalledWith(ROBOTICS.id);
  });

  it('marks a member-only event as such', async () => {
    event = { ...EVENT, visibility: 'members' };
    await renderEvent();

    expect(screen.getByText('Members only')).toBeOnTheScreen();
    expect(screen.queryByText('Public')).toBeNull();
  });

  it('opens the list of people going, with their department and year, and their profiles (FR-59)', async () => {
    const { onOpenUser } = await renderEvent();
    expect(screen.queryByRole('link', { name: 'Ayşe Demir' })).toBeNull();

    const going = screen.getByRole('button', { name: 'Going, 2 people' });
    expect(going).toBeCollapsed();
    await fireEvent.press(going);

    expect(screen.getByRole('button', { name: 'Going, 2 people' })).toBeExpanded();
    expect(screen.getByText('Computer Engineering, 3rd year')).toBeOnTheScreen();
    expect(screen.getByText('Prep year')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Ayşe Demir' }));
    expect(onOpenUser).toHaveBeenCalledWith(AYSE.user_id);

    // An empty list cannot be opened
    expect(screen.getByRole('button', { name: 'Not going, 0 people' })).toBeDisabled();
  });
});

describe('EventScreen RSVP (FR-57, FR-58)', () => {
  it('answers going, says it is highlighted in the calendar and reloads the lists', async () => {
    routes['PUT /events/9/rsvp'] = () => {
      event = { ...EVENT, my_rsvp: 'going', rsvp_counts: { going: 3, not_going: 0 }, going: [AYSE, CAN, ELIF] };
      return jsonResponse(200, { rsvp_counts: { going: 3, not_going: 0 } });
    };
    await renderEvent();
    expect(rsvp('Going')).not.toBeChecked();
    expect(rsvp('Not going')).not.toBeChecked();
    // The bar does not scroll with the page, and its line is there before the answer
    expect(insideScrollView(rsvp('Going'))).toBe(false);
    expect(screen.getByText('Answers close when the event starts.')).toBeOnTheScreen();

    await fireEvent.press(rsvp('Going'));

    expect(await screen.findByText('You are going. It is highlighted in your calendar.')).toBeOnTheScreen();
    expect(sentBody('PUT /events/9/rsvp')).toEqual({ response: 'going' });
    expect(rsvp('Going')).toBeChecked();
    expect(screen.queryByText('Answers close when the event starts.')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Going, 3 people' })).toBeOnTheScreen();
    expect(requests().filter((key) => key === 'GET /events/9')).toHaveLength(2);
  });

  it('changes the answer to not going', async () => {
    event = { ...EVENT, my_rsvp: 'going' };
    routes['PUT /events/9/rsvp'] = () => jsonResponse(200, { rsvp_counts: { going: 1, not_going: 1 } });
    await renderEvent();
    expect(rsvp('Going')).toBeChecked();

    await fireEvent.press(rsvp('Not going'));

    expect(await screen.findByText('You answered not going.')).toBeOnTheScreen();
    expect(sentBody('PUT /events/9/rsvp')).toEqual({ response: 'not_going' });
  });

  it('sends nothing when the chosen answer is pressed again', async () => {
    event = { ...EVENT, my_rsvp: 'going' };
    await renderEvent();

    await fireEvent.press(rsvp('Going'));

    expect(requests().some((key) => key.startsWith('PUT'))).toBe(false);
  });

  it('is busy and takes no second answer while the first is on its way', async () => {
    const answer = deferred();
    routes['PUT /events/9/rsvp'] = () => answer.promise;
    await renderEvent();

    await fireEvent.press(rsvp('Going'));

    expect(rsvp('Going')).toBeBusy();
    expect(rsvp('Going')).toBeDisabled();
    expect(rsvp('Not going')).toBeDisabled();
    await fireEvent.press(rsvp('Not going'));
    expect(requests().filter((key) => key === 'PUT /events/9/rsvp')).toHaveLength(1);

    await act(async () => answer.resolve(jsonResponse(200, { rsvp_counts: { going: 3, not_going: 0 } })));
    expect(await screen.findByText('You are going. It is highlighted in your calendar.')).toBeOnTheScreen();
    expect(rsvp('Not going')).toBeEnabled();
  });

  it("shows the server's reason and keeps the old answer when the answer is refused", async () => {
    routes['PUT /events/9/rsvp'] = () => jsonResponse(400, { error: 'RSVP is closed for this event.' });
    await renderEvent();

    await fireEvent.press(rsvp('Going'));

    expect(await screen.findByText('RSVP is closed for this event.')).toBeOnTheScreen();
    expect(rsvp('Going')).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Going, 2 people' })).toBeOnTheScreen();
  });

  it('closes the answers when the event starts while its page is open', async () => {
    // In a minute
    event = { ...EVENT, starts_at: new Date(Date.now() + 60_000).toISOString(), ends_at: null, my_rsvp: 'going' };
    await renderEvent();
    expect(rsvp('Not going')).toBeEnabled();

    await act(async () => jest.advanceTimersByTime(60_000));

    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByRole('header', { name: 'Your answer' })).toBeOnTheScreen();
  });

  it('says why an answer was refused that was on its way as the event started', async () => {
    event = { ...EVENT, starts_at: new Date(Date.now() + 60_000).toISOString(), ends_at: null };
    const answer = deferred();
    routes['PUT /events/9/rsvp'] = () => answer.promise;
    await renderEvent();

    await fireEvent.press(rsvp('Going'));
    await act(async () => jest.advanceTimersByTime(60_000));
    await act(async () => answer.resolve(jsonResponse(400, { error: 'RSVPs are closed once the event has started.' })));

    expect(screen.getByText('RSVPs are closed once the event has started.')).toBeOnTheScreen();
    expect(screen.getByText('You did not answer. Answers closed when the event started.')).toBeOnTheScreen();
  });

  it('keeps the line under the answers as it was until the next answer is in', async () => {
    event = { ...EVENT, my_rsvp: 'going' };
    const answer = deferred();
    routes['PUT /events/9/rsvp'] = () => answer.promise;
    await renderEvent();
    const line = 'You can change your answer until the event starts.';

    await fireEvent.press(rsvp('Not going'));
    expect(screen.getByText(line)).toBeOnTheScreen();

    await act(async () => answer.resolve(jsonResponse(200, { rsvp_counts: { going: 1, not_going: 1 } })));
    expect(screen.getByText('You answered not going.')).toBeOnTheScreen();
    // Its longest text still holds the room, unseen, so the buttons have not moved
    expect(screen.queryByText(line)).toBeNull();
    expect(screen.getByText(line, { includeHiddenElements: true })).toHaveStyle({ opacity: 0 });
  });

  it('says that an answer can still be changed', async () => {
    event = { ...EVENT, my_rsvp: 'not_going' };
    await renderEvent();

    expect(screen.getByText('You can change your answer until the event starts.')).toBeOnTheScreen();
  });

  it.each<[EventDetail['my_rsvp'], string | null, string]>([
    ['going', 'Going', 'Answers closed when the event started.'],
    ['not_going', 'Not going', 'Answers closed when the event started.'],
    [null, null, 'You did not answer. Answers closed when the event started.'],
  ])('shows the answer %s, and takes no other, once the event has started (FR-57)', async (answered, label, text) => {
    // 11:00 today in Istanbul, an hour ago
    event = { ...EVENT, starts_at: '2026-12-10T08:00:00Z', ends_at: null, my_rsvp: answered };
    await renderEvent();

    const title = screen.getByRole('header', { name: 'Your answer' });
    expect(screen.getByText(text)).toBeOnTheScreen();
    if (label) expect(within(title.parent!).getByText(label)).toBeOnTheScreen();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('header', { name: 'Are you going?' })).toBeNull();
  });

  it('lets a Student who is not a member answer a public event', async () => {
    await renderEvent('student');

    expect(screen.getByRole('header', { name: 'Are you going?' })).toBeOnTheScreen();
    expect(rsvp('Going')).toBeEnabled();
  });

  it('shows a Platform Administrator the counts, without answers or Edit and Delete (FR-40)', async () => {
    await renderEvent('admin');

    expect(screen.queryByRole('header', { name: 'Are you going?' })).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByRole('button', { name: 'Going, 2 people' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Event options' })).toBeNull();
  });
});

describe('EventScreen Edit and Delete (FR-53)', () => {
  it.each(['captain', 'manager'])('offers Edit and Delete to the %s', async (role) => {
    const { onEdit } = await renderEvent(role);

    await choose('Edit event');
    expect(onEdit).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Event options' }));
    expect(screen.getByRole('button', { name: 'Delete event' })).toBeOnTheScreen();
  });

  it.each(['member', 'student'])('offers no Edit or Delete to a %s (FR-40)', async (role) => {
    await renderEvent(role);

    expect(screen.queryByRole('button', { name: 'Event options' })).toBeNull();
  });

  it('asks first, then deletes the event and leaves the page', async () => {
    routes['DELETE /events/9'] = () => jsonResponse(200, { message: 'Event deleted.' });
    const { onDeleted } = await renderEvent('captain');

    await choose('Delete event');
    expect(screen.getByRole('header', { name: 'Delete "ROS 2 Workshop"?' })).toBeOnTheScreen();
    expect(screen.getByText("Everyone's answers to it are deleted too. This cannot be undone.")).toBeOnTheScreen();
    expect(requests()).not.toContain('DELETE /events/9');

    await fireEvent.press(confirmButton('Delete event'));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(requests()).toContain('DELETE /events/9');
  });

  it('keeps the event when the dialog is cancelled', async () => {
    const { onDeleted } = await renderEvent('manager');

    await choose('Delete event');
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('header', { name: 'Delete "ROS 2 Workshop"?' })).toBeNull();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(requests()).not.toContain('DELETE /events/9');
  });

  it('stays on the page and says why when deleting fails', async () => {
    routes['DELETE /events/9'] = () =>
      jsonResponse(403, { error: 'Only the Captain or a Manager can delete this event.' });
    const { onDeleted } = await renderEvent('manager');

    await choose('Delete event');
    await fireEvent.press(confirmButton('Delete event'));

    // In the question itself, which is in view wherever the page is scrolled to
    expect(await screen.findByText('Only the Captain or a Manager can delete this event.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Delete "ROS 2 Workshop"?' })).toBeOnTheScreen();
    expect(onDeleted).not.toHaveBeenCalled();

    // Asked again later, the question starts without the old answer
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Only the Captain or a Manager can delete this event.')).toBeNull();
    await choose('Delete event');
    expect(screen.queryByText('Only the Captain or a Manager can delete this event.')).toBeNull();
  });
});

describe('EventScreen when the event cannot be shown', () => {
  it('refuses a member-only event to a non-member with the server reason, without a retry (FR-55)', async () => {
    routes['GET /events/9'] = () => jsonResponse(403, { error: 'This event is only visible to club members.' });
    await render(<EventScreen eventId={9} {...makeCallbacks()} />);

    expect(await screen.findByText('This event is only visible to club members.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByText('EEB 2104 Robotics Lab')).toBeNull();
    expect(requests()).toEqual(['GET /events/9']);
  });

  it('says the event does not exist for a 404', async () => {
    routes['GET /events/9'] = () => jsonResponse(404, { error: 'Event not found.' });
    await render(<EventScreen eventId={9} {...makeCallbacks()} />);

    expect(await screen.findByText('This event does not exist or was deleted.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('shows a placeholder while the event loads', async () => {
    const answer = deferred();
    routes['GET /events/9'] = () => answer.promise;
    await render(<EventScreen eventId={9} {...makeCallbacks()} />);
    expect(screen.getByLabelText('Loading the event')).toBeBusy();

    await act(async () => answer.resolve(jsonResponse(200, { event })));
    expect(await screen.findByRole('header', { name: 'ROS 2 Workshop' })).toBeOnTheScreen();
    expect(screen.queryByLabelText('Loading the event')).toBeNull();
  });

  it('offers Try again when loading fails', async () => {
    routes['GET /events/9'] = () => jsonResponse(500, { error: 'Something went wrong on the server.' });
    await render(<EventScreen eventId={9} {...makeCallbacks()} />);
    expect(await screen.findByText('Something went wrong on the server.')).toBeOnTheScreen();

    routes['GET /events/9'] = () => jsonResponse(200, { event });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('header', { name: 'ROS 2 Workshop' })).toBeOnTheScreen();
  });

  it('still shows the event, without Edit and Delete, when the role cannot be loaded', async () => {
    routes['GET /clubs/2/my-role'] = () => jsonResponse(500, { error: 'Database unavailable.' });
    await render(<EventScreen eventId={9} {...makeCallbacks()} />);

    expect(await screen.findByRole('header', { name: 'ROS 2 Workshop' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Event options' })).toBeNull();
    expect(rsvp('Going')).toBeOnTheScreen();
  });

  it('ends the session when the role request answers 401 (FR-15)', async () => {
    routes['GET /clubs/2/my-role'] = () => jsonResponse(401, { error: 'Your session has ended. Please log in again.' });
    const callbacks = makeCallbacks();
    await render(<EventScreen eventId={9} {...callbacks} />);

    await waitFor(() =>
      expect(callbacks.onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'),
    );
  });
});

describe('EventScreen with the administrator flag of the session (FR-40)', () => {
  it('offers no answers to an administrator, also when the role check fails', async () => {
    routes['GET /clubs/2/my-role'] = () => jsonResponse(500, { error: 'Database unavailable.' });
    await render(<EventScreen eventId={9} {...makeCallbacks()} isAdmin />);
    await screen.findByRole('header', { name: 'ROS 2 Workshop' });

    expect(screen.queryByRole('header', { name: 'Are you going?' })).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
  });
});
