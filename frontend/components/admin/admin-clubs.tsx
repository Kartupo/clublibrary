"use client";

import { ChevronRight, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { LinkRow, LinkTable } from "@/components/admin/link-table";
import { ClubBadge } from "@/components/profile/club-badge";
import { SearchBox } from "@/components/ui/search-box";
import { Bone, RowSkeleton } from "@/components/ui/skeleton";
import { EmptyState, StaleNotice, StateView } from "@/components/ui/states";
import { getAdminClubs } from "@/lib/club-requests";
import { categoryOf, searchKey } from "@/lib/display";
import { focusRing, row } from "@/lib/styles";
import { useMediaQuery } from "@/lib/use-media-query";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// Every approved club with its Captain (W-02). A club opens as everyone sees it, but read only, and
// there its Captain can be changed (components/club/club-page.tsx).
export function AdminClubs() {
  const { session } = useSession();
  const token = session?.token ?? "";
  const { state, reload, retry } = useRemoteData(token ? "admin-clubs" : null, () => getAdminClubs(token));
  const wide = useMediaQuery("(min-width: 1024px)");
  const [query, setQuery] = useState("");

  if (state.status !== "ready") {
    return (
      <StateView
        state={state}
        onRetry={retry}
        loadingLabel="Loading the clubs"
        failedTitle="Could not load the clubs"
        missingTitle="There are no clubs"
        skeleton={
          <div className="flex flex-col gap-2.5">
            <Bone className="mb-2 h-8 w-32" />
            <RowSkeleton />
            <RowSkeleton />
            <RowSkeleton />
          </div>
        }
      />
    );
  }

  const wanted = searchKey(query);
  const clubs = state.data.filter((club) => searchKey(`${club.name} ${club.captain?.name ?? ""}`).includes(wanted));
  return (
    <div>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h1 className="font-display text-xl leading-tight tracking-[-0.02em] lg:text-[28px]">Clubs</h1>
        <span role="status" className="text-sm font-semibold text-muted-foreground">
          {clubs.length} {clubs.length === 1 ? "club" : "clubs"}
        </span>
      </div>
      <StaleNotice state={state} onRetry={reload} className="mb-4" />

      {state.data.length === 0 ? (
        <EmptyState icon={Users} title="No clubs yet" message="A club shows up here once its request is approved." />
      ) : (
        <>
          <SearchBox label="Search clubs or Captains" value={query} onChange={setQuery} className="mb-3.5 lg:max-w-[340px]" />
          {clubs.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">No club or Captain matches “{query.trim()}”.</p>
          ) : wide ? (
            <LinkTable label="Clubs and project teams" head={["Club", "Category", "Members", "Captain"]}>
              {clubs.map((club) => (
                <LinkRow
                  key={club.id}
                  href={`/clubs/${club.id}`}
                  name={club.name}
                  before={<ClubBadge club={club} size={32} />}
                  cells={[categoryOf(club.category).label, club.member_count, club.captain?.name ?? "No Captain"]}
                />
              ))}
            </LinkTable>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {clubs.map((club) => (
                <li key={club.id}>
                  <Link href={`/clubs/${club.id}`} className={cn(row, "flex items-center gap-3 p-3", focusRing)}>
                    <ClubBadge club={club} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-bold break-words">{club.name}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">{club.captain ? `Captain: ${club.captain.name}` : "No Captain"}</span>
                    </span>
                    <ChevronRight className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
