"use client";

import { FileText, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback } from "react";

import { usePhonePage } from "@/components/shell-context";
import { Badge } from "@/components/ui/badge";
import { BackLink, barOnPage, Crumb, PhoneBar } from "@/components/ui/phone-bar";
import { RowSkeleton } from "@/components/ui/skeleton";
import { EmptyState, Notice, StaleNotice, StateView } from "@/components/ui/states";
import { getMyClubRequests, type ClubRequest } from "@/lib/club-requests";
import { formatPostDate } from "@/lib/dates";
import { clubLine, REQUEST_STATUS } from "@/lib/display";
import { useLeftMessage } from "@/lib/left-message";
import { buttons, row } from "@/lib/styles";
import { useAction } from "@/lib/use-action";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// My requests (M-18, FR-26): every club or project team the user asked for, what was decided, and
// why a request was rejected. A new one is asked for from here.
export function MyRequests() {
  usePhonePage({ bar: false, tabs: false });
  const { session } = useSession();
  const token = session?.token ?? "";
  const { state, reload, retry } = useRemoteData(token ? "my-club-requests" : null, () => getMyClubRequests(token));
  const { feedback, setFeedback } = useAction();
  // "Request sent…", from the form
  useLeftMessage(
    useCallback(
      (message, late) => {
        setFeedback(message);
        if (late) void reload();
      },
      [setFeedback, reload],
    ),
  );

  const ask = (className: string) => (
    <Link href="/clubs/requests/new" className={cn(buttons.primary, className)}>
      <Plus className="size-4" aria-hidden /> Request a new club
    </Link>
  );
  return (
    <div className="max-lg:pb-28 max-lg:[&_a]:scroll-mb-8">
      <PhoneBar className={barOnPage} title="My requests" start={<BackLink href="/clubs" />} />
      <Crumb href="/clubs" className="max-lg:hidden">
        My clubs
      </Crumb>
      <div className="mb-5 flex max-w-[720px] items-center justify-between gap-3 max-lg:hidden">
        <h1 className="font-display text-[28px] leading-tight tracking-[-0.02em]">My club requests</h1>
        {ask("")}
      </div>

      <div className="flex max-w-[720px] flex-col gap-3">
        <Notice feedback={feedback} />
        <StateView
          state={state}
          onRetry={retry}
          loadingLabel="Loading your requests"
          failedTitle="Could not load your requests"
          missingTitle="You have no requests"
          skeleton={
            <div className="flex flex-col gap-3">
              <RowSkeleton />
              <RowSkeleton />
            </div>
          }
        />
        {state.status === "ready" ? (
          <>
            <StaleNotice state={state} onRetry={reload} />
            {state.data.length === 0 ? (
              <EmptyState icon={FileText} title="No club requests yet" message="Ask to start a new club or project team with the button on this page." />
            ) : (
              <ul className="flex flex-col gap-3">
                {state.data.map((request) => (
                  <Request key={request.id} request={request} />
                ))}
              </ul>
            )}
          </>
        ) : null}
      </div>

      {/* On phones always in reach, however long the list is */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-hairline bg-card px-4 py-3 text-center lg:hidden">
        {ask("w-full")}
        <p className="mt-1.5 text-[13px] text-muted-foreground">An administrator reviews each request</p>
      </div>
    </div>
  );
}

function Request({ request }: { request: ClubRequest }) {
  const status = REQUEST_STATUS[request.status] ?? REQUEST_STATUS.pending;
  const sent = formatPostDate(request.created_at);
  return (
    <li className={cn(row, "p-4")}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 font-bold break-words">{request.name}</h2>
        <Badge tone={status.tone} className="mt-0.5">
          {status.label}
        </Badge>
      </div>
      <p className="text-[13px] text-muted-foreground">
        {clubLine(request)}
        {sent ? ` · sent ${sent}` : ""}
      </p>
      {request.status === "rejected" && request.rejection_reason ? (
        <p className="mt-2 text-sm break-words whitespace-pre-line">Reason: {request.rejection_reason}</p>
      ) : null}
      {request.status === "approved" ? (
        // The request became the club, with the same number
        <Link href={`/clubs/${request.id}`} aria-label={`Open club ${request.name}`} className={cn(buttons.outline, "mt-2.5")}>
          Open club
        </Link>
      ) : null}
    </li>
  );
}
