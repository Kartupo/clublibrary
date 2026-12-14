import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api";
import { saveSession, sessionToken } from "@/lib/session";
import { useAction } from "@/lib/use-action";
import { changePost, forgetPost, postClock, rememberPosts, useSeenPosts } from "@/lib/post-store";
import type { PostsPage } from "@/lib/posts";
import { useLike } from "@/lib/use-like";
import { usePagedList } from "@/lib/use-paged-list";
import { usePostList } from "@/lib/use-post-list";
import { useRemoteData } from "@/lib/use-remote-data";

import { answer, json, makePost } from "./helpers";

// An answer the test gives when it wants to
function later<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const logIn = (id = 1) =>
  saveSession({
    token: "t",
    user: {
      id, email: "a@itu.edu.tr", name: "A", verified: true, is_admin: false, department: null,
      study_year: null, interests: null, photo_url: null, club_visibility: "hidden", created_at: null,
    },
  });

describe("useRemoteData", () => {
  it("shows the data, and only that of the page now open", async () => {
    const answers = { "club-1": later<string>(), "club-2": later<string>() };
    const { result, rerender } = renderHook(({ key }) => useRemoteData(key, () => answers[key].promise), {
      initialProps: { key: "club-1" as keyof typeof answers },
    });
    expect(result.current.state.status).toBe("loading");
    rerender({ key: "club-2" });
    await act(async () => answers["club-2"].resolve("two"));
    await act(async () => answers["club-1"].resolve("one")); // late, for the page that was left
    expect(result.current.state).toEqual({ status: "ready", data: "two" });
  });

  it("tells a missing page from a failure that can be tried again", async () => {
    const load = vi.fn().mockRejectedValueOnce(new ApiError(404, "Club not found.")).mockResolvedValue("club");
    const { result } = renderHook(() => useRemoteData("club-1", load));
    await waitFor(() => expect(result.current.state).toMatchObject({ status: "error", reason: "not_found" }));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.state).toEqual({ status: "ready", data: "club" }));
  });

  it("keeps the old data when a reload fails", async () => {
    const load = vi.fn().mockResolvedValueOnce("old").mockRejectedValueOnce(new TypeError("offline"));
    const { result } = renderHook(() => useRemoteData("club-1", load));
    await waitFor(() => expect(result.current.state.status).toBe("ready"));
    await act(() => result.current.reload());
    expect(result.current.state).toMatchObject({ status: "ready", data: "old", refreshError: "Could not reach the server. Try again." });
  });

  it("logs out when the session has ended (FR-15)", async () => {
    logIn();
    renderHook(() => useRemoteData("club-1", () => Promise.reject(new ApiError(401, "Token expired"))));
    await waitFor(() => expect(sessionToken()).toBe(""));
  });
});

describe("usePagedList (FR-73)", () => {
  const page = (ids: number[], hasNext: boolean) => ({ items: ids.map((id) => ({ id })), hasNext });
  const ids = (list: { items: { id: number }[] }) => list.items.map((item) => item.id);

  it("adds the next page and shows a post that moved only once", async () => {
    const load = vi.fn().mockResolvedValueOnce(page([5, 4], true)).mockResolvedValueOnce(page([4, 3], false));
    const { result } = renderHook(() => usePagedList("feed", load));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    act(() => result.current.loadNext());
    act(() => result.current.loadNext()); // reaching the end twice asks once
    await waitFor(() => expect(ids(result.current)).toEqual([5, 4, 3]));
    act(() => result.current.loadNext());
    expect(load.mock.calls).toEqual([[1], [2]]);
  });

  it("keeps what is there when a page fails, and tries that page again", async () => {
    const load = vi.fn().mockResolvedValueOnce(page([5], true)).mockRejectedValueOnce(new ApiError(500, "")).mockResolvedValueOnce(page([4], false));
    const { result } = renderHook(() => usePagedList("feed", load));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    act(() => result.current.loadNext());
    await waitFor(() => expect(result.current.error).not.toBe(""));
    expect(ids(result.current)).toEqual([5]);
    act(() => result.current.loadNext()); // not by scrolling
    act(() => result.current.retry());
    await waitFor(() => expect(ids(result.current)).toEqual([5, 4]));
    expect(load.mock.calls).toEqual([[1], [2], [2]]);
  });

  it("keeps an item that was added while an older answer was on its way", async () => {
    const first = later<ReturnType<typeof page>>();
    const load = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce(page([1, 2], false)).mockResolvedValueOnce(page([1, 2, 3], false));
    const { result } = renderHook(() => usePagedList("comments", load));
    let shown = true;
    act(() => void (shown = result.current.addItem({ id: 2 })));
    expect(shown).toBe(false);
    await waitFor(() => expect(ids(result.current)).toEqual([1, 2]));
    await act(async () => first.resolve(page([1], false)));
    expect(ids(result.current)).toEqual([1, 2]);
    act(() => void (shown = result.current.addItem({ id: 3 })));
    expect(shown).toBe(true);
    expect(ids(result.current)).toEqual([1, 2, 3]);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("starts again with another filter", async () => {
    const load = vi.fn().mockResolvedValueOnce(page([1], false)).mockResolvedValueOnce(page([2], false));
    const { result, rerender } = renderHook(({ key }) => usePagedList(key, load), { initialProps: { key: "a" } });
    await waitFor(() => expect(ids(result.current)).toEqual([1]));
    rerender({ key: "b" });
    expect(result.current).toMatchObject({ items: [], loading: true });
    await waitFor(() => expect(ids(result.current)).toEqual([2]));
  });
});

describe("useAction", () => {
  it("sends a double click once and says how it went", async () => {
    const wait = later<void>();
    const action = vi.fn(() => wait.promise);
    const { result } = renderHook(() => useAction());
    act(() => void result.current.run("join", action, "Request sent."));
    act(() => void result.current.run("join", action, "Request sent."));
    expect(result.current.busy).toBe("join");
    await act(async () => wait.resolve());
    expect(action).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ busy: null, feedback: { ok: true, text: "Request sent." } });
  });

  it("shows the server's reason", async () => {
    const { result } = renderHook(() => useAction());
    let worked: boolean | undefined;
    await act(async () => {
      worked = await result.current.run("join", () => Promise.reject(new ApiError(409, "You are already a member of this club.")));
    });
    expect(worked).toBe(false);
    expect(result.current.feedback).toEqual({ ok: false, text: "You are already a member of this club." });
  });
});

