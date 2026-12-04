import { Lock } from "lucide-react";

import type { ClubEvent } from "@/lib/clubs";

const TYPE: Record<string, string> = { social: "Social", lecture: "Lecture", meeting: "Meeting", workshop: "Workshop" };
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "Europe/Istanbul" });
const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "Europe/Istanbul" });
const time = new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

// Upcoming events of a club (FR-41). A member-only event seen by someone who
// is not a member shows only its title, type and time (FR-55).
export function ClubEvents({ events }: { events: ClubEvent[] }) {
  if (events.length === 0) {
    return <p className="rounded-[18px] bg-white px-6 py-10 text-center text-muted-foreground shadow-[0_1px_2px_rgba(59,47,38,.06),0_6px_18px_rgba(59,47,38,.06)]">No upcoming events.</p>;
  }
  return (
    <ul className="rounded-[18px] bg-white px-5 py-2 shadow-[0_1px_2px_rgba(59,47,38,.06),0_6px_18px_rgba(59,47,38,.06)]">
      {events.map((event) => {
        const start = new Date(event.starts_at);
        const details = [time.format(start), event.location].filter(Boolean).join(", ");
        return (
          <li key={event.id} className="flex items-center gap-4 border-t border-[#F0E8DA] py-3.5 first:border-t-0">
            <span className="grid h-[58px] w-[54px] shrink-0 place-items-center rounded-xl bg-background text-center leading-none" aria-hidden>
              <span>
                <b className="block font-display text-xl">{day.format(start)}</b>
                <span className="text-[11px] font-bold text-muted-foreground">{month.format(start)}</span>
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{event.title}</p>
              <p className="text-[13.5px] text-muted-foreground">
                {TYPE[event.event_type] ?? event.event_type}, {details}
              </p>
              {event.is_teaser ? <p className="mt-0.5 text-[13px] text-muted-foreground">Join the club to see the details.</p> : null}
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
