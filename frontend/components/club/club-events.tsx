"use client";

import { CalendarDays, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { VisibilityBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import type { ClubEvent } from "@/lib/clubs";
import { eventDateBox, formatEventSchedule } from "@/lib/dates";
import { EVENT_TYPE } from "@/lib/display";
import { card, focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

// Upcoming events of a club, then its past events folded into one row that opens (FR-41).
// A member-only event seen by someone who is not a member shows only its title, type and time (FR-55).
export function ClubEvents({
  events,
  past = [],
  canJoin,
  create,
}: {
  events: ClubEvent[];
  past?: ClubEvent[];
  canJoin: boolean; // the viewer could ask to join: not an administrator, and no request waiting
  create?: ReactNode; // the way to a new event, for the Captain and Managers
}) {
  const [showPast, setShowPast] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      {events.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No upcoming events"
          message={create ? "Plan a meeting, talk, workshop or social event." : "New events of this club will show up here."}
          action={create}
        />
      ) : (
        <EventList events={events} canJoin={canJoin} />
      )}

      {past.length > 0 ? (
        <>
          <button
            type="button"
            aria-expanded={showPast}
            aria-controls="past-events"
            onClick={() => setShowPast((open) => !open)}
            className={cn(card, "flex cursor-pointer items-center justify-between px-5 py-4 text-left font-bold hover:bg-background", focusRing)}
          >
            Past events
            <span className="flex items-center gap-1.5 text-sm font-normal text-muted-foreground">
              {past.length}
              <ChevronRight className={cn("size-4 transition-transform motion-reduce:transition-none", showPast && "rotate-90")} aria-hidden />
            </span>
          </button>
          {showPast ? <EventList id="past-events" events={past} canJoin={canJoin} ended /> : null}
        </>
      ) : null}
    </div>
  );
}

// ended: a past event. Grey title and page-colour fill instead of fading the row, so the
// text keeps its contrast; the year is said too, because it can be an earlier one.
function EventList({ events, canJoin, ended = false, id }: { events: ClubEvent[]; canJoin: boolean; ended?: boolean; id?: string }) {
  return (
    <ul id={id} className={cn(card, "px-5 py-2", ended && "bg-background")}>
      {events.map((event) => {
        const box = eventDateBox(event.starts_at);
        const when = formatEventSchedule(event.starts_at, event.ends_at, { withYear: ended });
        return (
          <li key={event.id} className="relative flex items-center gap-4 border-t border-hairline/70 py-3.5 first:border-t-0">
            {/* The full date is in the text beside it */}
            <span aria-hidden className={cn("grid h-[58px] w-[54px] shrink-0 place-content-center rounded-xl text-center leading-none", ended ? "bg-card" : "bg-background")}>
              <b className="block font-display text-xl">{box?.day ?? "–"}</b>
              <span className="text-xs font-bold text-muted-foreground">{box?.month}</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn("font-bold break-words", ended && "text-muted-foreground")}>
                {event.is_teaser ? (
                  event.title
                ) : (
                  // The whole row is the link. A teaser has no page for someone who is not a member (FR-55).
                  <Link href={`/events/${event.id}`} className={cn("rounded after:absolute after:inset-0 hover:underline", focusRing)}>
                    {event.title}
                  </Link>
                )}
              </p>
              <p className="text-[13.5px] break-words text-muted-foreground">
                {[EVENT_TYPE[event.event_type] ?? event.event_type, when, event.location].filter(Boolean).join(" · ")}
              </p>
              {event.is_teaser && !ended ? (
                <p className="mt-0.5 text-[13px] text-muted-foreground">{canJoin ? "Join the club to see details." : "Only members see the details."}</p>
              ) : null}
            </div>
            <VisibilityBadge visibility={event.visibility} />
          </li>
        );
      })}
    </ul>
  );
}
