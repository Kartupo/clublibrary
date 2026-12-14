import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { eventDateBox, eventTimes, formatEventSchedule } from "@/lib/dates";
import { EVENT_TYPE } from "@/lib/display";
import type { EventType } from "@/lib/events";
import { focusRing, row } from "@/lib/styles";
import { cn } from "@/lib/utils";

type Props = {
  event: {
    id: number;
    title: string;
    event_type: EventType;
    starts_at: string;
    ends_at?: string | null;
    location?: string | null;
    visibility: "public" | "members";
  };
  clubName: string;
  going?: boolean; // the viewer answered going (FR-61)
  // Under a title with its day (calendar): the box shows the time, and the date is not said again
  underDay?: boolean;
};

// One event in a list, which opens its page: a box with the date or the time, the title, the club
// and type, and the place. The box turns terracotta, with a "Going" badge, when the viewer goes.
export function EventRow({ event, clubName, going = false, underDay = false }: Props) {
  const box = eventDateBox(event.starts_at);
  const times = underDay ? eventTimes(event.starts_at, event.ends_at) : null;
  // Under its day, only an end on another day is left to say
  const when = times ? times.until && `until ${times.until}` : formatEventSchedule(event.starts_at, event.ends_at);

  return (
    <Link href={`/events/${event.id}`} className={cn(row, "flex items-center gap-x-3.5 gap-y-1.5 p-3 hover:bg-background max-sm:flex-wrap", focusRing)}>
      <span className={cn("grid h-14 w-[58px] shrink-0 place-content-center rounded-xl text-center leading-tight", going ? "bg-accent text-accent-foreground" : "bg-wash")}>
        {times ? (
          <>
            <span className="text-sm font-bold">{times.start}</span>
            {times.end ? (
              <span className="text-xs">
                <span aria-hidden>–</span>
                <span className="sr-only">to </span>
                {times.end}
              </span>
            ) : null}
          </>
        ) : (
          // The full date is in the line beside it
          <span aria-hidden>
            <span className="block font-display text-lg leading-none">{box?.day ?? "–"}</span>
            <span className="text-xs font-bold">{box?.month}</span>
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1 max-sm:min-w-[calc(100%-72px)]">
        <span className="block font-bold break-words">{event.title}</span>
        <span className="block truncate text-[13px] text-muted-foreground">
          {clubName} · {EVENT_TYPE[event.event_type] ?? event.event_type}
        </span>
        <span className="block truncate text-[13px] text-muted-foreground">{[when, event.location].filter(Boolean).join(" · ")}</span>
      </span>
      {going || event.visibility === "members" ? (
        // Beside the text, and on phones under it
        <span className="flex flex-wrap gap-1.5 max-sm:w-full max-sm:pl-[72px] sm:justify-end">
          {event.visibility === "members" ? <Badge>Members only</Badge> : null}
          {going ? <Badge tone="accent">Going</Badge> : null}
        </span>
      ) : null}
    </Link>
  );
}
