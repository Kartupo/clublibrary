"use client";

import { useState } from "react";
import { ChevronRight, Lock } from "lucide-react";

import type { ClubEvent } from "@/lib/clubs";

const TYPE: Record<string, string> = { social: "Social", lecture: "Lecture", meeting: "Meeting", workshop: "Workshop" };
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "Europe/Istanbul" });
const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "Europe/Istanbul" });
const time = new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
// Past events: "Tue 10 Mar 2026, 12:00", with the full date because it can be from an earlier year
const fullDate = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Istanbul" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

const card = "rounded-[18px] bg-white shadow-[0_1px_2px_rgba(59,47,38,.06),0_6px_18px_rgba(59,47,38,.06)]";

// Upcoming events of a club, then its past events folded into one row that opens (FR-41).
// A member-only event seen by someone who is not a member shows only its title, type and time (FR-55).
export function ClubEvents({ events, past = [] }: { events: ClubEvent[]; past?: ClubEvent[] }) {
  const [showPast, setShowPast] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      {events.length === 0 ? (
        <p className={`${card} px-6 py-10 text-center text-muted-foreground`}>No upcoming events.</p>
      ) : (
        <EventList events={events} />
      )}

      {past.length > 0 ? (
        <>
          <button
            type="button"
            aria-expanded={showPast}
            aria-controls="past-events"
            onClick={() => setShowPast((open) => !open)}
            className={`${card} flex items-center justify-between px-5 py-4 text-left font-bold outline-none hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/40`}
          >
            Past events
            <span className="flex items-center gap-1.5 text-sm font-normal text-muted-foreground">
              {past.length}
              <ChevronRight className={`size-4 transition-transform ${showPast ? "rotate-90" : ""}`} aria-hidden />
            </span>
          </button>
          {showPast ? <EventList id="past-events" events={past} ended /> : null}
        </>
      ) : null}
    </div>
  );
}

// ended: a past event. Grey title and page-colour fill instead of fading the row, so the
// text keeps its contrast.
function EventList({ events, ended = false, id }: { events: ClubEvent[]; ended?: boolean; id?: string }) {
  return (
    <ul id={id} className={`${card} px-5 py-2 ${ended ? "bg-background" : ""}`}>
      {events.map((event) => {
        const start = new Date(event.starts_at);
        const when = ended ? `${fullDate.format(start).replace(",", "")}, ${clock.format(start)}` : time.format(start);
        const details = [when, event.location].filter(Boolean).join(", ");
        return (
          <li key={event.id} className="flex items-center gap-4 border-t border-[#F0E8DA] py-3.5 first:border-t-0">
            <span className={`grid h-[58px] w-[54px] shrink-0 place-items-center rounded-xl text-center leading-none ${ended ? "bg-white" : "bg-background"}`} aria-hidden>
              <span>
                <b className="block font-display text-xl">{day.format(start)}</b>
                <span className="text-[11px] font-bold text-muted-foreground">{month.format(start)}</span>
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <p className={`font-bold ${ended ? "text-muted-foreground" : ""}`}>{event.title}</p>
              <p className="text-[13.5px] text-muted-foreground">
                {TYPE[event.event_type] ?? event.event_type}, {details}
              </p>
              {event.is_teaser && !ended ? <p className="mt-0.5 text-[13px] text-muted-foreground">Join the club to see the details.</p> : null}
            </div>
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-bold text-white"
              style={{ background: event.visibility === "public" ? "#2F8F6B" : "#7A6B5E" }}
            >
              {event.visibility === "public" ? "Public" : (
                <>
                  <Lock className="size-3" aria-hidden /> Members
                </>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
