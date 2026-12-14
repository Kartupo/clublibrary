import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ComposerWindow } from "@/components/post/composer-place";
import { ApiError } from "@/lib/api";
import { useLeftMessage } from "@/lib/left-message";
import { usePublished, useSeenPosts } from "@/lib/post-store";
import { saveSession } from "@/lib/session";
import { uploadFile } from "@/lib/uploads";

import { club, json, makePost } from "./helpers";

const { router, place } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() }, place: { path: "/posts/new", search: "" } }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => place.path, useSearchParams: () => new URLSearchParams(place.search) }));
vi.mock("@/lib/uploads", async (original) => ({ ...(await original<typeof import("@/lib/uploads")>()), uploadFile: vi.fn() }));

let userId = 100; // another user in every test: a text that was not finished waits for its user
const chess = { ...club, id: 4, name: "Chess Club" };
const button = (name: string | RegExp) => screen.queryByRole("button", { name });
const text = () => screen.getByRole("textbox", { name: "Text" }) as HTMLTextAreaElement;
const write = (value: string) => fireEvent.change(text(), { target: { value } });
const publish = () => act(async () => void fireEvent.submit(document.querySelector("form")!));
const photo = (name = "robot.jpg", type = "image/jpeg") => new File(["x"], name, { type });
const choose = (...files: File[]) => fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files } });

