// Keeps the login session in the browser (FR-13): the access token and the
// user returned by POST /auth/login. The backend token is valid for 7 days,
// so the user stays logged in on this device until then or until logout.
// Same idea as the mobile app (mobile/src/api/session.ts), which uses
// SecureStore instead of the browser's localStorage.

import type { User } from "./auth";

const TOKEN_KEY = "clublibrary.access_token";
const USER_KEY = "clublibrary.user";
const CHANGE_EVENT = "clublibrary-session";

export type Session = { token: string; user: User };

export function saveSession(session: Session) {
  ended = false;
  try {
    localStorage.setItem(TOKEN_KEY, session.token);
    localStorage.setItem(USER_KEY, JSON.stringify(session.user));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage blocked (for example a private window): the session only lasts until reload
  }
}

export function loadSession(): Session | null {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const user = localStorage.getItem(USER_KEY);
    if (token && user) return { token, user: JSON.parse(user) as User };
  } catch {
    // Unreadable storage counts as logged out
  }
  return null;
}

// Whether the server ended the last session: the 7 days are over, or the user logged out on another
// device, which ends all of them. The log-in page says so (NFR-15).
let ended = false;
export const sessionEnded = () => ended;

// The user logs out
export function clearSession() {
  ended = false;
  forgetSession();
}

// The server answered 401
export function endSession() {
  ended = true;
  forgetSession();
}

function forgetSession() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Nothing to clear
  }
}

// For React's useSyncExternalStore (components/session-status.tsx): lets a
// component re-render when the session changes in this tab or another tab.
export function subscribeToSession(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

// The stored token, or "" when logged out. A plain string, so React can
// compare two readings and see whether anything changed.
export function sessionToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}
