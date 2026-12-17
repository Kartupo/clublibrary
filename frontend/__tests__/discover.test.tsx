import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Discover } from "@/components/discover/discover";
import { saveSession } from "@/lib/session";

import { club, json, makePost } from "./helpers";

// The address, as Next.js gives it to a page: it follows window.history
const { heard, place } = vi.hoisted(() => ({ heard: new Set<() => void>(), place: { search: null as string | null } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(useSyncExternalStore((listen) => (heard.add(listen), () => heard.delete(listen)), () => place.search ?? window.location.search)),
}));

const go = (url: string) => act(() => window.history.pushState(null, "", url));
const original = window.history.replaceState.bind(window.history);

function server() {
  const asked: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const path = url.replace("http://api.test/api", "").replace(/&?(page|per_page)=\d+/g, "").replace("?&", "?").replace(/\?$/, "");
    asked.push(path);
    const meta = { total: 1, page: 1, has_next: false };
    if (path.startsWith("/discover/clubs")) {
      const none = path.includes("q=zzz");
      const found = { ...club, description: null, contact_info: null, member_count: 2, follower_count: 0, my_role: "student", is_following: false };
      return json({ clubs: none ? [] : [found], ...meta, total: none ? 0 : 1 });
    }
    if (path.startsWith("/discover/events")) {
      return json({ events: [{ id: 5, title: "Robot night", event_type: "workshop", starts_at: "2026-12-18T16:00:00Z", ends_at: null, location: "EEB", visibility: "public", club, my_rsvp: "going" }], ...meta });
    }
    return json({ posts: [makePost()], ...meta });
  }));
  return asked;
}

describe("Discover (FR-75 to FR-79)", () => {
  beforeEach(() => {
    saveSession({ token: "t", user: { id: 9, email: "a@itu.edu.tr", name: "A", verified: true, is_admin: false, department: null, study_year: null, interests: null, photo_url: null, club_visibility: "hidden", created_at: null } });
    window.history.replaceState = (...change) => {
      original(...change);
      heard.forEach((listener) => listener());
    };
    place.search = null;
    go("/discover");
  });

  it("puts the filters in the address and asks the server for them", async () => {
    const asked = server();
    render(<Discover />);
    expect(await screen.findByText("1 club")).toBeDefined();
    fireEvent.change(screen.getAllByRole("combobox")[1], { target: { value: "arts" } });
    expect(window.location.search).toBe("?category=arts");
    await waitFor(() => expect(asked.at(-1)).toBe("/discover/clubs?category=arts"));
    fireEvent.click(screen.getByRole("tab", { name: "Events" }));
    expect(await screen.findByRole("link", { name: /Robot night/ })).toBeDefined();
    expect(screen.getByText("Going")).toBeDefined();
    expect([window.location.search, asked.at(-1)]).toEqual(["?tab=events&category=arts", "/discover/events?category=arts"]);
    fireEvent.click(screen.getByRole("tab", { name: "Posts" }));
    expect(await screen.findByText("1 post, the most liked first")).toBeDefined();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("asks once for a typed word, and Reset clears field and address", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const asked = server();
    render(<Discover />);
    await screen.findByText("1 club");
    const field = screen.getByRole("searchbox") as HTMLInputElement;
    for (const value of ["z", "zz", "zzz"]) fireEvent.change(field, { target: { value } });
    expect(screen.queryByText("1 club")).toBeNull(); // the number is not that of the new word
    await act(async () => void vi.advanceTimersByTime(350));
    expect(await screen.findByText("No matching clubs or project teams")).toBeDefined();
    expect(asked).toEqual(["/discover/clubs", "/discover/clubs?q=zzz"]);
    fireEvent.click(screen.getAllByRole("button", { name: "Reset filters" })[0]);
    expect([field.value, window.location.search]).toEqual(["", ""]);
    expect(await screen.findByText("Robotics Club")).toBeDefined();
  });

  it("keeps its tab and its posts under the window of a post", async () => {
    go("/discover?tab=posts");
    const asked = server();
    const { rerender } = render(<Discover />);
    expect(await screen.findByText("Our workshop is this Wednesday.")).toBeDefined();
    go("/posts/7");
    rerender(<Discover />);
    expect(screen.getByRole("tab", { name: "Posts" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Our workshop is this Wednesday.")).toBeDefined();
    go("/discover?tab=posts");
    rerender(<Discover />);
    expect(asked).toEqual(["/discover/posts"]);
  });

  it("resets everything, also when the page has not drawn the new address yet", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    go("/discover?q=robot&category=arts");
    server();
    render(<Discover />);
    await screen.findByText("1 club");
    place.search = window.location.search; // Next.js draws a new address a moment later
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    await act(async () => void vi.advanceTimersByTime(400));
    expect(window.location.search).toBe("");
    expect(document.activeElement).toBe(screen.getByRole("searchbox"));
  });

  it("starts with the filters of a shared link, and chooses them in a sheet on phones", async () => {
    go("/discover?q=robot&kind=project_team");
    const asked = server();
    render(<Discover />);
    expect(await screen.findByText("1 club")).toBeDefined();
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("robot");
    expect(asked).toEqual(["/discover/clubs?q=robot&kind=project_team"]);
    fireEvent.click(screen.getByRole("button", { name: "Filters, 1 chosen" }));
    const sheet = within(screen.getByRole("dialog", { name: "Filters" }));
    expect((sheet.getByRole("radio", { name: "Project teams" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(sheet.getByRole("radio", { name: "Clubs" }));
    expect(window.location.search).toBe("?q=robot&kind=club");
    fireEvent.click(await sheet.findByRole("button", { name: "Show 1 club" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
