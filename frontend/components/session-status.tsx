"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type MouseEvent } from "react";

import { logout } from "@/lib/auth";
import { startPage } from "@/lib/navigation";
import { clearSession, loadSession, sessionToken, subscribeToSession } from "@/lib/session";

const btn =
  "inline-flex h-12 items-center justify-center rounded-xl px-6 text-[15.5px] font-bold transition-[scale,background-color] active:scale-95";

// The buttons on the home page: log in / sign up, or who is logged in on this
// device with a log-out button (FR-13, FR-15). The session lives in browser
// storage, so it is read only in the browser. onLeave lets the page play its
// exit animation before moving to another page.
export function SessionStatus({ onLeave }: { onLeave: (href: string) => void }) {
  // null while the page is rendered on the server, where there is no browser storage
  const token = useSyncExternalStore(subscribeToSession, sessionToken, () => null);
  const session = token ? loadSession() : null;
  const [loading, setLoading] = useState(false);

  function go(event: MouseEvent<HTMLAnchorElement>, href: string) {
    event.preventDefault();
    onLeave(href);
  }

  async function handleLogout() {
    if (!session) return;
    setLoading(true);
    try {
      // FR-15: end the session on the server too, so the old token stops working
      await logout(session.token);
    } catch {
      // Even if the server cannot be reached, the user is logged out on this device
    }
    clearSession();
    setLoading(false);
  }

  if (token === null) return <div className="h-12" />;

  if (session) {
    return (
      <div className="flex flex-col items-center gap-4">
        <p className="text-[17px] text-white/85">
          Logged in as <span className="font-semibold text-white">{session.user.name}</span>
        </p>
        <div className="flex flex-wrap justify-center gap-3">
        <Link href={startPage(session.user)} className={`${btn} bg-sand text-foreground hover:bg-white`}>
          {session.user.is_admin ? "Go to the club requests" : "Go to my feed"}
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loading}
          className={`${btn} border border-white/40 text-white hover:bg-white/10 disabled:opacity-60`}
        >
          {loading ? "Logging out…" : "Log out"}
        </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap justify-center gap-3">
      <Link href="/signup" onClick={(e) => go(e, "/signup")} className={`${btn} bg-sand text-foreground hover:bg-white`}>
        Create your account
      </Link>
      <Link href="/login" onClick={(e) => go(e, "/login")} className={`${btn} border border-white/35 text-white hover:bg-white/10`}>
        Log in
      </Link>
    </div>
  );
}
