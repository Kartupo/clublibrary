import Link from "next/link";

import { Avatar } from "@/components/avatar";
import type { JoinRequest } from "@/lib/clubs";
import { personLine } from "@/lib/display";
import { buttons, card, focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

// Students who asked to join, for the Captain and Managers (FR-45). The name opens the profile,
// to decide about the request.
export function JoinRequests({
  requests,
  busy,
  onDecide,
}: {
  requests: JoinRequest[];
  busy: boolean;
  onDecide: (request: JoinRequest, decision: "approve" | "reject") => void;
}) {
  return (
    <section aria-labelledby="requests" className={cn(card, "border-2 border-sand p-5")}>
      <h2 id="requests" className="flex items-baseline gap-2 font-display text-[17px] tracking-[-0.02em]">
        Join requests <span className="font-sans text-[13px] font-semibold tracking-normal text-muted-foreground">{requests.length} waiting</span>
      </h2>
      {requests.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No requests waiting.</p> : null}
      <ul className="mt-2">
        {requests.map((request) => (
          <li key={request.id} className="flex flex-wrap items-center gap-3 border-t border-hairline/70 py-2.5 first:border-t-0">
            <Avatar name={request.user.name} photoUrl={request.user.photo_url} size={40} />
            <div className="min-w-0 flex-1">
              <Link href={`/users/${request.user.id}`} className={cn("block truncate rounded text-[14.5px] font-bold hover:underline", focusRing)}>
                {request.user.name}
              </Link>
              <p className="truncate text-[12.5px] text-muted-foreground">{personLine(request.user) || "Student"}</p>
            </div>
            <div className="flex w-full gap-2 pl-[52px]">
              <button type="button" disabled={busy} aria-label={`Approve ${request.user.name}`} onClick={() => onDecide(request, "approve")} className={buttons.primary}>
                Approve
              </button>
              <button type="button" disabled={busy} aria-label={`Reject ${request.user.name}`} onClick={() => onDecide(request, "reject")} className={buttons.outline}>
                Reject
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
