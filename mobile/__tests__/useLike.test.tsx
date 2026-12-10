import { act, renderHook } from '@testing-library/react-native';

import { setAccessToken } from '../src/api/client';
import { useLike } from '../src/hooks/useLike';

// useLike (FR-68): the heart answers at once and is undone if the server refuses

type Likeable = { id: number; liked: boolean; like_count: number };

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const SESSION_ENDED = 'Your session has ended. Please log in again.';

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

// An answer that arrives only when the test releases it
function heldAnswer() {
  let release!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { response, release };
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();
const onSessionEnded = jest.fn<void, [string]>();
const onChange = jest.fn<void, [boolean, number]>();

beforeEach(() => {
  jest.clearAllMocks();
  setAccessToken('saved-token');
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

function renderLike(post: Likeable) {
  return renderHook((props: { post: Likeable }) => useLike(props.post, onSessionEnded, onChange), { initialProps: { post } });
}

const requests = () => fetchMock.mock.calls.map(([input, init]) => `${init?.method} ${String(input).replace(API_URL ?? '', '')}`);

describe('useLike (FR-68)', () => {
  it('fills the heart and counts the like at once, then keeps the count the server sends', async () => {
    const held = heldAnswer();
    fetchMock.mockReturnValueOnce(held.response);
    const { result } = await renderLike({ id: 201, liked: false, like_count: 4 });

    await act(async () => void result.current.toggle());

    // Before the server answers
    expect(result.current).toMatchObject({ liked: true, likeCount: 5, busy: true, error: '' });
    expect(requests()).toEqual(['POST /posts/201/like']);

    // Someone else liked it meanwhile: the server's count wins
    await act(async () => held.release(jsonResponse(201, { post_id: 201, liked: true, like_count: 7 })));

    expect(result.current).toMatchObject({ liked: true, likeCount: 7, busy: false });
    expect(onChange).toHaveBeenCalledWith(true, 7);
  });

  it('unlikes with DELETE /posts/<id>/like', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { post_id: 201, liked: false, like_count: 3 }));
    const { result } = await renderLike({ id: 201, liked: true, like_count: 4 });

    await act(async () => result.current.toggle());

    expect(requests()).toEqual(['DELETE /posts/201/like']);
    expect(result.current).toMatchObject({ liked: false, likeCount: 3 });
    expect(onChange).toHaveBeenCalledWith(false, 3);
  });

  it("undoes the like and shows the server's reason when the server refuses", async () => {
    const held = heldAnswer();
    fetchMock.mockReturnValueOnce(held.response);
    const { result } = await renderLike({ id: 201, liked: false, like_count: 4 });

    await act(async () => void result.current.toggle());
    expect(result.current).toMatchObject({ liked: true, likeCount: 5 });

    await act(async () => held.release(jsonResponse(404, { error: 'Post not found.' })));

    expect(result.current).toMatchObject({ liked: false, likeCount: 4, busy: false, error: 'Post not found.' });
    expect(onChange).not.toHaveBeenCalled();
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it('undoes an unlike when the phone is offline', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    const { result } = await renderLike({ id: 201, liked: true, like_count: 4 });

    await act(async () => result.current.toggle());

    expect(result.current).toMatchObject({ liked: true, likeCount: 4, error: 'Could not reach the server. Try again.' });
  });

  it('undoes the like and ends the session on a 401, without an error under the post', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { error: '' }));
    const { result } = await renderLike({ id: 201, liked: false, like_count: 4 });

    await act(async () => result.current.toggle());

    expect(onSessionEnded).toHaveBeenCalledWith(SESSION_ENDED);
    expect(result.current).toMatchObject({ liked: false, likeCount: 4, error: '' });
  });

  it('clears an earlier error when the user tries again', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(500, { error: 'Server error' }))
      .mockResolvedValueOnce(jsonResponse(201, { post_id: 201, liked: true, like_count: 5 }));
    const { result } = await renderLike({ id: 201, liked: false, like_count: 4 });

    await act(async () => result.current.toggle());
    expect(result.current.error).toBe('Server error');

    await act(async () => result.current.toggle());

    expect(result.current).toMatchObject({ liked: true, likeCount: 5, error: '' });
  });

  it('sends one request for a double tap', async () => {
    const held = heldAnswer();
    fetchMock.mockReturnValueOnce(held.response);
    const { result } = await renderLike({ id: 201, liked: false, like_count: 4 });

    await act(async () => void result.current.toggle());
    await act(async () => void result.current.toggle());
    await act(async () => held.release(jsonResponse(201, { post_id: 201, liked: true, like_count: 5 })));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ liked: true, likeCount: 5 });
  });

  it('never counts below zero', async () => {
    const held = heldAnswer();
    fetchMock.mockReturnValueOnce(held.response);
    const { result } = await renderLike({ id: 201, liked: true, like_count: 0 });

    await act(async () => void result.current.toggle());

    expect(result.current.likeCount).toBe(0);
    await act(async () => held.release(jsonResponse(200, { post_id: 201, liked: false, like_count: 0 })));
  });

  it('shows a refreshed post from the server in place of what it showed', async () => {
    const { result, rerender } = await renderLike({ id: 201, liked: false, like_count: 4 });

    // e.g. pull to refresh: someone else liked it and so did this user on another device
    await rerender({ post: { id: 201, liked: true, like_count: 9 } });

    expect(result.current).toMatchObject({ liked: true, likeCount: 9 });
  });

  it('starts from the new post when the card is reused for another post', async () => {
    const { result, rerender } = await renderLike({ id: 201, liked: true, like_count: 4 });

    await rerender({ post: { id: 202, liked: true, like_count: 4 } });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { post_id: 202, liked: false, like_count: 3 }));
    await act(async () => result.current.toggle());

    expect(requests()).toEqual(['DELETE /posts/202/like']);
  });

  it('keeps its own state when the same post is drawn again with the same values', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { post_id: 201, liked: true, like_count: 5 }));
    const { result, rerender } = await renderLike({ id: 201, liked: false, like_count: 4 });
    await act(async () => result.current.toggle());

    // The parent draws again with a new object of the post it had before
    await rerender({ post: { id: 201, liked: false, like_count: 4 } });

    expect(result.current).toMatchObject({ liked: true, likeCount: 5 });
  });
});
