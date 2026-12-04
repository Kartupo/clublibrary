"use client";

import { useSyncExternalStore } from "react";

import { loadSession, sessionToken, subscribeToSession, type Session } from "./session";

// The login session for a component. While the page is rendered on the
// server there is no browser storage, so `ready` is false until the browser
// has read it; after that `session` is null when nobody is logged in.
export function useSession(): { ready: boolean; session: Session | null } {
  const token = useSyncExternalStore(subscribeToSession, sessionToken, () => null);
  if (token === null) return { ready: false, session: null };
  return { ready: true, session: token ? loadSession() : null };
}
