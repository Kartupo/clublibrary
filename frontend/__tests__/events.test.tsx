import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CalendarPage } from "@/components/calendar/calendar-page";
import { EventForm } from "@/components/event/event-form";
import { EventPage } from "@/components/event/event-page";
import type { EventDetail } from "@/lib/events";
import { saveSession } from "@/lib/session";

import { club, json, onComputer } from "./helpers";

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/events/5" }));

const NOW = new Date("2026-12-14T09:00:00Z"); // Monday, 12:00 in Istanbul
const logIn = (isAdmin = false) =>
  saveSession({ token: "t", user: { id: 9, email: "a@itu.edu.tr", name: "Deniz Arslan", verified: true, is_admin: isAdmin, department: null, study_year: null, interests: null, photo_url: null, club_visibility: "hidden", created_at: null } });
const button = (name: string | RegExp) => screen.queryByRole("button", { name });

const event = (changes: Partial<EventDetail> = {}): EventDetail => ({
  id: 5, club_id: 3, title: "Robot night", description: "Bring a laptop.", event_type: "workshop", starts_at: "2026-12-16T15:00:00Z", ends_at: "2026-12-16T17:00:00Z",
  location: "EEB, room 3", visibility: "public", club, my_rsvp: null, rsvp_counts: { going: 1, not_going: 0 },
  going: [{ user_id: 2, name: "Ece Yalçın", photo_url: null, department: null, study_year: null, responded_at: null }], not_going: [], ...changes,
});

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
const bodyOf = (mock: ReturnType<typeof server>, method: string) => JSON.parse(String(mock.mock.calls.find(([, init]) => init?.method === method)?.[1]?.body));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
  logIn();
});

