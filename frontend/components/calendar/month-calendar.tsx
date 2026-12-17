"use client";

import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";

import { keyToDate, monthTitle, shiftDay, spokenDay, weekOf, weeksOfMonth } from "@/lib/dates";
import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

export type DayMark = { count: number; going: boolean };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

const arrow = cn("grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-hairline bg-card hover:bg-background disabled:cursor-default disabled:opacity-40 lg:size-10", focusRing);

// A month with a dot under each day that has events, terracotta when the user goes to one (FR-61).
// Only the chosen day is a stop for the Tab key; from there the arrow keys choose another day.
// With `onToggle` it shows one week, and its title opens the whole month (phones, as in the app).
export function MonthCalendar({
  selected,
  today,
  marks,
  onSelect,
  onStep,
  wholeMonth = true,
  onToggle,
}: {
  selected: string; // the month and the week shown are those of this day
  today: string; // days before it have no events and cannot be chosen
  marks: Map<string, DayMark>;
  onSelect: (day: string, byKey: boolean) => void;
  onStep: (by: -1 | 1) => void; // the arrows at the top: one month, or one week
  wholeMonth?: boolean;
  onToggle?: () => void;
}) {
  const date = keyToDate(selected);
  const title = monthTitle(date.getFullYear(), date.getMonth());
  const weeks = wholeMonth ? weeksOfMonth(selected) : [weekOf(selected)];
  const unit = wholeMonth ? "month" : "week";
  const first = wholeMonth ? `${selected.slice(0, 7)}-01` : weeks[0][0];

  // The keys move the focus with the chosen day
  const chosen = useRef<HTMLButtonElement>(null);
  const byKey = useRef(false);
  useEffect(() => {
    if (byKey.current) chosen.current?.focus();
    byKey.current = false;
  }, [selected]);
  function handleKey(event: KeyboardEvent) {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = shiftDay(selected, step);
    if (next < today) return;
    byKey.current = true;
    onSelect(next, true);
  }

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        {onToggle ? (
          <button
            type="button"
            aria-expanded={wholeMonth}
            aria-label={`${title}, the whole month`}
            onClick={onToggle}
            className={cn("flex h-11 min-w-0 flex-1 cursor-pointer items-center gap-1 rounded-xl font-display text-lg tracking-[-0.02em]", focusRing)}
          >
            {title}
            {wholeMonth ? <ChevronUp className="size-5 text-muted-foreground" aria-hidden /> : <ChevronDown className="size-5 text-muted-foreground" aria-hidden />}
          </button>
        ) : (
          <h2 className="min-w-0 flex-1 font-display text-lg tracking-[-0.02em]">{title}</h2>
        )}
        <button type="button" aria-label={`Previous ${unit}`} disabled={first <= today} onClick={() => onStep(-1)} className={arrow}>
          <ChevronLeft className="size-[18px]" aria-hidden />
        </button>
        <button type="button" aria-label={`Next ${unit}`} onClick={() => onStep(1)} className={arrow}>
          <ChevronRight className="size-[18px]" aria-hidden />
        </button>
      </div>

      <div aria-hidden className="grid grid-cols-7 text-center text-xs font-semibold text-muted-foreground">
        {WEEKDAYS.map((name) => (
          <span key={name} className="py-1">
            {name}
          </span>
        ))}
      </div>
      <div role="group" aria-label={`Days of ${title}`} onKeyDown={handleKey} className="grid grid-cols-7">
        {weeks.flat().map((day) => {
          const mark = marks.get(day);
          const isSelected = day === selected;
          const past = day < today;
          const says = [spokenDay(day), day === today ? "today" : "", mark ? `${mark.count} ${mark.count === 1 ? "event" : "events"}` : "", mark?.going ? "you are going" : ""];
          return (
            <button
              key={day}
              ref={isSelected ? chosen : undefined}
              type="button"
              disabled={past}
              tabIndex={isSelected ? 0 : -1}
              aria-pressed={isSelected}
              aria-label={says.filter(Boolean).join(", ")}
              onClick={() => onSelect(day, false)}
              className={cn("group flex h-12 cursor-pointer flex-col items-center gap-0.5 rounded-xl pt-1 disabled:cursor-default lg:h-[42px] lg:pt-0.5", focusRing)}
            >
              <span
                className={cn(
                  "grid size-8 place-items-center rounded-full text-sm font-medium group-enabled:group-hover:bg-wash lg:size-7",
                  (past || day.slice(0, 7) !== selected.slice(0, 7)) && "text-muted-foreground group-enabled:group-hover:text-foreground",
                  day === today && "font-extrabold ring-2 ring-primary ring-inset",
                  isSelected && "bg-primary font-extrabold text-primary-foreground group-enabled:group-hover:bg-primary",
                )}
              >
                {Number(day.slice(8))}
              </span>
              {mark ? <span className={cn("size-[7px] rounded-full", mark.going ? "bg-accent" : "bg-muted-foreground")} /> : null}
            </button>
          );
        })}
      </div>

      {wholeMonth ? (
        <p aria-hidden className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[13px]">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-accent" /> You are going
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-muted-foreground" /> Other events
          </span>
        </p>
      ) : null}
    </div>
  );
}
