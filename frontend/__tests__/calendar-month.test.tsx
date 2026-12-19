import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BigMonth } from "@/components/calendar/big-month";
import { CalendarCard } from "@/components/calendar/calendar-card";
import { NO_FILTER, passes } from "@/components/calendar/calendar-filters";
import { CalendarPage } from "@/components/calendar/calendar-page";
import { EventPage } from "@/components/event/event-page";
import { googleCalendarUrl } from "@/lib/calendar-links";
import { EVENT_TYPE, EVENT_TYPE_COLOR } from "@/lib/display";
import type { CalendarEvent, EventDetail, EventType } from "@/lib/events";
import { saveSession } from "@/lib/session";

import { club, json, onComputer } from "./helpers";

const { router } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/calendar",
}));

const NOW = new Date("2026-12-14T09:00:00Z"); // Monday, 12:00 in Istanbul
const logIn = () =>
  saveSession({
    token: "t",
    user: {
      id: 9,
      email: "a@itu.edu.tr",
      name: "Deniz Arslan",
      verified: true,
      is_admin: false,
      department: null,
      study_year: null,
      interests: null,
      photo_url: null,
      club_visibility: "hidden",
      created_at: null,
    },
  });
const button = (name: string | RegExp) => screen.queryByRole("button", { name });

function calendarEvent(changes: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: 1,
    club_id: club.id,
    title: "Robot night",
    description: "Bring a laptop.",
    event_type: "workshop",
    starts_at: "2026-12-16T15:00:00Z", // Wed 16 Dec, 18:00 in Istanbul
    ends_at: "2026-12-16T17:00:00Z",
    location: "EEB, room 3",
    visibility: "public",
    club,
    my_rsvp: null,
    highlighted: false,
    ...changes,
  };
}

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
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
  logIn();
});

describe("the Google Calendar link", () => {
  const params = (url: string | null) => new URL(url!).searchParams;

  it("fills in the event, with its times in UTC", () => {
    const url = googleCalendarUrl(calendarEvent());
    expect(url?.startsWith("https://calendar.google.com/calendar/render?")).toBe(true);
    const p = params(url);
    expect(p.get("action")).toBe("TEMPLATE");
    expect(p.get("text")).toBe("Robot night");
    expect(p.get("dates")).toBe("20261216T150000Z/20261216T170000Z");
    expect(p.get("location")).toBe("EEB, room 3");
    expect(p.get("details")).toBe("Clublibrary · Robotics Club\n\nBring a laptop.");
  });

  it("keeps Turkish letters and signs whole", () => {
    const p = params(
      googleCalendarUrl(
        calendarEvent({
          title: "Gölet Çevresi Kahve & Sürdürülebilirlik",
          location: "İTÜ Gölet Amfi, Ayazağa",
          description: "Şükrü'nün ığdır #1 notu?",
        }),
      ),
    );
    expect(p.get("text")).toBe("Gölet Çevresi Kahve & Sürdürülebilirlik");
    expect(p.get("location")).toBe("İTÜ Gölet Amfi, Ayazağa");
    expect(p.get("details")).toContain("Şükrü'nün ığdır #1 notu?");
  });

  it("gives an event without an end one hour", () => {
    expect(params(googleCalendarUrl(calendarEvent({ ends_at: null }))).get("dates")).toBe("20261216T150000Z/20261216T160000Z");
  });

  it("reads an API time without a zone as UTC, as the rest of the website does", () => {
    expect(
      params(
        googleCalendarUrl(
          calendarEvent({
            starts_at: "2026-12-16T15:00:00",
            ends_at: "2026-12-17T01:30:00",
          }),
        ),
      ).get("dates"),
    ).toBe("20261216T150000Z/20261217T013000Z");
  });

  it("leaves out what the event does not have", () => {
    const p = params(
      googleCalendarUrl({
        title: "Meeting",
        starts_at: "2026-12-16T15:00:00Z",
        location: "",
        description: null,
      }),
    );
    expect(p.has("location")).toBe(false);
    expect(p.has("details")).toBe(false);
  });

  it("is not made for a start that cannot be read", () => {
    expect(googleCalendarUrl(calendarEvent({ starts_at: "" }))).toBeNull();
    expect(googleCalendarUrl(calendarEvent({ starts_at: "not a date" }))).toBeNull();
  });
});

