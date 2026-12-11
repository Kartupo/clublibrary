import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { ClubDetail, MemberRole } from '../src/api/clubs';
import type { EventDetail, EventInput } from '../src/api/events';
import EventFormScreen from '../src/screens/EventFormScreen';

// New event and edit event (M-12, FR-51 to FR-53). Times are typed in the device's time zone
// and sent in UTC (FR-56): the tests run as a device in Istanbul (UTC+3, see
// jest.global-setup.js), so 18:00 on 15 December is 2026-12-15T15:00:00.000Z.

// Thursday 10 December 2026, 12:00 in Istanbul
const NOW = new Date('2026-12-10T09:00:00Z');

const ROBOTICS = { id: 2, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' } as const;

function clubWithRole(role: ClubDetail['my_role']): ClubDetail {
  return {
    ...ROBOTICS,
    description: null,
    contact_info: null,
    member_count: 42,
    my_role: role,
    is_following: false,
    has_pending_membership_request: false,
    members: [],
    upcoming_events: [],
    past_events: [],
  };
}

// A public event from 18:00 on Tuesday 15 December to 20:00 on Wednesday 16 December
const EVENT: EventDetail = {
  id: 9,
  club_id: ROBOTICS.id,
  title: 'ROS 2 Workshop',
  description: 'Bring a laptop.',
  event_type: 'workshop',
  starts_at: '2026-12-15T15:00:00Z',
  ends_at: '2026-12-16T17:00:00Z',
  location: 'EEB 2104',
  visibility: 'public',
  club: ROBOTICS,
  my_rsvp: null,
  rsvp_counts: { going: 3, not_going: 1 },
  going: [],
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

// The JSON body of the last request with this key
function sentBody(key: string): unknown {
  const call = fetchMock.mock.calls.filter(([input, init]) => requestKey(input, init) === key).at(-1);
  if (!call) throw new Error(`No ${key} request was made`);
  return JSON.parse(String(call[1]?.body));
}

type Handler = () => Response;
let routes: Record<string, Handler>;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
  routes = {
    'GET /clubs/2': () => jsonResponse(200, { club: clubWithRole('captain') }),
    'POST /clubs/2/events': () => jsonResponse(201, { event: { id: 55 } }),
    'GET /events/9': () => jsonResponse(200, { event: EVENT }),
    'GET /clubs/2/my-role': () => jsonResponse(200, { role: 'manager' }),
    'PATCH /events/9': () => jsonResponse(200, { event: { id: 9 } }),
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
  return { onSaved: jest.fn(), onCancel: jest.fn(), onSessionEnded: jest.fn() };
}

async function renderCreate(callbacks = makeCallbacks()) {
  await render(<EventFormScreen mode="create" clubId={2} {...callbacks} />);
  await screen.findByLabelText('Title');
  return callbacks;
}

async function renderEdit(callbacks = makeCallbacks()) {
  await render(<EventFormScreen mode="edit" eventId={9} {...callbacks} />);
  await screen.findByDisplayValue('ROS 2 Workshop');
  return callbacks;
}

// Opens the calendar of a date field ("Date" or "End date"), goes forward `months` months and
// picks the day, e.g. "Tuesday 15 December 2026"
async function chooseDay(field: 'Date' | 'End date', day: string, months = 0) {
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${field}: `) }));
  for (let step = 0; step < months; step += 1) {
    await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
  }
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${day}`) }));
}