describe("useLike (FR-68)", () => {
  const post = { id: 7, liked: false, like_count: 24 };
  beforeEach(() => logIn());

  it("answers at once and then takes the server's count", async () => {
    const wait = later<Response>();
    const fetch = answer(wait.promise);
    rememberPosts(1, [makePost(post)], postClock());
    const { result } = renderHook(() => ({ ...useLike(post), seen: useSeenPosts(1).get(7)?.post }));
    act(() => void result.current.toggle());
    expect(result.current).toMatchObject({ liked: true, likeCount: 25 });
    await act(async () => wait.resolve(json({ liked: true, like_count: 31 }, 201)));
    expect(fetch.mock.calls[0][1]?.method).toBe("POST");
    expect(result.current.seen).toMatchObject({ liked: true, like_count: 31, body: "Our workshop is this Wednesday." });
  });

  it("puts the heart back when the server refuses", async () => {
    answer(json({ error: "Post not found." }, 404));
    const { result } = renderHook(() => useLike(post));
    await act(() => result.current.toggle());
    expect(result.current).toMatchObject({ liked: false, likeCount: 24, error: "Post not found." });
  });
});

describe("a post changed on one page shows on the others (FR-68, FR-69)", () => {
  const page = (posts: PostsPage["posts"], hasNext = false): PostsPage => ({ posts, has_next: hasNext, total: posts.length, page: 1, per_page: 20, total_pages: 1 });
  const ids = (list: { items: { id: number }[] }) => list.items.map((item) => item.id);
  beforeEach(() => logIn());

  it("in the list behind its window", async () => {
    const { result } = renderHook(() => usePostList("feed", async () => page([makePost({ id: 1 }), makePost({ id: 2 })])));
    await waitFor(() => expect(ids(result.current)).toEqual([1, 2]));
    act(() => changePost(1, 1, { comment_count: 9 }));
    expect(result.current.items[0].comment_count).toBe(9);
  });

  it("but not over newer data from the server", async () => {
    const { result } = renderHook(() => useSeenPosts(1).get(1)?.post);
    const before = postClock();
    act(() => changePost(1, 1, { like_count: 50 }));
    act(() => rememberPosts(1, [makePost({ id: 1, like_count: 49 })], before)); // asked before the like
    expect(result.current?.like_count).toBe(50);
    act(() => rememberPosts(1, [makePost({ id: 1, like_count: 60 })], postClock()));
    expect(result.current?.like_count).toBe(60);
  });

  it("and a deleted one leaves the list, without a gap at its end", async () => {
    const load = vi.fn().mockResolvedValueOnce(page([makePost({ id: 3 }), makePost({ id: 2 })], true)).mockResolvedValueOnce(page([makePost({ id: 2 }), makePost({ id: 1 })]));
    const { result } = renderHook(() => usePostList("feed", load));
    await waitFor(() => expect(ids(result.current)).toEqual([3, 2]));
    act(() => forgetPost(1, 3));
    expect(ids(result.current)).toEqual([2]);
    await waitFor(() => expect(ids(result.current)).toEqual([2, 1]));
  });

  it("never to another user", () => {
    rememberPosts(1, [makePost({ id: 1, liked: true })], postClock());
    logIn(2);
    const { result } = renderHook(() => useSeenPosts(2));
    expect(result.current.size).toBe(0);
    act(() => rememberPosts(1, [makePost({ id: 1 })], postClock())); // an answer for the one before
    expect(result.current.size).toBe(0);
  });
});
