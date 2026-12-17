// "Add to Google Calendar": a link that opens Google Calendar with the event filled in. Nothing is
// sent to Google until the user saves it there.

import { parseUtc } from "./dates";

const HOUR = 60 * 60 * 1000;

// 2026-12-18T17:00:00.000Z -> 20261218T170000Z, the form Google Calendar reads
const stamp = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

export function googleCalendarUrl(event: {
  title: string;
  starts_at: string;
  ends_at?: string | null;
  location?: string | null;
  description?: string | null;
  club?: { name: string };
}): string | null {
  const start = parseUtc(event.starts_at);
  if (!start) return null;
  const end = parseUtc(event.ends_at) ?? new Date(start.getTime() + HOUR);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${stamp(start)}/${stamp(end)}`,
  });
  if (event.location) params.set("location", event.location);
  const details = [event.club ? `Clublibrary · ${event.club.name}` : "", event.description ?? ""].filter(Boolean).join("\n\n");
  if (details) params.set("details", details);
  return `https://calendar.google.com/calendar/render?${params}`;
}
