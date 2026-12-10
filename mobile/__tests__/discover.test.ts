import { ApiError, setAccessToken } from '../src/api/client';
import {
  buildDiscoverQuery,
  countActiveDiscoverFilters,
  fetchDiscoverClubs,
  fetchDiscoverEvents,
  fetchDiscoverPosts,
  followClub,
  INITIAL_DISCOVER_FILTERS,
  likePost,
  unfollowClub,
  unlikePost,
} from '../src/api/discover';

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  setAccessToken('saved-token');
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

describe('Discover query & filter helpers (FR-75..79)', () => {
  it('builds URL query parameters while skipping empty, null and blank values', () => {
    expect(buildDiscoverQuery({ q: '  robotics ', category: 'engineering', kind: null, page: 2 })).toBe(
      '?q=robotics&category=engineering&page=2',
    );
    expect(buildDiscoverQuery({ q: '   ', category: null })).toBe('');
  });

  it('counts only filters active on the selected Discover tab', () => {
    expect(countActiveDiscoverFilters(INITIAL_DISCOVER_FILTERS)).toBe(0);
    expect(
      countActiveDiscoverFilters({
        tab: 'clubs',
        query: 'ai',
        category: 'technology',
        kind: 'club',
        eventType: 'workshop',
      }),
    ).toBe(3);
    // Posts tab ignores query, kind, and eventType
    expect(
      countActiveDiscoverFilters({
        tab: 'posts',
        query: 'ai',
        category: 'technology',
        kind: 'club',
        eventType: 'workshop',
      }),
    ).toBe(1);
  });
});

describe('Discover API endpoints (WBS-18.2)', () => {
  const META = { total: 1, page: 1, per_page: 20, total_pages: 1, has_next: false };

  it('fetches clubs, events, and popular posts with query parameters and validates response shape', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ...META, clubs: [] }));
    await expect(fetchDiscoverClubs({ q: 'yapay', category: 'technology', kind: 'club', page: 1 })).resolves.toEqual({
      ...META,
      clubs: [],
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      `${API_URL}/discover/clubs?q=yapay&category=technology&kind=club&page=1`,
      expect.objectContaining({ method: 'GET' }),
    );

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ...META, events: [] }));
    await expect(fetchDiscoverEvents({ q: 'rag', event_type: 'lecture' })).resolves.toEqual({
      ...META,
      events: [],
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      `${API_URL}/discover/events?q=rag&event_type=lecture`,
      expect.objectContaining({ method: 'GET' }),
    );

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ...META, posts: [] }));
    await expect(fetchDiscoverPosts({ category: 'engineering' })).resolves.toEqual({
      ...META,
      posts: [],
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      `${API_URL}/discover/posts?category=engineering`,
      expect.objectContaining({ method: 'GET' }),
    );

    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));
    await expect(fetchDiscoverClubs()).rejects.toEqual(new ApiError(502, UNEXPECTED_ANSWER));
  });

  it('toggles club follow and post like via their endpoints (FR-49, FR-68)', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { club_id: 3, is_following: true }));
    await expect(followClub(3)).resolves.toEqual({ club_id: 3, is_following: true });
    expect(fetchMock).toHaveBeenLastCalledWith(`${API_URL}/clubs/3/follow`, expect.objectContaining({ method: 'POST' }));

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { club_id: 3, is_following: false }));
    await expect(unfollowClub(3)).resolves.toEqual({ club_id: 3, is_following: false });
    expect(fetchMock).toHaveBeenLastCalledWith(
      `${API_URL}/clubs/3/follow`,
      expect.objectContaining({ method: 'DELETE' }),
    );

    fetchMock.mockResolvedValueOnce(jsonResponse(201, { post_id: 9, liked: true, like_count: 15 }));
    await expect(likePost(9)).resolves.toEqual({ post_id: 9, liked: true, like_count: 15 });
    expect(fetchMock).toHaveBeenLastCalledWith(`${API_URL}/posts/9/like`, expect.objectContaining({ method: 'POST' }));

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { post_id: 9, liked: false, like_count: 14 }));
    await expect(unlikePost(9)).resolves.toEqual({ post_id: 9, liked: false, like_count: 14 });
    expect(fetchMock).toHaveBeenLastCalledWith(
      `${API_URL}/posts/9/like`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});
