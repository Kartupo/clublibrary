// Events, answers (RSVP) and the personal calendar for the web app (WBS-12.2, 13.2, 14.2; FR-51 to FR-62).
// Endpoints of the Flask API (backend/api/routes/events.py):
//   POST   /clubs/<id>/events {title, event_type, starts_at, ends_at, location, visibility, description}
//                                         -> 201 {event}   Captain and Managers; 400 for a start in the past
//   GET    /events/<id>                   -> 200 {event}   with both counts and lists; 403 for a member-only
//                                                          event seen by someone who is not a member
//   PATCH  /events/<id>                   -> 200 {event}   a started event cannot be edited
//   DELETE /events/<id>                   -> 200           also deletes its answers
//   PUT    /events/<id>/rsvp {response}   -> 200 {rsvp_counts}   400 once the event has started
//   GET    /calendar                      -> 200 {events}  upcoming only, in date order
// Times travel as UTC; lib/dates.ts shows them in the viewer's time zone (FR-56).

import { request, unexpectedAnswer } from "./api";
import { parseUtc } from "./dates";
import type { ClubCard } from "./profile";

export type EventType = "social" | "lecture" | "meeting" | "workshop";
export type EventVisibility = "public" | "members";
export type RsvpResponse = "going" | "not_going";

export const EVENT_TITLE_MAX = 200;
export const EVENT_LOCATION_MAX = 255;
export const EVENT_DESCRIPTION_MAX = 5000;

export type Attendee = {
  user_id: number;
  name: string;
  photo_url: string | null;
  department: string | null;
  study_year: number | null;
  responded_at: string | null;
};

type EventBase = {
  id: number;
  club_id: number;
  title: string;
  description: string | null;
  event_type: EventType;
  starts_at: string;
  ends_at: string | null;
  location: string;
  visibility: EventVisibility;
  club: ClubCard;
  my_rsvp: RsvpResponse | null;
};

export type EventDetail = EventBase & {
  rsvp_counts: { going: number; not_going: number };
  going: Attendee[];
  not_going: Attendee[];
};

// highlighted: the user answered going (FR-61)
export type CalendarEvent = EventBase & { highlighted: boolean };

export type EventInput = Pick<EventBase, "title" | "event_type" | "starts_at" | "ends_at" | "location" | "visibility" | "description">;

// FR-57: answers close when the event starts. A start that cannot be read counts as started.
export function hasStarted(event: { starts_at: string }, now: Date = new Date()) {
  const start = parseUtc(event.starts_at);
  return !start || start.getTime() <= now.getTime();
}

export async function getEvent(token: string, eventId: number): Promise<EventDetail> {
  const { event } = await request<{ event?: Partial<EventDetail> }>(`/events/${eventId}`, { token });
  if (
    typeof event?.title !== "string" ||
    typeof event.club?.name !== "string" ||
    typeof event.rsvp_counts?.going !== "number" ||
    !Array.isArray(event.going) ||
    !Array.isArray(event.not_going)
  ) {
    unexpectedAnswer();
  }
  return event as EventDetail;
}

// The server answers with the new counts only; the lists come with the next getEvent
export async function setRsvp(token: string, eventId: number, response: RsvpResponse) {
  const { rsvp_counts: counts } = await request<{ rsvp_counts?: { going?: unknown; not_going?: unknown } }>(`/events/${eventId}/rsvp`, {
    method: "PUT",
    body: { response },
    token,
  });
  if (typeof counts?.going !== "number" || typeof counts.not_going !== "number") unexpectedAnswer();
  return { going: counts.going, not_going: counts.not_going };
}

export async function getCalendar(token: string): Promise<CalendarEvent[]> {
  const { events } = await request<{ events?: CalendarEvent[] }>("/calendar", { token });
  if (!Array.isArray(events)) unexpectedAnswer();
  return events;
}

async function savedEventId(answer: Promise<{ event?: { id?: unknown } }>): Promise<number> {
  const { event } = await answer;
  if (typeof event?.id !== "number") unexpectedAnswer();
  return event.id;
}

export const createEvent = (token: string, clubId: number, input: EventInput) =>
  savedEventId(request(`/clubs/${clubId}/events`, { method: "POST", body: input, token }));

// FR-53: changing an event to member-only deletes the answers of people who are not members
export const updateEvent = (token: string, eventId: number, input: EventInput) =>
  savedEventId(request(`/events/${eventId}`, { method: "PATCH", body: input, token }));

export const deleteEvent = (token: string, eventId: number) => request(`/events/${eventId}`, { method: "DELETE", token });
