"use client";

import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { ClubBadge, ClubRing } from "@/components/profile/club-badge";
import { ProfileHeader } from "@/components/profile/profile-header";
import { ApiError } from "@/lib/api";
import { errorMessage, type User } from "@/lib/auth";
import { CATEGORY, KIND, ROLE, yearOf } from "@/lib/display";
import { getMe, getMyClubs, type MyClubs } from "@/lib/profile";
import { clearSession, saveSession } from "@/lib/session";
import { useSession } from "@/lib/use-session";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; user: User; clubs: MyClubs };

// Your own profile (WBS-5.2, FR-20, FR-48): your details, the clubs you are a
// member of with your role, the clubs you follow, and join requests still waiting.
export function MyProfile() {
  const { session } = useSession();
  const token = session?.token ?? "";
  const [state, setState] = useState<State>({ status: "loading" });
  const [showAllFollowing, setShowAllFollowing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [user, clubs] = await Promise.all([getMe(token), getMyClubs(token)]);
      saveSession({ token, user }); // keep the stored name and photo up to date
      setState({ status: "ready", user, clubs });
    } catch (err) {
      // 401: the session ended, so log out here too (the menu then sends the user to the login page)
      if (err instanceof ApiError && err.status === 401) clearSession();
      else setState({ status: "error", message: errorMessage(err) });
    }
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data when the page opens
    load();
  }, [load]);

  if (state.status === "loading") return <p className="py-20 text-center text-muted-foreground">Loading your profile…</p>;
  if (state.status === "error") {
    return (
      <div className="py-20 text-center">
        <p className="text-destructive">{state.message}</p>
        <button type="button" onClick={() => { setState({ status: "loading" }); load(); }} className="mt-4 h-10 rounded-xl border border-[#E7DCC8] bg-white px-4 font-bold">
          Try again
        </button>
      </div>
    );
  }

  const { user, clubs } = state;
  const following = clubs.following;

  return (
    <div className="flex flex-col gap-9">
      <ProfileHeader
        person={user}
        action={
          <Link href="/profile/edit" className="inline-flex h-10 items-center gap-2 rounded-xl border whitespace-nowrap border-[#E7DCC8] bg-white px-4 text-sm font-bold outline-none hover:bg-[#F5F3EF] focus-visible:ring-3 focus-visible:ring-ring/40">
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
          {clubs.memberships.map(({ club, role, joined_at }) => {
            const since = yearOf(joined_at);
            return (
              <li key={club.id} className="overflow-hidden rounded-[18px] bg-white shadow-[0_1px_2px_rgba(59,47,38,.06),0_6px_18px_rgba(59,47,38,.06)] transition-shadow has-[a:hover]:shadow-[0_2px_4px_rgba(59,47,38,.08),0_12px_28px_rgba(59,47,38,.12)]">
                <Link href={`/clubs/${club.id}`} className="block outline-none focus-visible:ring-3 focus-visible:ring-ring/40 rounded-[18px]">
                <div className="relative h-32">
                  {club.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary already serves resized images
                    <img src={club.logo_url} alt="" className="size-full object-cover" />
                  ) : (
                    <div aria-hidden className="size-full" style={{ backgroundColor: `color-mix(in srgb, ${CATEGORY[club.category].color} 12%, white)` }}>
                      <div className="dot-band size-full" style={{ ["--dot" as string]: CATEGORY[club.category].color }} />
                    </div>
                  )}
                  <span className="absolute top-2.5 right-2.5 rounded-lg px-2 py-1 text-[11.5px] font-bold text-white" style={{ background: ROLE[role].color }}>
                    {ROLE[role].label}
                  </span>
                </div>
                <ClubBadge club={club} size={44} className="relative -mt-[22px] ml-4 border-[3px] border-white" />
                <div className="px-4 pt-2 pb-4">
                  <h3 className="font-display text-[16.5px] tracking-[-0.02em]">{club.name}</h3>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    {KIND[club.kind]}, {CATEGORY[club.category].label}
                    {since ? `, since ${since}` : ""}
                  </p>
                </div>
                </Link>
              </li>
            );
          })}
          <li className="grid min-h-[200px] place-items-center rounded-[18px] border-2 border-dashed border-[#E7DCC8] p-6 text-center text-sm font-semibold text-muted-foreground">
            <div>
              <Plus className="mx-auto mb-1 size-7 text-primary" strokeWidth={1.6} aria-hidden />
              {clubs.memberships.length === 0 ? "You are not in a club yet." : "Find a club to join"}
              <span className="mt-1 block text-[12.5px] font-normal">Explore clubs is coming soon</span>
            </div>
          </li>
        </ul>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <section aria-labelledby="following" className="rounded-[18px] bg-white p-5 shadow-[0_1px_2px_rgba(59,47,38,.06),0_6px_18px_rgba(59,47,38,.06)]">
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
                    className="h-9 shrink-0 rounded-xl border border-[#E7DCC8] bg-white px-4 text-sm font-bold outline-none hover:bg-[#F5F3EF] focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    {showAllFollowing ? "Hide" : "See all"}
                  </button>
              </div>
              {showAllFollowing ? (
                <ul className="mt-4 flex flex-col">
                  {following.map(({ club }) => (
                    <li key={club.id} className="flex items-center gap-3 border-t border-[#F0E8DA] py-2.5">
                      <ClubBadge club={club} size={34} />
                      <Link href={`/clubs/${club.id}`} className="flex-1 font-semibold hover:underline">{club.name}</Link>
                      <span className="text-[12.5px] text-muted-foreground">{CATEGORY[club.category].label}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </section>

        {clubs.pending_requests.length > 0 ? (
          <section aria-labelledby="waiting" className="rounded-[18px] border-2 border-dashed border-[#E7DCC8] p-5">
            <h2 id="waiting" className="sr-only">Waiting for approval</h2>
            <ul className="flex flex-col gap-4">
              {clubs.pending_requests.map(({ request_id, club }) => (
                <li key={request_id} className="flex items-center gap-4">
                  <span className="opacity-60">
                    <ClubRing club={club} size={64} />
                  </span>
                  <div>
                    <Link href={`/clubs/${club.id}`} className="font-bold hover:underline">{club.name}</Link>
                    <p className="text-[13.5px] text-muted-foreground">Membership request sent. The captain will decide.</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
