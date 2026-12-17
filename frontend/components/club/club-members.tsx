"use client";

import { Crown, Shield, UserMinus, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Avatar } from "@/components/avatar";
import { ActionMenu, type MenuAction } from "@/components/ui/action-menu";
import { RoleChip } from "@/components/ui/badge";
import type { ClubMember } from "@/lib/clubs";
import { personLine } from "@/lib/display";
import type { MembershipRole } from "@/lib/profile";
import { buttons, card, focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

export type MemberAction = "make-manager" | "make-member" | "make-captain" | "remove";

const SHOWN = 6;

const LOOK: Record<MemberAction, Pick<MenuAction, "label" | "icon" | "destructive">> = {
  "make-manager": { label: "Make manager", icon: Shield },
  "make-member": { label: "Make member", icon: UserRound },
  "make-captain": { label: "Hand over captain role", icon: Crown },
  remove: { label: "Remove from club", icon: UserMinus, destructive: true },
};

// What the viewer may do to a member (T-08): the Captain changes Manager/Member
// roles, hands over the Captain role and removes anyone but themselves; a
// Manager removes regular Members only. Nobody acts on the Captain or on themselves.
export function actionsFor(viewerRole: MembershipRole | null, viewerId: number, member: Pick<ClubMember, "user_id" | "role">): MemberAction[] {
  if (member.user_id === viewerId || member.role === "captain") return [];
  if (viewerRole === "captain") return [member.role === "manager" ? "make-member" : "make-manager", "make-captain", "remove"];
  if (viewerRole === "manager" && member.role === "member") return ["remove"];
  return [];
}

export function ClubMembers({
  members,
  memberCount,
  hiddenCount,
  viewerRole,
  viewerId,
  onAction,
}: {
  members: ClubMember[];
  memberCount: number; // the size of the club, also those who are not listed
  hiddenCount: number; // how many keep their clubs private and are not listed for this viewer
  viewerRole: MembershipRole | null;
  viewerId: number;
  onAction: (action: MemberAction, member: ClubMember) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? members : members.slice(0, SHOWN);

  return (
    <section aria-labelledby="members" className={cn(card, "p-5")}>
      <h2 id="members" className="flex items-baseline gap-2 font-display text-[17px] tracking-[-0.02em]">
        Members <span className="font-sans text-[13px] font-semibold tracking-normal text-muted-foreground">{memberCount}</span>
      </h2>
      {memberCount === 0 ? <p className="mt-3 text-sm text-muted-foreground">No members yet.</p> : null}
      <ul className="mt-2">
        {shown.map((member) => {
          const details = personLine(member);
          return (
            <li key={member.user_id} className="flex items-center gap-3 border-t border-hairline/70 py-2.5 first:border-t-0">
              <Avatar name={member.name} photoUrl={member.photo_url} size={40} />
              <div className="min-w-0 flex-1">
                <Link href={`/users/${member.user_id}`} className={cn("block truncate rounded text-[14.5px] font-bold hover:underline", focusRing)}>
                  {member.name}
                  {member.user_id === viewerId ? <span className="font-normal text-muted-foreground"> (you)</span> : null}
                </Link>
                {details ? <p className="truncate text-[12.5px] text-muted-foreground">{details}</p> : null}
              </div>
              {member.role ? <RoleChip role={member.role} /> : null}
              <ActionMenu
                label={`Manage ${member.name}`}
                actions={actionsFor(viewerRole, viewerId, member).map((action) => ({ ...LOOK[action], onSelect: () => onAction(action, member) }))}
                className="border-transparent bg-transparent text-muted-foreground lg:size-9"
              />
            </li>
          );
        })}
      </ul>
      {hiddenCount > 0 ? (
        <p className="mt-2 text-[13px] text-muted-foreground">
          {hiddenCount === 1 ? "1 member keeps their clubs private." : `${hiddenCount} members keep their clubs private.`}
        </p>
      ) : null}
      {members.length > SHOWN ? (
        <button type="button" aria-expanded={showAll} onClick={() => setShowAll((value) => !value)} className={cn(buttons.outline, "mt-3 w-full")}>
          {showAll ? "Show fewer" : `See all ${members.length} members`}
        </button>
      ) : null}
    </section>
  );
}
