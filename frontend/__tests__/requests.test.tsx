import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminClubs } from "@/components/admin/admin-clubs";
import { AdminRequests } from "@/components/admin/admin-requests";
import { PendingRequests } from "@/components/admin/pending-requests";
import { AppShell } from "@/components/app-shell";
import { MyRequests } from "@/components/club-request/my-requests";
import { RequestClubForm } from "@/components/club-request/request-form";
import { MyClubs } from "@/components/club/my-clubs";
import type { User } from "@/lib/auth";
import type { AdminClubRequest } from "@/lib/club-requests";
import { saveSession } from "@/lib/session";
import { uploadFile } from "@/lib/uploads";

import { club, json, onComputer } from "./helpers";

const { router, place } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() }, place: { path: "/admin/requests", search: "" } }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => place.path,
  useSearchParams: () => new URLSearchParams(place.search),
  useSelectedLayoutSegment: () => place.path.split("/")[1],
  useSelectedLayoutSegments: () => place.path.split("/").slice(1),
}));
vi.mock("@/lib/uploads", async (original) => ({ ...(await original<typeof import("@/lib/uploads")>()), uploadFile: vi.fn() }));

const user: User = {
  id: 9, email: "a@itu.edu.tr", name: "Deniz Arslan", verified: true, is_admin: false, department: null, study_year: null,
  interests: null, photo_url: null, club_visibility: "clubs_and_roles", created_at: null,
};
const logIn = (isAdmin = false) => saveSession({ token: "t", user: { ...user, is_admin: isAdmin } });
const button = (name: string | RegExp) => screen.queryByRole("button", { name });