describe("the calendar filters", () => {
  const social = { highlighted: false, event_type: "social" as EventType };
  const goingWorkshop = {
    highlighted: true,
    event_type: "workshop" as EventType,
  };

  it("let everything through when nothing is chosen", () => {
    expect(passes(NO_FILTER, social)).toBe(true);
    expect(passes(NO_FILTER, goingWorkshop)).toBe(true);
  });

  it("keep only the events the user is going to", () => {
    const filter = { goingOnly: true, types: new Set<EventType>() };
    expect(passes(filter, social)).toBe(false);
    expect(passes(filter, goingWorkshop)).toBe(true);
  });

  it("keep only the chosen types, and both rules together", () => {
    expect(passes({ goingOnly: false, types: new Set<EventType>(["social", "lecture"]) }, social)).toBe(true);
    expect(passes({ goingOnly: false, types: new Set<EventType>(["social", "lecture"]) }, goingWorkshop)).toBe(false);
    expect(passes({ goingOnly: true, types: new Set<EventType>(["social"]) }, social)).toBe(false);
    expect(passes({ goingOnly: true, types: new Set<EventType>(["workshop"]) }, goingWorkshop)).toBe(true);
  });

  it("have a colour and a name for every event type, all different", () => {
    const types = Object.keys(EVENT_TYPE) as EventType[];
    expect(Object.keys(EVENT_TYPE_COLOR).sort()).toEqual([...types].sort());
    expect(new Set(types.map((type) => EVENT_TYPE_COLOR[type])).size).toBe(types.length);
    for (const type of types) expect(EVENT_TYPE_COLOR[type]).toMatch(/^#[0-9A-F]{6}$/i);
  });
});

describe("an event card in the calendar", () => {
  it("shows the time, title, club, place and type, and opens the event", () => {
    render(<CalendarCard event={calendarEvent()} />);
    expect(screen.getByText("18:00")).toBeDefined();
    expect(screen.getByText("20:00")).toBeDefined();
    expect(screen.getByRole("link", { name: "Robot night" }).getAttribute("href")).toBe("/events/1");
    expect(screen.getByText("Robotics Club")).toBeDefined();
    expect(screen.getByText("EEB, room 3")).toBeDefined();
    expect(screen.getByText("Workshop")).toBeDefined();
    expect(screen.queryByText("Going")).toBeNull();
    expect(screen.queryByText("Members only")).toBeNull();
  });

  it("says when the user is going and when the event is for members", () => {
    render(<CalendarCard event={calendarEvent({ highlighted: true, visibility: "members" })} />);
    expect(screen.getByText("Going")).toBeDefined();
    expect(screen.getByText("Members only")).toBeDefined();
  });

  it("adds the event to Google Calendar in a new tab", () => {
    render(<CalendarCard event={calendarEvent()} />);
    const link = screen.getByRole("link", { name: /Add to Google Calendar/ });
    expect(link.getAttribute("href")).toBe(googleCalendarUrl(calendarEvent()));
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.textContent).toContain("(opens in a new tab)");
  });

  it("is shorter in a narrow column", () => {
    render(<CalendarCard event={calendarEvent()} compact />);
    expect(screen.getByRole("link", { name: /Google Calendar/ }).textContent).toBe("Google Calendar (opens in a new tab)");
  });

  it("says when an event ends on another day", () => {
    render(<CalendarCard event={calendarEvent({ ends_at: "2026-12-17T23:00:00Z" })} />);
    expect(screen.getByText("until Fri 18 Dec, 02:00 · EEB, room 3")).toBeDefined();
  });
});

