"use client";

import { Check } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { EventDetail, RsvpResponse } from "@/lib/events";
import { focusRing } from "@/lib/styles";
import type { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

const ANSWERS: { response: RsvpResponse; label: string; chosen: string }[] = [
  { response: "going", label: "Going", chosen: "border-accent bg-accent text-accent-foreground" },
  { response: "not_going", label: "Not going", chosen: "border-foreground bg-foreground text-background" },
];

// "Are you going?" (FR-57, FR-58): both answers side by side, the chosen one filled and with a check
// mark. The line under them says first what there is to know, and then how the answer went.
export function EventAnswer({
  event,
  started,
  action: { busy, feedback },
  onAnswer,
}: {
  event: EventDetail;
  started: boolean; // answers are closed (FR-57)
  action: ReturnType<typeof useAction>;
  onAnswer: (response: RsvpResponse) => void;
}) {
  const failed = feedback && !feedback.ok ? (
    <p role="alert" className="mt-2 text-[13px] text-destructive">
      {feedback.text}
    </p>
  ) : null;

  if (started) {
    return (
      <div>
        <h2 className="font-display text-[17px] tracking-[-0.02em]">Your answer</h2>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {event.my_rsvp ? (
            <Badge tone={event.my_rsvp === "going" ? "accent" : "neutral"}>{event.my_rsvp === "going" ? "Going" : "Not going"}</Badge>
          ) : (
            "You did not answer."
          )}
          <span>Answers closed when the event started.</span>
        </p>
        {/* The answer was on its way as the event started */}
        {failed}
      </div>
    );
  }
  return (
    <div>
      <h2 className="font-display text-[17px] tracking-[-0.02em]">Are you going?</h2>
      <div role="group" aria-label="Your answer" className="mt-2.5 flex gap-2.5">
        {ANSWERS.map(({ response, label, chosen }) => {
          const mine = event.my_rsvp === response;
          return (
            // aria-disabled and not disabled: the button keeps the keyboard focus
            <button
              key={response}
              type="button"
              aria-pressed={mine}
              aria-disabled={busy !== null || undefined}
              onClick={() => onAnswer(response)}
              className={cn(
                "flex h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-base font-bold",
                mine ? chosen : "border-hairline bg-card hover:bg-background",
                focusRing,
              )}
            >
              {mine ? <Check className="size-[18px]" aria-hidden /> : null}
              {label}
            </button>
          );
        })}
      </div>
      {failed ?? (
        <p role="status" className={cn("mt-2 text-[13px]", feedback ? "font-semibold text-success" : "text-muted-foreground")}>
          {feedback?.text ?? (event.my_rsvp ? "You can change your answer until the event starts." : "Answers close when the event starts.")}
        </p>
      )}
    </div>
  );
}
