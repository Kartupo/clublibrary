import { CalendarPlus, Check, Lock, MapPin } from "lucide-react";
import Link from "next/link";

import { ClubBadge } from "@/components/profile/club-badge";
import { googleCalendarUrl } from "@/lib/calendar-links";
import { eventTimes } from "@/lib/dates";
import { EVENT_TYPE, EVENT_TYPE_COLOR } from "@/lib/display";
import type { CalendarEvent } from "@/lib/events";
import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

// One event under its day in the calendar: a stripe in the colour of its type, the time, the title,
// the club with its logo, the place, and a button that adds it to Google Calendar. The whole card
// opens the event; the Google Calendar button stands above that.
export function CalendarCard({ event, compact = false }: { event: CalendarEvent; compact?: boolean }) {
  const color = EVENT_TYPE_COLOR[event.event_type] ?? EVENT_TYPE_COLOR.social;
  const times = eventTimes(event.starts_at, event.ends_at);
  const google = googleCalendarUrl(event);
  const going = event.highlighted;

  return (
    <div
      className={cn(
        "group relative flex min-w-0 gap-3.5 overflow-hidden rounded-[14px] border bg-card py-3 pr-3 pl-4 transition-shadow hover:shadow-card",
        going ? "border-transparent shadow-card" : "border-hairline",
      )}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-[5px]" style={{ background: color }} />

      <span className={cn("w-[52px] shrink-0 pt-0.5 text-sm leading-tight", compact && "w-[46px]")}>
        <span className="block font-bold">{times?.start ?? "–"}</span>
        {times?.end ? <span className="block text-[13px] text-muted-foreground">{times.end}</span> : null}
      </span>

      <span className="min-w-0 flex-1">
        <Link href={`/events/${event.id}`} className={cn("block font-bold break-words after:absolute after:inset-0 after:content-[''] group-hover:underline", focusRing)}>
          {event.title}
        </Link>
        <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <ClubBadge club={event.club} size={18} />
          <span className="truncate">{event.club.name}</span>
        </span>
        {!compact || event.location ? (
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
            <MapPin className="size-[15px] shrink-0" strokeWidth={1.8} aria-hidden />
            <span className="truncate">{[times?.until && `until ${times.until}`, event.location].filter(Boolean).join(" · ")}</span>
          </span>
        ) : null}
        <span className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="rounded-md px-1.5 py-0.5 text-[11.5px] font-bold" style={{ color, background: `${color}14` }}>
            {EVENT_TYPE[event.event_type] ?? event.event_type}
          </span>
          {event.visibility === "members" ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-wash px-1.5 py-0.5 text-[11.5px] font-bold">
              <Lock className="size-3" aria-hidden /> Members only
            </span>
          ) : null}
          {going ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-accent px-1.5 py-0.5 text-[11.5px] font-bold text-accent-foreground">
              <Check className="size-3" strokeWidth={3} aria-hidden /> Going
            </span>
          ) : null}
          {google ? (
            <a
              href={google}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "relative z-10 ml-auto inline-flex h-7 items-center gap-1.5 rounded-lg border border-hairline bg-card px-2 text-[12px] font-bold text-primary hover:bg-background",
                focusRing,
              )}
            >
              <CalendarPlus className="size-3.5" aria-hidden />
              {compact ? "Google Calendar" : "Add to Google Calendar"}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : null}
        </span>
      </span>
    </div>
  );
}
