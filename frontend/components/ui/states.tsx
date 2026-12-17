import { CircleAlert, RefreshCw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Loading } from "@/components/ui/skeleton";
import { buttons } from "@/lib/styles";
import type { Feedback } from "@/lib/use-action";
import type { RemoteState } from "@/lib/use-remote-data";
import { cn } from "@/lib/utils";

// "Nothing here yet", or "this did not work", with one way forward: an icon in a soft circle, a
// title, a line of help and one action. The one look of every empty page and list.
export function EmptyState({
  icon: Icon,
  title,
  message,
  action,
  heading: Heading = "h2",
  className,
}: {
  icon: LucideIcon;
  title: string;
  message?: string;
  action?: ReactNode;
  heading?: "h1" | "h2"; // h1 when it is all there is on the page
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col items-center rounded-[18px] border-2 border-dashed border-sand px-6 py-9 text-center", className)}>
      <span aria-hidden className="mb-3 grid size-[52px] place-items-center rounded-full bg-wash text-primary">
        <Icon className="size-6" strokeWidth={1.8} />
      </span>
      <Heading className="font-display text-[17px] tracking-[-0.02em]">{title}</Heading>
      {message ? <p className="mt-1.5 max-w-[46ch] text-sm text-muted-foreground">{message}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

// Loading, missing and failed, for a whole page. Draws nothing once the data is there.
export function StateView({
  state,
  onRetry,
  loadingLabel,
  skeleton,
  failedTitle,
  missingTitle,
}: {
  state: RemoteState<unknown>;
  onRetry: () => void;
  loadingLabel: string;
  skeleton: ReactNode; // the shapes of what will appear (components/ui/skeleton.tsx)
  failedTitle: string; // "Could not load the club"
  missingTitle: string; // for a 404: "This club does not exist"
}) {
  if (state.status === "ready") return null;
  if (state.status === "loading") return <Loading label={loadingLabel}>{skeleton}</Loading>;
  const failed = state.reason === "failed";
  return (
    <div role="alert">
      <EmptyState
        icon={CircleAlert}
        heading="h1"
        title={failed ? failedTitle : state.reason === "not_found" ? missingTitle : "You cannot see this"}
        message={state.reason === "not_found" ? undefined : state.message}
        action={
          failed ? (
            <button type="button" onClick={onRetry} className={buttons.outline}>
              <RefreshCw className="size-4" aria-hidden /> Try again
            </button>
          ) : undefined
        }
      />
    </div>
  );
}

const band = "rounded-xl px-4 py-3 text-sm font-semibold";

// How an action went, on a pale band, read out when it appears. A screen reader only notices a
// success in an element that was there before, so that one always is, unseen and empty.
export function Notice({ feedback, className }: { feedback: Feedback | null; className?: string }) {
  return (
    <>
      <p role="status" className="sr-only">
        {feedback?.ok ? feedback.text : ""}
      </p>
      {feedback ? (
        <p
          role={feedback.ok ? undefined : "alert"}
          aria-hidden={feedback.ok || undefined}
          className={cn(band, feedback.ok ? "bg-success-wash text-success" : "bg-error-wash text-destructive", className)}
        >
          {feedback.text}
        </p>
      ) : null}
    </>
  );
}

// The page shows older data, because loading it again failed, e.g. after an action that worked
export function StaleNotice({ state, onRetry, className }: { state: RemoteState<unknown>; onRetry: () => void; className?: string }) {
  const problem = state.status === "ready" ? state.refreshError : state.status === "error" ? state.message : "";
  if (!problem) return null;
  return (
    <div role="alert" className={cn(band, "flex flex-wrap items-center justify-between gap-3 bg-error-wash text-destructive", className)}>
      This page could not be updated. {problem}
      <button type="button" onClick={onRetry} className={buttons.outline}>
        <RefreshCw className="size-4" aria-hidden /> Try again
      </button>
    </div>
  );
}
