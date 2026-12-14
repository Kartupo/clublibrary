"use client";

import { Check, ChevronRight, ExternalLink, FileCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { LinkRow, LinkTable } from "@/components/admin/link-table";
import { usePendingRequests } from "@/components/admin/pending-requests";
import { RejectRequest } from "@/components/admin/reject-request";
import { Avatar } from "@/components/avatar";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog, type Question } from "@/components/ui/confirm-dialog";
import { Crumb } from "@/components/ui/phone-bar";
import { Bone, RowSkeleton } from "@/components/ui/skeleton";
import { EmptyState, Notice, StaleNotice, StateView } from "@/components/ui/states";
import { approveClubRequest, getProofLink, rejectClubRequest, type AdminClubRequest } from "@/lib/club-requests";
import { shortDate } from "@/lib/dates";
import { clubLine, personLine } from "@/lib/display";
import { buttons, card, focusRing, row } from "@/lib/styles";
import { useAction } from "@/lib/use-action";
import { useMediaQuery } from "@/lib/use-media-query";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

const LIST = "/admin/requests";

// Requests for new clubs and project teams (W-01, FR-27 to FR-29): the oldest first. On a computer
// the chosen one is shown beside the table; on phones it opens in place of the list. Which one is
// chosen is in the address (?request=12), so Back and reload keep it.
export function AdminRequests() {
  const router = useRouter();
  const { session } = useSession();
  const token = session?.token ?? "";
  const { state, reload, retry, update } = usePendingRequests();
  const wide = useMediaQuery("(min-width: 1024px)");
  const asked = Number(useSearchParams().get("request"));
  const { feedback, setFeedback } = useAction();
  const [question, setQuestion] = useState<Question | null>(null);
  const [rejecting, setRejecting] = useState<AdminClubRequest | null>(null);

  // The menu loads the list when it is drawn: on a later visit it is loaded again
  const loading = useRef(true);
  useLayoutEffect(() => {
    loading.current = state.status === "loading";
  });
  useEffect(() => {
    if (!loading.current) void reload();
  }, [reload]);

  // The request with the button that had the focus is gone after an answer
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (feedback?.ok) title.current?.focus();
  }, [feedback]);

  if (state.status !== "ready") {
    return (
      <StateView
        state={state}
        onRetry={retry}
        loadingLabel="Loading the club requests"
        failedTitle="Could not load the club requests"
        missingTitle="There are no club requests"
        skeleton={<RequestsSkeleton />}
      />
    );
  }

  const requests = state.data;
  const found = requests.find((request) => request.id === asked);
  const chosen = found ?? (wide ? requests[0] : undefined);
  // Back on a request that another administrator has answered meanwhile
  const gone = asked > 0 && !found && !feedback;

  // Someone else may have answered it meanwhile, so the list is loaded again also when it fails
  const answering = (id: number, action: () => Promise<unknown>) => async () => {
    try {
      await action();
      update((list) => list.filter((request) => request.id !== id));
    } finally {
      void reload();
    }
  };
  function answered(text: string) {
    setFeedback({ ok: true, text });
    router.replace(LIST);
  }

  const details = chosen ? (
    <RequestDetails
      key={chosen.id}
      request={chosen}
      token={token}
      onApprove={() => {
        setFeedback(null);
        const who = chosen.requester?.name ?? "The requester";
        setQuestion({
          title: `Approve ${chosen.name}?`,
          text: `${who} becomes the Captain, and everyone on Clublibrary can find the ${chosen.kind === "club" ? "club" : "project team"}. This cannot be undone.`,
          button: "Approve",
          action: answering(chosen.id, () => approveClubRequest(token, chosen.id)),
          onDone: () => answered(`${chosen.name} is approved. ${who} is its Captain.`),
        });
      }}
      onReject={() => {
        setFeedback(null);
        setRejecting(chosen);
      }}
    />
  ) : null;

  return (
    <div>
      {details && !wide ? <Crumb href={LIST}>Club requests</Crumb> : null}
      <div className={cn("mb-4 flex items-baseline justify-between gap-3", details && !wide && "sr-only")}>
        <h1 ref={title} tabIndex={-1} className="font-display text-xl leading-tight tracking-[-0.02em] outline-none lg:text-[28px]">
          Club requests
        </h1>
        <span className="text-sm font-semibold text-muted-foreground">{requests.length} pending</span>
      </div>
      <Notice feedback={gone ? { ok: true, text: "That request has already been answered." } : feedback} className="mb-4" />
      <StaleNotice state={state} onRetry={reload} className="mb-4" />

      {requests.length === 0 ? (
        <EmptyState icon={FileCheck} title="No requests waiting" message="When a student asks for a new club or project team, you answer it here." />
      ) : wide ? (
        <div className="grid grid-cols-[minmax(0,1fr)_420px] items-start gap-6">
          <LinkTable label="Pending club requests, the oldest first" head={["Name", "Requester", "Date"]}>
            {requests.map((request) => (
              <LinkRow
                key={request.id}
                href={`${LIST}?request=${request.id}`}
                replace
                current={request === chosen}
                name={request.name}
                after={request.has_duplicate_pending_name ? <Badge tone="accent">Same name</Badge> : null}
                cells={[request.requester?.name ?? "Deleted user", <span key="date" className="whitespace-nowrap">{shortDate(request.created_at)}</span>]}
              />
            ))}
          </LinkTable>
          {details}
        </div>
      ) : (
        (details ?? (
          <ul className="flex flex-col gap-2.5">
            {requests.map((request) => (
              <li key={request.id}>
                <Link href={`${LIST}?request=${request.id}`} className={cn(row, "flex items-center gap-3 p-3.5", focusRing)}>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold">
                      <span className="min-w-0 break-words">{request.name}</span>
                      {request.has_duplicate_pending_name ? <Badge tone="accent">Same name</Badge> : null}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">{clubLine(request)}</span>
                    <span className="block text-[13px] text-muted-foreground">
                      {[request.requester?.name ?? "Deleted user", shortDate(request.created_at)].filter(Boolean).join(", ")}
                    </span>
                  </span>
                  <ChevronRight className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ))
      )}

      <ConfirmDialog question={question} onClose={() => setQuestion(null)} />
      <RejectRequest
        request={rejecting}
        onClose={() => setRejecting(null)}
        onReject={(request, reason) => answering(request.id, () => rejectClubRequest(token, request.id, reason))()}
        onDone={(request) => answered(`The request for ${request.name} is rejected.`)}
      />
    </div>
  );
}

function RequestDetails({ request, token, onApprove, onReject }: { request: AdminClubRequest; token: string; onApprove: () => void; onReject: () => void }) {
  const { requester } = request;
  const { busy, feedback, run } = useAction();
  const sent = shortDate(request.created_at);

  // The link works for five minutes, so it is asked for on the click (FR-25). The tab is opened
  // first: a browser blocks one that opens later.
  function openProof() {
    const tab = window.open("", "_blank");
    void run("proof", async () => {
      try {
        const link = await getProofLink(token, request.id);
        if (tab) {
          tab.opener = null;
          tab.location.replace(link);
        } else window.location.assign(link);
      } catch (err) {
        tab?.close();
        throw err;
      }
    });
  }

  return (
    <section aria-labelledby="request" className={cn(card, "flex flex-col gap-3.5 p-5 lg:p-[22px]")}>
      <div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 id="request" className="min-w-0 font-display text-xl leading-tight tracking-[-0.02em] break-words">
            {request.name}
          </h2>
          {request.has_duplicate_pending_name ? <Badge tone="accent">Same name</Badge> : null}
        </div>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {clubLine(request)}
          {sent ? ` · sent ${sent}` : ""}
        </p>
        {request.has_duplicate_pending_name ? <p className="mt-1 text-[13px]">Another pending request uses this name. Only one of them can be approved.</p> : null}
      </div>

      {requester ? (
        <div className="flex items-center gap-2.5">
          <Avatar name={requester.name} photoUrl={requester.photo_url} size={40} />
          <div className="min-w-0">
            <Link href={`/users/${requester.id}`} className={cn("block truncate rounded text-sm font-bold hover:underline max-lg:-my-3 max-lg:py-3", focusRing)}>
              {requester.name}
            </Link>
            <p className="text-[13px] break-all text-muted-foreground">{requester.email}</p>
            {personLine(requester) ? <p className="text-[13px] text-muted-foreground">{personLine(requester)}</p> : null}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">The student who sent this has deleted their account, so it can only be rejected.</p>
      )}

      <p className="text-[14.5px] leading-relaxed break-words whitespace-pre-line">
        {request.description || <span className="text-muted-foreground">No description.</span>}
      </p>
      {request.contact_info ? (
        <p className="text-[13.5px] text-muted-foreground">
          Contact: <b className="font-semibold break-all text-foreground">{request.contact_info}</b>
        </p>
      ) : null}

      {request.has_proof ? (
        <button type="button" onClick={openProof} disabled={busy !== null} className={cn(buttons.outline, "self-start")}>
          <ExternalLink className="size-4" aria-hidden /> Open proof
        </button>
      ) : (
        <p className="text-sm text-muted-foreground">No proof is attached.</p>
      )}
      <Notice feedback={feedback} />

      <div className="flex flex-col gap-3 border-t border-hairline pt-4">
        <div className="flex flex-wrap gap-2.5">
          {requester ? (
            <button type="button" onClick={onApprove} className={buttons.primary}>
              <Check className="size-4" aria-hidden /> Approve
            </button>
          ) : null}
          <button type="button" onClick={onReject} className={cn(buttons.outline, "text-destructive")}>
            Reject…
          </button>
        </div>
        <p className="text-[13px] text-muted-foreground">
          {requester ? `Approving makes ${requester.name} the Captain. ` : ""}A rejection needs a reason, which the requester sees.
        </p>
      </div>
    </section>
  );
}

function RequestsSkeleton() {
  return (
    <div>
      <Bone className="mb-5 h-8 w-52" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex flex-col gap-2.5">
          <RowSkeleton />
          <RowSkeleton />
          <RowSkeleton />
        </div>
        <Bone className="h-80 rounded-[18px] max-lg:hidden" />
      </div>
    </div>
  );
}
