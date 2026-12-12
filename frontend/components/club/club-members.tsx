"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/avatar";
import type { ClubMember } from "@/lib/clubs";
import { ROLE, studyYearLabel } from "@/lib/display";
import type { MembershipRole } from "@/lib/profile";

export type MemberAction = "make-manager" | "make-member" | "make-captain" | "remove";

const SHOWN = 6;

// What the viewer may do to a member (T-08): the Captain changes Manager/Member
// roles, hands over the Captain role and removes anyone but themselves; a
// Manager removes regular Members only. Nobody acts on the Captain or on themselves.
function actionsFor(viewerRole: MembershipRole | null, viewerId: number, member: ClubMember): { action: MemberAction; label: string }[] {
  if (member.user_id === viewerId || member.role === "captain") return [];
  if (viewerRole === "captain") {
    return [
      member.role === "manager"
        ? { action: "make-member", label: "Make member" }
        : { action: "make-manager", label: "Make manager" },
      { action: "make-captain", label: "Hand over captain role" },
      { action: "remove", label: "Remove from club" },
    ];
  }
  if (viewerRole === "manager" && member.role === "member") return [{ action: "remove", label: "Remove from club" }];
  return [];
}

function MemberMenu({ items, name, onPick }: { items: { action: MemberAction; label: string }[]; name: string; onPick: (action: MemberAction) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={`Manage ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="grid size-8 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <MoreHorizontal className="size-5" aria-hidden />
      </button>
      {open ? (
        <ul role="menu" className="absolute top-9 right-0 z-10 w-56 rounded-xl border border-[#E7DCC8] bg-white p-1.5 shadow-[0_12px_30px_rgba(59,47,38,.16)]">
          {items.map((item) => (
            <li key={item.action} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onPick(item.action);
                }}
                className={`w-full rounded-lg px-3 py-2 text-left text-sm font-semibold outline-none hover:bg-background focus-visible:bg-background ${item.action === "remove" ? "text-destructive" : ""}`}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function ClubMembers({
  members,
  viewerRole,
  viewerId,
  onAction,
}: {
  members: ClubMember[];
  viewerRole: MembershipRole | null;
  viewerId: number;
  onAction: (action: MemberAction, member: ClubMember) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? members : members.slice(0, SHOWN);

  return (
    <section aria-labelledby="members" className="rounded-[18px] bg-white p-5 shadow-[0_1px_2px_rgba(59,47,38,.06),0_6px_18px_rgba(59,47,38,.06)]">
      <h2 id="members" className="flex items-baseline gap-2 font-display text-[17px] tracking-[-0.02em]">
        Members <span className="font-sans text-[13px] font-semibold tracking-normal text-muted-foreground">{members.length}</span>
      </h2>
      {members.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No members yet.</p> : null}
      <ul className="mt-2">
        {shown.map((member) => {
          const items = actionsFor(viewerRole, viewerId, member);
          const details = [member.department, studyYearLabel(member.study_year)].filter(Boolean).join(", ");
          return (
            <li key={member.user_id} className="flex items-center gap-3 border-t border-[#F0E8DA] py-2.5 first:border-t-0">
              <Avatar name={member.name} photoUrl={member.photo_url} size={40} />
              <div className="min-w-0 flex-1">
                <Link href={`/users/${member.user_id}`} className="block truncate text-[14.5px] font-bold hover:underline">
                  {member.name}
                  {member.user_id === viewerId ? <span className="font-normal text-muted-foreground"> (you)</span> : null}
                </Link>
                {details ? <p className="truncate text-[12.5px] text-muted-foreground">{details}</p> : null}
              </div>
              {member.role ? (
                <span className="shrink-0 rounded-lg px-2 py-1 text-[11.5px] font-bold text-white" style={{ background: ROLE[member.role].color }}>
                  {ROLE[member.role].label}
                </span>
              ) : null}
              {items.length > 0 ? <MemberMenu items={items} name={member.name} onPick={(action) => onAction(action, member)} /> : null}
            </li>
          );
        })}
      </ul>
      {members.length > SHOWN ? (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((value) => !value)}
          className="mt-3 h-9 w-full rounded-xl border border-[#E7DCC8] text-sm font-bold outline-none hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          {showAll ? "Show fewer" : `See all ${members.length} members`}
        </button>
      ) : null}
    </section>
  );
}
