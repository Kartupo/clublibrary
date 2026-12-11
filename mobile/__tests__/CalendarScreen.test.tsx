import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import type { TestInstance } from 'test-renderer';

import type { CalendarEvent } from '../src/api/events';
import CalendarScreen from '../src/screens/CalendarScreen';

// Personal calendar (M-10): upcoming events of joined and followed clubs and events the user
// is going to (FR-60), days marked, in terracotta where the user is going (FR-61), and an
// event opens its page (FR-62). Times are shown in the device's time zone (FR-56): the tests
// run as a device in Istanbul (UTC+3, see jest.global-setup.js).

// Thursday 10 December 2026, 12:00 in Istanbul
const NOW = new Date('2026-12-10T09:00:00Z');

const CHESS = { id: 3, name: 'İTÜ Satranç Kulübü', logo_url: null, kind: 'club', category: 'social' } as const;
const ROBOTICS = { id: 2, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' } as const;

function makeEvent(overrides: Partial<CalendarEvent> & Pick<CalendarEvent, 'id' | 'title' | 'starts_at'>): CalendarEvent {
  return {
    club_id: ROBOTICS.id,
    description: null,
    event_type: 'social',
    ends_at: null,
    location: 'EEB 2104',
    visibility: 'public',
    club: ROBOTICS,
    my_rsvp: null,
    highlighted: false,
    ...overrides,
  };
}

// 18:00 today in Istanbul
const TODAY_EVENT = makeEvent({ id: 1, title: 'Chess night', starts_at: '2026-12-10T15:00:00Z', club_id: CHESS.id, club: CHESS });
// 22:30 UTC on the 11th is 01:30 on Saturday the 12th in Istanbul
const LATE_EVENT = makeEvent({ id: 2, title: 'Night sky observation', starts_at: '2026-12-11T22:30:00Z' });
const MEETING = makeEvent({
  id: 4,
  title: 'Team meeting',
  event_type: 'meeting',
  starts_at: '2026-12-15T07:00:00Z',
  visibility: 'members',
});
// The user answered going (FR-61)
const WORKSHOP = makeEvent({
  id: 3,
  title: 'ROS 2 Workshop',
  event_type: 'workshop',
  starts_at: '2026-12-15T15:00:00Z',
  ends_at: '2026-12-15T17:00:00Z',
  my_rsvp: 'going',
  highlighted: true,
});
const JANUARY_EVENT = makeEvent({ id: 5, title: 'New year social', starts_at: '2027-01-05T10:00:00Z' });

// Ordered by start, as GET /calendar sends them
const EVENTS = [TODAY_EVENT, LATE_EVENT, MEETING, WORKSHOP, JANUARY_EVENT];

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

const requestKey = (input: RequestInfo | URL, init?: RequestInit) =>
  `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`;

function requests() {
  return fetchMock.mock.calls.map(([input, init]) => requestKey(input, init));
}

let calendarAnswer: () => Response;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  calendarAnswer = () => jsonResponse(200, { events: EVENTS });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const key = requestKey(input, init);
    if (key === 'GET /calendar') return calendarAnswer();
    throw new Error(`Unexpected request in test: ${key}`);
  });
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  jest.useRealTimers();
});

function makeCallbacks() {
  return { onSessionEnded: jest.fn(), onOpenEvent: jest.fn(), onDiscover: jest.fn() };
}

function calendar(callbacks: ReturnType<typeof makeCallbacks>, refreshKey = 0): ReactElement {
  return <CalendarScreen {...callbacks} refreshKey={refreshKey} />;
}

async function renderCalendar(callbacks = makeCallbacks()) {
  const view = await render(calendar(callbacks));
  await screen.findByText('Chess night');
  return { ...callbacks, view };
}

// The part of the page under a section header ("Coming up", or the chosen day)
function section(header: string): TestInstance {
  const parent = screen.getByRole('header', { name: header }).parent;
  if (!parent) throw new Error(`No section under ${header}`);
  return parent;
}

