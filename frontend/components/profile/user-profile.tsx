"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ProfileClubCard } from "@/components/profile/club-card";
import { ProfileHeader } from "@/components/profile/profile-header";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/auth";
import { getUser, type PublicUser } from "@/lib/profile";
import { clearSession } from "@/lib/session";
import { useSession } from "@/lib/use-session";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; user: PublicUser };

// Another student's profile (FR-22): only the public fields, nothing to edit.
// Opening your own id goes to your own profile page.
export function UserProfile({ id }: { id: number }) {
  const router = useRouter();
  const { session } = useSession();
  const token = session?.token ?? "";
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    if (!token) return;
    if (!Number.isInteger(id) || id <= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- a wrong address needs no request
      setState({ status: "error", message: "This profile does not exist." });
      return;
    }
    let cancelled = false;
    getUser(token, id)
      .then((user) => {
        if (cancelled) return;
        if (user.is_own_profile) router.replace("/profile");
        else setState({ status: "ready", user });
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) clearSession();
        else if (err instanceof ApiError && err.status === 404) setState({ status: "error", message: "This profile does not exist." });
        else setState({ status: "error", message: errorMessage(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [id, token, router]);

  if (state.status === "loading") return <p className="py-20 text-center text-muted-foreground">Loading profile…</p>;
  if (state.status === "error") return <p className="py-20 text-center text-muted-foreground">{state.message}</p>;

  const { user } = state;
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
