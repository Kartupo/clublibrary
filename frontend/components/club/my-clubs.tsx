"use client";

import { FileText, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ClubRow } from "@/components/club/club-row";
import { usePhonePage } from "@/components/shell-context";
import { barOnPage, PhoneBar } from "@/components/ui/phone-bar";
import { Bone, RowSkeleton } from "@/components/ui/skeleton";
import { EmptyState, StaleNotice, StateView } from "@/components/ui/states";
import { getMyClubs } from "@/lib/profile";
import { buttons } from "@/lib/styles";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// My clubs (M-13, FR-48): the clubs the user is in with their role, the ones they follow, and join
// requests still waiting. Two columns on a computer, one list on phones.
export function MyClubs() {
  usePhonePage({ bar: false });
  const { session } = useSession();
  const token = session?.token ?? "";
  const { state, reload, retry } = useRemoteData(token ? "my-clubs" : null, () => getMyClubs(token));

  const requests = (text: string, className: string) => (
    <Link href="/clubs/requests" className={cn(buttons.outline, className)}>
      <FileText className="size-4" aria-hidden /> {text}
    </Link>
  );
  return (
    <div>
      <PhoneBar className={barOnPage} title="Clubs" end={requests("My requests", "h-10 px-3")} />
      <div className="mb-5 flex items-center justify-between gap-3 max-lg:hidden">
        <h1 className="font-display text-[28px] leading-tight tracking-[-0.02em]">My clubs</h1>
        {requests("My club requests", "")}
      </div>
      <StateView
        state={state}
        onRetry={retry}
        loadingLabel="Loading your clubs"
        failedTitle="Could not load your clubs"
        missingTitle="You have no clubs"
        skeleton={<MyClubsSkeleton />}
      />
      {state.status === "ready" ? (
        <>
          <StaleNotice state={state} onRetry={reload} className="mb-5" />
          <Lists {...state.data} />
        </>
      ) : null}
    </div>
  );
}

function Lists({ memberships, following, pending_requests: pending }: Awaited<ReturnType<typeof getMyClubs>>) {
  if (memberships.length + following.length + pending.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No clubs yet"
        message="Join or follow clubs and project teams to see them here."
        action={
          <Link href="/discover" className={buttons.primary}>
            Discover clubs
          </Link>
        }
      />
    );
  }
  const joined =
    memberships.length > 0 ? (
      <Group title="Joined" count={memberships.length}>
        {memberships.map(({ club, role }) => (
          <ClubRow key={club.id} club={club} role={role} />
        ))}
      </Group>
    ) : null;
  const others =
    following.length + pending.length > 0 ? (
      <div className="flex flex-col gap-6">
        {following.length > 0 ? (
          <Group title="Following" count={following.length}>
            {following.map(({ club }) => (
              <ClubRow key={club.id} club={club} />
            ))}
          </Group>
        ) : null}
        {pending.length > 0 ? (
          <Group title="Waiting for approval" count={pending.length}>
            {pending.map(({ request_id, club }) => (
              <ClubRow key={request_id} club={club} pending />
            ))}
          </Group>
        ) : null}
      </div>
    ) : null;
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 lg:gap-7">
      {joined}
      {others}
    </div>
  );
}

function Group({ title, count, children }: { title: string; count: number; children: ReactNode[] }) {
  return (
    <section aria-label={title} className="min-w-0">
      <h2 className="mb-2.5 flex items-baseline justify-between gap-3 font-display text-[17px] tracking-[-0.02em]">
        {title} <span className="font-sans text-[13px] font-semibold tracking-normal text-muted-foreground">{count}</span>
      </h2>
      <div className="flex flex-col gap-2.5">{children}</div>
    </section>
  );
}

function MyClubsSkeleton() {
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 lg:gap-7">
      {[0, 1].map((column) => (
        <div key={column} className="flex flex-col gap-2.5">
          <Bone className="mb-1 h-5 w-24" />
          <RowSkeleton />
          <RowSkeleton />
        </div>
      ))}
    </div>
  );
}