describe('CalendarScreen (M-10)', () => {
  it('marks the days that have events from GET /calendar, in the device time zone (FR-56, FR-60)', async () => {
    await renderCalendar();

    expect(requests()).toEqual(['GET /calendar']);
    expect(screen.getByRole('header', { name: 'December 2026' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Thursday 10 December 2026, today, 1 event' })).toBeSelected();
    // The late event falls on Saturday in Istanbul, not on Friday as in UTC
    expect(screen.getByRole('button', { name: 'Saturday 12 December 2026, 1 event' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Friday 11 December 2026' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Wednesday 16 December 2026' })).toBeOnTheScreen();
  });

  it('says which days the user is going to something (FR-61)', async () => {
    await renderCalendar();

    expect(screen.getByRole('button', { name: 'Tuesday 15 December 2026, 2 events, you are going' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Saturday 12 December 2026.*you are going/ })).toBeNull();
    // The row of the event the user is going to carries the "Going" badge
    await fireEvent.press(screen.getByRole('button', { name: /^Tuesday 15 December 2026/ }));
    const workshop = screen.getByRole('button', { name: /ROS 2 Workshop/ });
    expect(within(workshop).getByText('Going')).toBeOnTheScreen();
    expect(within(screen.getByRole('button', { name: /Team meeting/ })).queryByText('Going')).toBeNull();
  });

  it("lists today's events under the selected day, and the next days with events under Coming up", async () => {
    await renderCalendar();

    const today = section('Today, Thu 10 Dec');
    expect(within(today).getByText('Chess night')).toBeOnTheScreen();
    expect(within(today).getByText('İTÜ Satranç Kulübü')).toBeOnTheScreen();
    expect(within(today).queryByText('Night sky observation')).toBeNull();

    const comingUp = section('Coming up');
    expect(within(comingUp).getByText('Sat 12 Dec')).toBeOnTheScreen();
    expect(within(comingUp).getByText('Tue 15 Dec')).toBeOnTheScreen();
    // A day of another year says the year
    expect(within(comingUp).getByText('Tue 5 Jan 2027')).toBeOnTheScreen();
    expect(within(comingUp).getByText('Night sky observation')).toBeOnTheScreen();
    expect(within(comingUp).getByText('ROS 2 Workshop')).toBeOnTheScreen();
    expect(within(comingUp).getByText('New year social')).toBeOnTheScreen();
    expect(within(comingUp).queryByText('Chess night')).toBeNull();
  });

  it('shows the events of a chosen day, and Coming up only lists the days after it', async () => {
    await renderCalendar();

    await fireEvent.press(screen.getByRole('button', { name: /^Tuesday 15 December 2026/ }));

    expect(screen.getByRole('button', { name: /^Tuesday 15 December 2026/ })).toBeSelected();
    const chosen = section('Tue 15 Dec');
    expect(within(chosen).getByText('Team meeting')).toBeOnTheScreen();
    expect(within(chosen).getByText('ROS 2 Workshop')).toBeOnTheScreen();
    const comingUp = section('Coming up');
    expect(within(comingUp).getByText('New year social')).toBeOnTheScreen();
    expect(within(comingUp).queryByText('Night sky observation')).toBeNull();
    expect(within(comingUp).queryByText('Chess night')).toBeNull();
  });

  it('says "No events on this day." for a day without events', async () => {
    await renderCalendar();

    await fireEvent.press(screen.getByRole('button', { name: 'Friday 11 December 2026' }));

    expect(within(section('Fri 11 Dec')).getByText('No events on this day.')).toBeOnTheScreen();
    expect(within(section('Coming up')).getByText('Night sky observation')).toBeOnTheScreen();
  });

  it('hides Coming up when no later day has events', async () => {
    await renderCalendar();

    await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tuesday 5 January 2027, 1 event' }));

    expect(within(section('Tue 5 Jan 2027')).getByText('New year social')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Coming up' })).toBeNull();
  });

  it('opens the page of an event that is pressed (FR-62)', async () => {
    const { onOpenEvent } = await renderCalendar();

    await fireEvent.press(screen.getByRole('button', { name: /Chess night/ }));
    expect(onOpenEvent).toHaveBeenCalledWith(TODAY_EVENT.id);

    await fireEvent.press(screen.getByRole('button', { name: /New year social/ }));
    expect(onOpenEvent).toHaveBeenLastCalledWith(JANUARY_EVENT.id);
  });

  it('disables Previous month in the current month: the calendar only holds upcoming events (FR-60)', async () => {
    await renderCalendar();

    const previous = screen.getByRole('button', { name: 'Previous month' });
    expect(previous).toBeDisabled();
    await fireEvent.press(previous);
    expect(screen.getByRole('header', { name: 'December 2026' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('header', { name: 'January 2027' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tuesday 5 January 2027, 1 event' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeEnabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('header', { name: 'December 2026' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
  });

  it('starts on the month of the device time zone, which can already be the next one in UTC terms (FR-56)', async () => {
    // Still 31 December in UTC, but 00:30 on 1 January 2027 in Istanbul
    jest.setSystemTime(new Date('2026-12-31T21:30:00Z'));
    calendarAnswer = () => jsonResponse(200, { events: [JANUARY_EVENT] });
    await render(calendar(makeCallbacks()));
    await screen.findByText('New year social');

    expect(screen.getByRole('header', { name: 'January 2027' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Today, Fri 1 Jan' })).toBeOnTheScreen();
    // December is over on this device, so it cannot be reached
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
  });

  it('shows "Your calendar is empty" with a way to Discover events when nothing is coming up', async () => {
    calendarAnswer = () => jsonResponse(200, { events: [] });
    const callbacks = makeCallbacks();
    await render(calendar(callbacks));

    expect(await screen.findByText('Your calendar is empty')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: /^Today/ })).toBeNull();
    expect(screen.queryByRole('header', { name: 'Coming up' })).toBeNull();
    // The month grid stays, without marks
    expect(screen.getByRole('button', { name: 'Thursday 10 December 2026, today' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Discover events' }));
    expect(callbacks.onDiscover).toHaveBeenCalledTimes(1);
  });

  it('shows the error with Try again when the calendar cannot load', async () => {
    calendarAnswer = () => jsonResponse(500, { error: 'The calendar could not be loaded.' });
    await render(calendar(makeCallbacks()));

    expect(await screen.findByText('The calendar could not be loaded.')).toBeOnTheScreen();
    expect(screen.queryByText('Your calendar is empty')).toBeNull();

    calendarAnswer = () => jsonResponse(200, { events: EVENTS });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Chess night')).toBeOnTheScreen();
  });

  it('ends the session when the calendar answers 401 (FR-15)', async () => {
    calendarAnswer = () => jsonResponse(401, { error: 'Your session has ended. Please log in again.' });
    const callbacks = makeCallbacks();
    await render(calendar(callbacks));

    await waitFor(() =>
      expect(callbacks.onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'),
    );
  });

  it('reloads quietly when the tab comes back into view, and keeps the events when that fails', async () => {
    const callbacks = makeCallbacks();
    const { view } = await renderCalendar(callbacks);

    calendarAnswer = () => jsonResponse(200, { events: [TODAY_EVENT, makeEvent({ id: 9, title: 'Robot demo', starts_at: '2026-12-12T09:00:00Z' })] });
    await view.rerender(calendar(callbacks, 1));
    expect(await screen.findByText('Robot demo')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Loading your calendar')).toBeNull();

    calendarAnswer = () => jsonResponse(503, { error: 'Service unavailable.' });
    await view.rerender(calendar(callbacks, 2));
    expect(await screen.findByText('Service unavailable.')).toBeOnTheScreen();
    expect(screen.getByText('Chess night')).toBeOnTheScreen();
    expect(screen.getByText('Robot demo')).toBeOnTheScreen();
    expect(requests()).toEqual(['GET /calendar', 'GET /calendar', 'GET /calendar']);
  });
});

describe('CalendarScreen Today button', () => {
  it('goes back to this month and today each time Today is tapped in the header', async () => {
    const callbacks = makeCallbacks();
    const view = await render(<CalendarScreen {...callbacks} todayRequest={0} />);
    await screen.findByText('Chess night');

    await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tuesday 5 January 2027, 1 event' }));
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeEnabled();

    await view.rerender(<CalendarScreen {...callbacks} todayRequest={1} />);

    // Back in December, with today chosen again (5 January is only under Coming up now)
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(screen.queryByRole('header', { name: 'Tue 5 Jan 2027' })).toBeNull();
    expect(screen.getByRole('header', { name: 'Today, Thu 10 Dec' })).toBeOnTheScreen();
    expect(screen.getByText('Chess night')).toBeOnTheScreen();
  });

  it('does not ask an administrator to join clubs when the calendar is empty', async () => {
    calendarAnswer = () => jsonResponse(200, { events: [] });
    await render(<CalendarScreen {...makeCallbacks()} isAdmin />);

    expect(await screen.findByText('Upcoming public events of the clubs you follow show up here.')).toBeOnTheScreen();
  });
});
