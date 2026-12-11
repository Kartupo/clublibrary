import { categoryColors } from '../theme';
import { ApiError, request, USE_MOCK } from './client';

export type DiscoverTab = 'clubs' | 'events' | 'posts';

export type ClubKind = 'club' | 'project_team';

export type ClubCategory =
  | 'technology'
  | 'engineering'
  | 'science'
  | 'arts'
  | 'music'
  | 'sports'
  | 'culture'
  | 'social'
  | 'career'
  | 'entrepreneurship'
  | 'other';

export type EventType = 'social' | 'lecture' | 'meeting' | 'workshop';

export type MembershipRole = 'captain' | 'manager' | 'member' | 'student' | 'admin';

export type RsvpResponse = 'going' | 'not_going';

export type DiscoverFilterState = {
  tab: DiscoverTab;
  query: string;
  category: ClubCategory | null;
  kind: ClubKind | null;
  eventType: EventType | null;
};

export const INITIAL_DISCOVER_FILTERS: DiscoverFilterState = {
  tab: 'clubs',
  query: '',
  category: null,
  kind: null,
  eventType: null,
};

export type FilterOption<T extends string> = {
  value: T;
  label: string;
  color?: string;
};

// Matches the shared category palette and labels in frontend/lib/display.ts and StyleGuide.md
const {
  tech: TECH_COLOR,
  sports: SPORTS_COLOR,
  arts: ARTS_COLOR,
  career: CAREER_COLOR,
  other: OTHER_COLOR,
} = categoryColors;

export const DISCOVER_TAB_OPTIONS: ReadonlyArray<FilterOption<DiscoverTab>> = [
  { value: 'clubs', label: 'Clubs' },
  { value: 'events', label: 'Events' },
  { value: 'posts', label: 'Posts' },
];

export const CLUB_KIND_OPTIONS: ReadonlyArray<FilterOption<ClubKind>> = [
  { value: 'club', label: 'Clubs' },
  { value: 'project_team', label: 'Project teams' },
];

export const CLUB_CATEGORY_OPTIONS: ReadonlyArray<FilterOption<ClubCategory>> = [
  { value: 'technology', label: 'Technology', color: TECH_COLOR },
  { value: 'engineering', label: 'Engineering', color: TECH_COLOR },
  { value: 'science', label: 'Science', color: TECH_COLOR },
  { value: 'sports', label: 'Sports', color: SPORTS_COLOR },
  { value: 'arts', label: 'Arts', color: ARTS_COLOR },
  { value: 'music', label: 'Music', color: ARTS_COLOR },
  { value: 'culture', label: 'Culture', color: ARTS_COLOR },
  { value: 'career', label: 'Career', color: CAREER_COLOR },
  { value: 'entrepreneurship', label: 'Entrepreneurship', color: CAREER_COLOR },
  { value: 'social', label: 'Social', color: OTHER_COLOR },
  { value: 'other', label: 'Other', color: OTHER_COLOR },
];

export const EVENT_TYPE_OPTIONS: ReadonlyArray<FilterOption<EventType>> = [
  { value: 'social', label: 'Social' },
  { value: 'lecture', label: 'Lecture / Talk' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'workshop', label: 'Workshop' },
];

// The part of the Discover filters kept on the device between visits: the tab and the
// dropdown choices. The typed search word is not kept.
export type SavedDiscoverFilters = Pick<DiscoverFilterState, 'tab' | 'category' | 'kind' | 'eventType'>;

export function serializeDiscoverFilters(filters: DiscoverFilterState): string {
  const saved: SavedDiscoverFilters = {
    tab: filters.tab,
    category: filters.category,
    kind: filters.kind,
    eventType: filters.eventType,
  };
  return JSON.stringify(saved);
}

function oneOf<T extends string>(options: ReadonlyArray<FilterOption<T>>, value: unknown): T | null {
  return options.find((option) => option.value === value)?.value ?? null;
}

