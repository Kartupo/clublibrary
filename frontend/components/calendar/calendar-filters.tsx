import { Check } from "lucide-react";

import { EVENT_TYPE, EVENT_TYPE_COLOR } from "@/lib/display";
import type { EventType } from "@/lib/events";
import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

export type CalendarFilter = { goingOnly: boolean; types: Set<EventType> }; // no types: all of them

export const NO_FILTER: CalendarFilter = { goingOnly: false, types: new Set() };

export function passes(filter: CalendarFilter, event: { highlighted: boolean; event_type: EventType }) {
  return (!filter.goingOnly || event.highlighted) && (filter.types.size === 0 || filter.types.has(event.event_type));
}

const TYPES = Object.keys(EVENT_TYPE) as EventType[];

// "All events · I'm going", then one chip per type in its colour, which also explains the colours
export function CalendarFilters({ filter, onChange }: { filter: CalendarFilter; onChange: (filter: CalendarFilter) => void }) {
  const segment = (active: boolean) =>
    cn("h-9 cursor-pointer rounded-[10px] px-3.5 text-sm font-bold", active ? "bg-card shadow-card" : "text-muted-foreground hover:text-foreground", focusRing);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
      <div role="group" aria-label="Which events" className="flex rounded-xl bg-wash p-1">
        <button type="button" aria-pressed={!filter.goingOnly} onClick={() => onChange({ ...filter, goingOnly: false })} className={segment(!filter.goingOnly)}>
          All events
        </button>
        <button type="button" aria-pressed={filter.goingOnly} onClick={() => onChange({ ...filter, goingOnly: true })} className={segment(filter.goingOnly)}>
          I&apos;m going
        </button>
      </div>
      {/* One row that scrolls sideways on phones, so the filters take little height */}
      <div role="group" aria-label="Event types" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] max-sm:w-[calc(100%+2rem)] sm:mx-0 sm:flex-wrap sm:px-0">
        {TYPES.map((type) => {
          const color = EVENT_TYPE_COLOR[type];
          const on = filter.types.has(type);
          return (
            <button
              key={type}
              type="button"
              aria-pressed={on}
              onClick={() => {
                const types = new Set(filter.types);
                if (on) types.delete(type);
                else types.add(type);
                onChange({ ...filter, types });
              }}
              className={cn("inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] font-bold", focusRing)}
              style={on ? { background: color, borderColor: color, color: "#fff" } : { borderColor: `${color}55`, color }}
            >
              {on ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : <span className="size-2.5 rounded-full" style={{ background: color }} />}
              {EVENT_TYPE[type]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
