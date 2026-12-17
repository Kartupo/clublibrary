"use client";

import { CalendarDays, CalendarRange, List } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { MonthCalendar, type DayMark } from "@/components/calendar/month-calendar";
import { MonthView } from "@/components/calendar/month-view";
import { EventRow } from "@/components/event/event-row";
import { usePhonePage } from "@/components/shell-context";
import { barOnPage, PhoneBar } from "@/components/ui/phone-bar";
import { Bone, RowSkeleton } from "@/components/ui/skeleton";
import { EmptyState, Notice, StaleNotice, StateView } from "@/components/ui/states";
import { dayKeyOf, formatDayHeading, shiftDay, shiftMonth, spokenDay, weekOf } from "@/lib/dates";
import { getCalendar, type CalendarEvent } from "@/lib/events";
import { useLeftMessage } from "@/lib/left-message";
import { buttons, card, focusRing } from "@/lib/styles";
import { useAction } from "@/lib/use-action";
import { useMediaQuery } from "@/lib/use-media-query";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

const DAYS_AT_A_TIME = 6; // how many days with events are listed, and added with "Show more days"

// On a computer the calendar is a list of days beside a small month, or a large month ("Month").
// The browser remembers the choice.
type View = "list" | "month";
const VIEWS = [
  { value: "list", label: "List", icon: List },
  { value: "month", label: "Month", icon: CalendarRange },
] as const;
const VIEW_KEY = "clublibrary.calendar_view";
function savedView(): View {
  try {
    return typeof window !== "undefined" && localStorage.getItem(VIEW_KEY) === "month" ? "month" : "list";
  } catch {
    return "list"; // storage blocked
  }
}

