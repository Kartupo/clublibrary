import { ApiError, request } from './client';
import type { DiscoverClubSummary, EventType, RsvpResponse } from './discover';

// Events, RSVP and the personal calendar (backend/api/routes/events.py, FR-51 to FR-62).
// Times travel as UTC ISO strings; screens show them in the device's time zone (FR-56).

export type EventVisibility = 'public' | 'members';

export type Attendee = {
  user_id: number;
  name: string;
  photo_url: string | null;
  department: string | null;
  study_year: number | null;
  responded_at: string | null;
};

export type EventDetail = {
  id: number;
  club_id: number;
  title: string;
  description: string | null;
  event_type: EventType;
  starts_at: string;
  ends_at: string | null;
  location: string;
  visibility: EventVisibility;
  club: DiscoverClubSummary;
  my_rsvp: RsvpResponse | null;
  rsvp_counts: { going: number; not_going: number };
  going: Attendee[];
  not_going: Attendee[];
};

export type CalendarEvent = Omit<EventDetail, 'rsvp_counts' | 'going' | 'not_going'> & {
  // FR-61: the user answered going
  highlighted: boolean;
};

export type EventInput = {
  title: string;
  event_type: EventType;
  starts_at: string;
  ends_at: string | null;
  location: string;
  visibility: EventVisibility;
  description: string | null;
};

export const EVENT_TITLE_MAX = 200;
export const EVENT_LOCATION_MAX = 255;
export const EVENT_DESCRIPTION_MAX = 5000;

const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

function unexpected(): never {
  throw new ApiError(502, UNEXPECTED_ANSWER);
}

// FR-57: answers close when the event starts
export function hasStarted(event: { starts_at: string }, now: Date = new Date()) {
  const start = new Date(event.starts_at);
  return Number.isNaN(start.getTime()) || start.getTime() <= now.getTime();
}

// FR-54, FR-59: a member-only event is refused (403) to non-members
export async function fetchEvent(eventId: number): Promise<EventDetail> {
  const data = await request<{ event?: Partial<EventDetail> }>(`/events/${eventId}`);
  const event = data?.event;
  if (
    typeof event?.title !== 'string' ||
    typeof event.club?.name !== 'string' ||
    !Array.isArray(event.going) ||
    !Array.isArray(event.not_going) ||
    typeof event.rsvp_counts?.going !== 'number'
  ) {
    unexpected();
  }
  return event as EventDetail;
}

// FR-57: one answer per user and event, changeable until the start
export async function setRsvp(eventId: number, response: RsvpResponse) {
  const data = await request<{ rsvp_counts?: { going?: unknown; not_going?: unknown } }>(`/events/${eventId}/rsvp`, {
    method: 'PUT',
    body: { response },
  });
  if (typeof data?.rsvp_counts?.going !== 'number' || typeof data.rsvp_counts.not_going !== 'number') unexpected();
  return data.rsvp_counts as { going: number; not_going: number };
}

// FR-60: upcoming events of joined clubs, public events of followed clubs, and events the user is going to
export async function fetchCalendar(range: { from?: Date; to?: Date } = {}): Promise<CalendarEvent[]> {
  const params: string[] = [];
  if (range.from) params.push(`from=${encodeURIComponent(range.from.toISOString())}`);
  if (range.to) params.push(`to=${encodeURIComponent(range.to.toISOString())}`);
  const data = await request<{ events?: unknown }>(`/calendar${params.length ? `?${params.join('&')}` : ''}`);
  if (!Array.isArray(data?.events)) unexpected();
  return data.events as CalendarEvent[];
}

// FR-51, FR-52 (Captain and Managers)
export async function createEvent(clubId: number, input: EventInput): Promise<{ id: number }> {
  const data = await request<{ event?: { id?: unknown } }>(`/clubs/${clubId}/events`, { method: 'POST', body: input });
  if (typeof data?.event?.id !== 'number') unexpected();
  return { id: data.event.id };
}

// FR-53: changing to member-only removes the answers of non-members
export async function updateEvent(eventId: number, changes: Partial<EventInput>) {
  const data = await request<{ event?: { id?: unknown } }>(`/events/${eventId}`, { method: 'PATCH', body: changes });
  if (typeof data?.event?.id !== 'number') unexpected();
}

// FR-53: deleting an event also deletes its answers
export async function deleteEvent(eventId: number) {
  await request(`/events/${eventId}`, { method: 'DELETE' });
}