describe("the large month", () => {
  const byDay = (events: CalendarEvent[]) => {
    const days = new Map<string, CalendarEvent[]>();
    for (const event of events) days.set("2026-12-16", [...(days.get("2026-12-16") ?? []), event]);
    return days;
  };
  const draw = (events: CalendarEvent[], props: Partial<Parameters<typeof BigMonth>[0]> = {}) => {
    const onSelect = vi.fn();
    const onStep = vi.fn();
    render(<BigMonth selected="2026-12-14" today="2026-12-14" byDay={byDay(events)} onSelect={onSelect} onStep={onStep} {...props} />);
    return { onSelect, onStep };
  };
  const days = () => within(screen.getByRole("group", { name: "Days of December 2026" })).getAllByRole("button");

  it("draws the whole weeks of the month, Monday first", () => {
    draw([]);
    expect(screen.getByRole("heading", { name: "December 2026" })).toBeDefined();
    expect(days()).toHaveLength(35); // 30 Nov to 3 Jan
    expect(days()[0].getAttribute("aria-label")).toBe("Monday 30 November 2026");
    expect(days()[34].getAttribute("aria-label")).toBe("Sunday 3 January 2027");
  });

  it("lists a day's events as labels that open them, filled when the user is going", () => {
    draw([
      calendarEvent({ id: 1, title: "Robot night", highlighted: true }),
      calendarEvent({
        id: 2,
        title: "Jazz",
        event_type: "social",
        starts_at: "2026-12-16T17:00:00Z",
      }),
    ]);
    expect(button("Wednesday 16 December 2026, 2 events")).not.toBeNull();
    const robot = screen.getByRole("link", { name: /Robot night/ });
    expect(robot.getAttribute("href")).toBe("/events/1");
    expect(robot.textContent).toBe("18:00Robot night");
    expect(robot.style.color).toBe("rgb(255, 255, 255)"); // filled: white on the type's colour
    const jazz = screen.getByRole("link", { name: /Jazz/ });
    expect(jazz.style.color).toBe("rgb(154, 69, 36)"); // not going: the type's colour on a light wash
  });

  it("shows how many more events a full day has", () => {
    draw(
      [1, 2, 3, 4].map((id) => calendarEvent({ id, title: `Event ${id}` })),
      { chips: 2 },
    );
    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(screen.getByText("+2 more")).toBeDefined();
  });

  it("chooses a day with its number or anywhere in it, but not a day that is over", () => {
    const { onSelect } = draw([]);
    fireEvent.click(button("Thursday 17 December 2026")!);
    expect(onSelect).toHaveBeenLastCalledWith("2026-12-17");
    fireEvent.click(button("Friday 18 December 2026")!.parentElement!);
    expect(onSelect).toHaveBeenLastCalledWith("2026-12-18");
    expect(button("Sunday 13 December 2026")?.hasAttribute("disabled")).toBe(true);
    fireEvent.click(button("Sunday 13 December 2026")!.parentElement!);
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(button("Monday 14 December 2026, today")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("does not choose the day when a label is pressed", () => {
    const { onSelect } = draw([calendarEvent()]);
    fireEvent.click(screen.getByRole("link", { name: /Robot night/ }));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("goes to the next month, and not back before this one", () => {
    const { onStep } = draw([]);
    expect(button("Previous month")?.hasAttribute("disabled")).toBe(true);
    fireEvent.click(button("Next month")!);
    expect(onStep).toHaveBeenCalledWith(1);
  });
});

describe("the calendar's List and Month views", () => {
  const events = [
    calendarEvent({ id: 1, title: "Robot night", highlighted: true }),
    calendarEvent({
      id: 2,
      title: "Jazz evening",
      event_type: "social",
      starts_at: "2026-12-16T17:00:00Z",
      ends_at: null,
    }),
    calendarEvent({
      id: 3,
      title: "Pitch talk",
      event_type: "lecture",
      starts_at: "2026-12-18T15:00:00Z",
      ends_at: null,
    }),
    calendarEvent({
      id: 4,
      title: "New year meeting",
      event_type: "meeting",
      starts_at: "2027-01-05T15:00:00Z",
      ends_at: null,
      highlighted: true,
    }),
  ];
  const open = async () => {
    server({ "GET /calendar": { events } });
    render(<CalendarPage />);
    await screen.findByText("Coming up");
  };
  const monthLabels = () =>
    within(screen.getByRole("region", { name: "Month" }))
      .queryAllByRole("link")
      .map((link) => link.getAttribute("href"));

  it("starts with the list, as before, and the month when chosen", async () => {
    onComputer();
    await open();
    expect(button("List")?.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("region", { name: "Month" })).toBeNull();
    fireEvent.click(button("Month")!);
    expect(button("Month")?.getAttribute("aria-pressed")).toBe("true");
    expect(monthLabels()).toEqual(["/events/1", "/events/2", "/events/3"]);
    expect(screen.queryByText("Coming up")).toBeNull();
    expect(screen.getByRole("heading", { name: "Today, Mon 14 Dec" })).toBeDefined();
    expect(screen.getByText("Next up")).toBeDefined();
    fireEvent.click(button("List")!);
    expect(screen.getByText("Coming up")).toBeDefined();
  });

  it("remembers the chosen view in this browser", async () => {
    onComputer();
    server({ "GET /calendar": { events } });
    const first = render(<CalendarPage />);
    await screen.findByText("Coming up");
    fireEvent.click(button("Month")!);
    expect(localStorage.getItem("clublibrary.calendar_view")).toBe("month");
    first.unmount();
    // Opened again later: the month at once
    render(<CalendarPage />);
    expect(await screen.findByRole("region", { name: "Month" })).toBeDefined();
    expect(button("Month")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("filters the month: only the events the user is going to, or some types", async () => {
    onComputer();
    localStorage.setItem("clublibrary.calendar_view", "month");
    server({ "GET /calendar": { events } });
    render(<CalendarPage />);
    await screen.findByRole("region", { name: "Month" });
    fireEvent.click(button("I'm going")!);
    expect(monthLabels()).toEqual(["/events/1"]);
    fireEvent.click(button("All events")!);
    fireEvent.click(button("Lecture / Talk")!);
    expect(button("Lecture / Talk")?.getAttribute("aria-pressed")).toBe("true");
    expect(monthLabels()).toEqual(["/events/3"]);
    fireEvent.click(button("Social")!);
    expect(monthLabels()).toEqual(["/events/2", "/events/3"]);
    fireEvent.click(button("Lecture / Talk")!);
    fireEvent.click(button("Social")!);
    expect(monthLabels()).toHaveLength(3);
  });

  it("shows a chosen day's events beside the month, and the next month", async () => {
    onComputer();
    localStorage.setItem("clublibrary.calendar_view", "month");
    server({ "GET /calendar": { events } });
    render(<CalendarPage />);
    await screen.findByRole("region", { name: "Month" });
    fireEvent.click(button("Wednesday 16 December 2026, 2 events")!);
    const day = screen.getByRole("region", { name: "Wed 16 Dec" });
    expect(within(day).getAllByRole("link", { name: /Robot night|Jazz evening/ })).toHaveLength(2);
    expect(within(day).getAllByRole("link", { name: /Google Calendar/ })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Next month" })[0]);
    expect(screen.getByRole("heading", { name: "January 2027" })).toBeDefined();
    expect(monthLabels()).toEqual(["/events/4"]);
    fireEvent.click(screen.getAllByRole("button", { name: "Today" })[0]);
    expect(screen.getByRole("heading", { name: "December 2026" })).toBeDefined();
  });

  it("keeps the list on phones, whatever was chosen on a computer", async () => {
    localStorage.setItem("clublibrary.calendar_view", "month");
    await open();
    expect(button("Month")).toBeNull();
    expect(screen.queryByRole("region", { name: "Month" })).toBeNull();
  });

  it("still works when the browser blocks storing the choice", async () => {
    onComputer();
    const getItem = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (this: Storage, key: string) {
      if (key === "clublibrary.calendar_view") throw new Error("blocked");
      return getItem.call(this, key);
    });
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === "clublibrary.calendar_view") throw new Error("blocked");
      setItem.call(this, key, value);
    });
    await open();
    expect(button("List")?.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button("Month")!);
    expect(button("Month")?.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("region", { name: "Month" })).toBeDefined();
    vi.restoreAllMocks();
  });
});

describe("the event page's Google Calendar button", () => {
  const event = (changes: Partial<EventDetail> = {}): EventDetail => ({
    ...calendarEvent(),
    rsvp_counts: { going: 0, not_going: 0 },
    going: [],
    not_going: [],
    ...changes,
  });
  const show = async (first: EventDetail) => {
    server({
      "GET /events/1": { event: first },
      "GET /clubs/3/my-role": { role: "student" },
    });
    render(<EventPage id={1} />);
    await screen.findByRole("heading", { level: 1, name: "Robot night" });
  };

  it("adds an event that has not started to Google Calendar", async () => {
    await show(event());
    const link = screen.getByRole("link", { name: /Add to Google Calendar/ });
    expect(link.getAttribute("href")).toBe(googleCalendarUrl(event()));
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("is not offered once the event has started", async () => {
    await show(
      event({
        starts_at: "2026-12-14T08:00:00Z",
        ends_at: "2026-12-14T10:00:00Z",
      }),
    );
    expect(screen.queryByRole("link", { name: /Add to Google Calendar/ })).toBeNull();
  });
});