// Reads what serializeDiscoverFilters stored. Unknown values (from an older app version or
// a damaged store) fall back to "All" instead of sending a filter the server rejects.
export function parseSavedDiscoverFilters(raw: string | null): SavedDiscoverFilters | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const record = data as Record<string, unknown>;
  return {
    tab: oneOf(DISCOVER_TAB_OPTIONS, record.tab) ?? INITIAL_DISCOVER_FILTERS.tab,
    category: oneOf(CLUB_CATEGORY_OPTIONS, record.category),
    kind: oneOf(CLUB_KIND_OPTIONS, record.kind),
    eventType: oneOf(EVENT_TYPE_OPTIONS, record.eventType),
  };
}

// How many dropdown choices narrow the current tab (the search word is not one of them)
export function countDropdownFilters(filters: DiscoverFilterState): number {
  let count = filters.category !== null ? 1 : 0;
  if (filters.tab === 'clubs' && filters.kind !== null) count += 1;
  if (filters.tab === 'events' && filters.eventType !== null) count += 1;
  return count;
}

export type DiscoverClub = {
  id: number;
  name: string;
  kind: ClubKind;
  category: ClubCategory;
  description: string | null;
  logo_url: string | null;
  contact_info: string | null;
  member_count: number;
  follower_count: number;
  my_role: MembershipRole;
  is_following: boolean;
  created_at: string | null;
};

export type DiscoverClubSummary = {
  id: number;
  name: string;
  logo_url: string | null;
  kind: ClubKind;
  category: ClubCategory;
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
  visibility: 'public';
  created_at: string | null;
  club: DiscoverClubSummary;
  rsvp_counts: { going: number; not_going: number };
  my_rsvp: RsvpResponse | null;
};

export type DiscoverPostMedia = {
  id: number;
  media_type: 'image' | 'video';
  url: string;
  position: number;
};

export type DiscoverPost = {
  id: number;
  club_id: number;
  author_id: number | null;
  body: string | null;
  media: DiscoverPostMedia[];
  like_count: number;
  comment_count: number;
  liked: boolean;
  created_at: string | null;
  updated_at: string | null;
  club: DiscoverClubSummary;
};

export type PaginationMeta = {
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
  has_next: boolean;
};

export type DiscoverClubsResponse = PaginationMeta & { clubs: DiscoverClub[] };
export type DiscoverEventsResponse = PaginationMeta & { events: DiscoverEvent[] };
export type DiscoverPostsResponse = PaginationMeta & { posts: DiscoverPost[] };

export type DiscoverClubsParams = {
  q?: string;
  category?: ClubCategory | null;
  kind?: ClubKind | null;
  page?: number;
  per_page?: number;
};

export type DiscoverEventsParams = {
  q?: string;
  event_type?: EventType | null;
  category?: ClubCategory | null;
  page?: number;
  per_page?: number;
};

export type DiscoverPostsParams = {
  category?: ClubCategory | null;
  page?: number;
  per_page?: number;
};

export function countActiveDiscoverFilters(filters: DiscoverFilterState): number {
  let count = 0;
  if (filters.tab !== 'posts' && filters.query.trim().length > 0) count += 1;
  if (filters.category !== null) count += 1;
  if (filters.tab === 'clubs' && filters.kind !== null) count += 1;
  if (filters.tab === 'events' && filters.eventType !== null) count += 1;
  return count;
}

export function hasActiveDiscoverFilters(filters: DiscoverFilterState): boolean {
  return countActiveDiscoverFilters(filters) > 0;
}

export function buildDiscoverQuery(params: Record<string, string | number | null | undefined>): string {
  const parts: string[] = [];
  for (const [key, rawValue] of Object.entries(params)) {
    if (rawValue === null || rawValue === undefined) continue;
    const value = typeof rawValue === 'string' ? rawValue.trim() : String(rawValue);
    if (!value) continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

function foldTurkish(text: string): string {
  return text
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ç/gi, 'c')
    .replace(/ğ/gi, 'g')
    .replace(/ö/gi, 'o')
    .replace(/ş/gi, 's')
    .replace(/ü/gi, 'u')
    .toLowerCase();
}

const delay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));

