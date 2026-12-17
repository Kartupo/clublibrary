import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HomePage } from "@/components/home/home-page";
import { WrappedBanner } from "@/components/wrapped/wrapped-banner";
import { WrappedPage } from "@/components/wrapped/wrapped-page";
import { WrappedStory } from "@/components/wrapped/wrapped-story";
import type { ClubCard } from "@/lib/profile";
import { saveSession } from "@/lib/session";
import { currentMonth, getWrapped, monthName, previousMonth, weekdayName, type Wrapped } from "@/lib/wrapped";

import { json, noPosts } from "./helpers";

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/wrapped" }));

const NOW = new Date("2026-12-17T12:00:00Z"); // Thursday 17 December, 15:00 in Istanbul

const logIn = (is_admin = false) =>
  saveSession({
    token: "t",
    user: {
      id: 9,
      email: "a@itu.edu.tr",
      name: "Deniz Arslan",
      verified: true,
      is_admin,
      department: null,
      study_year: null,
      interests: null,
      photo_url: null,
      club_visibility: "hidden",
      created_at: null,
    },
  });

const card = (id: number, name: string, category: ClubCard["category"] = "technology"): ClubCard => ({ id, name, kind: "club", category, logo_url: null });
const ai = card(1, "AI Club");

function wrapped(changes: Partial<Wrapped> = {}): Wrapped {
  return {
    month: "2026-12",
    is_current_month: true,
    events: { going: 16, attended: 4, upcoming: 12, hours: 41.5, clubs: 7, list: [] },
    top_club: { ...ai, events: 6 },
    busiest_weekday: { weekday: 2, events: 4 },
    favourite_type: { event_type: "workshop", events: 7 },
    joined_clubs: [ai],
    followed_clubs: [card(2, "Jazz Club", "music"), card(3, "Sailing Club", "sports")],
    likes: 8,
    comments: 1,
    ...changes,
  };
}
const quiet = (changes: Partial<Wrapped> = {}) =>
  wrapped({
    events: { going: 0, attended: 0, upcoming: 0, hours: 0, clubs: 0, list: [] },
    top_club: null,
    busiest_weekday: null,
    favourite_type: null,
    joined_clubs: [],
    followed_clubs: [],
    likes: 0,
    comments: 0,
    ...changes,
  });

const position = () => screen.getByText(/^Card \d+ of \d+$/).textContent;
const next = () => fireEvent.click(screen.getByRole("button", { name: "Next card" }));
const story = (data: Wrapped, more: Partial<Parameters<typeof WrappedStory>[0]> = {}) => {
  const onClose = vi.fn();
  const onMonth = vi.fn();
  render(<WrappedStory wrapped={data} name="Deniz" onClose={onClose} onMonth={onMonth} seconds={600} {...more} />);
  return { onClose, onMonth };
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true, toFake: ["Date"] });
  logIn();
});

describe("the months of Wrapped", () => {
  it("names months and weekdays", () => {
    expect(monthName("2026-12")).toBe("December");
    expect(monthName("2027-01")).toBe("January");
    expect(weekdayName(0)).toBe("Monday");
    expect(weekdayName(6)).toBe("Sunday");
  });

  it("goes back a month, across a new year too", () => {
    expect(previousMonth("2026-12")).toBe("2026-11");
    expect(previousMonth("2027-01")).toBe("2026-12");
  });

  it("counts this month in Istanbul time, like the server", () => {
    expect(currentMonth(new Date("2026-12-17T12:00:00Z"))).toBe("2026-12");
    expect(currentMonth(new Date("2026-12-31T20:59:00Z"))).toBe("2026-12");
    expect(currentMonth(new Date("2026-12-31T21:00:00Z"))).toBe("2027-01"); // midnight in Istanbul
  });

  it("asks the server for this month or the one chosen", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return json({ wrapped: wrapped() });
    });
    vi.stubGlobal("fetch", fetch);
    expect((await getWrapped("t")).month).toBe("2026-12");
    await getWrapped("t", "2026-11");
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["http://api.test/api/users/me/wrapped", "http://api.test/api/users/me/wrapped?month=2026-11"]);
    expect(fetch.mock.calls[0][1]?.headers).toMatchObject({ Authorization: "Bearer t" });
  });

  it("does not take an answer without a month", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ wrapped: { month: 12 } })),
    );
    await expect(getWrapped("t")).rejects.toThrow("unexpected answer");
  });
});

