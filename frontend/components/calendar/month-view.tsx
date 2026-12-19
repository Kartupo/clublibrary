"use client";

import { useMemo, useState } from "react";

import { BigMonth } from "@/components/calendar/big-month";
import { CalendarCard } from "@/components/calendar/calendar-card";
import { CalendarFilters, NO_FILTER, passes, type CalendarFilter } from "@/components/calendar/calendar-filters";
import { dayKeyOf, formatDayHeading, shiftMonth } from "@/lib/dates";
import type { CalendarEvent } from "@/lib/events";
import { card } from "@/lib/styles";
import { cn } from "@/lib/utils";

// The calendar's "Month" view, on a computer: a large month with each day's events as labels in the
// colour of their type, and the chosen day's events in a column beside it, then the next days.
// Filters: all events or only those the user is going to, and the event types.
export function MonthView({ events, today, selected, onSelect }: { events: CalendarEvent[]; today: string; selected: string; onSelect: (day: string) => void }) {
  const [filter, setFilter] = useState<CalendarFilter>(NO_FILTER);

  const byDay = useMemo(() => {
    const days = new Map<string, CalendarEvent[]>();
    for (const event of events.filter((event) => passes(filter, event))) {
      const day = dayKeyOf(event.starts_at);
      if (day) days.set(day, [...(days.get(day) ?? []), event]);
    }
    return days;
  }, [events, filter]);

  // The arrows lead to the first day of that month, or to today when it is in there
  function step(by: -1 | 1) {
    const first = shiftMonth(selected, by);
    onSelect(first > today ? first : today);
  }
  const onDay = byDay.get(selected) ?? [];
  const after = [...byDay].filter(([day]) => day > selected).sort(([a], [b]) => (a < b ? -1 : 1));

  return (
    <div className="flex flex-col gap-5">
      <CalendarFilters filter={filter} onChange={setFilter} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label="Month" className={cn(card, "p-5")}>
          <BigMonth selected={selected} today={today} byDay={byDay} onSelect={onSelect} onStep={step} chips={2} />
        </section>
        <aside aria-live="polite" className={cn(card, "flex flex-col gap-4 p-5 xl:sticky xl:top-8")}>
          <DayList title={selected === today ? `Today, ${formatDayHeading(selected)}` : formatDayHeading(selected)} events={onDay} />
          {after.length > 0 ? (
            <div className="border-t border-hairline pt-4">
              <h2 className="mb-3 font-display text-[15px] tracking-[-0.02em]">Next up</h2>
              <div className="flex flex-col gap-3">
                {after.slice(0, 2).map(([day, list]) => (
                  <DayList key={day} title={formatDayHeading(day)} events={list} small />
                ))}
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function DayList({ title, events, small = false }: { title: string; events: CalendarEvent[]; small?: boolean }) {
  return (
    <section aria-label={title} className="min-w-0">
      <h3 className={cn("mb-2 font-bold", small && "text-sm text-muted-foreground")}>{title}</h3>
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">No events on this day.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {events.map((event) => (
            <li key={event.id}>
              <CalendarCard event={event} compact />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
