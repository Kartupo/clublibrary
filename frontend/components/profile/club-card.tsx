import Link from "next/link";

import { ClubBadge } from "@/components/profile/club-badge";
import { RoleChip } from "@/components/ui/badge";
import { categoryOf, KIND, yearOf } from "@/lib/display";
import type { ClubCard, MembershipRole } from "@/lib/profile";

// One club in a profile's club grid: cover (logo or dotted band), badge, name, kind and
// category. The role chip sits on the cover only when the role may be shown.
export function ProfileClubCard({ club, role, joinedAt }: { club: ClubCard; role?: MembershipRole; joinedAt?: string | null }) {
  const since = yearOf(joinedAt ?? null);
  const category = categoryOf(club.category);
  return (
    <li className="overflow-hidden rounded-[18px] bg-white shadow-[0_1px_2px_rgba(59,47,38,.06),0_6px_18px_rgba(59,47,38,.06)] transition-shadow has-[a:hover]:shadow-[0_2px_4px_rgba(59,47,38,.08),0_12px_28px_rgba(59,47,38,.12)]">
      <Link href={`/clubs/${club.id}`} className="block outline-none focus-visible:ring-3 focus-visible:ring-ring/40 rounded-[18px]">
        <div className="relative h-32">
          {club.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- Cloudinary already serves resized images
            <img src={club.logo_url} alt="" className="size-full object-cover" />
          ) : (
            <div aria-hidden className="size-full" style={{ backgroundColor: `color-mix(in srgb, ${category.color} 12%, white)` }}>
              <div className="dot-band size-full" style={{ ["--dot" as string]: category.color }} />
            </div>
          )}
          {role ? <RoleChip role={role} className="absolute top-2.5 right-2.5" /> : null}
        </div>
        <ClubBadge club={club} size={44} className="relative -mt-[22px] ml-4 border-[3px] border-white" />
        <div className="px-4 pt-2 pb-4">
          <h3 className="font-display text-[16.5px] tracking-[-0.02em]">{club.name}</h3>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            {KIND[club.kind]}, {category.label}
            {since ? `, since ${since}` : ""}
          </p>
        </div>
      </Link>
    </li>
  );
}
