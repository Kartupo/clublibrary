import { ApiError, setAccessToken } from '../src/api/client';
import {
  addComment,
  COMMENT_MAX,
  createPost,
  deleteComment,
  deletePost,
  fetchClubPosts,
  fetchComments,
  fetchFeed,
  fetchMyClubRole,
  fetchPost,
  mediaProblem,
  POST_BODY_MAX,
  POST_IMAGE_MAX_BYTES,
  POST_MEDIA_MAX,
  POST_VIDEO_MAX_BYTES,
  updatePost,
  uploadPostMedia,
  type Comment,
  type MediaItem,
  type PickedMedia,
  type Post,
} from '../src/api/posts';

// src/api/posts.ts against backend/api/routes/posts.py and post_interactions.py (FR-63 to FR-74)
const API_URL = process.env.EXPO_PUBLIC_API_URL;
const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

const POST: Post = {
  id: 201,
  club_id: 5,
  author_id: 7,
  body: 'Rover passed its outdoor test!',
  media: [{ id: 1, media_type: 'image', url: 'https://res.cloudinary.com/c/rover.jpg', position: 0, public_id: 'clublibrary/posts/rover' }],
  like_count: 4,
  comment_count: 1,
  liked: false,
  created_at: '2026-12-09T09:00:00Z',
  updated_at: '2026-12-09T09:00:00Z',
  club: { id: 5, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' },
};

const page = (posts: Post[], pageNumber = 1, hasNext = false) => ({
  posts,
  total: posts.length,
  page: pageNumber,
  per_page: 20,
  total_pages: hasNext ? pageNumber + 1 : pageNumber,
  has_next: hasNext,
});

const COMMENT: Comment = {
  id: 9,
  post_id: 201,
  body: 'Congratulations!',
  created_at: '2026-12-09T10:00:00Z',
  author: { id: 12, name: 'Can Demir', photo_url: null },
  can_delete: true,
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

describe('limits shared with the backend', () => {
  it('match FR-64, FR-69 and FR-73', () => {
    expect(POST_MEDIA_MAX).toBe(10);
    expect(POST_IMAGE_MAX_BYTES).toBe(10 * 1024 * 1024);
    expect(POST_VIDEO_MAX_BYTES).toBe(50 * 1024 * 1024);
    expect(POST_BODY_MAX).toBe(10000);
    expect(COMMENT_MAX).toBe(2000);
  });
});

describe('feeds (FR-71 to FR-73)', () => {
  it('asks for the home feed 20 posts at a time, page 1 by default', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, page([POST])));

    await expect(fetchFeed()).resolves.toEqual(page([POST]));

    expect(sentRequest()).toMatchObject({ method: 'GET', path: '/feed?page=1&per_page=20' });
  });

  it('asks for a later page of the home feed', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, page([], 3)));

    await fetchFeed(3);

    expect(sentRequest().path).toBe('/feed?page=3&per_page=20');
  });

  it("asks for a club's own feed", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { club_id: 5, ...page([POST], 2) }));

    await expect(fetchClubPosts(5, 2)).resolves.toMatchObject({ posts: [POST], page: 2 });

    expect(sentRequest().path).toBe('/clubs/5/posts?page=2&per_page=20');
  });

  it.each<[string, unknown]>([
    ['no posts', { ...page([]), posts: undefined }],
    ['no has_next', { ...page([POST]), has_next: undefined }],
    ['has_next as text', { ...page([POST]), has_next: 'false' }],
    ['no page number', { ...page([POST]), page: undefined }],
    ['a list instead of a page', [POST]],
  ])('throws ApiError 502 for a feed with %s', async (_case, body) => {
    fetchMock.mockResolvedValue(jsonResponse(200, body));

    await expectUnexpectedAnswer(fetchFeed());
  });
});

describe('a single post (FR-67)', () => {
  it('returns the post of GET /posts/<id>, with the storage ids of its files', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { post: POST }));

    await expect(fetchPost(201)).resolves.toEqual(POST);

    expect(sentRequest()).toMatchObject({ method: 'GET', path: '/posts/201' });
  });

  it.each<[string, unknown]>([
    ['no post', {}],
    ['no id', { post: { ...POST, id: undefined } }],
    ['media that is not a list', { post: { ...POST, media: null } }],
  ])('throws ApiError 502 for %s', async (_case, body) => {
    fetchMock.mockResolvedValue(jsonResponse(200, body));

    await expectUnexpectedAnswer(fetchPost(201));
  });

  it("asks GET /clubs/<id>/my-role for the viewer's role", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { club_id: 5, role: 'manager' }));

    await expect(fetchMyClubRole(5)).resolves.toBe('manager');

    expect(sentRequest()).toMatchObject({ method: 'GET', path: '/clubs/5/my-role' });
  });

  it('throws ApiError 502 when the role is missing', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { club_id: 5 }));

    await expectUnexpectedAnswer(fetchMyClubRole(5));
  });
});

