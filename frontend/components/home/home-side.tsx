"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { ClubBadge } from "@/components/profile/club-badge";
import { RoleChip } from "@/components/ui/badge";
import { Bone, Loading } from "@/components/ui/skeleton";
import { eventDateBox, formatEventSchedule } from "@/lib/dates";
import { getCalendar } from "@/lib/events";
import type { MyClubs } from "@/lib/profile";
import { buttons, card, focusRing } from "@/lib/styles";
import { useRemoteData, type RemoteState } from "@/lib/use-remote-data";
import { cn } from "@/lib/utils";

const MOST_EVENTS = 3;
const MOST_CLUBS = 6;

const more = cn("mt-3.5 inline-block rounded text-sm font-bold text-primary hover:underline", focusRing);

// Beside the posts on a computer: the next events of the user's calendar and their clubs
export function HomeSide({ token, clubs }: { token: string; clubs: ReturnType<typeof useRemoteData<MyClubs>> }) {
  const events = useRemoteData(token ? "home-events" : null, () => getCalendar(token));

  return (
    // It stays in view beside the posts only where the window is tall enough for all of it
    <aside aria-label="Your events and clubs" className="flex flex-col gap-5 [@media(min-height:740px)]:sticky [@media(min-height:740px)]:top-8">
      <SideCard
        title="Coming up"
        state={events.state}
        onRetry={events.retry}
        empty="No upcoming events from your clubs."
        more={() => (
          <Link href="/calendar" className={more}>
            Open calendar
          </Link>
        )}
      >
        {(list) =>
          list.slice(0, MOST_EVENTS).map((event) => {
            const box = eventDateBox(event.starts_at);
            return (
              <li key={event.id}>
                <Link href={`/events/${event.id}`} className={cn("group flex items-center gap-3 rounded-xl", focusRing)}>
                  {/* The full date is in the line beside it */}
                  <span aria-hidden className={cn("grid h-12 w-[46px] shrink-0 place-content-center rounded-xl text-center leading-tight", event.highlighted ? "bg-accent text-accent-foreground" : "bg-wash")}>
                    <span className="font-display text-[17px] leading-none">{box?.day ?? "–"}</span>
                    <span className="text-xs font-bold">{box?.month}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-bold group-hover:underline">{event.title}</span>
                    <span className="block truncate text-[13px] text-muted-foreground">
                      {formatEventSchedule(event.starts_at, event.ends_at)}
                      {event.highlighted ? <span className="sr-only">, you are going</span> : null}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })
        }
      </SideCard>

      <SideCard
        title="Your clubs"
        state={clubs.state.status === "ready" ? { status: "ready", data: rowsOf(clubs.state.data) } : clubs.state}
        onRetry={clubs.retry}
        empty="You have not joined or followed a club yet."
        more={(list) =>
          list.length > MOST_CLUBS ? (
            <Link href="/clubs" className={more}>
              All your clubs
            </Link>
          ) : null
        }
      >
        {(list) =>
          list.slice(0, MOST_CLUBS).map(({ club, role }) => (
            <li key={club.id}>
              <Link href={`/clubs/${club.id}`} className={cn("group flex items-center gap-2.5 rounded-xl", focusRing)}>
                <ClubBadge club={club} size={36} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold group-hover:underline">{club.name}</span>
                {role ? <RoleChip role={role} /> : <span className="text-xs text-muted-foreground">Following</span>}
              </Link>
            </li>
          ))
        }
      </SideCard>
    </aside>
  );
}

// The clubs the user is in, with their role, then the ones they only follow
function rowsOf({ memberships, following }: MyClubs) {
  const joined = new Set(memberships.map(({ club }) => club.id));
  return [
    ...memberships.map(({ club, role }) => ({ club, role })),
    ...following.filter(({ club }) => !joined.has(club.id)).map(({ club }) => ({ club, role: null })),
  ];
}

function SideCard<T>({
  title,
  state,
  onRetry,
  empty,
  more,
  children,
}: {
  title: string;
  state: RemoteState<T[]>;
  onRetry: () => void;
  empty: string;
  more?: (list: T[]) => ReactNode;
  children: (list: T[]) => ReactNode;
}) {
  return (
    <section aria-label={title} className={cn(card, "p-[18px]")}>
      <h2 className="mb-3 font-display text-[17px] tracking-[-0.02em]">{title}</h2>
      {state.status === "loading" ? (
        <Loading label={`Loading: ${title}`}>
          <Bone className="h-10" />
          <Bone className="mt-3 h-10" />
        </Loading>
      ) : state.status === "error" ? (
        <div role="alert" className="flex flex-col items-start gap-2.5 text-sm text-muted-foreground">
          {state.message}
          <button type="button" onClick={onRetry} className={buttons.outline}>
            Try again
          </button>
        </div>
      ) : state.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-3">{children(state.data)}</ul>
          {more?.(state.data)}
        </>
      )}
    </section>
  );
}