const MOCK_CLUBS: DiscoverClub[] = [
  {
    id: 1,
    name: 'İTÜ Yapay Zeka Kulübü',
    kind: 'club',
    category: 'technology',
    description: 'Seminars, workshops, and AI competition teams at ITU.',
    logo_url: null,
    contact_info: 'ai@itu.edu.tr',
    member_count: 120,
    follower_count: 84,
    my_role: 'student',
    is_following: false,
    created_at: '2026-10-15T10:00:00Z',
  },
  {
    id: 2,
    name: 'ITU Robotics Team',
    kind: 'project_team',
    category: 'engineering',
    description: 'Autonomous mobile robots and international competitions.',
    logo_url: null,
    contact_info: 'robotics@itu.edu.tr',
    member_count: 42,
    follower_count: 65,
    my_role: 'student',
    is_following: true,
    created_at: '2026-10-18T10:00:00Z',
  },
  {
    id: 3,
    name: 'İTÜ Çevre ve Sürdürülebilirlik Kulübü',
    kind: 'club',
    category: 'science',
    description: 'Zero-waste campus initiatives and sustainability talks.',
    logo_url: null,
    contact_info: 'cevre@itu.edu.tr',
    member_count: 58,
    follower_count: 39,
    my_role: 'student',
    is_following: false,
    created_at: '2026-10-20T10:00:00Z',
  },
];

const MOCK_EVENTS: DiscoverEvent[] = [
  {
    id: 101,
    club_id: 1,
    title: 'LLM Applications & RAG Architecture Talk',
    description: 'Open technical seminar on production RAG systems.',
    event_type: 'lecture',
    starts_at: '2026-12-15T15:00:00Z',
    ends_at: '2026-12-15T17:00:00Z',
    location: 'MED A-101',
    visibility: 'public',
    created_at: '2026-12-01T09:00:00Z',
    club: {
      id: 1,
      name: 'İTÜ Yapay Zeka Kulübü',
      logo_url: null,
      kind: 'club',
      category: 'technology',
    },
    rsvp_counts: { going: 48, not_going: 4 },
    my_rsvp: null,
  },
  {
    id: 102,
    club_id: 2,
    title: 'ROS 2 & SLAM Hands-On Workshop',
    description: 'Configure a simulated mobile robot with Nav2.',
    event_type: 'workshop',
    starts_at: '2026-12-17T14:00:00Z',
    ends_at: '2026-12-17T17:00:00Z',
    location: 'EEB 2104 Robotics Lab',
    visibility: 'public',
    created_at: '2026-12-02T11:00:00Z',
    club: {
      id: 2,
      name: 'ITU Robotics Team',
      logo_url: null,
      kind: 'project_team',
      category: 'engineering',
    },
    rsvp_counts: { going: 32, not_going: 2 },
    my_rsvp: 'going',
  },
];

const MOCK_POSTS: DiscoverPost[] = [
  {
    id: 201,
    club_id: 2,
    author_id: 2,
    body: 'Our autonomous rover passed its first outdoor navigation test on Ayazağa Campus!',
    media: [],
    like_count: 64,
    comment_count: 9,
    liked: false,
    created_at: '2026-12-06T12:00:00Z',
    updated_at: '2026-12-06T12:00:00Z',
    club: {
      id: 2,
      name: 'ITU Robotics Team',
      logo_url: null,
      kind: 'project_team',
      category: 'engineering',
    },
  },
  {
    id: 202,
    club_id: 1,
    author_id: 1,
    body: 'Join us this week at MED A-101 for our LLM & RAG Architecture seminar!',
    media: [],
    like_count: 41,
    comment_count: 5,
    liked: true,
    created_at: '2026-12-07T09:00:00Z',
    updated_at: '2026-12-07T09:00:00Z',
    club: {
      id: 1,
      name: 'İTÜ Yapay Zeka Kulübü',
      logo_url: null,
      kind: 'club',
      category: 'technology',
    },
  },
];