describe("the story of a month", () => {
  it("tells the month card by card", async () => {
    story(wrapped());
    expect(screen.getByRole("dialog", { name: "Your December on Clublibrary" })).toBeDefined();
    expect(await screen.findByText("December")).toBeDefined();
    expect(await screen.findByText("Deniz, here is your month so far.")).toBeDefined();
    expect(position()).toBe("Card 1 of 9");

    next();
    expect(position()).toBe("Card 2 of 9");
    expect(await screen.findByText("events you said you are going to.")).toBeDefined();
    expect(await screen.findByText("4 already behind you, 12 still to come.")).toBeDefined();
    expect((await screen.findAllByText("16")).length).toBeGreaterThan(0); // the number as screen readers hear it

    next();
    expect(await screen.findByText("hours at events.")).toBeDefined();
    expect(await screen.findByText("41.5")).toBeDefined();
    next();
    expect(await screen.findByText("Your club of the month")).toBeDefined();
    expect(await screen.findByText("AI Club")).toBeDefined();
    next();
    expect(await screen.findByText("Wednesdays")).toBeDefined();
    expect(await screen.findByText("4 of your events fell on a Wednesday.")).toBeDefined();
    next();
    expect(await screen.findByText("Workshop")).toBeDefined();
    expect(await screen.findByText("7 of your 16 events were workshops.")).toBeDefined();
    next();
    expect(await screen.findByText("new clubs in your life.")).toBeDefined();
    expect(await screen.findByText("You joined 1 and followed 2.")).toBeDefined();
    expect(await screen.findByText("Jazz Club")).toBeDefined();
    next();
    expect(await screen.findByText("posts you liked.")).toBeDefined();
    expect(await screen.findByText("And 1 comment you wrote.")).toBeDefined();
    next();
    expect(position()).toBe("Card 9 of 9");
    expect(await screen.findByText("And the month is not over yet.")).toBeDefined();
    expect(await screen.findByText("Club of the month: AI Club")).toBeDefined();
    expect((screen.getByRole("button", { name: "Next card" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("goes on and back with the arrow keys, and not before the first card", async () => {
    story(wrapped());
    const dialog = screen.getByRole("dialog");
    expect((screen.getByRole("button", { name: "Previous card" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(position()).toBe("Card 3 of 9");
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(position()).toBe("Card 2 of 9");
    fireEvent.click(screen.getByRole("button", { name: "Previous card" }));
    expect(position()).toBe("Card 1 of 9");
  });

  it("can be paused with the button or Space, and closed with the button or Escape", async () => {
    const { onClose } = story(wrapped());
    const dialog = screen.getByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByRole("button", { name: "Play" })).toBeDefined();
    fireEvent.keyDown(dialog, { key: " " });
    expect(screen.getByRole("button", { name: "Pause" })).toBeDefined();
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("a press held down does not turn the card", async () => {
    story(wrapped());
    const on = screen.getByRole("button", { name: "Next card" });
    fireEvent.pointerDown(on);
    expect(screen.getByRole("button", { name: "Play" })).toBeDefined(); // stopped while held
    vi.setSystemTime(Date.now() + 800);
    fireEvent.pointerUp(on);
    fireEvent.click(on);
    expect(position()).toBe("Card 1 of 9");
    expect(screen.getByRole("button", { name: "Pause" })).toBeDefined(); // going again
  });

  it("turns to the next card on its own", async () => {
    story(wrapped(), { seconds: 0.2 });
    await waitFor(() => expect(position()).toBe("Card 2 of 9"), { timeout: 3000 });
  });

  it("leaves out the cards it has nothing for", async () => {
    story(quiet({ likes: 3 }));
    expect(position()).toBe("Card 1 of 3");
    next();
    expect(await screen.findByText("posts you liked.")).toBeDefined();
    expect(await screen.findByText("And 0 comments you wrote.")).toBeDefined();
  });

  it("has a word for a quiet month, and offers the one before", async () => {
    const { onMonth } = story(quiet({ month: "2026-11", is_current_month: false }));
    expect(await screen.findByText("Deniz, here is your month.")).toBeDefined();
    next();
    expect(await screen.findByText("A quiet November.")).toBeDefined();
    expect((await screen.findByRole("link", { name: "Find events" })).getAttribute("href")).toBe("/discover");
    fireEvent.click(await screen.findByRole("button", { name: "See October" }));
    expect(onMonth).toHaveBeenCalledWith("2026-10");
  });

  it("ends with the month in numbers, and can start again or show another month", async () => {
    const { onMonth } = story(wrapped());
    for (let card = 1; card < 9; card++) next();
    expect((await screen.findByRole("link", { name: "Open calendar" })).getAttribute("href")).toBe("/calendar");
    fireEvent.click(await screen.findByRole("button", { name: "See November" }));
    expect(onMonth).toHaveBeenCalledWith("2026-11");
    fireEvent.click(screen.getByRole("button", { name: "Watch again" }));
    expect(position()).toBe("Card 1 of 9");
  });

  it("offers this month again at the end of an earlier one", async () => {
    const { onMonth } = story(wrapped({ month: "2026-11", is_current_month: false }));
    for (let card = 1; card < 9; card++) next();
    expect(await screen.findByText("See you next month.")).toBeDefined();
    fireEvent.click(await screen.findByRole("button", { name: "See this month" }));
    expect(onMonth).toHaveBeenCalledWith("2026-12");
  });
});

describe("the Wrapped page", () => {
  it("loads the month and shows it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ wrapped: wrapped() })),
    );
    render(<WrappedPage />);
    expect(screen.getByText("Wrapping up your month…")).toBeDefined();
    expect(await screen.findByText("Deniz, here is your month so far.")).toBeDefined();
  });

  it("can be tried again when the month did not load, or left", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(json({ error: "" }, 500))
        .mockResolvedValueOnce(json({ wrapped: wrapped() })),
    );
    await act(async () => void render(<WrappedPage />));
    expect(await screen.findByText("Could not load your month")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(router.push).toHaveBeenCalledWith("/home");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Deniz, here is your month so far.")).toBeDefined();
  });

  it("loads another month when asked", async () => {
    const fetch = vi.fn(async (url: string) => json({ wrapped: url.includes("2026-11") ? quiet({ month: "2026-11", is_current_month: false }) : wrapped() }));
    vi.stubGlobal("fetch", fetch);
    render(<WrappedPage />);
    await screen.findByText("Deniz, here is your month so far.");
    for (let card = 1; card < 9; card++) next();
    fireEvent.click(await screen.findByRole("button", { name: "See November" }));
    expect(await screen.findByText("Deniz, here is your month.")).toBeDefined();
    expect(fetch.mock.calls.at(-1)?.[0]).toBe("http://api.test/api/users/me/wrapped?month=2026-11");
  });
});

describe("the way in from Home", () => {
  const withClubs = () =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => (url.endsWith("/users/me/clubs") ? json({ memberships: [], following: [], pending_requests: [] }) : noPosts())),
    );

  it("names this month and opens Wrapped", () => {
    render(<WrappedBanner />);
    expect(screen.getByRole("link", { name: /Your December Wrapped/ }).getAttribute("href")).toBe("/wrapped");
  });

  it("is on Home for students", async () => {
    withClubs();
    render(<HomePage />);
    expect(await screen.findByText("Your feed is empty")).toBeDefined();
    expect(screen.getByRole("link", { name: /Your December Wrapped/ })).toBeDefined();
  });

  it("is not on Home for the administrator, who goes to no events", async () => {
    logIn(true);
    withClubs();
    render(<HomePage />);
    expect(await screen.findByText("Your feed is empty")).toBeDefined();
    expect(screen.queryByRole("link", { name: /Wrapped/ })).toBeNull();
  });
});
