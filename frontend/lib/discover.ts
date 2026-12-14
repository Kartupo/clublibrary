// Discover for the web app (WBS-18.2; FR-75 to FR-79): approved clubs, upcoming public events and
// popular posts, with search and filters.
// Endpoints of the Flask API (backend/api/routes/discover.py), all with ?page&per_page:
//   GET /discover/clubs?q&kind&category         -> 200 {clubs, total, has_next, …}   by name
//   GET /discover/events?q&event_type&category  -> 200 {events, total, has_next, …}  soonest first
//   GET /discover/posts?category                -> 200 {posts, total, has_next, …}   most liked first; no search

import { PAGE_SIZE, queryString, request, unexpectedAnswer, type PageMeta } from "./api";
import type { EventType, RsvpResponse } from "./events";
import { checkPostsPage, type PostsPage } from "./posts";
import type { ClubCard, ClubCategory, ClubKind, MembershipRole } from "./profile";

export type DiscoverClub = ClubCard & {
  description: string | null;
  contact_info: string | null;
  member_count: number;
  follower_count: number;
  my_role: MembershipRole | "student" | "admin"; // "student" = not a member
  is_following: boolean;
};

export type DiscoverEvent = {
  id: number;
  club_id: number;
  title: string;
  description: string | null;
  event_type: EventType;
  starts_at: string;
  ends_at: string | null;
  location: string;
  visibility: "public";
  club: ClubCard;
  rsvp_counts: { going: number; not_going: number };
  my_rsvp: RsvpResponse | null;
};

export type DiscoverTab = "clubs" | "events" | "posts";

export type DiscoverFilters = {
  tab: DiscoverTab;
  query: string;
  kind: ClubKind | null;
  category: ClubCategory | null;
  eventType: EventType | null;
};

export const NO_FILTERS: DiscoverFilters = { tab: "clubs", query: "", kind: null, category: null, eventType: null };

const TABS: readonly DiscoverTab[] = ["clubs", "events", "posts"];
export const KINDS: readonly ClubKind[] = ["club", "project_team"];
export const EVENT_TYPES: readonly EventType[] = ["social", "lecture", "meeting", "workshop"];
export const CATEGORIES: readonly ClubCategory[] = [
  "technology", "engineering", "science", "sports", "arts", "music", "culture", "career", "entrepreneurship", "social", "other",
];

const oneOf = <T extends string>(options: readonly T[], value: string | null): T | null =>
  options.find((option) => option === value) ?? null;

// The filters live in the address (/discover?tab=events&type=workshop&q=robot), so Back, reload
// and shared links keep them. Unknown values count as "All" instead of a refused request.
export function filtersFromUrl(params: { get(name: string): string | null }): DiscoverFilters {
  return {
    tab: oneOf(TABS, params.get("tab")) ?? "clubs",
    query: params.get("q") ?? "",
    kind: oneOf(KINDS, params.get("kind")),
    category: oneOf(CATEGORIES, params.get("category")),
    eventType: oneOf(EVENT_TYPES, params.get("type")),
  };
}

// Every filter that is set, also one that the shown tab does not use: it is back with its tab
export function filtersToUrl(filters: DiscoverFilters): string {
  return queryString({
    tab: filters.tab === "clubs" ? null : filters.tab,
    q: filters.query,
    kind: filters.kind,
    category: filters.category,
    type: filters.eventType,
  });
}

// Whether something narrows the list of the shown tab: popular posts have no search and no type
export function hasActiveFilters(filters: DiscoverFilters): boolean {
  if (filters.category !== null) return true;
  if (filters.tab === "posts") return false;
  return filters.query.trim() !== "" || (filters.tab === "clubs" ? filters.kind !== null : filters.eventType !== null);
}

function checkMeta(data: Partial<PageMeta>) {
  if (typeof data.total !== "number" || typeof data.page !== "number" || typeof data.has_next !== "boolean") unexpectedAnswer();
}

export async function discoverClubs(token: string, filters: DiscoverFilters, page = 1): Promise<PageMeta & { clubs: DiscoverClub[] }> {
  const query = queryString({ q: filters.query, kind: filters.kind, category: filters.category, page, per_page: PAGE_SIZE });
  const data = await request<Partial<PageMeta & { clubs: DiscoverClub[] }>>(`/discover/clubs${query}`, { token });
  checkMeta(data);
  if (!Array.isArray(data.clubs)) unexpectedAnswer();
  return data as PageMeta & { clubs: DiscoverClub[] };
}

export async function discoverEvents(token: string, filters: DiscoverFilters, page = 1): Promise<PageMeta & { events: DiscoverEvent[] }> {
  const query = queryString({ q: filters.query, event_type: filters.eventType, category: filters.category, page, per_page: PAGE_SIZE });
  const data = await request<Partial<PageMeta & { events: DiscoverEvent[] }>>(`/discover/events${query}`, { token });
  checkMeta(data);
  if (!Array.isArray(data.events)) unexpectedAnswer();
  return data as PageMeta & { events: DiscoverEvent[] };
}

export async function discoverPosts(token: string, filters: DiscoverFilters, page = 1): Promise<PostsPage> {
  const query = queryString({ category: filters.category, page, per_page: PAGE_SIZE });
  const data = checkPostsPage(await request(`/discover/posts${query}`, { token }));
  checkMeta(data);
  return data;
}
