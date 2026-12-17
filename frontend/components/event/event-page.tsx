"use client";

import { CalendarPlus, ChevronDown, ChevronRight, Clock, MapPin, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { Avatar } from "@/components/avatar";
import { EventAnswer } from "@/components/event/event-answer";
import { EventMap } from "@/components/event/event-map";
import { ClubBadge } from "@/components/profile/club-badge";
import { usePhonePage } from "@/components/shell-context";
import { ActionMenu, type MenuAction } from "@/components/ui/action-menu";
import { Badge, VisibilityBadge } from "@/components/ui/badge";
import { ConfirmDialog, type Question } from "@/components/ui/confirm-dialog";
import { BackButton, barOnPage, Crumb, PhoneBar } from "@/components/ui/phone-bar";
import { Bone } from "@/components/ui/skeleton";
import { Notice, StaleNotice, StateView } from "@/components/ui/states";
import { googleCalendarUrl } from "@/lib/calendar-links";
import { canManage, roleIn } from "@/lib/clubs";
import { formatEventSchedule, parseUtc } from "@/lib/dates";
import { EVENT_TYPE, personLine } from "@/lib/display";
import { deleteEvent, getEvent, hasStarted, setRsvp, type Attendee, type RsvpResponse } from "@/lib/events";
import { leaveMessage, useLeftMessage } from "@/lib/left-message";
import { canGoBack } from "@/lib/navigation";
import { buttons, card, focusRing } from "@/lib/styles";
import { useAction } from "@/lib/use-action";
import { useMediaQuery } from "@/lib/use-media-query";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// Draws the page again at the moment the event starts, so the answers close while it is open
function useStarted(startsAt: string | null): boolean {
  const [, redraw] = useState(0);
  useEffect(() => {
    const start = parseUtc(startsAt);
    if (!start) return;
    const wait = Math.max(0, start.getTime() - Date.now()) + 1; // at once, when it started while the page was drawn
    if (wait > 2 ** 31 - 1) return; // a timer cannot wait longer than about 24 days
    const timer = setTimeout(() => redraw((count) => count + 1), wait);
    return () => clearTimeout(timer);
  }, [startsAt]);
  return startsAt !== null && hasStarted({ starts_at: startsAt });
}

// An event (M-11, FR-54): club, title, type, time, place and details; the answer until it starts
// (FR-57), and who is going and who is not, for everyone who can see it (FR-59). The answer stands
// beside the details on a computer, and at the bottom of the window on phones. The Captain and
// Managers edit and delete it (FR-53).
export function EventPage({ id }: { id: number }) {
  const router = useRouter();
  const { session } = useSession();
  const token = session?.token ?? "";
  const isAdmin = session?.user.is_admin ?? false;
  usePhonePage({ bar: isAdmin, tabs: false });
  const wide = useMediaQuery("(min-width: 1024px)");
  const validId = Number.isInteger(id) && id > 0;
  const { state, reload, retry, update } = useRemoteData(token && validId ? `event-${id}` : null, async () => {
    const event = await getEvent(token, id);
    return { event, role: isAdmin ? ("admin" as const) : await roleIn(token, event.club_id) };
  });
  const answer = useAction();
  const { feedback, setFeedback } = useAction();
  useLeftMessage(setFeedback); // it was just saved
  const [question, setQuestion] = useState<Question | null>(null);
  const started = useStarted(state.status === "ready" ? state.data.event.starts_at : null);

  const menu: MenuAction[] = [];
  if (state.status === "ready" && canManage(state.data.role)) {
    const { title } = state.data.event;
    // A started event cannot be edited: the server refuses a start in the past
    if (!started) menu.push({ label: "Edit event", icon: Pencil, href: `/events/${id}/edit` });
    menu.push({
      label: "Delete event",
      icon: Trash2,
      destructive: true,
      onSelect: () =>
        setQuestion({
          title: `Delete “${title}”?`,
          text: "Everyone's answers to it are deleted too. This cannot be undone.",
          button: "Delete event",
          danger: true,
          action: () => deleteEvent(token, id),
          onDone: () => {
            leaveMessage(`“${title}” is deleted.`);
            if (canGoBack()) router.back();
            else router.replace("/calendar");
          },
        }),
    });
  }
  const options = <ActionMenu label="Event options" actions={menu} className={wide ? undefined : "border-transparent"} />;
  const top = isAdmin ? (
    <Crumb href="/admin/clubs">Clubs</Crumb>
  ) : (
    <>
      {wide ? null : <PhoneBar className={barOnPage} title="Event" heading="p" start={<BackButton fallback="/calendar" />} end={options} />}
      <Crumb href="/calendar" className="max-lg:hidden">
        Calendar
      </Crumb>
    </>
  );

  if (!validId || state.status !== "ready") {
    return (
      <div>
        {top}
        <StateView
          state={validId ? state : { status: "error", reason: "not_found", message: "" }}
          onRetry={retry}
          loadingLabel="Loading the event"
          failedTitle="Could not load this event"
          missingTitle="This event does not exist or was deleted"
          skeleton={
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              <Bone className="h-80 rounded-[18px]" />
              <Bone className="h-48 rounded-[18px]" />
            </div>
          }
        />
      </div>
    );
  }

  const { event } = state.data;
  function send(response: RsvpResponse) {
    if (answer.busy || event.my_rsvp === response || hasStarted(event)) return;
    void answer.run(
      "answer",
      async () => {
        const counts = await setRsvp(token, id, response);
        update((data) => ({ ...data, event: { ...data.event, my_rsvp: response, rsvp_counts: counts } }));
        void reload(); // the two lists change too
      },
      response === "going" ? "You are going. It is highlighted in your calendar." : "You answered not going.",
    );
  }
  const asking = isAdmin ? null : <EventAnswer event={event} started={started} action={answer} onAnswer={send} />;
  const pinned = asking !== null && !wide && !started;

  return (
    // The margins keep what has the keyboard focus clear of the bar at the bottom
    <div className={cn("flex flex-col", pinned && "pb-40 [&_:is(a,button)]:scroll-mb-24")}>
      {top}
      <Notice feedback={feedback} className="mb-5" />
      <StaleNotice state={state} onRetry={reload} className="mb-5" />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
        <article className={cn(card, "flex flex-col gap-3.5 p-4 lg:p-[26px]")}>
          <div className="flex items-center gap-2">
            <Link
              href={`/clubs/${event.club.id}`}
              aria-label={`Organised by ${event.club.name}`}
              className={cn("flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl font-bold hover:underline lg:min-h-10", focusRing)}
            >
              <ClubBadge club={event.club} size={36} />
              <span className="min-w-0 truncate">{event.club.name}</span>
            </Link>
            {wide ? options : null}
          </div>
          <h1 className="font-display text-[25px] leading-tight tracking-[-0.025em] break-words lg:text-[32px]">{event.title}</h1>
          <div className="flex flex-wrap gap-1.5">
            <Badge>{EVENT_TYPE[event.event_type] ?? event.event_type}</Badge>
            <VisibilityBadge visibility={event.visibility} />
          </div>
          <div className="flex flex-col gap-2">
            <p className="flex items-start gap-2.5">
              <Clock className="mt-0.5 size-[19px] shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden />
              {formatEventSchedule(event.starts_at, event.ends_at, { withYear: started })}
            </p>
            <p className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 size-[19px] shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden />
              <span className="min-w-0 break-words">{event.location}</span>
            </p>
          </div>
          {!started && googleCalendarUrl(event) ? (
            <a href={googleCalendarUrl(event) ?? undefined} target="_blank" rel="noopener noreferrer" className={cn(buttons.outline, "self-start text-primary")}>
              <CalendarPlus className="size-[18px]" aria-hidden /> Add to Google Calendar
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : null}
          {event.description ? <p className="leading-relaxed break-words whitespace-pre-line">{event.description}</p> : null}
          <EventMap location={event.location} />
        </article>

        <aside className={cn(card, "px-4 lg:sticky lg:top-8 lg:px-5")}>
          {asking && !pinned ? <div className="border-b border-hairline py-4 lg:py-5">{asking}</div> : null}
          <AttendeeList title="Going" count={event.rsvp_counts.going} people={event.going} />
          <AttendeeList title="Not going" count={event.rsvp_counts.not_going} people={event.not_going} />
        </aside>
      </div>

      {pinned ? <div className="fixed inset-x-0 bottom-0 z-20 border-t border-hairline bg-card px-4 pt-3 pb-3.5 sm:px-8">{asking}</div> : null}
      <ConfirmDialog question={question} onClose={() => setQuestion(null)} />
    </div>
  );
}

// One answer with the number of people who gave it; a press shows who they are
function AttendeeList({ title, count, people }: { title: string; count: number; people: Attendee[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const Chevron = open ? ChevronDown : ChevronRight;
  const none = people.length === 0;
  return (
    <div className="border-hairline [&+&]:border-t">
      <button
        type="button"
        aria-expanded={open && !none}
        aria-controls={listId}
        disabled={none}
        onClick={() => setOpen((now) => !now)}
        className={cn("flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-lg text-left font-bold disabled:cursor-default", focusRing)}
      >
        <span>
          {title} <span className="font-semibold text-muted-foreground">{count}</span>
        </span>
        {none ? null : <Chevron className="size-[18px] text-muted-foreground" aria-hidden />}
      </button>
      <ul id={listId} hidden={!open || none} className="space-y-1.5 pb-3.5">
        {people.map((person) => (
          <li key={person.user_id}>
            <Link href={`/users/${person.user_id}`} className={cn("group flex items-center gap-2.5 rounded-xl py-1", focusRing)}>
              <Avatar name={person.name} photoUrl={person.photo_url} size={36} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold group-hover:underline">{person.name}</span>
                {personLine(person) ? <span className="block truncate text-[13px] text-muted-foreground">{personLine(person)}</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
