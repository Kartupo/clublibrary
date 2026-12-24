"use client";

import { LogOut, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ClubBadge, ClubRing } from "@/components/profile/club-badge";
import { ProfileClubCard } from "@/components/profile/club-card";
import { ProfileHeader } from "@/components/profile/profile-header";
import { ThemeSwitch } from "@/components/theme-switch";
import { useShell } from "@/components/shell-context";
import { Bone, HeaderSkeleton } from "@/components/ui/skeleton";
import { StaleNotice, StateView } from "@/components/ui/states";
import { categoryOf } from "@/lib/display";
import { CLUB_VISIBILITY_LABEL, getMe, getMyClubs } from "@/lib/profile";
import { saveSession, sessionToken } from "@/lib/session";
import { buttons, focusRing } from "@/lib/styles";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// Your own profile (WBS-5.2, FR-20, FR-48): your details, the clubs you are a
// member of with your role, the clubs you follow, and join requests still waiting.
export function MyProfile() {
  const { session } = useSession();
  const token = session?.token ?? "";
  const { logOut, leaving } = useShell();
  const [showAllFollowing, setShowAllFollowing] = useState(false);
  const { state, retry, reload } = useRemoteData(token ? "my-profile" : null, async () => {
    const [user, clubs] = await Promise.all([getMe(token), getMyClubs(token)]);
    // Keep the stored name and photo up to date, unless the user logged out meanwhile
    if (sessionToken() === token) saveSession({ token, user });
    return { user, clubs };
  });

  if (state.status !== "ready") {
    return (
      <StateView
        state={state}
        onRetry={retry}
        loadingLabel="Loading your profile"
        failedTitle="Could not load your profile"
        missingTitle="Your profile does not exist"
        skeleton={<ProfileSkeleton />}
      />
    );
  }

  const { user, clubs } = state.data;
  const following = clubs.following;

  return (
    <div className="flex flex-col gap-9">
      <StaleNotice state={state} onRetry={reload} />
      <ProfileHeader
        person={user}
        action={
          <Link href="/profile/edit" className={buttons.outline}>
            <Pencil className="size-4" aria-hidden /> Edit profile
          </Link>
        }
        stats={[
          { value: clubs.memberships.length, label: "clubs" },
          { value: following.length, label: "following" },
          { value: clubs.pending_requests.length, label: "waiting" },
        ]}
      />

      <section aria-labelledby="my-clubs">
        <h2 id="my-clubs" className="flex items-baseline gap-2.5 font-display text-xl tracking-[-0.02em]">
          My clubs <span className="font-sans text-[13px] font-semibold tracking-normal text-muted-foreground">you are a member</span>
        </h2>
        <ul className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {clubs.memberships.map(({ club, role, joined_at }) => (
            <ProfileClubCard key={club.id} club={club} role={role} joinedAt={joined_at} />
          ))}
          <li>
            <Link
              href="/discover"
              className={cn("grid h-full min-h-[200px] place-items-center rounded-[18px] border-2 border-dashed border-hairline p-6 text-center text-sm font-semibold text-muted-foreground hover:bg-card", focusRing)}
            >
              <span>
                <Plus className="mx-auto mb-1 size-7 text-primary" strokeWidth={1.6} aria-hidden />
                {clubs.memberships.length === 0 ? <span className="mb-1 block">You are not in a club yet.</span> : null}
                Find a club to join
              </span>
            </Link>
          </li>
        </ul>
        {CLUB_VISIBILITY_LABEL[user.club_visibility] ? (
          <p className="mt-3 text-[13px] text-muted-foreground">
            Visible to others: {CLUB_VISIBILITY_LABEL[user.club_visibility]}
          </p>
        ) : null}
      </section>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <section aria-labelledby="following" className="rounded-[18px] bg-card p-5 shadow-card">
          {following.length === 0 ? (
            <>
              <h2 id="following" className="text-[17px] font-bold">Following no clubs yet</h2>
              <p className="mt-1 text-[13.5px] text-muted-foreground">Follow a club to see its posts and events in your feed.</p>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex pr-4">
                  {following.slice(0, 4).map(({ club }) => (
                    <span key={club.id} className="-mr-4">
                      <ClubRing club={club} size={70} />
                    </span>
                  ))}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 id="following" className="text-[17px] font-bold sm:whitespace-nowrap">
                    Following {following.length} {following.length === 1 ? "club" : "clubs"}
                  </h2>
                  <p className="truncate text-[13.5px] text-muted-foreground">{following.map(({ club }) => club.name).join(", ")}</p>
                </div>
                <button
                    type="button"
                    aria-expanded={showAllFollowing}
                    onClick={() => setShowAllFollowing((open) => !open)}
                    className={buttons.outline}
                  >
                    {showAllFollowing ? "Hide" : "See all"}
                  </button>
              </div>
              {showAllFollowing ? (
                <ul className="mt-4 flex flex-col">
                  {following.map(({ club }) => (
                    <li key={club.id} className="flex items-center gap-3 border-t border-hairline py-2.5">
                      <ClubBadge club={club} size={34} />
                      <Link href={`/clubs/${club.id}`} className="flex-1 font-semibold hover:underline">{club.name}</Link>
                      <span className="text-[12.5px] text-muted-foreground">{categoryOf(club.category).label}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </section>

        {clubs.pending_requests.length > 0 ? (
          <section aria-labelledby="waiting" className="rounded-[18px] border-2 border-dashed border-hairline p-5">
            <h2 id="waiting" className="sr-only">Waiting for approval</h2>
            <ul className="flex flex-col gap-4">
              {clubs.pending_requests.map(({ request_id, club }) => (
                <li key={request_id} className="flex items-center gap-4">
                  <span className="opacity-60">
                    <ClubRing club={club} size={64} />
                  </span>
                  <div>
                    <Link href={`/clubs/${club.id}`} className="font-bold hover:underline">{club.name}</Link>
                    <p className="text-[13.5px] text-muted-foreground">Membership request sent. The Captain or a Manager will decide.</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {/* On a computer these are in the side menu; the tabs of a phone have no room for them */}
      <div className="flex flex-col gap-3 lg:hidden">
        <ThemeSwitch className="w-full max-w-[320px]" />
        <button type="button" onClick={logOut} disabled={leaving} className={`${buttons.outline} self-start`}>
          <LogOut className="size-4" aria-hidden /> {leaving ? "Logging out…" : "Log out"}
        </button>
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="flex flex-col gap-9">
      <HeaderSkeleton round />
      <div>
        <Bone className="h-6 w-32" />
        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <Bone className="h-[216px] rounded-[18px]" />
          <Bone className="h-[216px] rounded-[18px]" />
        </div>
      </div>
    </div>
  );
}
