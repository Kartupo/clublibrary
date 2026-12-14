"use client";

import { createContext, useContext, type ReactNode } from "react";

import { getPendingClubRequests, type AdminClubRequest } from "@/lib/club-requests";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";

type Pending = ReturnType<typeof useRemoteData<AdminClubRequest[]>>;

const PendingContext = createContext<Pending | null>(null);

// The club requests an administrator still has to answer (FR-27), loaded once for the menu, which
// shows how many there are, and for the page that lists them. Other users have none.
export function PendingRequests({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const pending = useRemoteData(session?.user.is_admin ? "pending-club-requests" : null, () => getPendingClubRequests(session?.token ?? ""));
  return <PendingContext value={pending}>{children}</PendingContext>;
}

export function usePendingRequests(): Pending {
  const pending = useContext(PendingContext);
  if (!pending) throw new Error("usePendingRequests needs <PendingRequests> around it");
  return pending;
}
