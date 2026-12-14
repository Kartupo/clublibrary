import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HomePage } from "@/components/home/home-page";
import { PostWindow } from "@/components/post/post-window";
import type { User } from "@/lib/auth";
import { useSeenPosts } from "@/lib/post-store";
import type { Comment, Post } from "@/lib/posts";
import { saveSession, sessionToken } from "@/lib/session";

import { club, json, makePost, noPosts } from "./helpers";

const { router, place } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() }, place: { path: "/posts/7" } }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => place.path }));

const me: User = {
  id: 9, email: "a@itu.edu.tr", name: "Deniz Arslan", verified: true, is_admin: false, department: null, study_year: null,
  interests: null, photo_url: null, club_visibility: "clubs_and_roles", created_at: null,
};
const comment = (id: number, body: string, canDelete = false): Comment => ({
  id, post_id: 7, body, created_at: "2026-12-13T11:00:00Z", author: { id: 2, name: "Ece Yalçın", photo_url: null }, can_delete: canDelete,
});

const button = (name: string | RegExp) => screen.queryByRole("button", { name });
const menuItems = async () => (await screen.findAllByRole("menuitem")).map((item) => item.textContent?.trim());

beforeEach(() => {
  place.path = "/posts/7";
  vi.clearAllMocks();
  saveSession({ token: "t", user: me });
});

