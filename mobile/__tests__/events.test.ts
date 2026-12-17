import { ApiError, setAccessToken } from '../src/api/client';
import {
  createEvent,
  deleteEvent,
  fetchCalendar,
  fetchEvent,
  hasStarted,
  setRsvp,
  updateEvent,
  type CalendarEvent,
  type EventDetail,
  type EventInput,
} from '../src/api/events';

// src/api/events.ts against backend/api/routes/events.py (FR-51 to FR-62)
const API_URL = process.env.EXPO_PUBLIC_API_URL;
const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

const CLUB = { id: 5, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' } as const;

const EVENT: EventDetail = {
  id: 101,
  club_id: 5,
  title: 'ROS 2 Workshop',
  description: 'Bring a laptop.',
  event_type: 'workshop',
  starts_at: '2026-12-17T14:00:00Z',
  ends_at: '2026-12-17T17:00:00Z',
  location: 'EEB 2104',
  visibility: 'members',
  club: CLUB,
  my_rsvp: null,
  rsvp_counts: { going: 1, not_going: 0 },
  going: [{ user_id: 12, name: 'Can Demir', photo_url: null, department: null, study_year: 2, responded_at: '2026-12-01T10:00:00Z' }],
  not_going: [],
};

const CALENDAR_EVENT: CalendarEvent = {
  id: 101,
  club_id: 5,
  title: 'ROS 2 Workshop',
  description: null,
  event_type: 'workshop',
  starts_at: '2026-12-17T14:00:00Z',
  ends_at: null,
  location: 'EEB 2104',
  visibility: 'public',
  club: CLUB,
  my_rsvp: 'going',
  highlighted: true,
};

const INPUT: EventInput = {
  title: 'ROS 2 Workshop',
  event_type: 'workshop',
  starts_at: '2026-12-17T14:00:00.000Z',
  ends_at: null,
  location: 'EEB 2104',
  visibility: 'members',
  description: null,
};

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  setAccessToken('saved-token');
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

function sentRequest() {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [input, init] = fetchMock.mock.calls[0];
  return {
    method: init?.method,
    path: String(input).replace(API_URL ?? '', ''),
    body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
  };
}

function errorOf(call: Promise<unknown>): Promise<unknown> {
  return call.then(
    (value) => {
      throw new Error(`Expected the call to fail, but it returned ${JSON.stringify(value)}`);
    },
    (error: unknown) => error,
  );
}

async function expectUnexpectedAnswer(call: Promise<unknown>) {
  const error = await errorOf(call);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 502, message: UNEXPECTED_ANSWER });
}

describe('fetchEvent (FR-54, FR-59)', () => {
  it('returns the event of GET /events/<id> with its answers', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { event: EVENT }));

    await expect(fetchEvent(101)).resolves.toEqual(EVENT);

    expect(sentRequest()).toMatchObject({ method: 'GET', path: '/events/101' });
  });

  it.each<[string, unknown]>([
    ['no event', {}],
    ['no title', { event: { ...EVENT, title: undefined } }],
    ['no club', { event: { ...EVENT, club: undefined } }],
    ['no going list', { event: { ...EVENT, going: undefined } }],
    ['no not_going list', { event: { ...EVENT, not_going: null } }],
    ['no RSVP counts', { event: { ...EVENT, rsvp_counts: undefined } }],
    ['a teaser instead of the full event', { event: { id: 101, title: 'ROS 2 Workshop', is_teaser: true } }],
  ])('throws ApiError 502 for a 200 with %s', async (_case, body) => {
    fetchMock.mockResolvedValue(jsonResponse(200, body));

    await expectUnexpectedAnswer(fetchEvent(101));
  });

  it('passes the 403 of a member-only event on to a non-member (FR-54)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(403, { error: 'This event is only visible to members of the club.' }));

    await expect(fetchEvent(101)).rejects.toMatchObject({ status: 403, message: 'This event is only visible to members of the club.' });
  });
});

