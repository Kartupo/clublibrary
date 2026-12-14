import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { ClubBadge } from "@/components/profile/club-badge";
import { Badge, RoleChip } from "@/components/ui/badge";
import { clubLine } from "@/lib/display";
import type { ClubCard, MembershipRole } from "@/lib/profile";
import { focusRing, row } from "@/lib/styles";
import { cn } from "@/lib/utils";

// One club in a list, which opens its page: My clubs (FR-48). `pending` is a join request the club
// has not answered yet.
export function ClubRow({ club, role, pending = false }: { club: ClubCard; role?: MembershipRole; pending?: boolean }) {
  return (
    <Link
      href={`/clubs/${club.id}`}
      className={cn(row, "flex min-h-16 items-center gap-3 p-3 hover:bg-background", pending && "border-dashed border-sand", focusRing)}
    >
      <ClubBadge club={club} size={44} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-bold break-words">{club.name}</span>
        <span className="block truncate text-[13px] text-muted-foreground">{pending ? "Waiting for the club to answer" : clubLine(club)}</span>
      </span>
      {pending ? <Badge tone="accent">Pending</Badge> : role ? <RoleChip role={role} /> : null}
      {pending ? null : <ChevronRight className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />}
    </Link>
  );
}
