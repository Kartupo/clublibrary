// How profile and club data is shown on screen: the same rules as the web (frontend/lib/display.ts)

import { AppState } from 'react-native';

import type { ClubCategory, ClubKind, EventType } from './api/discover';
import { categoryColors, colors } from './theme';

export type MembershipRole = 'member' | 'manager' | 'captain';

const { tech: TECH, sports: SPORTS, arts: ARTS, career: CAREER, other: OTHER } = categoryColors;

export const CATEGORY: Record<ClubCategory, { label: string; color: string }> = {
  technology: { label: 'Technology', color: TECH },
  engineering: { label: 'Engineering', color: TECH },
  science: { label: 'Science', color: TECH },
  sports: { label: 'Sports', color: SPORTS },
  arts: { label: 'Arts', color: ARTS },
  music: { label: 'Music', color: ARTS },
  culture: { label: 'Culture', color: ARTS },
  career: { label: 'Career', color: CAREER },
  entrepreneurship: { label: 'Entrepreneurship', color: CAREER },
  social: { label: 'Social', color: OTHER },
  other: { label: 'Other', color: OTHER },
};

export const ROLE: Record<MembershipRole, { label: string; color: string }> = {
  captain: { label: 'Captain', color: colors.accent },
  manager: { label: 'Manager', color: colors.primary },
  member: { label: 'Member', color: colors.muted },
};

export const KIND: Record<ClubKind, string> = { club: 'Club', project_team: 'Project team' };

export const EVENT_TYPE: Record<EventType, string> = {
  social: 'Social',
  lecture: 'Lecture / Talk',
  meeting: 'Meeting',
  workshop: 'Workshop',
};

export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? '?').slice(0, 2);
  return letters.toLocaleUpperCase('tr');
}

// 0 is the prep year (hazırlık)
export function studyYearLabel(year: number | null | undefined) {
  if (year === null || year === undefined) return null;
  if (year === 0) return 'Prep year';
  const suffix = year === 1 ? 'st' : year === 2 ? 'nd' : year === 3 ? 'rd' : 'th';
  return `${year}${suffix} year`;
}