// Picks an answer of a dropdown ("Type" or "Visible to"): opens its list, then taps the answer
async function choose(field: 'Type' | 'Visible to', answer: string) {
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${field}: `) }));
  await fireEvent.press(screen.getByRole('radio', { name: answer }));
}

// The dropdown shows its chosen answer in its name, e.g. "Visible to: Everyone"
const chosen = (field: 'Type' | 'Visible to', answer: string) => screen.getByRole('button', { name: `${field}: ${answer}` });

async function fillRequiredFields(start = '18:00') {
  await fireEvent.changeText(screen.getByLabelText('Title'), '  Robot Arena Night  ');
  await choose('Type', 'Social');
  await chooseDay('Date', 'Tuesday 15 December 2026');
  await fireEvent.changeText(screen.getByLabelText('Start'), start);
  await fireEvent.changeText(screen.getByLabelText('Place'), ' Ayazağa campus, EEB 2104 ');
}

async function addEndTime(end: string) {
  await fireEvent.press(screen.getByRole('link', { name: 'Add an end time (optional)' }));
  await fireEvent.changeText(screen.getByLabelText('End'), end);
}

async function save() {
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
}

const sentAnything = () => requests().some((key) => key.startsWith('POST') || key.startsWith('PATCH'));

describe('EventFormScreen: new event (M-12, FR-51, FR-52)', () => {
  it('sends the event with the times typed in the device time zone converted to UTC', async () => {
    const { onSaved } = await renderCreate();
    expect(requests()).toEqual(['GET /clubs/2']);
    expect(screen.getByRole('header', { name: 'New event' })).toBeOnTheScreen();
    expect(screen.getByText('ITU Robotics Team')).toBeOnTheScreen();
    // New events are for members unless the user chooses otherwise
    expect(chosen('Visible to', 'Members only')).toBeOnTheScreen();

    await fillRequiredFields('18:00');
    await addEndTime('20:30');
    await choose('Visible to', 'Everyone');
    await fireEvent.changeText(screen.getByLabelText('Details (optional)'), '  Watch the robots compete.  ');
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(55));
    expect(sentBody('POST /clubs/2/events')).toEqual<EventInput>({
      title: 'Robot Arena Night',
      event_type: 'social',
      starts_at: '2026-12-15T15:00:00.000Z',
      ends_at: '2026-12-15T17:30:00.000Z',
      location: 'Ayazağa campus, EEB 2104',
      visibility: 'public',
      description: 'Watch the robots compete.',
    });
  });

  it('sends no end time and no details when they are left out', async () => {
    const { onSaved } = await renderCreate();

    await fillRequiredFields();
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(55));
    expect(sentBody('POST /clubs/2/events')).toMatchObject({ ends_at: null, description: null, visibility: 'members' });
  });

  it('names every missing field before sending anything, and reads the first problem out', async () => {
    const { onSaved } = await renderCreate();

    await save();

    expect(screen.getByText('Enter a title')).toBeOnTheScreen();
    expect(screen.getByText('Choose the type')).toBeOnTheScreen();
    expect(screen.getByText('Choose the date')).toBeOnTheScreen();
    expect(screen.getByText('Enter the start time, e.g. 18:00')).toBeOnTheScreen();
    expect(screen.getByText('Enter the place')).toBeOnTheScreen();
    expect(sentAnything()).toBe(false);
    expect(onSaved).not.toHaveBeenCalled();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Enter a title');
  });

  it('refuses a title of only spaces and a title over 200 characters', async () => {
    await renderCreate();
    await fillRequiredFields();

    await fireEvent.changeText(screen.getByLabelText('Title'), '    ');
    await save();
    expect(screen.getByText('Enter a title')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Title'), 'a'.repeat(201));
    await save();
    expect(screen.getByText('At most 200 characters')).toBeOnTheScreen();
    expect(sentAnything()).toBe(false);
  });

  it.each(['25:00', '18', '1800', '18:60', '7:5', '6pm', '18:00:00'])(
    'refuses the start time "%s", which is not HH:MM',
    async (time) => {
      await renderCreate();
      await fillRequiredFields(time);

      await save();

      expect(screen.getByText('Enter the start time, e.g. 18:00')).toBeOnTheScreen();
      expect(sentAnything()).toBe(false);
    },
  );

  it.each([
    ['9:05', '2026-12-15T06:05:00.000Z'],
    ['09:05', '2026-12-15T06:05:00.000Z'],
    ['18.30', '2026-12-15T15:30:00.000Z'],
    [' 23:59 ', '2026-12-15T20:59:00.000Z'],
    ['0:00', '2026-12-14T21:00:00.000Z'],
  ])('reads the start time "%s" as %s', async (time, startsAt) => {
    const { onSaved } = await renderCreate();
    await fillRequiredFields(time);

    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sentBody('POST /clubs/2/events')).toMatchObject({ starts_at: startsAt });
  });

  it.each(['11:00', '12:00'])('refuses a start at %s today, which is not in the future (FR-52)', async (time) => {
    await renderCreate();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Lunch meeting');
    await choose('Type', 'Meeting');
    await chooseDay('Date', 'Thursday 10 December 2026');
    await fireEvent.changeText(screen.getByLabelText('Start'), time);
    await fireEvent.changeText(screen.getByLabelText('Place'), 'EEB 2104');

    await save();

    expect(screen.getByText('The start must be in the future')).toBeOnTheScreen();
    expect(sentAnything()).toBe(false);
  });

  it('accepts a start a minute from now', async () => {
    const { onSaved } = await renderCreate();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Lunch meeting');
    await choose('Type', 'Meeting');
    await chooseDay('Date', 'Thursday 10 December 2026');
    await fireEvent.changeText(screen.getByLabelText('Start'), '12:01');
    await fireEvent.changeText(screen.getByLabelText('Place'), 'EEB 2104');

    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(55));
    expect(sentBody('POST /clubs/2/events')).toMatchObject({ starts_at: '2026-12-10T09:01:00.000Z', event_type: 'meeting' });
  });

  it('offers no day before today in the date calendar', async () => {
    await renderCreate();

    await fireEvent.press(screen.getByRole('button', { name: 'Date: not chosen' }));

    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Wednesday 9 December 2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Thursday 10 December 2026, today' })).toBeEnabled();
  });

  it('refuses an end before the start, but accepts an end equal to the start (FR-52)', async () => {
    const { onSaved } = await renderCreate();
    await fillRequiredFields('18:00');
    await addEndTime('17:59');

    await save();
    expect(screen.getByText('The end cannot be before the start')).toBeOnTheScreen();
    expect(sentAnything()).toBe(false);

    await fireEvent.changeText(screen.getByLabelText('End'), '18:00');
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(55));
    expect(sentBody('POST /clubs/2/events')).toMatchObject({
      starts_at: '2026-12-15T15:00:00.000Z',
      ends_at: '2026-12-15T15:00:00.000Z',
    });
  });

  it('refuses an end time that is not HH:MM', async () => {
    await renderCreate();
    await fillRequiredFields();
    await addEndTime('8pm');

    await save();

    expect(screen.getByText('Enter the end time, e.g. 20:00')).toBeOnTheScreen();
    expect(sentAnything()).toBe(false);
  });

  it('forgets the end time and its error when the end time is removed', async () => {
    const { onSaved } = await renderCreate();
    await fillRequiredFields();
    await addEndTime('8pm');
    await save();
    expect(screen.getByText('Enter the end time, e.g. 20:00')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('link', { name: 'Remove the end time' }));
    expect(screen.queryByText('Enter the end time, e.g. 20:00')).toBeNull();
    expect(screen.queryByLabelText('End')).toBeNull();
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(55));
    expect(sentBody('POST /clubs/2/events')).toMatchObject({ ends_at: null });
  });

  it('shows no members-only warning for a new event: it has no answers to lose', async () => {
    await renderCreate();

    await choose('Visible to', 'Everyone');
    await choose('Visible to', 'Members only');

    expect(screen.queryByText(/removes the answers of people who are not members/)).toBeNull();
  });

  it.each<[string, ClubDetail['my_role']]>([
    ['a Member', 'member'],
    ['a Student who is not a member', 'student'],
    ['a Platform Administrator', 'admin'],
  ])('tells %s that only the Captain and Managers manage events (FR-40)', async (_who, role) => {
    routes['GET /clubs/2'] = () => jsonResponse(200, { club: clubWithRole(role) });
    await render(<EventFormScreen mode="create" clubId={2} {...makeCallbacks()} />);

    expect(
      await screen.findByText('Only the Captain and Managers of ITU Robotics Team can manage its events.'),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText('Title')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('says so when the club does not exist', async () => {
    routes['GET /clubs/2'] = () => jsonResponse(404, { error: 'Club not found.' });
    await render(<EventFormScreen mode="create" clubId={2} {...makeCallbacks()} />);

    expect(await screen.findByText('This club or event does not exist.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it("shows the server's reason and stays on the form when it refuses the event", async () => {
    routes['POST /clubs/2/events'] = () => jsonResponse(400, { error: 'Event start time cannot be in the past.' });
    const { onSaved } = await renderCreate();
    await fillRequiredFields();

    await save();

    expect(await screen.findByText('Event start time cannot be in the past.')).toBeOnTheScreen();
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('  Robot Arena Night  ')).toBeOnTheScreen();
  });

  it('ends the session when saving answers 401 (FR-15)', async () => {
    routes['POST /clubs/2/events'] = () => jsonResponse(401, { error: 'Your session has ended. Please log in again.' });
    const { onSaved, onSessionEnded } = await renderCreate();
    await fillRequiredFields();

    await save();

    await waitFor(() => expect(onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'));
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('closes the form with Cancel', async () => {
    const { onCancel } = await renderCreate();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('EventFormScreen: the end date follows a change of the start date', () => {
  it('moves a chosen end date by as many days as the start date moved, so the event keeps its length', async () => {
    const { onSaved } = await renderCreate();
    await fillRequiredFields('18:00');
    await addEndTime('20:00');
    // Until an end date is chosen, it is the start date
    expect(screen.getByRole('button', { name: 'End date: Tuesday 15 December 2026' })).toBeOnTheScreen();
    await chooseDay('End date', 'Thursday 17 December 2026');

    // Two days later
    await chooseDay('Date', 'Sunday 20 December 2026');
    expect(screen.getByRole('button', { name: 'Date: Sunday 20 December 2026' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'End date: Tuesday 22 December 2026' })).toBeOnTheScreen();

    // Into the next year
    await chooseDay('Date', 'Wednesday 30 December 2026');
    expect(screen.getByRole('button', { name: 'End date: Friday 1 January 2027' })).toBeOnTheScreen();

    // And back, to an earlier day
    await chooseDay('Date', 'Friday 18 December 2026');
    expect(screen.getByRole('button', { name: 'End date: Sunday 20 December 2026' })).toBeOnTheScreen();

    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(55));
    expect(sentBody('POST /clubs/2/events')).toMatchObject({
      starts_at: '2026-12-18T15:00:00.000Z',
      ends_at: '2026-12-20T17:00:00.000Z',
    });
  });

  it('keeps an end date that was never chosen on the start date', async () => {
    const { onSaved } = await renderCreate();
    await fillRequiredFields('18:00');
    await addEndTime('20:00');

    await chooseDay('Date', 'Sunday 20 December 2026');

    expect(screen.getByRole('button', { name: 'End date: Sunday 20 December 2026' })).toBeOnTheScreen();
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(55));
    expect(sentBody('POST /clubs/2/events')).toMatchObject({
      starts_at: '2026-12-20T15:00:00.000Z',
      ends_at: '2026-12-20T17:00:00.000Z',
    });
  });

  it('offers no end day before the start day', async () => {
    await renderCreate();
    await fillRequiredFields();
    await addEndTime('20:00');

    await fireEvent.press(screen.getByRole('button', { name: /^End date: / }));

    expect(screen.getByRole('button', { name: 'Monday 14 December 2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tuesday 15 December 2026' })).toBeEnabled();
  });

  it('moves the end date of an event being edited with its start date', async () => {
    const { onSaved } = await renderEdit();
    expect(screen.getByRole('button', { name: 'End date: Wednesday 16 December 2026' })).toBeOnTheScreen();

    // One week later
    await chooseDay('Date', 'Tuesday 22 December 2026');

    expect(screen.getByRole('button', { name: 'End date: Wednesday 23 December 2026' })).toBeOnTheScreen();
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(9));
    expect(sentBody('PATCH /events/9')).toMatchObject({
      starts_at: '2026-12-22T15:00:00.000Z',
      ends_at: '2026-12-23T17:00:00.000Z',
    });
  });
});

describe('EventFormScreen: edit event (M-12, FR-53)', () => {
  it('fills the form with the event in the device time zone and saves it with PATCH', async () => {
    const { onSaved } = await renderEdit();

    expect(requests()).toEqual(['GET /events/9', 'GET /clubs/2/my-role']);
    expect(screen.getByRole('header', { name: 'Edit event' })).toBeOnTheScreen();
    expect(chosen('Type', 'Workshop')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Date: Tuesday 15 December 2026' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Start')).toHaveDisplayValue('18:00');
    expect(screen.getByLabelText('End')).toHaveDisplayValue('20:00');
    expect(screen.getByLabelText('Place')).toHaveDisplayValue('EEB 2104');
    expect(chosen('Visible to', 'Everyone')).toBeOnTheScreen();
    expect(screen.getByLabelText('Details (optional)')).toHaveDisplayValue('Bring a laptop.');
    expect(screen.getByRole('link', { name: 'Remove the end time' })).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Title'), 'ROS 2 & SLAM Workshop');
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(9));
    expect(sentBody('PATCH /events/9')).toEqual<EventInput>({
      title: 'ROS 2 & SLAM Workshop',
      event_type: 'workshop',
      starts_at: '2026-12-15T15:00:00.000Z',
      ends_at: '2026-12-16T17:00:00.000Z',
      location: 'EEB 2104',
      visibility: 'public',
      description: 'Bring a laptop.',
    });
  });

  it('warns that changing a public event to Members only removes the answers of non-members (FR-53)', async () => {
    const { onSaved } = await renderEdit();
    const warning = 'Changing to Members only removes the answers of people who are not members.';
    expect(screen.queryByText(warning)).toBeNull();

    await choose('Visible to', 'Members only');
    expect(screen.getByText(warning)).toBeOnTheScreen();

    await choose('Visible to', 'Everyone');
    expect(screen.queryByText(warning)).toBeNull();

    await choose('Visible to', 'Members only');
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(9));
    expect(sentBody('PATCH /events/9')).toMatchObject({ visibility: 'members' });
  });

  it('shows no warning when the event already was members-only', async () => {
    routes['GET /events/9'] = () => jsonResponse(200, { event: { ...EVENT, visibility: 'members' } });
    await renderEdit();

    expect(chosen('Visible to', 'Members only')).toBeOnTheScreen();
    expect(screen.queryByText(/removes the answers of people who are not members/)).toBeNull();
  });

  it('can take the end time off an event, which sends ends_at null', async () => {
    const { onSaved } = await renderEdit();

    await fireEvent.press(screen.getByRole('link', { name: 'Remove the end time' }));
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(9));
    expect(sentBody('PATCH /events/9')).toMatchObject({ ends_at: null });
  });

  it('refuses to keep a start that has passed meanwhile', async () => {
    routes['GET /events/9'] = () =>
      jsonResponse(200, { event: { ...EVENT, starts_at: '2026-12-10T08:00:00Z', ends_at: null } });
    await render(<EventFormScreen mode="edit" eventId={9} {...makeCallbacks()} />);
    await screen.findByDisplayValue('ROS 2 Workshop');
    expect(screen.getByLabelText('Start')).toHaveDisplayValue('11:00');

    await save();

    expect(screen.getByText('The start must be in the future')).toBeOnTheScreen();
    expect(sentAnything()).toBe(false);
  });

  it.each<MemberRole | 'student'>(['member', 'student'])(
    'does not let a %s edit the event (FR-40)',
    async (role) => {
      routes['GET /clubs/2/my-role'] = () => jsonResponse(200, { role });
      await render(<EventFormScreen mode="edit" eventId={9} {...makeCallbacks()} />);

      expect(
        await screen.findByText('Only the Captain and Managers of ITU Robotics Team can manage its events.'),
      ).toBeOnTheScreen();
      expect(screen.queryByLabelText('Title')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    },
  );

  it('says so when the event does not exist', async () => {
    routes['GET /events/9'] = () => jsonResponse(404, { error: 'Event not found.' });
    await render(<EventFormScreen mode="edit" eventId={9} {...makeCallbacks()} />);

    expect(await screen.findByText('This club or event does not exist.')).toBeOnTheScreen();
    expect(requests()).toEqual(['GET /events/9']);
  });
});
