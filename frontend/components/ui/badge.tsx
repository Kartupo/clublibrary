import type { ReactNode } from "react";

import { ROLE } from "@/lib/display";
import type { MembershipRole } from "@/lib/profile";
import { cn } from "@/lib/utils";

const TONE = {
  neutral: "bg-sand text-foreground",
  accent: "bg-accent text-accent-foreground",
  primary: "bg-primary text-primary-foreground",
};

// A small label (style guide: badge): sand for something neutral ("Members only"), terracotta for
// what is new or waiting ("Pending", "Same name"), teal for what went well ("Approved").
export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: keyof typeof TONE; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-lg px-2 py-0.5 text-xs leading-5 font-bold whitespace-nowrap", TONE[tone], className)}>
      {children}
    </span>
  );
}

// Member, Manager or Captain (style guide: role chip)
export function RoleChip({ role, className }: { role: MembershipRole; className?: string }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center rounded-lg px-2 py-0.5 text-xs leading-5 font-bold text-white", className)}
      style={{ background: ROLE[role].color }}
    >
      {ROLE[role].label}
    </span>
  );
}

// Who can see an event, in the words of the app
export function VisibilityBadge({ visibility }: { visibility: "public" | "members" }) {
  return <Badge>{visibility === "members" ? "Members only" : "Public"}</Badge>;
}
