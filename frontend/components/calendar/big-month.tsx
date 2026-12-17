"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { eventTimes, keyToDate, monthTitle, spokenDay, weeksOfMonth } from "@/lib/dates";
import { EVENT_TYPE_COLOR } from "@/lib/display";
import type { CalendarEvent } from "@/lib/events";
import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const arrow = cn(
  "grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-hairline bg-card hover:bg-background disabled:cursor-default disabled:opacity-40",
  focusRing,
);

// A large month, like a wall calendar: each day lists its events as small labels in the colour of
// their type, filled when the user is going. A label opens its event; the day's number chooses the
// day. `chips` is how many labels fit in a day before "+2 more".
export function BigMonth({
  selected,
  today,
  byDay,
  onSelect,
  onStep,
  chips = 3,
  dense = false,
}: {
  selected: string;
  today: string;
  byDay: Map<string, CalendarEvent[]>;
  onSelect: (day: string) => void;
  onStep: (by: -1 | 1) => void;
  chips?: number;
  dense?: boolean; // smaller days, for a month that shares the width with a list
}) {
  const date = keyToDate(selected);
  const title = monthTitle(date.getFullYear(), date.getMonth());
  const weeks = weeksOfMonth(selected);
  const month = selected.slice(0, 7);

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="min-w-0 flex-1 font-display text-xl tracking-[-0.02em]">{title}</h2>
        <button type="button" aria-label="Previous month" disabled={`${month}-01` <= today} onClick={() => onStep(-1)} className={arrow}>
          <ChevronLeft className="size-[18px]" aria-hidden />
        </button>
        <button type="button" aria-label="Next month" onClick={() => onStep(1)} className={arrow}>
          <ChevronRight className="size-[18px]" aria-hidden />
        </button>
      </div>

      <div className="overflow-hidden rounded-[14px] border border-hairline">
        <div aria-hidden className="grid grid-cols-7 border-b border-hairline bg-background text-center text-xs font-bold text-muted-foreground">
          {WEEKDAYS.map((name) => (
            <span key={name} className="py-2">
              {name}
            </span>
          ))}
        </div>
        <div role="group" aria-label={`Days of ${title}`} className="grid grid-cols-7">
          {weeks.flat().map((day, index) => {
            const events = byDay.get(day) ?? [];
            const outside = day.slice(0, 7) !== month;
            const past = day < today;
            const isToday = day === today;
            const isSelected = day === selected;
            const shown = events.slice(0, chips);
            const more = events.length - shown.length;
            return (
              <div
                key={day}
                onClick={past ? undefined : () => onSelect(day)}
                className={cn(
                  "relative flex min-w-0 flex-col gap-1 border-hairline p-1.5",
                  dense ? "min-h-[92px]" : "min-h-[118px]",
                  index % 7 !== 0 && "border-l",
                  index >= 7 && "border-t",
                  past || outside ? "bg-background/70" : "bg-card",
                  !past && "cursor-pointer hover:bg-wash/60",
                  isSelected && "bg-wash/70 ring-2 ring-primary ring-inset",
                )}
              >
                <button
                  type="button"
                  disabled={past}
                  aria-pressed={isSelected}
                  aria-label={[spokenDay(day), isToday ? "today" : "", events.length ? `${events.length} ${events.length === 1 ? "event" : "events"}` : ""]
                    .filter(Boolean)
                    .join(", ")}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(day);
                  }}
                  className={cn(
                    "grid size-7 cursor-pointer place-items-center self-start rounded-full text-[13px] font-semibold disabled:cursor-default",
                    (past || outside) && "text-muted-foreground",
                    isToday && "bg-primary font-extrabold text-primary-foreground",
                    focusRing,
                  )}
                >
                  {Number(day.slice(8))}
                </button>
                {shown.map((event) => {
                  const color = EVENT_TYPE_COLOR[event.event_type] ?? EVENT_TYPE_COLOR.social;
                  const going = event.highlighted;
                  return (
                    <Link
                      key={event.id}
                      href={`/events/${event.id}`}
                      onClick={(e) => e.stopPropagation()}
                      title={event.title}
                      className={cn("flex min-w-0 items-center gap-1 rounded-md px-1.5 py-[3px] text-[11.5px] leading-tight font-semibold hover:opacity-85", focusRing)}
                      style={
                        going
                          ? { background: color, color: "#fff" }
                          : {
                              background: `${color}17`,
                              color,
                              boxShadow: `inset 2px 0 0 ${color}`,
                            }
                      }
                    >
                      {dense ? null : <span className="shrink-0 font-bold tabular-nums">{eventTimes(event.starts_at)?.start}</span>}
                      <span className="truncate">{event.title}</span>
                    </Link>
                  );
                })}
                {more > 0 ? <span className="px-1.5 text-[11.5px] font-bold text-muted-foreground">+{more} more</span> : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
