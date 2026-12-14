"use client";

import { CalendarX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { usePhonePage } from "@/components/shell-context";
import { FormCard, FormPage, InputField, SelectField, TextAreaField } from "@/components/ui/form";
import { BackButton, barOnPage, PhoneBar } from "@/components/ui/phone-bar";
import { Bone } from "@/components/ui/skeleton";
import { EmptyState, StateView } from "@/components/ui/states";
import { ApiError, errorMessage } from "@/lib/api";
import { canManage, getClub, getMyClubRole } from "@/lib/clubs";
import { dayKey, dayKeyOf, keyToDate, parseUtc, shiftDay } from "@/lib/dates";
import { EVENT_TYPES } from "@/lib/discover";
import { EVENT_TYPE } from "@/lib/display";
import {
  createEvent,
  EVENT_DESCRIPTION_MAX,
  EVENT_LOCATION_MAX,
  EVENT_TITLE_MAX,
  getEvent,
  updateEvent,
  type EventDetail,
  type EventInput,
  type EventType,
  type EventVisibility,
} from "@/lib/events";
import { leaveMessage } from "@/lib/left-message";
import { endSession } from "@/lib/session";
import { buttons } from "@/lib/styles";
import { useHere } from "@/lib/use-here";
import { useLeaveKey } from "@/lib/use-leave-key";
import { useRemoteData } from "@/lib/use-remote-data";
import { useReturnTo } from "@/lib/use-return-to";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

type Props = { clubId: number; eventId?: never } | { eventId: number; clubId?: never };

// New event of a club, or an event to change (M-12, FR-51 to FR-53), for the Captain and Managers
export function EventForm(props: Props) {
  const { session } = useSession();
  const token = session?.token ?? "";
  const id = props.eventId ?? props.clubId;
  const validId = Number.isInteger(id) && id > 0;
  const formKey = useLeaveKey();
  const { state, retry } = useRemoteData(token && validId ? `event-form-${props.eventId ? "edit" : "new"}-${id}` : null, async () => {
    if (props.eventId === undefined) {
      const club = await getClub(token, props.clubId);
      return { clubId: club.id, clubName: club.name, allowed: canManage(club.my_role), event: null };
    }
    const event = await getEvent(token, props.eventId);
    return { clubId: event.club_id, clubName: event.club.name, allowed: canManage(await getMyClubRole(token, event.club_id)), event };
  });

  const title = props.eventId === undefined ? "New event" : "Edit event";
  const back = props.eventId === undefined ? `/clubs/${props.clubId}` : `/events/${props.eventId}`;
  if (validId && state.status === "ready" && state.data.allowed) {
    const { event, clubId, clubName } = state.data;
    // The key: when the event has changed since, the form starts again from the new one
    return <Form key={`${formKey} ${event?.id} ${event && JSON.stringify(inputOf(event))}`} title={title} back={back} clubId={clubId} clubName={clubName} event={event} token={token} />;
  }
  return (
    <FormFrame back={back} title={title}>
      {validId && state.status === "ready" ? (
        <EmptyState icon={CalendarX} heading="h1" title="You cannot do this" message={`Only the Captain and Managers of ${state.data.clubName} can manage its events.`} />
      ) : (
        <StateView
          state={validId ? state : { status: "error", reason: "not_found", message: "" }}
          onRetry={retry}
          loadingLabel="Loading the form"
          failedTitle="Could not load the form"
          missingTitle={props.eventId === undefined ? "This club does not exist" : "This event does not exist or was deleted"}
          skeleton={
            <div className="flex max-w-[720px] flex-col gap-6">
              <Bone className="h-8 w-40" />
              <Bone className="h-44 rounded-[18px]" />
              <Bone className="h-64 rounded-[18px]" />
            </div>
          }
        />
      )}
    </FormFrame>
  );
}

// Around what stands in place of the form: a way back on phones, where its own bar is missing
function FormFrame({ back, title, children }: { back: string; title: string; children: ReactNode }) {
  usePhonePage({ bar: false });
  return (
    <div>
      <PhoneBar className={barOnPage} title={title} heading="p" start={<BackButton fallback={back} />} />
      {children}
    </div>
  );
}

const inputOf = ({ title, event_type, starts_at, ends_at, location, visibility, description }: EventDetail): EventInput => ({
  title,
  event_type,
  starts_at,
  ends_at,
  location,
  visibility,
  description,
});

// "18:00" of an API time, in the viewer's time zone
function clockOf(iso: string | null | undefined): string {
  const date = parseUtc(iso);
  return date ? `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}` : "";
}

// A day and a time of the viewer as a moment (FR-56), or null while one of them is missing
function moment(day: string, time: string): Date | null {
  if (!day || !time) return null;
  const [hours, minutes] = time.split(":").map(Number);
  const date = keyToDate(day);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

const daysBetween = (from: string, to: string) => Math.round((keyToDate(to).getTime() - keyToDate(from).getTime()) / 86_400_000);

// 00:00, 00:15, … 23:45, and the time an event was saved with when it is another one
const QUARTERS = Array.from({ length: 96 }, (_, index) => `${String(Math.floor(index / 4)).padStart(2, "0")}:${String((index % 4) * 15).padStart(2, "0")}`);
const timesWith = (saved: string) => (saved && !QUARTERS.includes(saved) ? [...QUARTERS, saved].sort() : QUARTERS);

type Errors = Partial<Record<"title" | "type" | "day" | "start" | "endDay" | "end" | "location" | "description", string>>;

function Form({ title: pageTitle, back, clubId, clubName, event, token }: { title: string; back: string; clubId: number; clubName: string; event: EventDetail | null; token: string }) {
  const router = useRouter();
  const returnTo = useReturnTo();
  const here = useHere();
  const savedStart = clockOf(event?.starts_at);
  const savedEnd = clockOf(event?.ends_at);
  const [title, setTitle] = useState(event?.title ?? "");
  const [type, setType] = useState<EventType | "">(event?.event_type ?? "");
  const [day, setDay] = useState(dayKeyOf(event?.starts_at) ?? "");
  const [start, setStart] = useState(savedStart);
  const [end, setEnd] = useState(savedEnd);
  // The end on another day: null when it ends on the day it starts, "" while its field is empty.
  // `span`: how many days after the start, to move it along.
  const [endDay, setEndDay] = useState(() => {
    const last = dayKeyOf(event?.ends_at);
    return last && last !== dayKeyOf(event?.starts_at) ? last : null;
  });
  const [span, setSpan] = useState(() => (endDay ? daysBetween(dayKeyOf(event?.starts_at) ?? endDay, endDay) : 1));
  const [location, setLocation] = useState(event?.location ?? "");
  const [visibility, setVisibility] = useState<EventVisibility>(event?.visibility ?? "members");
  const [description, setDescription] = useState(event?.description ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const today = dayKey(new Date());

  const clear = (...fields: (keyof Errors)[]) => setErrors((current) => ({ ...current, ...Object.fromEntries(fields.map((name) => [name, undefined])) }));

  // An end on another day moves with the start, so the event keeps its length. From `span` and not
  // from the last start: a date that is typed is empty or another one on the way.
  function changeDay(next: string) {
    if (endDay !== null && next) setEndDay(shiftDay(next, span));
    setDay(next);
    clear("day", "start", "endDay", "end");
  }
  function changeEndDay(next: string) {
    if (next && day) setSpan(daysBetween(day, next));
    setEndDay(next);
    clear("endDay", "end");
  }
  // The button that was pressed makes place for the field, and the other way round
  const endField = useRef<HTMLInputElement>(null);
  const laterButton = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);
  function endsLater(later: boolean) {
    toggled.current = true;
    if (later) changeEndDay(shiftDay(day, 1));
    else {
      setEndDay(null);
      clear("endDay", "end");
    }
  }
  const isLater = endDay !== null;
  useEffect(() => {
    if (toggled.current) (isLater ? endField : laterButton).current?.focus();
    toggled.current = false;
  }, [isLater]);

  function check(): { errors: Errors; input: EventInput | null } {
    const next: Errors = {};
    const from = moment(day, start);
    const to = moment(endDay ?? day, end);
    if (!title.trim()) next.title = "Enter a title";
    else if (title.trim().length > EVENT_TITLE_MAX) next.title = `At most ${EVENT_TITLE_MAX} characters`;
    if (!type) next.type = "Choose the type";
    if (!day) next.day = "Choose the date";
    if (!start) next.start = "Choose the time";
    if (from && from.getTime() <= Date.now()) next[day < today ? "day" : "start"] = "The start must be in the future";
    if (endDay === "") next.endDay = "Choose the date";
    if (isLater && !end) next.end = "Choose the time";
    if (from && to && to < from) next.end = "The end cannot be before the start";
    if (!location.trim()) next.location = "Enter the place";
    else if (location.trim().length > EVENT_LOCATION_MAX) next.location = `At most ${EVENT_LOCATION_MAX} characters`;
    if (description.trim().length > EVENT_DESCRIPTION_MAX) next.description = `At most ${EVENT_DESCRIPTION_MAX} characters`;
    if (Object.keys(next).length > 0 || !from || !type) return { errors: next, input: null };
    return {
      errors: next,
      input: {
        title: title.trim(),
        event_type: type,
        starts_at: from.toISOString(),
        ends_at: to?.toISOString() ?? null,
        location: location.trim(),
        visibility,
        description: description.trim() || null,
      },
    };
  }

  async function save() {
    const { errors: next, input } = check();
    setErrors(next);
    setFormError("");
    if (!input) return;
    setSaving(true);
    try {
      const savedId = event ? await updateEvent(token, event.id, input) : await createEvent(token, clubId, input);
      leaveMessage(event ? "The event is saved." : "The event is published.");
      if (!here.current) return;
      if (event) returnTo(`/events/${savedId}`);
      else router.replace(`/events/${savedId}`); // Back then leads to the club, not to the form
    } catch (err) {
      setSaving(false);
      if (err instanceof ApiError && err.status === 401) endSession();
      else if (here.current) setFormError(errorMessage(err));
      else leaveMessage(`The event is not saved. ${errorMessage(err)}`, false); // the user did not wait
    }
  }

  return (
    <FormPage title={pageTitle} intro={clubName} cancelHref={back} saveLabel="Save event" shortSaveLabel="Save" saving={saving} error={formError} onSubmit={save}>
      <FormCard title="The event">
        <InputField
          label="Title"
          value={title}
          onChange={(change) => {
            setTitle(change.target.value);
            clear("title");
          }}
          error={errors.title}
          count={title.trim().length > EVENT_TITLE_MAX - 40 ? { now: title.trim().length, max: EVENT_TITLE_MAX } : undefined}
        />
        <SelectField
          label="Type"
          value={type}
          onChange={(change) => {
            setType(change.target.value as EventType | "");
            clear("type");
          }}
          error={errors.type}
        >
          <option value="">Choose a type</option>
          {EVENT_TYPES.map((value) => (
            <option key={value} value={value}>
              {EVENT_TYPE[value]}
            </option>
          ))}
        </SelectField>
      </FormCard>

      <FormCard title="Time and place">
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-[2fr_1fr_1fr]">
          <div className="max-sm:col-span-2">
            <InputField label="Date" type="date" min={today} value={day} onChange={(change) => changeDay(change.target.value)} error={errors.day} />
          </div>
          <TimeField
            label="Start"
            value={start}
            times={timesWith(savedStart)}
            onChange={(value) => {
              setStart(value);
              clear("start", "end");
            }}
            error={errors.start}
          />
          <TimeField
            label="End (optional)"
            value={end}
            times={timesWith(savedEnd)}
            none="No end time"
            onChange={(value) => {
              setEnd(value);
              clear("end");
            }}
            error={errors.end}
          />
        </div>
        {endDay !== null ? (
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1">
              <InputField ref={endField} label="End date" type="date" min={day || today} value={endDay} onChange={(change) => changeEndDay(change.target.value)} error={errors.endDay} />
            </div>
            <button type="button" onClick={() => endsLater(false)} className={cn(buttons.outline, "h-12 lg:h-12")}>
              Same day
            </button>
          </div>
        ) : (
          <button ref={laterButton} type="button" disabled={!day} onClick={() => endsLater(true)} className={cn(buttons.quiet, "-my-2 self-start px-0")}>
            It ends on another day
          </button>
        )}
        <p className="-mt-1 text-[13px] text-muted-foreground">Times are in your time zone. A start in the past is refused.</p>
        <InputField
          label="Place"
          value={location}
          onChange={(change) => {
            setLocation(change.target.value);
            clear("location");
          }}
          placeholder="e.g. EEB building, room 3"
          error={errors.location}
        />
      </FormCard>

      <FormCard title="Visibility and details">
        <SelectField
          label="Visible to"
          value={visibility}
          onChange={(change) => setVisibility(change.target.value as EventVisibility)}
          hint={visibility === "members" ? "Others see only the title, the type and the start." : undefined}
        >
          <option value="members">Members only</option>
          <option value="public">Everyone</option>
        </SelectField>
        {event?.visibility === "public" && visibility === "members" ? (
          <p role="status" className="rounded-xl bg-wash px-4 py-3 text-sm">
            Changing to Members only removes the answers of people who are not members.
          </p>
        ) : null}
        <TextAreaField
          label="Details (optional)"
          value={description}
          onChange={(change) => {
            setDescription(change.target.value);
            clear("description");
          }}
          error={errors.description}
          count={{ now: description.trim().length, max: EVENT_DESCRIPTION_MAX }}
        />
      </FormCard>
    </FormPage>
  );
}

function TimeField({ label, value, times, none = "Choose", onChange, error }: { label: string; value: string; times: string[]; none?: string; onChange: (value: string) => void; error?: string }) {
  return (
    <SelectField label={label} value={value} onChange={(change) => onChange(change.target.value)} error={error}>
      <option value="">{none}</option>
      {times.map((time) => (
        <option key={time} value={time}>
          {time}
        </option>
      ))}
    </SelectField>
  );
}