describe('publishing, editing and deleting posts (FR-63 to FR-66)', () => {
  const PHOTO: MediaItem = { media_type: 'image', url: 'https://res.cloudinary.com/c/a.jpg', public_id: 'clublibrary/posts/a', format: 'jpg', file_size: 1000 };
  const VIDEO: MediaItem = { media_type: 'video', url: 'https://res.cloudinary.com/c/b.mp4', public_id: 'clublibrary/posts/b' };

  it('creates with POST /clubs/<id>/posts, numbering the media in order', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { post: { ...POST, id: 230 } }));

    await expect(createPost(5, { body: 'Launch day', media: [PHOTO, VIDEO] })).resolves.toMatchObject({ id: 230 });

    expect(sentRequest()).toMatchObject({
      method: 'POST',
      path: '/clubs/5/posts',
      body: {
        body: 'Launch day',
        media: [
          { ...PHOTO, position: 0 },
          { ...VIDEO, position: 1 },
        ],
      },
    });
  });

  it('sends a post with media only as body null', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { post: POST }));

    await createPost(5, { body: null, media: [VIDEO] });

    expect(sentRequest().body).toEqual({ body: null, media: [{ ...VIDEO, position: 0 }] });
  });

  it('edits with PATCH /posts/<id>, sending the kept files back with their public_id (FR-66)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { post: POST }));

    await updatePost(201, { body: 'Edited', media: [VIDEO, PHOTO] });

    expect(sentRequest()).toMatchObject({
      method: 'PATCH',
      path: '/posts/201',
      body: {
        body: 'Edited',
        media: [
          { ...VIDEO, position: 0 },
          { ...PHOTO, position: 1 },
        ],
      },
    });
  });

  it.each([
    ['createPost', () => createPost(5, { body: 'x', media: [] })],
    ['updatePost', () => updatePost(201, { body: 'x', media: [] })],
  ])('%s throws ApiError 502 when the answer has no post id', async (_name, call) => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'ok' }));

    await expectUnexpectedAnswer(call());
  });

  it('deletes with DELETE /posts/<id>', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'Post deleted successfully.' }));

    await deletePost(201);

    expect(sentRequest()).toMatchObject({ method: 'DELETE', path: '/posts/201' });
  });

  it('passes the 403 of a member who is not Captain or Manager on', async () => {
    fetchMock.mockResolvedValue(jsonResponse(403, { error: 'Only the Captain and Managers of this club can manage its posts.' }));

    await expect(deletePost(201)).rejects.toMatchObject({ status: 403 });
  });
});

describe('comments (FR-69, FR-70)', () => {
  it('lists with GET /posts/<id>/comments, 20 at a time', async () => {
    const answer = { post_id: 201, comment_count: 1, page: 2, per_page: 20, total: 21, total_pages: 2, has_next: false, comments: [COMMENT] };
    fetchMock.mockResolvedValue(jsonResponse(200, answer));

    await expect(fetchComments(201, 2)).resolves.toEqual(answer);

    expect(sentRequest()).toMatchObject({ method: 'GET', path: '/posts/201/comments?page=2&per_page=20' });
  });

  it.each<[string, unknown]>([
    ['no comments', { has_next: false }],
    ['no has_next', { comments: [] }],
  ])('throws ApiError 502 for a list with %s', async (_case, body) => {
    fetchMock.mockResolvedValue(jsonResponse(200, body));

    await expectUnexpectedAnswer(fetchComments(201));
  });

  it('adds with POST /posts/<id>/comments and returns the new comment', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { comment: COMMENT, comment_count: 2 }));

    await expect(addComment(201, 'Congratulations!')).resolves.toEqual(COMMENT);

    expect(sentRequest()).toMatchObject({ method: 'POST', path: '/posts/201/comments', body: { body: 'Congratulations!' } });
  });

  it('throws ApiError 502 when the new comment has no id', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { comment_count: 2 }));

    await expectUnexpectedAnswer(addComment(201, 'Hi'));
  });

  it('deletes with DELETE /posts/<id>/comments/<comment>', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'Comment deleted.' }));

    await deleteComment(201, 9);

    expect(sentRequest()).toMatchObject({ method: 'DELETE', path: '/posts/201/comments/9' });
  });
});

describe('mediaProblem (FR-64)', () => {
  const media = (kind: PickedMedia['kind'], mimeType: string, size: number | null, name = 'file'): PickedMedia => ({
    uri: `file:///cache/${name}`,
    name,
    mimeType,
    size,
    kind,
  });

  it.each<[string, PickedMedia, string | null]>([
    ['a JPEG photo', media('image', 'image/jpeg', 1000), null],
    ['a PNG photo of exactly 10 MB', media('image', 'image/png', POST_IMAGE_MAX_BYTES), null],
    ['a WebP photo of unknown size', media('image', 'image/webp', null), null],
    ['a HEIC photo', media('image', 'image/heic', 1000, 'IMG_1.heic'), 'IMG_1.heic: photos must be JPEG, PNG or WebP.'],
    ['a photo over 10 MB', media('image', 'image/jpeg', 12 * 1024 * 1024, 'big.jpg'), 'big.jpg is 12 MB. Photos can be at most 10 MB.'],
    ['an MP4 video', media('video', 'video/mp4', 1000), null],
    ['a MOV video of exactly 50 MB', media('video', 'video/quicktime', POST_VIDEO_MAX_BYTES), null],
    ['an M4V video', media('video', 'video/x-m4v', 1000, 'clip.m4v'), 'clip.m4v: videos must be MP4 or MOV.'],
    ['a video over 50 MB', media('video', 'video/mp4', 60 * 1024 * 1024, 'long.mp4'), 'long.mp4 is 60 MB. Videos can be at most 50 MB.'],
  ])('%s', (_case, file, problem) => {
    expect(mediaProblem(file)).toBe(problem);
  });

  it('refuses a wrong file before asking for an upload signature', async () => {
    const error = await errorOf(uploadPostMedia(media('image', 'image/gif', 1000, 'party.gif')));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, message: 'party.gif: photos must be JPEG, PNG or WebP.' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