// Interests are saved as one text; commas split it into chips
export function interestList(interests: string | null | undefined) {
  return (interests ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

// Club initials skip words every club has ("İTÜ", "Kulübü", "Team"...), so
// "İTÜ Yapay Zeka Kulübü" becomes "YZ" and not "İK" like every other club.
const COMMON_WORDS = new Set([
  'itu',
  'itü',
  'i̇tü',
  'kulübü',
  'kulubu',
  'club',
  'team',
  'takımı',
  'society',
  'topluluğu',
]);

export function clubInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const meaningful = words.filter(
    (word) => !COMMON_WORDS.has(word.toLocaleLowerCase('tr')) && !COMMON_WORDS.has(word.toLowerCase()),
  );
  return initials((meaningful.length > 0 ? meaningful : words).slice(0, 2).join(' '));
}

// Dates from the API are stored and sent in UTC and shown in the device's time zone
// (docs/design/StyleGuide.md §2, FR-56). The timeZone argument is only for tests.
// Month names are fixed here: phones disagree on short names ("Sep" or "Sept")
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function makeFormatters(timeZone?: string) {
  const zone = timeZone ? { timeZone } : {};
  // h23: midnight is 00:05, never 24:05
  const clock = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;
  const monthNumber = new Intl.DateTimeFormat('en-GB', { month: 'numeric', ...zone });
  return {
    weekday: new Intl.DateTimeFormat('en-GB', { weekday: 'short', ...zone }),
    day: new Intl.DateTimeFormat('en-GB', { day: 'numeric', ...zone }),
    month: { format: (date: Date) => MONTHS[Number(monthNumber.format(date)) - 1] ?? '' },
    monthNumber,
    year: new Intl.DateTimeFormat('en-GB', { year: 'numeric', ...zone }),
    clock: new Intl.DateTimeFormat('en-GB', { ...clock, ...zone }),
  };
}

const formatterCache = new Map<string, ReturnType<typeof makeFormatters>>();

// A formatter keeps the time zone the device had when it was made. The device zone can change
// while the app is in the background (travel, settings), so start again when the app comes back.
AppState.addEventListener('change', (state) => {
  if (state === 'active') formatterCache.clear();
});

function formattersFor(timeZone?: string) {
  const key = timeZone ?? '';
  let formatters = formatterCache.get(key);
  if (!formatters) {
    formatters = makeFormatters(timeZone);
    formatterCache.set(key, formatters);
  }
  return formatters;
}

function parseUtcDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const iso = /Z$|[+-]\d{2}:?\d{2}$/i.test(trimmed) ? trimmed : `${trimmed}Z`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function eventDateBadge(
  startsAt: string | null | undefined,
  timeZone?: string,
): { day: string; month: string } | null {
  const start = parseUtcDate(startsAt);
  if (!start) return null;
  const f = formattersFor(timeZone);
  return { day: f.day.format(start), month: f.month.format(start) };
}

// "2026": past events can be from an earlier year, so their rows show it
export function eventYear(startsAt: string | null | undefined, timeZone?: string): string | null {
  const start = parseUtcDate(startsAt);
  return start ? formattersFor(timeZone).year.format(start) : null;
}

// "Tue 15 Dec, 18:00", with an end time "Tue 15 Dec, 18:00–20:00". The day and month are in
// the text so screen readers, which skip the date badge, still read the full date.
// withYear: "Tue 10 Mar 2026, 12:00", for past events that can be from an earlier year.
export function formatEventSchedule(
  startsAt: string | null | undefined,
  endsAt?: string | null,
  timeZone?: string,
  withYear = false,
): string | null {
  const start = parseUtcDate(startsAt);
  if (!start) return null;
  const f = formattersFor(timeZone);
  const dayOf = (date: Date) =>
    `${f.day.format(date)} ${f.month.format(date)}${withYear ? ` ${f.year.format(date)}` : ''}`;
  const startLabel = `${f.weekday.format(start)} ${dayOf(start)}, ${f.clock.format(start)}`;
  const end = parseUtcDate(endsAt);
  if (!end) return startLabel;
  const sameDay = dayOf(start) === dayOf(end) && f.year.format(start) === f.year.format(end);
  if (sameDay) return `${startLabel}–${f.clock.format(end)}`;
  return `${startLabel} – ${f.weekday.format(end)} ${dayOf(end)}, ${f.clock.format(end)}`;
}

// The times of an event in a list under its day: "18:00" and, on the same day, "20:00". An event
// that ends on another day has `until` instead: "Fri 18 Dec, 02:00".
export function eventTimes(
  startsAt: string | null | undefined,
  endsAt?: string | null,
  timeZone?: string,
): { start: string; end: string | null; until: string | null } | null {
  const start = parseUtcDate(startsAt);
  if (!start) return null;
  const f = formattersFor(timeZone);
  const end = parseUtcDate(endsAt);
  const dayOf = (date: Date) => `${f.day.format(date)} ${f.month.format(date)} ${f.year.format(date)}`;
  const sameDay = end !== null && dayOf(start) === dayOf(end);
  return {
    start: f.clock.format(start),
    end: end && sameDay ? f.clock.format(end) : null,
    until: end && !sameDay ? formatEventSchedule(endsAt, null, timeZone) : null,
  };
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Posts and comments: relative under one week old ("5 min ago", "2h ago", "3d ago"), then
// the day and month, with the year when it is not the current year (FR-67).
export function formatPostDate(
  createdAt: string | null | undefined,
  now: Date = new Date(),
  timeZone?: string,
): string | null {
  const date = parseUtcDate(createdAt);
  if (!date) return null;
  // A phone clock a little behind the server must not show a post "in the future"
  const age = Math.max(0, now.getTime() - date.getTime());
  if (age < MINUTE) return 'Just now';
  if (age < HOUR) return `${Math.floor(age / MINUTE)} min ago`;
  if (age < DAY) return `${Math.floor(age / HOUR)}h ago`;
  if (age < 7 * DAY) return `${Math.floor(age / DAY)}d ago`;
  const f = formattersFor(timeZone);
  const dayAndMonth = `${f.day.format(date)} ${f.month.format(date)}`;
  const year = f.year.format(date);
  return year === f.year.format(now) ? dayAndMonth : `${dayAndMonth} ${year}`;
}

// Calendar days. A day key is the date in the device's time zone, "2026-12-15" (FR-56).
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function pad(value: number) {
  return String(value).padStart(2, '0');
}

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// The local day an API time falls on, or null when it is not a valid time
export function dayKeyOf(iso: string | null | undefined): string | null {
  const date = parseUtcDate(iso);
  if (!date) return null;
  // The formatters the times come from, so both always agree on the time zone
  const f = formattersFor();
  return `${f.year.format(date)}-${f.monthNumber.format(date).padStart(2, '0')}-${f.day.format(date).padStart(2, '0')}`;
}

// The day it is now, in the time zone the events are shown in
export function todayKey(): string {
  return dayKeyOf(new Date().toISOString()) ?? dayKey(new Date());
}

export function keyToDate(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

// The seven days of the week with this day, Monday first
export function weekKeys(key: string): string[] {
  const date = keyToDate(key);
  const monday = date.getDate() - ((date.getDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, index) => dayKey(new Date(date.getFullYear(), date.getMonth(), monday + index)));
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

// "18:00" in the device's time zone
export function formatClock(date: Date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