function paginate<T>(items: T[], page = 1, perPage = 20): { slice: T[]; meta: PaginationMeta } {
  const total = items.length;
  const total_pages = total > 0 ? Math.ceil(total / perPage) : 0;
  const start = (page - 1) * perPage;
  return {
    slice: items.slice(start, start + perPage),
    meta: { total, page, per_page: perPage, total_pages, has_next: page < total_pages },
  };
}

const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

function readPaginationMeta(data: Partial<PaginationMeta> | null | undefined): PaginationMeta | null {
  if (
    typeof data?.total !== 'number' ||
    typeof data?.page !== 'number' ||
    typeof data?.per_page !== 'number' ||
    typeof data?.total_pages !== 'number' ||
    typeof data?.has_next !== 'boolean'
  ) {
    return null;
  }
  return {
    total: data.total,
    page: data.page,
    per_page: data.per_page,
    total_pages: data.total_pages,
    has_next: data.has_next,
  };
}

export async function fetchDiscoverClubs(params: DiscoverClubsParams = {}): Promise<DiscoverClubsResponse> {
  if (USE_MOCK) {
    await delay();
    let list = [...MOCK_CLUBS];
    if (params.category) list = list.filter((c) => c.category === params.category);
    if (params.kind) list = list.filter((c) => c.kind === params.kind);
    if (params.q && params.q.trim()) {
      const needle = foldTurkish(params.q.trim());
      list = list.filter((c) => foldTurkish(c.name).includes(needle));
    }
    const { slice, meta } = paginate(list, params.page ?? 1, params.per_page ?? 20);
    return { clubs: slice, ...meta };
  }

  const query = buildDiscoverQuery({
    q: params.q,
    category: params.category,
    kind: params.kind,
    page: params.page,
    per_page: params.per_page,
  });
  const data = await request<Partial<DiscoverClubsResponse>>(`/discover/clubs${query}`);
  const meta = readPaginationMeta(data);
  if (!Array.isArray(data?.clubs) || !meta) {
    throw new ApiError(502, UNEXPECTED_ANSWER);
  }
  return { ...meta, clubs: data.clubs };
}

export async function fetchDiscoverEvents(params: DiscoverEventsParams = {}): Promise<DiscoverEventsResponse> {
  if (USE_MOCK) {
    await delay();
    let list = [...MOCK_EVENTS];
    if (params.event_type) list = list.filter((e) => e.event_type === params.event_type);
    if (params.category) list = list.filter((e) => e.club.category === params.category);
    if (params.q && params.q.trim()) {
      const needle = foldTurkish(params.q.trim());
      list = list.filter((e) => foldTurkish(e.title).includes(needle));
    }
    const { slice, meta } = paginate(list, params.page ?? 1, params.per_page ?? 20);
    return { events: slice, ...meta };
  }

  const query = buildDiscoverQuery({
    q: params.q,
    event_type: params.event_type,
    category: params.category,
    page: params.page,
    per_page: params.per_page,
  });
  const data = await request<Partial<DiscoverEventsResponse>>(`/discover/events${query}`);
  const meta = readPaginationMeta(data);
  if (!Array.isArray(data?.events) || !meta) {
    throw new ApiError(502, UNEXPECTED_ANSWER);
  }
  return { ...meta, events: data.events };
}