function server(answers: Record<string, unknown> = {}, roles: [typeof club, string][] = [[club, "manager"]]) {
  const mock = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url.replace("http://api.test/api", "")}`;
    if (key === "GET /users/me/clubs") return json({ memberships: roles.map(([each, role]) => ({ club: each, role, joined_at: null })), following: [], pending_requests: [] });
    const found = answers[key];
    if (found === undefined) throw new Error(`No answer for ${key}`);
    return typeof found === "function" ? (found as () => Response)() : json(found);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}
const sent = (mock: ReturnType<typeof server>, method: string) => JSON.parse(String(mock.mock.calls.findLast(([, init]) => init?.method === method)?.[1]?.body));

async function open(...setup: Parameters<typeof server>) {
  const mock = server(...setup);
  render(<ComposerWindow postId={place.path.endsWith("edit") ? 7 : undefined} />);
  await screen.findByRole("textbox", { name: "Text" });
  return mock;
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(place, { path: "/posts/new", search: "" });
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => {} }));
  saveSession({ token: "t", user: { id: ++userId, email: "a@itu.edu.tr", name: "A", verified: true, is_admin: false, department: null, study_year: null, interests: null, photo_url: null, club_visibility: "hidden", created_at: null } });
});

describe("a new post (FR-63 to FR-65)", () => {
  it("asks for the club only when there are several, and needs a text or a file", async () => {
    await open({}, [[club, "captain"], [chess, "manager"], [{ ...club, id: 5, name: "Sailing Club" }, "member"]]);
    expect(within(screen.getByRole("combobox", { name: "Posting as" })).getAllByRole("option").map((option) => option.textContent)).toEqual(["Choose a club", "Robotics Club", "Chess Club"]);
    await publish();
    expect(screen.getByText("Choose the club to post as")).toBeDefined();
    expect(screen.getByText("Write something or add a photo or video")).toBeDefined();
  });

  it("posts as the club of the page it was opened on", async () => {
    place.search = "club=4";
    const mock = await open({ "POST /clubs/4/posts": () => json({ post: makePost({ id: 12 }) }, 201) }, [[club, "captain"], [chess, "manager"]]);
    write("  Chess night on Friday.  ");
    await publish();
    expect(sent(mock, "POST")).toEqual({ body: "Chess night on Friday.", media: [] });
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("refuses wrong files by name and keeps the good ones, ten at most (FR-64)", async () => {
    await open();
    choose(photo(), photo("notes.txt", "text/plain"));
    expect(screen.getByRole("alert").textContent).toBe("notes.txt: Photos must be JPEG, PNG or WebP.");
    expect(screen.getByText("1/10")).toBeDefined();
    choose(...Array.from({ length: 11 }, (_, index) => photo(`${index}.jpg`)));
    expect(screen.getByRole("alert").textContent).toBe("A post holds at most 10 photos and videos: 2 were not added.");
    expect(screen.getByText("10/10")).toBeDefined();
    fireEvent.click(button("Remove photo 10")!);
    expect(screen.getByText("9/10")).toBeDefined();
  });

  it("does not send a file again that already went up", async () => {
    const file = (name: string) => ({ url: `https://files.test/${name}`, publicId: name, format: "jpg", bytes: 5 });
    vi.mocked(uploadFile)
      .mockResolvedValueOnce(file("a"))
      .mockRejectedValueOnce(new ApiError(502, "b.jpg could not be uploaded. Try another file."))
      .mockResolvedValueOnce(file("b"));
    const mock = await open({ "POST /clubs/3/posts": () => json({ post: makePost({ id: 13 }) }, 201) });
    choose(photo("a.jpg"), photo("b.jpg"));
    await publish();
    expect((await screen.findByRole("alert")).textContent).toBe("b.jpg could not be uploaded. Try another file.");
    expect(screen.getByText("Upload failed")).toBeDefined();
    await publish();
    expect(uploadFile).toHaveBeenCalledTimes(3);
    const item = (name: string, position: number) => ({ media_type: "image", url: `https://files.test/${name}`, public_id: name, format: "jpg", file_size: 5, position });
    expect(sent(mock, "POST")).toEqual({ body: null, media: [item("a", 0), item("b", 1)] });
  });

  it("asks before it forgets a text, and keeps it when the user went back", async () => {
    await open();
    fireEvent.click(screen.getAllByRole("button", { name: "Cancel" })[0]);
    expect(router.back).toHaveBeenCalledTimes(1); // nothing written: nothing to ask
    cleanup();

    await open();
    write("A long story");
    cleanup(); // the browser's Back
    await open();
    expect(text().value).toBe("A long story");
    fireEvent.click(screen.getAllByRole("button", { name: "Cancel" })[0]);
    expect(screen.getByText("What you wrote and the files you added are not kept.")).toBeDefined();
    fireEvent.click(button("Discard")!);
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(2));
    cleanup();
    await open();
    expect(text().value).toBe("");
  });

  it("publishes once when the user does not wait for the last answer", async () => {
    let finish = () => {};
    const wait = new Promise<void>((done) => (finish = done));
    const said = vi.fn();
    const mock = await open({});
    const others = mock.getMockImplementation()!;
    mock.mockImplementation(async (url, init) => (init?.method === "POST" ? (await wait, json({ post: makePost({ id: 14 }) }, 201)) : others(url, init)));
    write("Only once");
    await publish();
    cleanup(); // the browser's Back, while the post is being published
    const { result } = renderHook(() => (useLeftMessage(said), usePublished()));
    const before = result.current;
    await act(async () => finish());
    expect(said).toHaveBeenCalledWith({ ok: true, text: "Your post is published." }, true);
    expect(result.current).toBe(before + 1); // the lists load again
    cleanup();
    await open();
    expect(text().value).toBe("");
  });

  it("says so when leaving stopped it, and keeps the text", async () => {
    let finish = () => {};
    vi.mocked(uploadFile).mockReturnValueOnce(new Promise((done) => (finish = () => done({ url: "https://files.test/a", publicId: "a", format: "jpg", bytes: 5 }))));
    const said = vi.fn();
    const mock = await open();
    write("With a photo");
    choose(photo());
    await publish();
    cleanup();
    renderHook(() => useLeftMessage(said));
    await act(async () => finish());
    expect(said.mock.calls[0][0]).toEqual({ ok: false, text: "Your post is not published: you left while the files were being sent. It is still there when you open New post." });
    expect(mock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    cleanup();
    await open();
    expect([text().value, screen.getByText("1/10").textContent]).toEqual(["With a photo", "1/10"]);
  });

  it("brings the reason into view when publishing fails", async () => {
    await open({ "POST /clubs/3/posts": () => json({ error: "Club not found." }, 404) });
    write("Hello");
    await publish();
    const reason = await screen.findByRole("alert");
    expect([reason.textContent, document.activeElement?.contains(reason)]).toEqual(["Club not found.", true]);
  });

  it("is not for a member", async () => {
    server({}, [[club, "member"]]);
    render(<ComposerWindow />);
    expect(await screen.findByText("Only the Captain and Managers of a club can post.")).toBeDefined();
  });
});

describe("changing a post (FR-66)", () => {
  const saved = { id: 1, media_type: "image" as const, url: "https://files.test/old.jpg", position: 0, public_id: "old" };
  beforeEach(() => void (place.path = "/posts/7/edit"));

  it("sends the files that stay with their storage names, and every list shows the new text", async () => {
    const changed = makePost({ body: "New text", media: [saved] });
    const mock = await open({ "GET /posts/7": { post: makePost({ media: [saved] }) }, "GET /clubs/3/my-role": { role: "captain" }, "PATCH /posts/7": { post: changed } });
    expect(text().value).toBe("Our workshop is this Wednesday.");
    write("New text");
    await publish();
    expect(sent(mock, "PATCH")).toEqual({ body: "New text", media: [{ media_type: "image", url: saved.url, public_id: "old", position: 0 }] });
    expect(renderHook(() => useSeenPosts(userId)).result.current.get(7)?.post?.body).toBe("New text");
  });

  it("does not open without the storage names, or the files would be deleted", async () => {
    server({ "GET /posts/7": { post: makePost({ media: [{ ...saved, public_id: undefined }] }) }, "GET /clubs/3/my-role": { role: "captain" } });
    render(<ComposerWindow postId={7} />);
    expect(await screen.findByText("Could not load the form")).toBeDefined();
  });
});