// Answers by address; a function is asked each time
function server(answers: Record<string, unknown>) {
  const mock = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url.replace("http://api.test/api", "")}`;
    const found = answers[key];
    if (found === undefined) throw new Error(`No answer for ${key}`);
    return typeof found === "function" ? (found as () => Response)() : json(found);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(place, { path: "/admin/requests", search: "" });
  logIn();
});

const asked = (id: number, name: string, changes: Partial<AdminClubRequest> = {}): AdminClubRequest => ({
  id, name, kind: "club", category: "culture", description: "We play Go.", contact_info: null, status: "pending", rejection_reason: null,
  created_at: "2026-12-09T10:00:00Z", reviewed_at: null, has_proof: true, has_duplicate_pending_name: false,
  requester: { id: 4, name: "Ada Sönmez", email: "ada@itu.edu.tr", department: null, study_year: null, photo_url: null }, ...changes,
});

describe("an administrator and the club requests (FR-27 to FR-29)", () => {
  const LIST = "GET /admin/club-requests?status=pending";
  const show = async () => {
    render(<PendingRequests><AdminRequests /></PendingRequests>);
    await screen.findByRole("heading", { name: "Club requests" });
  };
  beforeEach(() => logIn(true));

  it("shows the list with the first request beside it, and marks equal names", async () => {
    onComputer();
    server({ [LIST]: { requests: [asked(1, "Go Club", { has_duplicate_pending_name: true }), asked(2, "Kanat Drones")] } });
    await show();
    expect(within(screen.getByRole("table")).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/admin/requests?request=1", "/admin/requests?request=2"]);
    expect(screen.getByRole("region", { name: "Go Club" })).toBeDefined();
    expect(within(screen.getByRole("table")).getAllByText("Same name")).toHaveLength(1);
  });

  it("on phones opens one request in place of the list", async () => {
    place.search = "request=2";
    server({ [LIST]: { requests: [asked(1, "Go Club"), asked(2, "Kanat Drones")] } });
    await show();
    expect(screen.getByRole("region", { name: "Kanat Drones" })).toBeDefined();
    expect(screen.queryByRole("link", { name: /Go Club/ })).toBeNull();
  });

  it("approves after a question, and says why when it cannot", async () => {
    onComputer();
    let left = [asked(1, "Go Club"), asked(2, "Kanat Drones")];
    const answers = [() => json({ error: "An approved club or project team with this name already exists." }, 409), () => ((left = left.slice(1)), json({}))];
    server({ [LIST]: () => json({ requests: left }), "POST /admin/club-requests/1/approve": () => answers.shift()!() });
    await show();
    fireEvent.click(button("Approve")!);
    const confirm = () => within(screen.getByRole("dialog")).getByRole("button", { name: "Approve" });
    expect(screen.getByText(/Ada Sönmez becomes the Captain/)).toBeDefined();
    fireEvent.click(confirm());
    expect((await screen.findByRole("alert")).textContent).toBe("An approved club or project team with this name already exists.");
    fireEvent.click(confirm());
    expect(await screen.findAllByText("Go Club is approved. Ada Sönmez is its Captain.")).not.toHaveLength(0);
    expect(await screen.findByRole("region", { name: "Kanat Drones" })).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Club requests" }));
  });

  it("says when the request in the address was answered by someone else", async () => {
    place.search = "request=9";
    server({ [LIST]: { requests: [asked(1, "Go Club")] } });
    await show();
    expect(screen.getAllByText("That request has already been answered.")).not.toHaveLength(0);
    expect(screen.getByRole("link", { name: /Go Club/ })).toBeDefined();
  });

  it("rejects only with a reason", async () => {
    onComputer();
    let left = [asked(1, "Go Club")];
    const fetch = server({ [LIST]: () => json({ requests: left }), "POST /admin/club-requests/1/reject": () => ((left = []), json({})) });
    expect(fetch).not.toHaveBeenCalled();
    await show();
    fireEvent.click(button("Reject…")!);
    fireEvent.click(button("Reject request")!);
    expect(screen.getByText("Write a reason")).toBeDefined();
    fireEvent.change(screen.getByRole("textbox", { name: "Reason" }), { target: { value: " No proof of the advisor. " } });
    fireEvent.click(button("Reject request")!);
    expect(await screen.findAllByText("The request for Go Club is rejected.")).not.toHaveLength(0);
    expect(fetch.mock.calls.find(([url]) => url.endsWith("/reject"))?.[1]?.body).toBe('{"reason":"No proof of the advisor."}');
  });

  it("can only reject the request of a deleted account", async () => {
    onComputer();
    server({ [LIST]: { requests: [asked(1, "Go Club", { requester: null, has_proof: false })] } });
    await show();
    expect(button("Approve")).toBeNull();
    expect(button("Reject…")).not.toBeNull();
    expect(screen.getByText("No proof is attached.")).toBeDefined();
  });

  it("opens the proof in a tab that the click opened, and closes it when there is no link (FR-25)", async () => {
    onComputer();
    const tab = { opener: {}, close: vi.fn(), location: { replace: vi.fn() } };
    vi.stubGlobal("open", vi.fn(() => tab));
    const links = [() => json({ error: "No proof file is attached to this request." }, 404), () => json({ proof_signed_url: "https://files.test/x" })];
    server({ [LIST]: { requests: [asked(1, "Go Club")] }, "GET /club-requests/1/proof": () => links.shift()!() });
    await show();
    fireEvent.click(button("Open proof")!);
    await waitFor(() => expect(tab.close).toHaveBeenCalled());
    fireEvent.click(button("Open proof")!);
    await waitFor(() => expect(tab.location.replace).toHaveBeenCalledWith("https://files.test/x"));
    expect(tab.opener).toBeNull();
  });
});

it("an administrator finds a club by its name or its Captain", async () => {
  logIn(true);
  onComputer();
  const more = { member_count: 4, created_at: null };
  server({ "GET /admin/clubs": { clubs: [{ ...club, ...more, captain: { user_id: 1, name: "Işık Güneş", email: "x" } }, { ...club, ...more, id: 5, name: "Chess Club", captain: null }] } });
  render(<AdminClubs />);
  expect(await screen.findByRole("link", { name: "Chess Club" })).toBeDefined();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "isik gunes" } });
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/clubs/3"]);
  expect(screen.getByText("1 club")).toBeDefined();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
  expect(screen.getByText("No club or Captain matches “zzz”.")).toBeDefined();
});

describe("the menu", () => {
  it("has two places for an administrator, with the number of waiting requests, and sends them away from /home", async () => {
    logIn(true);
    place.path = "/home";
    server({ "GET /admin/club-requests?status=pending": { requests: [asked(1, "Go Club"), asked(2, "Kanat Drones")] } });
    render(<AppShell modal={null}>the feed</AppShell>);
    expect(await screen.findByRole("link", { name: "Club requests 2 waiting" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Home" })).toBeNull();
    expect(screen.queryByText("the feed")).toBeNull();
    expect(router.replace).toHaveBeenCalledWith("/admin/requests");
  });

  it("sends a student away from /admin without asking the server", () => {
    const fetch = server({});
    render(<AppShell modal={null}>secrets</AppShell>);
    expect(screen.queryByText("secrets")).toBeNull();
    expect(router.replace).toHaveBeenCalledWith("/home");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("asking for a new club (FR-23 to FR-26)", () => {
  const pdf = new File(["x"], "letter.pdf", { type: "application/pdf" });
  const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const chooseFile = (file: File) => fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
  const send = () => act(async () => void fireEvent.submit(document.querySelector("form")!));

  it("names every mistake, and refuses a wrong file", async () => {
    render(<RequestClubForm />);
    await send();
    for (const text of ["Enter the club or team name", "Choose a category", "Attach a proof: a PDF, JPEG or PNG of at most 10 MB"]) {
      expect(screen.getAllByText(text).some((element) => element.tagName === "P")).toBe(true);
    }
    chooseFile(new File(["x"], "notes.txt", { type: "text/plain" }));
    expect(screen.getByRole("alert").textContent).toBe("The proof must be a PDF, JPEG or PNG file.");
    chooseFile(pdf);
    expect(screen.getByText("letter.pdf")).toBeDefined();
    expect(screen.getByText("1 KB")).toBeDefined();
    expect(button("Add proof")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(button("Remove letter.pdf")));
  });

  it("is locked while it is sent, and tells the list also when the user did not wait", async () => {
    let finish = () => {};
    vi.mocked(uploadFile).mockResolvedValue({ url: "https://files.test/letter.pdf", publicId: "letter", format: "pdf", bytes: 1 });
    const wait = new Promise<void>((done) => (finish = done));
    let saved: AdminClubRequest[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method !== "POST") return json({ requests: saved });
      await wait;
      saved = [asked(8, "Go Club")];
      return json({ club_request: saved[0] }, 201);
    }));
    const { rerender } = render(<RequestClubForm />);
    fill("Name", "Go Club");
    fill("Category", "culture");
    chooseFile(pdf);
    await send();
    expect((screen.getByLabelText("Name") as HTMLInputElement).matches(":disabled")).toBe(true);
    rerender(<MyRequests />); // the browser's Back
    expect(await screen.findByText("No club requests yet")).toBeDefined();
    await act(async () => finish());
    expect(await screen.findByRole("heading", { name: "Go Club" })).toBeDefined();
    expect(screen.getAllByText(/^Request sent\./)).not.toHaveLength(0);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("uploads the proof once, also when the name is taken, and then says it on the list", async () => {
    vi.mocked(uploadFile).mockResolvedValue({ url: "https://files.test/letter.pdf", publicId: "letter", format: "pdf", bytes: 1 });
    const answers = [() => json({ error: "An approved club or project team with this name already exists." }, 409), () => json({ club_request: asked(8, "Go Society") }, 201)];
    const fetch = server({ "POST /club-requests": () => answers.shift()!(), "GET /club-requests/mine": { requests: [asked(8, "Go Society")] } });
    // The form and then the list, as the website shows them
    function Pages() {
      const [sent, setSent] = useState(false);
      router.replace.mockImplementation(() => setSent(true));
      return sent ? <MyRequests /> : <RequestClubForm />;
    }
    render(<Pages />);
    fill("Name", "Go Club");
    fill("Category", "culture");
    chooseFile(pdf);
    await send();
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
    fill("Name", "Go Society");
    await send();
    expect(await screen.findAllByText("Request sent. An administrator will review it; you become the Captain once it is approved.")).not.toHaveLength(0);
    expect(uploadFile).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({
      name: "Go Society", kind: "club", category: "culture", description: null, contact_info: null,
      proof_url: "https://files.test/letter.pdf", proof_public_id: "letter", proof_size_bytes: 1,
    });
  });

  it("lists what was decided, with the reason, and opens an approved club", async () => {
    server({ "GET /club-requests/mine": { requests: [asked(3, "Go Club", { status: "approved" }), asked(4, "Salsa Club", { status: "rejected", rejection_reason: "No proof." }), asked(5, "Kanat")] } });
    render(<MyRequests />);
    expect((await screen.findAllByRole("listitem")).map((item) => item.querySelector("h2 + span")?.textContent)).toEqual(["Approved", "Rejected", "Pending"]);
    expect(screen.getByText("Reason: No proof.")).toBeDefined();
    expect(screen.getAllByRole("link", { name: /^Open club/ }).map((link) => link.getAttribute("href"))).toEqual(["/clubs/3"]);
    expect(screen.getByRole("link", { name: "Back" }).getAttribute("href")).toBe("/clubs"); // not back to the form
  });
});

it("My clubs shows joined, followed and waiting clubs (FR-48)", async () => {
  server({
    "GET /users/me/clubs": {
      memberships: [{ club, role: "manager", joined_at: null }],
      following: [{ club: { ...club, id: 4, name: "Chess Club" }, followed_at: null }],
      pending_requests: [{ request_id: 1, status: "pending", created_at: null, club: { ...club, id: 5, name: "Sailing Club" } }],
    },
  });
  render(<MyClubs />);
  expect(within(await screen.findByRole("region", { name: "Joined" })).getByText("Manager")).toBeDefined();
  expect(within(screen.getByRole("region", { name: "Following" })).getByRole("link").getAttribute("href")).toBe("/clubs/4");
  expect(within(screen.getByRole("region", { name: "Waiting for approval" })).getByText("Waiting for the club to answer")).toBeDefined();
});