// The personal calendar (M-10, FR-60 to FR-62): upcoming events of the user's clubs, public events
// of clubs they follow, and events they are going to. The chosen day comes first, then the next days
// with events. The month stands beside them on a computer; phones show a week above them.
export function CalendarPage() {
  usePhonePage({ bar: false });
  const { session } = useSession();
  const token = session?.token ?? "";
  const { state, reload, retry } = useRemoteData(token ? "calendar" : null, () => getCalendar(token));
  const { feedback, setFeedback } = useAction();
  useLeftMessage(setFeedback); // an event was deleted

  const wide = useMediaQuery("(min-width: 1024px)");
  const today = useToday();
  const [chosen, setChosen] = useState<string | null>(null); // null: today, also when that changes
  const selected = chosen && chosen > today ? chosen : today;
  const [monthOpen, setMonthOpen] = useState(false); // on phones

  // Left open: on another day, and back in the tab, the events may have changed
  const loadedOn = useRef(today);
  useEffect(() => {
    if (loadedOn.current !== today) void reload();
    loadedOn.current = today;
    const look = () => document.visibilityState === "visible" && void reload();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [today, reload]);
  const [shownDays, setShownDays] = useState(DAYS_AT_A_TIME);
  // Only shown on a computer screen, which the page knows after it is drawn, so the server and the
  // browser draw the same first
  const [view, setView] = useState<View>(savedView);
  function pickView(next: View) {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // storage blocked: the choice lasts until the page is left
    }
  }
  const monthView = wide && view === "month";
  const wholeMonth = wide || monthOpen;

  const byDay = useMemo(() => {
    const days = new Map<string, CalendarEvent[]>();
    for (const event of state.status === "ready" ? state.data : []) {
      const day = dayKeyOf(event.starts_at);
      if (day) days.set(day, [...(days.get(day) ?? []), event]);
    }
    return days;
  }, [state]);
  const marks = useMemo(
    () => new Map<string, DayMark>([...byDay].map(([day, list]) => [day, { count: list.length, going: list.some((event) => event.highlighted) }])),
    [byDay],
  );

  // The list starts with the chosen day, so its top must be in view
  function choose(day: string) {
    setChosen(day);
    if (window.scrollY > 0) window.scrollTo({ top: 0 });
  }
  // The arrows lead to the first day of that week or month, or to today when it is in there
  function step(by: -1 | 1) {
    const first = wholeMonth ? shiftMonth(selected, by) : weekOf(shiftDay(selected, 7 * by))[0];
    choose(first > today ? first : today);
  }
  function toToday() {
    setMonthOpen(false);
    choose(today);
  }

  const month = (
    <section aria-label="Choose a day" className={cn(card, "p-4")}>
      <MonthCalendar
        selected={selected}
        today={today}
        marks={marks}
        onSelect={(day, byKey) => {
          choose(day);
          if (!byKey) setMonthOpen(false); // on phones, so that the events of the day are in view
        }}
        onStep={step}
        wholeMonth={wholeMonth}
        onToggle={wide ? undefined : () => setMonthOpen((open) => !open)}
      />
    </section>
  );
  const after = [...byDay].filter(([day]) => day > selected).sort(([a], [b]) => (a < b ? -1 : 1));
  const onDay = byDay.get(selected) ?? [];

  return (
    <div>
      <PhoneBar
        className={barOnPage}
        title="Calendar"
        end={
          <button type="button" onClick={toToday} className={cn(buttons.outline, "px-3")}>
            Today
          </button>
        }
      />
      <div className="mb-5 flex items-center justify-between gap-3 max-lg:hidden">
        <h1 className="font-display text-[28px] leading-tight tracking-[-0.02em]">Calendar</h1>
        <div className="flex items-center gap-3">
          {wide ? (
            <div role="group" aria-label="View" className="flex rounded-xl bg-wash p-1">
              {VIEWS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={view === value}
                  onClick={() => pickView(value)}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] px-3 text-sm font-bold",
                    view === value ? "bg-card shadow-card" : "text-muted-foreground hover:text-foreground",
                    focusRing,
                  )}
                >
                  <Icon className="size-4" aria-hidden /> {label}
                </button>
              ))}
            </div>
          ) : null}
          <button type="button" onClick={toToday} className={buttons.outline}>
            Today
          </button>
        </div>
      </div>
      <Notice feedback={feedback} className="mb-5" />
      {state.status === "ready" ? <StaleNotice state={state} onRetry={reload} className="mb-5" /> : null}

      {monthView && state.status === "ready" && state.data.length > 0 ? (
        <MonthView events={state.data} today={today} selected={selected} onSelect={choose} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_312px]">
          {wide ? null : month}
          {state.status !== "ready" ? (
            <StateView
              state={state}
              onRetry={retry}
              loadingLabel="Loading your calendar"
              failedTitle="Could not load your calendar"
              missingTitle="You have no calendar"
              skeleton={<DaysSkeleton />}
            />
          ) : state.data.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Your calendar is empty"
              message="Upcoming events of the clubs you join or follow, and events you are going to, show up here."
              action={
                <Link href="/discover?tab=events" className={buttons.primary}>
                  Discover events
                </Link>
              }
            />
          ) : (
            <div className="flex min-w-0 flex-col gap-5">
              <section aria-live="polite" aria-labelledby="chosen-day">
                <h2 id="chosen-day" className="mb-2 font-bold">
                  {selected === today ? `Today, ${formatDayHeading(selected)}` : formatDayHeading(selected)}
                </h2>
                {onDay.length === 0 ? <p className="text-sm text-muted-foreground">No events on this day.</p> : <Events events={onDay} />}
              </section>
              {after.length > 0 ? <h2 className="-mb-2 font-display text-[17px] tracking-[-0.02em]">Coming up</h2> : null}
              {after.slice(0, shownDays).map(([day, events]) => (
                <section key={day} aria-label={spokenDay(day)}>
                  <h3 className="mb-2 font-bold">{formatDayHeading(day)}</h3>
                  <Events events={events} />
                </section>
              ))}
              {after.length > shownDays ? (
                <button type="button" onClick={() => setShownDays((days) => days + DAYS_AT_A_TIME)} className={cn(buttons.outline, "self-center")}>
                  Show more days
                </button>
              ) : null}
            </div>
          )}
          {wide ? <div className="sticky top-8">{month}</div> : null}
        </div>
      )}
    </div>
  );
}

function Events({ events }: { events: CalendarEvent[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {events.map((event) => (
        <li key={event.id}>
          <EventRow event={event} clubName={event.club.name} going={event.highlighted} underDay />
        </li>
      ))}
    </ul>
  );
}

function DaysSkeleton() {
  return (
    <div className="flex flex-col gap-2.5">
      <Bone className="mb-1 h-5 w-32" />
      <RowSkeleton />
      <RowSkeleton />
      <RowSkeleton />
    </div>
  );
}
