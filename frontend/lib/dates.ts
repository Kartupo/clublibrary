// Dates and times on screen, the same rules as the mobile app (mobile/src/display.ts).
// The API stores and sends UTC; people see their own time zone (docs/design/StyleGuide.md §2,
// FR-56). The timeZone argument is only for tests.

// Month names are fixed here: browsers disagree on short names ("Sep" or "Sept")
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function makeFormatters(timeZone?: string) {
  const zone = timeZone ? { timeZone } : {};
  return {
    weekday: new Intl.DateTimeFormat("en-GB", { weekday: "short", ...zone }),
    day: new Intl.DateTimeFormat("en-GB", { day: "numeric", ...zone }),
    monthNumber: new Intl.DateTimeFormat("en-GB", { month: "numeric", ...zone }),
    year: new Intl.DateTimeFormat("en-GB", { year: "numeric", ...zone }),
    // h23: midnight is 00:05, never 24:05
    clock: new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...zone }),
  };
}

const cache = new Map<string, ReturnType<typeof makeFormatters>>();

function formattersFor(timeZone?: string) {
  const key = timeZone ?? "";
  let formatters = cache.get(key);
  if (!formatters) {
    formatters = makeFormatters(timeZone);
    cache.set(key, formatters);
  }
  return formatters;
}

// An API time as a Date, or null when there is none or it cannot be read
export function parseUtc(raw: string | null | undefined): Date | null {
  const text = raw?.trim();
  if (!text) return null;
  const date = new Date(/Z$|[+-]\d{2}:?\d{2}$/i.test(text) ? text : `${text}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parts(date: Date, timeZone?: string) {
  const f = formattersFor(timeZone);
  const month = Number(f.monthNumber.format(date));
  return {
    weekday: f.weekday.format(date),
    day: f.day.format(date),
    month: MONTHS[month - 1] ?? "",
    monthNumber: month,
    year: f.year.format(date),
    clock: f.clock.format(date),
  };
}

// The day and month in the box beside an event
export function eventDateBox(startsAt: string | null | undefined, timeZone?: string) {
  const start = parseUtc(startsAt);
  if (!start) return null;
  const { day, month } = parts(start, timeZone);
  return { day, month };
}

// "Tue 15 Dec, 18:00", with an end time "Tue 15 Dec, 18:00–20:00".
// withYear: "Tue 10 Mar 2026, 12:00", for past events, which can be from an earlier year.
export function formatEventSchedule(
  startsAt: string | null | undefined,
  endsAt?: string | null,
  { withYear = false, timeZone }: { withYear?: boolean; timeZone?: string } = {},
): string | null {
  const start = parseUtc(startsAt);
  if (!start) return null;
  const from = parts(start, timeZone);
  const label = (p: typeof from) => `${p.weekday} ${p.day} ${p.month}${withYear ? ` ${p.year}` : ""}, ${p.clock}`;
  const end = parseUtc(endsAt);
  if (!end) return label(from);
  const to = parts(end, timeZone);
  const sameDay = from.day === to.day && from.month === to.month && from.year === to.year;
  return sameDay ? `${label(from)}–${to.clock}` : `${label(from)} – ${label(to)}`;
}

// The times of an event in a list under its day: "18:00" and, on the same day, "20:00". An event
// that ends on another day has `until` instead: "Fri 18 Dec, 02:00".
export function eventTimes(startsAt: string | null | undefined, endsAt?: string | null, timeZone?: string) {
  const start = parseUtc(startsAt);
  if (!start) return null;
  const end = parseUtc(endsAt);
  const sameDay = end !== null && dayKey(start, timeZone) === dayKey(end, timeZone);
  return {
    start: parts(start, timeZone).clock,
    end: end && sameDay ? parts(end, timeZone).clock : null,
    until: end && !sameDay ? formatEventSchedule(endsAt, null, { timeZone }) : null,
  };
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Posts and comments: relative under one week old ("5 min ago", "2h ago", "3d ago"), then the
// day and month, with the year when it is not the current year (FR-67).
export function formatPostDate(createdAt: string | null | undefined, now: Date = new Date(), timeZone?: string): string | null {
  const date = parseUtc(createdAt);
  if (!date) return null;
  // A clock a little behind the server must not show a post "in the future"
  const age = Math.max(0, now.getTime() - date.getTime());
  if (age < MINUTE) return "Just now";
  if (age < HOUR) return `${Math.floor(age / MINUTE)} min ago`;
  if (age < DAY) return `${Math.floor(age / HOUR)}h ago`;
  if (age < 7 * DAY) return `${Math.floor(age / DAY)}d ago`;
  return shortDate(createdAt, now, timeZone);
}

// "9 Dec", with the year when it is not the current year
export function shortDate(raw: string | null | undefined, now: Date = new Date(), timeZone?: string): string | null {
  const date = parseUtc(raw);
  if (!date) return null;
  const p = parts(date, timeZone);
  return p.year === parts(now, timeZone).year ? `${p.day} ${p.month}` : `${p.day} ${p.month} ${p.year}`;
}

// ---- Calendar days. A day key is the date in the viewer's time zone, "2026-12-15" (FR-56). ----

const pad = (value: number | string) => String(value).padStart(2, "0");

export function dayKey(date: Date, timeZone?: string): string {
  const p = parts(date, timeZone);
  return `${p.year}-${pad(p.monthNumber)}-${pad(p.day)}`;
}

// The local day an API time falls on, or null when it is not a valid time
export function dayKeyOf(iso: string | null | undefined, timeZone?: string): string | null {
  const date = parseUtc(iso);
  return date ? dayKey(date, timeZone) : null;
}

export function keyToDate(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function monthTitle(year: number, month: number) {
  return `${MONTHS_LONG[month]} ${year}`;
}

// "Thu 12 Nov", with the year when it is not this year
export function formatDayHeading(key: string, now: Date = new Date()) {
  const date = keyToDate(key);
  const label = `${WEEKDAYS_SHORT[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? label : `${label} ${date.getFullYear()}`;
}

// "Thursday 12 November 2026": the full words for screen readers
export function spokenDay(key: string) {
  const date = keyToDate(key);
  return `${WEEKDAYS_LONG[date.getDay()]} ${date.getDate()} ${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`;
}

// The day `days` after this one (before it when negative)
export function shiftDay(key: string, days: number): string {
  const date = keyToDate(key);
  return localKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

// The seven days of the week with this day, Monday first
export function weekOf(key: string): string[] {
  const monday = shiftDay(key, -((keyToDate(key).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => shiftDay(monday, index));
}

// The weeks of the month with this day, whole: the first and the last one can hold days of the
// months beside it
export function weeksOfMonth(key: string): string[][] {
  const month = key.slice(0, 7);
  const weeks = [weekOf(`${month}-01`)];
  for (;;) {
    const next = shiftDay(weeks[weeks.length - 1][0], 7);
    if (next.slice(0, 7) !== month) return weeks;
    weeks.push(weekOf(next));
  }
}

// The first day of the month `months` after the one with this day
export function shiftMonth(key: string, months: number): string {
  const date = keyToDate(key);
  return localKey(new Date(date.getFullYear(), date.getMonth() + months, 1));
}

// keyToDate the other way round. Not dayKey: that one asks for the time zone of an event's time.
const localKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