describe('setRsvp (FR-57)', () => {
  it.each(['going', 'not_going'] as const)('PUTs {response: %s} to /events/<id>/rsvp and returns the new counts', async (response) => {
    fetchMock.mockResolvedValue(jsonResponse(200, { rsvp: { response }, rsvp_counts: { going: 3, not_going: 1 } }));

    await expect(setRsvp(101, response)).resolves.toEqual({ going: 3, not_going: 1 });

    expect(sentRequest()).toMatchObject({ method: 'PUT', path: '/events/101/rsvp', body: { response } });
  });

  it('throws ApiError 502 when the counts are missing', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { rsvp: { response: 'going' }, rsvp_counts: { going: 3 } }));

    await expectUnexpectedAnswer(setRsvp(101, 'going'));
  });

  it('passes the refusal of an answer after the start on', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { error: 'RSVPs are closed once the event has started.' }));

    await expect(setRsvp(101, 'going')).rejects.toMatchObject({ status: 400, message: 'RSVPs are closed once the event has started.' });
  });
});

describe('fetchCalendar (FR-60, FR-61)', () => {
  it('asks GET /calendar without a range by default', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { events: [CALENDAR_EVENT] }));

    await expect(fetchCalendar()).resolves.toEqual([CALENDAR_EVENT]);

    expect(sentRequest()).toMatchObject({ method: 'GET', path: '/calendar' });
  });

  it('sends the range as encoded UTC ISO times', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { events: [] }));

    await fetchCalendar({ from: new Date('2026-12-01T00:00:00Z'), to: new Date('2026-12-31T21:00:00Z') });

    expect(sentRequest().path).toBe('/calendar?from=2026-12-01T00%3A00%3A00.000Z&to=2026-12-31T21%3A00%3A00.000Z');
  });

  it('sends only the end of the range when there is no start', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { events: [] }));

    await fetchCalendar({ to: new Date('2026-12-31T21:00:00Z') });

    expect(sentRequest().path).toBe('/calendar?to=2026-12-31T21%3A00%3A00.000Z');
  });

  it.each<[string, unknown]>([
    ['no events', {}],
    ['events that are not a list', { events: { 101: CALENDAR_EVENT } }],
  ])('throws ApiError 502 for a 200 with %s', async (_case, body) => {
    fetchMock.mockResolvedValue(jsonResponse(200, body));

    await expectUnexpectedAnswer(fetchCalendar());
  });
});

describe('creating, editing and deleting events (FR-51 to FR-53)', () => {
  it('creates with POST /clubs/<id>/events and returns the new id', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { event: { ...EVENT, id: 140 } }));

    await expect(createEvent(5, INPUT)).resolves.toEqual({ id: 140 });

    expect(sentRequest()).toMatchObject({ method: 'POST', path: '/clubs/5/events', body: INPUT });
  });

  it('throws ApiError 502 when the created event has no id', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { event: { title: 'ROS 2 Workshop' } }));

    await expectUnexpectedAnswer(createEvent(5, INPUT));
  });

  it("passes the server's refusal of a start in the past on", async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { error: 'Event start time cannot be in the past.' }));

    await expect(createEvent(5, INPUT)).rejects.toMatchObject({ status: 400, message: 'Event start time cannot be in the past.' });
  });

  it('edits with PATCH /events/<id> and the changes', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { event: { ...EVENT, visibility: 'members' } }));

    await updateEvent(101, { visibility: 'members', ends_at: null });

    expect(sentRequest()).toMatchObject({ method: 'PATCH', path: '/events/101', body: { visibility: 'members', ends_at: null } });
  });

  it('throws ApiError 502 when the edited event has no id', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));

    await expectUnexpectedAnswer(updateEvent(101, { title: 'New title' }));
  });

  it('deletes with DELETE /events/<id>', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'Event deleted successfully.' }));

    await deleteEvent(101);

    expect(sentRequest()).toMatchObject({ method: 'DELETE', path: '/events/101', body: undefined });
  });
});

describe('hasStarted (FR-57)', () => {
  const now = new Date('2026-12-17T14:00:00Z');

  it.each<[string, string, boolean]>([
    ['a minute before the start', '2026-12-17T14:01:00Z', false],
    ['at the start', '2026-12-17T14:00:00Z', true],
    ['after the start', '2026-12-17T13:59:00Z', true],
    ['a start that is not a time', 'soon', true],
  ])('%s: started is %s', (_case, startsAt, started) => {
    expect(hasStarted({ starts_at: startsAt }, now)).toBe(started);
  });
});
