// "Wrapped": the user's month on Clublibrary, from GET /api/users/me/wrapped (the events they said
// they are going to, their club of the month, busiest weekday, new clubs, likes and comments).

import { queryString, request, unexpectedAnswer, USE_MOCK } from "./api";
import type { EventType } from "./events";
import type { ClubCard } from "./profile";

export type Wrapped = {
  month: string; // "2026-12"
  is_current_month: boolean;
  events: {
    going: number;
    attended: number; // already started
    upcoming: number; // later this month
    hours: number;
    clubs: number;
    list: { id: number; title: string; event_type: EventType; starts_at: string; club: ClubCard }[];
  };
  top_club: (ClubCard & { events: number }) | null;
  busiest_weekday: { weekday: number; events: number } | null; // 0 = Monday
  favourite_type: { event_type: EventType; events: number } | null;
  joined_clubs: ClubCard[];
  followed_clubs: ClubCard[];
  likes: number;
  comments: number;
};

export async function getWrapped(token: string, month?: string): Promise<Wrapped> {
  if (USE_MOCK) return mockWrapped(month);
  const { wrapped } = await request<{ wrapped?: Wrapped }>(`/users/me/wrapped${queryString({ month })}`, { token });
  if (!wrapped || typeof wrapped.month !== "string" || typeof wrapped.events?.going !== "number") unexpectedAnswer();
  return wrapped;
}

// "2026-12" -> "December"; "2026-12" -> "2026-11"
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1] ?? month;
export function previousMonth(month: string): string {
  const [year, number] = month.split("-").map(Number);
  return number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, "0")}`;
}
// This month in Istanbul, which is how the server counts months
export function currentMonth(now = new Date()): string {
  const istanbul = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  return `${istanbul.getUTCFullYear()}-${String(istanbul.getUTCMonth() + 1).padStart(2, "0")}`;
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const weekdayName = (weekday: number) => WEEKDAYS[weekday] ?? "";

// For trying the screens without the backend (NEXT_PUBLIC_USE_MOCK=true)
function mockWrapped(month = currentMonth()): Wrapped {
  const club = (id: number, name: string, category: ClubCard["category"]): ClubCard => ({ id, name, kind: "club", category, logo_url: null });
  const ai = club(1, "İTÜ Yapay Zeka Kulübü", "technology");
  return {
    month,
    is_current_month: month === currentMonth(),
    events: { going: 16, attended: 5, upcoming: 11, hours: 41.5, clubs: 7, list: [] },
    top_club: { ...ai, events: 6 },
    busiest_weekday: { weekday: 5, events: 4 },
    favourite_type: { event_type: "social", events: 6 },
    joined_clubs: [ai, club(2, "ITU Robotics Team", "engineering")],
    followed_clubs: [club(3, "İTÜ Caz ve Orkestra Topluluğu", "music"), club(4, "İTÜ Yelken Kulübü", "sports")],
    likes: 8,
    comments: 4,
  };
}