export async function fetchDiscoverPosts(params: DiscoverPostsParams = {}): Promise<DiscoverPostsResponse> {
  if (USE_MOCK) {
    await delay();
    let list = [...MOCK_POSTS];
    if (params.category) list = list.filter((p) => p.club.category === params.category);
    list.sort((a, b) => b.like_count - a.like_count);
    const { slice, meta } = paginate(list, params.page ?? 1, params.per_page ?? 20);
    return { posts: slice, ...meta };
  }

  const query = buildDiscoverQuery({
    category: params.category,
    page: params.page,
    per_page: params.per_page,
  });
  const data = await request<Partial<DiscoverPostsResponse>>(`/discover/posts${query}`);
  const meta = readPaginationMeta(data);
  if (!Array.isArray(data?.posts) || !meta) {
    throw new ApiError(502, UNEXPECTED_ANSWER);
  }
  return { ...meta, posts: data.posts };
}

export type FollowMutationResult = {
  club_id: number;
  is_following: boolean;
};

export async function followClub(clubId: number): Promise<FollowMutationResult> {
  if (USE_MOCK) {
    await delay(180);
    const target = MOCK_CLUBS.find((c) => c.id === clubId);
    if (target && !target.is_following) {
      target.is_following = true;
      target.follower_count += 1;
    }
    return { club_id: clubId, is_following: true };
  }
  const data = await request<Partial<FollowMutationResult>>(`/clubs/${clubId}/follow`, { method: 'POST' });
  if (typeof data?.is_following !== 'boolean') throw new ApiError(502, UNEXPECTED_ANSWER);
  return { club_id: typeof data.club_id === 'number' ? data.club_id : clubId, is_following: data.is_following };
}

export async function unfollowClub(clubId: number): Promise<FollowMutationResult> {
  if (USE_MOCK) {
    await delay(180);
    const target = MOCK_CLUBS.find((c) => c.id === clubId);
    if (target && target.is_following) {
      target.is_following = false;
      target.follower_count = Math.max(0, target.follower_count - 1);
    }
    return { club_id: clubId, is_following: false };
  }
  const data = await request<Partial<FollowMutationResult>>(`/clubs/${clubId}/follow`, { method: 'DELETE' });
  if (typeof data?.is_following !== 'boolean') throw new ApiError(502, UNEXPECTED_ANSWER);
  return { club_id: typeof data.club_id === 'number' ? data.club_id : clubId, is_following: data.is_following };
}

export type LikeMutationResult = {
  post_id: number;
  liked: boolean;
  like_count: number;
};

export async function likePost(postId: number): Promise<LikeMutationResult> {
  if (USE_MOCK) {
    await delay(180);
    const target = MOCK_POSTS.find((p) => p.id === postId);
    if (target && !target.liked) {
      target.liked = true;
      target.like_count += 1;
    }
    return { post_id: postId, liked: true, like_count: target?.like_count ?? 1 };
  }
  const data = await request<Partial<LikeMutationResult>>(`/posts/${postId}/like`, { method: 'POST' });
  if (typeof data?.liked !== 'boolean' || typeof data?.like_count !== 'number') {
    throw new ApiError(502, UNEXPECTED_ANSWER);
  }
  return {
    post_id: typeof data.post_id === 'number' ? data.post_id : postId,
    liked: data.liked,
    like_count: data.like_count,
  };
}

export async function unlikePost(postId: number): Promise<LikeMutationResult> {
  if (USE_MOCK) {
    await delay(180);
    const target = MOCK_POSTS.find((p) => p.id === postId);
    if (target && target.liked) {
      target.liked = false;
      target.like_count = Math.max(0, target.like_count - 1);
    }
    return { post_id: postId, liked: false, like_count: target?.like_count ?? 0 };
  }
  const data = await request<Partial<LikeMutationResult>>(`/posts/${postId}/like`, { method: 'DELETE' });
  if (typeof data?.liked !== 'boolean' || typeof data?.like_count !== 'number') {
    throw new ApiError(502, UNEXPECTED_ANSWER);
  }
  return {
    post_id: typeof data.post_id === 'number' ? data.post_id : postId,
    liked: data.liked,
    like_count: data.like_count,
  };
}
