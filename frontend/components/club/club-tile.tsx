"use client";

import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ClubBadge } from "@/components/profile/club-badge";
import { RoleChip } from "@/components/ui/badge";
import { ApiError, errorMessage } from "@/lib/api";
import { followClub, unfollowClub } from "@/lib/clubs";
import type { DiscoverClub } from "@/lib/discover";
import { clubLine, membersLabel } from "@/lib/display";
import { endSession } from "@/lib/session";
import { buttons, card, focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

// A club in Discover (FR-75): logo, name, type and category, two lines about it and how many
// members it has. A student who is not in the club can follow it here; members see their role.
export function ClubTile({
  club,
  token,
  onFollowed,
}: {
  club: DiscoverClub;
  token: string;
  onFollowed: (clubId: number, following: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggleFollow() {
    setBusy(true);
    setError("");
    try {
      await (club.is_following ? unfollowClub : followClub)(token, club.id);
      onFollowed(club.id, !club.is_following);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) endSession();
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={cn(card, "flex flex-col gap-2.5 p-4")}>
      <Link href={`/clubs/${club.id}`} className={cn("group flex flex-1 flex-col gap-2.5 rounded-xl", focusRing)}>
        <span className="flex items-center gap-3">
          <ClubBadge club={club} size={46} />
          <span className="min-w-0">
            <span className="line-clamp-2 font-bold break-words group-hover:underline">{club.name}</span>
            <span className="block truncate text-[13px] text-muted-foreground">{clubLine(club)}</span>
          </span>
        </span>
        {club.description ? <span className="line-clamp-2 text-sm break-words">{club.description}</span> : null}
      </Link>
      <div className="flex min-h-11 items-center justify-between gap-3 lg:min-h-10">
        <span className="text-[13px] text-muted-foreground">{membersLabel(club.member_count)}</span>
        {club.my_role === "admin" ? null : club.my_role === "student" ? (
          <button type="button" aria-pressed={club.is_following} aria-label={`Follow ${club.name}`} disabled={busy} onClick={toggleFollow} className={buttons.outline}>
            {club.is_following ? <Check className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
            {club.is_following ? "Following" : "Follow"}
          </button>
        ) : (
          <RoleChip role={club.my_role} />
        )}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </article>
  );
}
