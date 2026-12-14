"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { ProfileClubCard } from "@/components/profile/club-card";
import { ProfileSkeleton } from "@/components/profile/my-profile";
import { ProfileHeader } from "@/components/profile/profile-header";
import { StateView } from "@/components/ui/states";
import { getUser } from "@/lib/profile";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";

// Another student's profile (FR-22): only the public fields, nothing to edit.
// Opening your own id goes to your own profile page.
export function UserProfile({ id }: { id: number }) {
  const router = useRouter();
  const { session } = useSession();
  const token = session?.token ?? "";
  const validId = Number.isInteger(id) && id > 0;
  const { state, retry } = useRemoteData(token && validId ? `user-${id}` : null, () => getUser(token, id));
  const own = state.status === "ready" && state.data.is_own_profile;

  useEffect(() => {
    if (own) router.replace("/profile");
  }, [own, router]);

  if (!validId || state.status !== "ready" || own) {
    return (
      <StateView
        state={!validId ? { status: "error", reason: "not_found", message: "" } : own ? { status: "loading" } : state}
        onRetry={retry}
        loadingLabel="Loading the profile"
        failedTitle="Could not load this profile"
        missingTitle="This profile does not exist"
        skeleton={<ProfileSkeleton />}
      />
    );
  }

  const user = state.data;
  return (
    <div className="flex flex-col gap-9">
      <ProfileHeader person={user} />

      {/* The server already left out what the owner hides (T-05): no clubs, or no roles */}
      <section aria-labelledby="user-clubs">
        <h2 id="user-clubs" className="font-display text-xl tracking-[-0.02em]">Clubs</h2>
        {user.clubs_hidden || user.clubs === null ? (
          <p className="mt-3 rounded-[18px] border-2 border-dashed border-[#E7DCC8] p-6 text-center text-sm font-semibold text-muted-foreground">
            This user keeps their clubs private.
          </p>
        ) : user.clubs.length === 0 ? (
          <p className="mt-3 rounded-[18px] border-2 border-dashed border-[#E7DCC8] p-6 text-center text-sm font-semibold text-muted-foreground">
            Not a member of any club yet.
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {user.clubs.map((club) => (
              <ProfileClubCard key={club.id} club={club} role={club.role} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