describe("an event (FR-54 to FR-59)", () => {
  const show = async (first: EventDetail, role = "student", more: Record<string, unknown> = {}) => {
    const mock = server({ "GET /events/5": { event: first }, "GET /clubs/3/my-role": { role }, ...more });
    render(<EventPage id={5} />);
    await screen.findByRole("heading", { level: 1, name: "Robot night" });
    return mock;
  };

  it("takes an answer, with the new count and what happens next", async () => {
    let answers = 0;
    const mock = await show(event(), "student", {
      "GET /events/5": () => json({ event: answers++ ? event({ my_rsvp: "going", rsvp_counts: { going: 2, not_going: 0 } }) : event() }),
      "PUT /events/5/rsvp": { rsvp_counts: { going: 2, not_going: 0 } },
    });
    expect(screen.getByText("Wed 16 Dec, 18:00–20:00")).toBeDefined();
    expect(screen.getByText("Answers close when the event starts.")).toBeDefined();
    fireEvent.click(button("Going")!);
    expect(await screen.findByText("You are going. It is highlighted in your calendar.")).toBeDefined();
    expect(bodyOf(mock, "PUT")).toEqual({ response: "going" });
    expect(button("Going")?.getAttribute("aria-pressed")).toBe("true");
    expect(button("Going 2")).not.toBeNull();
  });

  it("keeps the old answer when the server refuses", async () => {
    await show(event({ my_rsvp: "not_going" }), "student", { "PUT /events/5/rsvp": () => json({ error: "RSVPs are closed once the event has started." }, 400) });
    fireEvent.click(button("Going")!);
    expect((await screen.findByRole("alert")).textContent).toBe("RSVPs are closed once the event has started.");
    expect(button("Not going")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("closes the answers at the start, also while the page is open", async () => {
    await show(event({ starts_at: "2026-12-14T09:00:10Z", ends_at: null, my_rsvp: "going" }), "manager");
    expect(button("Going")).not.toBeNull();
    await act(async () => void vi.advanceTimersByTime(11_000));
    await act(async () => void vi.advanceTimersByTime(2));
    expect(button("Going")).toBeNull();
    expect(screen.getByText("Answers closed when the event started.")).toBeDefined();
    fireEvent.click(button("Event options")!);
    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent?.trim())).toEqual(["Delete event"]); // a started event cannot be edited
  });

  it("shows who is coming, and an administrator no question (FR-40, FR-59)", async () => {
    logIn(true);
    await show(event());
    expect(screen.queryByText("Are you going?")).toBeNull();
    expect(button("Event options")).toBeNull();
    fireEvent.click(button("Going 1")!);
    expect(screen.getByRole("link", { name: /Ece Yalçın/ }).getAttribute("href")).toBe("/users/2");
    expect(button("Not going 0")?.hasAttribute("disabled")).toBe(true);
  });

  it("tells a member-only event from a missing one (FR-55)", async () => {
    server({ "GET /events/5": () => json({ error: "This event is only visible to members of the club." }, 403) });
    render(<EventPage id={5} />);
    expect(await screen.findByText("You cannot see this")).toBeDefined();
    expect(screen.getByText("This event is only visible to members of the club.")).toBeDefined();
  });
});

describe("the calendar (FR-60 to FR-62)", () => {
  const upcoming = (id: number, starts_at: string, highlighted = false) => ({ ...event(), id, title: `Event ${id}`, starts_at, ends_at: null, highlighted });
  const days = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
  const dates = () => screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);

  it("lists today and the next days, and jumps to a chosen one", async () => {
    onComputer();
    server({ "GET /calendar": { events: [upcoming(1, "2026-12-16T15:00:00Z", true), upcoming(2, "2026-12-16T22:30:00Z"), upcoming(3, "2027-01-04T15:00:00Z")] } });
    render(<CalendarPage />);
    expect(await screen.findByText("No events on this day.")).toBeDefined();
    // 22:30 UTC is already the next day in Istanbul
    expect(days()).toEqual(["Today, Mon 14 Dec", "Coming up", "December 2026"]);
    expect(dates()).toEqual(["Wed 16 Dec", "Thu 17 Dec", "Mon 4 Jan 2027"]);
    const sixteenth = screen.getByRole("button", { name: "Wednesday 16 December 2026, 1 event, you are going" });
    fireEvent.click(sixteenth);
    expect([days()[0], dates()[0]]).toEqual(["Wed 16 Dec", "Thu 17 Dec"]);
    fireEvent.keyDown(sixteenth, { key: "ArrowRight" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Thursday 17 December 2026, 1 event" }));
    fireEvent.click(button("Next month")!);
    expect(days()[0]).toBe("Fri 1 Jan 2027");
    fireEvent.click(button("Previous month")!);
    expect(days()[0]).toBe("Today, Mon 14 Dec");
    expect(button("Previous month")?.hasAttribute("disabled")).toBe(true);
    expect(button(/^Sunday 13 December/)?.hasAttribute("disabled")).toBe(true);
  });

  it("shows a week on phones, and the month after a press on its title", async () => {
    server({ "GET /calendar": { events: [upcoming(1, "2026-12-16T15:00:00Z")] } });
    render(<CalendarPage />);
    await screen.findByText("Coming up");
    const shown = () => within(screen.getByRole("group", { name: "Days of December 2026" })).getAllByRole("button").length;
    expect(shown()).toBe(7);
    fireEvent.click(button("December 2026, the whole month")!);
    expect(shown()).toBe(35);
    fireEvent.click(button(/^Wednesday 16 December/)!); // a pressed day closes it, its events are in view then
    expect(shown()).toBe(7);
    fireEvent.click(button("December 2026, the whole month")!);
    fireEvent.keyDown(button(/^Wednesday 16 December/)!, { key: "ArrowRight" }); // the arrow keys go on in it
    expect(shown()).toBe(35);
    fireEvent.click(button("Next month")!);
    fireEvent.click(screen.getAllByRole("button", { name: "Today" })[0]);
    expect(shown()).toBe(7);
  });

  it("moves on at midnight when it is left open, and asks for the events again", async () => {
    const mock = server({ "GET /calendar": { events: [upcoming(1, "2026-12-16T15:00:00Z")] } });
    render(<CalendarPage />);
    expect(await screen.findByText("Today, Mon 14 Dec")).toBeDefined();
    await act(async () => void vi.advanceTimersByTime(12 * 60 * 60 * 1000 + 2000)); // it was 12:00
    expect(await screen.findByText("Today, Tue 15 Dec")).toBeDefined();
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it("says what to do when it is empty", async () => {
    server({ "GET /calendar": { events: [] } });
    render(<CalendarPage />);
    expect((await screen.findByRole("link", { name: "Discover events" })).getAttribute("href")).toBe("/discover?tab=events");
  });
});

describe("the event form (FR-51 to FR-53)", () => {
  const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const save = () => act(async () => void fireEvent.submit(document.querySelector("form")!));
  const detail = { ...club, members: [], upcoming_events: [] };

  it("refuses a start in the past and an end before the start", async () => {
    const mock = server({ "GET /clubs/3": { club: { ...detail, my_role: "captain" } } });
    render(<EventForm clubId={3} />);
    await screen.findByLabelText("Title");
    await save();
    for (const text of ["Enter a title", "Choose the type", "Choose the date", "Choose the time", "Enter the place"]) expect(screen.getByText(text)).toBeDefined();
    set("Date", "2026-12-14");
    set("Start", "11:45"); // it is 12:00
    set("End (optional)", "11:30");
    await save();
    expect(screen.getByText("The start must be in the future")).toBeDefined();
    expect(screen.getByText("The end cannot be before the start")).toBeDefined();
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("sends the times as UTC, also for an end on another day", async () => {
    const mock = server({ "GET /clubs/3": { club: { ...detail, my_role: "manager" } }, "POST /clubs/3/events": { event: { id: 8 } } });
    render(<EventForm clubId={3} />);
    await screen.findByLabelText("Title");
    set("Title", " Night hike ");
    set("Type", "social");
    set("Date", "2026-12-18");
    set("Start", "22:00");
    set("End (optional)", "02:00");
    fireEvent.click(button("It ends on another day")!);
    expect((screen.getByLabelText("End date") as HTMLInputElement).value).toBe("2026-12-19");
    set("Date", "2026-12-20"); // the end moves with the start
    for (const typed of ["", "2026-12-02", "2026-12-20"]) set("Date", typed); // typed by hand: the same end
    expect((screen.getByLabelText("End date") as HTMLInputElement).value).toBe("2026-12-21");
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "" } });
    set("Place", "Main gate");
    await save();
    expect(screen.getByText("Choose the date")).toBeDefined();
    set("End date", "2026-12-21");
    await save();
    expect(bodyOf(mock, "POST")).toEqual({
      title: "Night hike", event_type: "social", starts_at: "2026-12-20T19:00:00.000Z", ends_at: "2026-12-20T23:00:00.000Z", location: "Main gate", visibility: "members", description: null,
    });
    expect(router.replace).toHaveBeenCalledWith("/events/8");
  });

  it("is filled for a change, and warns when answers are lost (FR-53)", async () => {
    server({ "GET /events/5": { event: event({ starts_at: "2026-12-16T15:10:00Z" }) }, "GET /clubs/3/my-role": { role: "manager" } });
    render(<EventForm eventId={5} />);
    expect(((await screen.findByLabelText("Title")) as HTMLInputElement).value).toBe("Robot night");
    expect((screen.getByLabelText("Start") as HTMLSelectElement).value).toBe("18:10"); // not one of the quarters
    set("Visible to", "members");
    expect(screen.getByText("Changing to Members only removes the answers of people who are not members.")).toBeDefined();
  });

  it("is only for the Captain and Managers", async () => {
    server({ "GET /clubs/3": { club: { ...detail, my_role: "member" } } });
    render(<EventForm clubId={3} />);
    expect(await screen.findByText("Only the Captain and Managers of Robotics Club can manage its events.")).toBeDefined();
    await waitFor(() => expect(document.querySelector("form")).toBeNull());
  });
});