// Answers by address: the post, its comments and the viewer's role are asked for side by side
function server(answers: { post?: Partial<Post>; role?: string; comments?: Comment[]; more?: boolean; other?: Record<string, () => Response> } = {}) {
  const { comments = [], role = "student", other = {} } = answers;
  const post = makePost({ comment_count: comments.length, ...answers.post });
  const mock = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url.replace("http://api.test/api", "").replace(/\?.*/, "")}`;
    if (other[key]) return other[key]();
    if (key === "GET /posts/7") return json({ post });
    if (key === "GET /posts/7/comments") return json({ comments, comment_count: comments.length, has_next: answers.more ?? false, page: 1 });
    if (key === "GET /clubs/3/my-role") return json({ role });
    throw new Error(`No answer for ${key}`);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

async function open(answers?: Parameters<typeof server>[0]) {
  const mock = server(answers);
  render(<PostWindow id={7} />);
  await screen.findByText("Our workshop is this Wednesday.");
  await waitFor(() => expect(screen.queryByText("Loading comments")).toBeNull());
  return mock;
}

const box = () => screen.getByRole("textbox", { name: "Add a comment" });

describe("a post and its comments (FR-69)", () => {
  it("shows comments with their author, and adds a new one at the end", async () => {
    const added = { ...comment(12, "What should we bring?", true), author: { id: 9, name: "Deniz Arslan", photo_url: null } };
    const fetch = await open({ comments: [comment(11, "Count me in.")], other: { "POST /posts/7/comments": () => json({ comment: added, comment_count: 2 }, 201) } });
    expect(screen.getByRole("link", { name: "Ece Yalçın" }).getAttribute("href")).toBe("/users/2");
    fireEvent.change(box(), { target: { value: "  What should we bring?  " } });
    fireEvent.click(button("Send")!);
    expect(await screen.findAllByText("Comment added.")).not.toHaveLength(0);
    expect(JSON.parse(String(fetch.mock.calls.at(-1)?.[1]?.body))).toEqual({ body: "What should we bring?" });
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[1]).getByText("What should we bring?")).toBeDefined();
    expect((box() as HTMLTextAreaElement).value).toBe("");
    expect(screen.getByText("2 comments")).toBeDefined();
  });

  it("says where a new comment is while older ones are not loaded yet", async () => {
    await open({ comments: [comment(11, "Count me in.")], more: true, other: { "POST /posts/7/comments": () => json({ comment: comment(40, "Late"), comment_count: 25 }, 201) } });
    fireEvent.change(box(), { target: { value: "Late" } });
    fireEvent.click(button("Send")!);
    expect(await screen.findAllByText("Comment added. It is at the end of the comments.")).not.toHaveLength(0);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("sends nothing that is empty or too long, and keeps the text when sending fails", async () => {
    const fetch = await open({ other: { "POST /posts/7/comments": () => json({ error: "Post not found." }, 404) } });
    const before = fetch.mock.calls.length;
    fireEvent.click(button("Send")!);
    fireEvent.change(box(), { target: { value: "x".repeat(2001) } });
    fireEvent.click(button("Send")!);
    expect(screen.getByRole("alert").textContent).toBe("A comment can be at most 2000 characters");
    expect(fetch).toHaveBeenCalledTimes(before);
    fireEvent.change(box(), { target: { value: "Hello" } });
    fireEvent.click(button("Send")!);
    expect((await screen.findByRole("alert")).textContent).toBe("Post not found.");
    expect((box() as HTMLTextAreaElement).value).toBe("Hello");
  });

  it("asks before it deletes a comment the viewer may delete (FR-70)", async () => {
    await open({ comments: [comment(11, "Count me in."), comment(12, "Mine", true)], other: { "DELETE /posts/7/comments/12": () => json({ comment_count: 1 }) } });
    expect(screen.getAllByRole("button", { name: /^Delete comment by/ })).toHaveLength(1);
    fireEvent.click(button(/^Delete comment by/)!);
    expect(screen.getByText("Delete this comment?")).toBeDefined();
    fireEvent.click(button("Delete comment")!);
    expect(await screen.findAllByText("Comment deleted.")).not.toHaveLength(0);
    expect(screen.queryByText("Mine")).toBeNull();
    expect(screen.getByText("1 comment")).toBeDefined();
  });
});

describe("what a role may do with a post (FR-40, FR-66)", () => {
  it("nothing for a student or a member, also when the role is not known", async () => {
    await open({ other: { "GET /clubs/3/my-role": () => json({ error: "" }, 500) } });
    expect(button("Post options")).toBeNull();
    expect(button("Like the post by Robotics Club, 24 likes")).not.toBeNull();
  });

  it("a manager can delete it, and the window then closes", async () => {
    await open({ role: "manager", other: { "DELETE /posts/7": () => json({ message: "Post deleted successfully." }) } });
    fireEvent.click(await screen.findByRole("button", { name: "Post options" }));
    expect(await menuItems()).toEqual(["Edit post", "Delete post"]);
    expect(screen.getByRole("menuitem", { name: "Edit post" }).getAttribute("href")).toBe("/posts/7/edit");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete post" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete post" }));
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  });

  it("leaves the lists also when the window was closed before the answer", async () => {
    let finish = () => {};
    const wait = new Promise<void>((done) => (finish = done));
    const fetch = await open({ role: "captain" });
    const answered = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (url, init) => {
      if (init?.method !== "DELETE") return answered(url, init);
      await wait;
      return json({ message: "Post deleted successfully." });
    });
    fireEvent.click(await screen.findByRole("button", { name: "Post options" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete post" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete post" }));
    cleanup();
    const { result } = renderHook(() => useSeenPosts(9));
    expect(result.current.get(7)?.post).toBeTruthy();
    await act(async () => finish());
    expect(result.current.get(7)?.post).toBeNull();
  });

  it("an administrator reads, without liking or commenting", async () => {
    saveSession({ token: "t", user: { ...me, is_admin: true } });
    await open();
    expect(screen.getByText("No comments yet.")).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(button(/^Like the post/)).toBeNull();
  });
});

describe("the window of a post", () => {
  it("closes once by going back, and not from the page a link in it opened", async () => {
    server();
    const { rerender } = render(<PostWindow id={7} />);
    await screen.findByText("Our workshop is this Wednesday.");
    place.path = "/clubs/3";
    rerender(<PostWindow id={7} />);
    expect(document.querySelector("dialog")?.open).toBe(false);
    expect(router.back).not.toHaveBeenCalled();
    place.path = "/posts/7";
    rerender(<PostWindow id={7} />);
    expect(document.querySelector("dialog")?.open).toBe(true);
    fireEvent.click(button("Back")!);
    fireEvent.click(button("Back")!);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("does not close by a click beside it while a comment is being written", async () => {
    await open();
    const dialog = document.querySelector("dialog")!;
    const clickBeside = () => {
      fireEvent.pointerDown(dialog);
      fireEvent.click(dialog);
    };
    fireEvent.change(box(), { target: { value: "Half a thought" } });
    clickBeside();
    expect(router.back).not.toHaveBeenCalled();
    fireEvent.change(box(), { target: { value: "" } });
    clickBeside();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("says when the post was deleted, and logs out when the session has ended", async () => {
    server({ other: { "GET /posts/7": () => json({ error: "Post not found." }, 404) } });
    const { unmount } = render(<PostWindow id={7} />);
    expect(await screen.findByText("This post does not exist or was deleted")).toBeDefined();
    expect(button("Try again")).toBeNull();
    unmount();
    server({ other: { "GET /clubs/3/my-role": () => json({ error: "Token expired." }, 401) } });
    render(<PostWindow id={7} />);
    await waitFor(() => expect(sessionToken()).toBe(""));
  });
});

describe("Home (FR-72, FR-73)", () => {
  const page = (posts: Post[], hasNext = false) => json({ posts, has_next: hasNext, total: posts.length, page: 1 });

  // The clubs are asked for too: for the New post button
  const withClubs = (role: string | null, ...feed: Response[]) =>
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      url.endsWith("/users/me/clubs") ? json({ memberships: role ? [{ club, role, joined_at: null }] : [], following: [], pending_requests: [] }) : feed.shift()!,
    ));

  it("offers New post to who manages a club (FR-63)", async () => {
    withClubs("manager", noPosts());
    const { unmount } = render(<HomePage />);
    expect((await screen.findAllByRole("link", { name: "New post" }))[0].getAttribute("href")).toBe("/posts/new");
    unmount();
    withClubs("member", noPosts());
    render(<HomePage />);
    expect(await screen.findByText("Your feed is empty")).toBeDefined();
    expect(screen.queryByRole("link", { name: "New post" })).toBeNull();
  });

  it("loads more posts, and ends with a word", async () => {
    withClubs(null, page([makePost({ id: 1, body: "First" })], true), page([makePost({ id: 2, body: "Second" })]));
    render(<HomePage />);
    expect(await screen.findByText("First")).toBeDefined();
    fireEvent.click(button("Show more posts")!);
    expect(await screen.findByText("Second")).toBeDefined();
    expect(screen.getByText("First")).toBeDefined();
    expect(screen.getByText("You are all caught up.")).toBeDefined();
  });

  it("is empty for someone without clubs, and can be tried again after a failure", async () => {
    withClubs(null, json({ error: "" }, 500), noPosts());
    await act(async () => void render(<HomePage />));
    expect(await screen.findByText("Could not load the posts")).toBeDefined();
    fireEvent.click(button("Try again")!);
    expect(await screen.findByText("Your feed is empty")).toBeDefined();
  });
});
