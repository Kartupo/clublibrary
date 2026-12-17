"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { ApiError, errorMessage } from "./api";
import { endSession } from "./session";

export type RemoteState<T> =
  | { status: "loading" }
  // not_found: 404; forbidden: 403 (e.g. a member-only event); failed: anything else, can be tried again
  | { status: "error"; message: string; reason: "not_found" | "forbidden" | "failed" }
  // refreshError: a later reload failed, so the page keeps the last data that loaded
  | { status: "ready"; data: T; refreshError?: string };

const LOADING = { status: "loading" } as const;

// Loads what a page shows. Only the newest request may change the page, a 401 ends the session
// (the menu then sends the user to the log-in page), and a failed reload keeps the old data.
//
// `key` names what is shown, e.g. "club-3": another key starts again, null waits (no session yet).
// Next.js keeps a page the user left in memory and runs its effects again when they come back, so
// the data is then updated quietly behind what was there.
export function useRemoteData<T>(key: string | null, load: () => Promise<T>) {
  const [stored, setStored] = useState<{ key: string | null; state: RemoteState<T> }>({ key: null, state: LOADING });
  const state: RemoteState<T> = stored.key === key ? stored.state : LOADING;
  const loadRef = useRef(load);
  const latest = useRef(0);
  useLayoutEffect(() => {
    loadRef.current = load;
  });

  // An answer that arrives after the page is gone changes nothing
  const dropAnswers = useCallback(() => void latest.current++, []);

  const reload = useCallback(async () => {
    if (key === null) return;
    const id = ++latest.current;
    try {
      const data = await loadRef.current();
      if (id === latest.current) setStored({ key, state: { status: "ready", data } });
    } catch (err) {
      if (id !== latest.current) return;
      const status = err instanceof ApiError ? err.status : 0;
      if (status === 401) {
        endSession();
        return;
      }
      const message = errorMessage(err);
      const reason = status === 404 ? "not_found" : status === 403 ? "forbidden" : "failed";
      setStored((current) =>
        // What can no longer be seen must not stay on the page, whatever was there before
        reason === "failed" && current.key === key && current.state.status === "ready"
          ? { key, state: { ...current.state, refreshError: message } }
          : { key, state: { status: "error", message, reason } },
      );
    }
  }, [key]);

  useEffect(() => {
    void reload();
    return dropAnswers;
  }, [reload, dropAnswers]);

  const retry = useCallback(() => {
    setStored({ key, state: LOADING });
    void reload();
  }, [key, reload]);

  // Changes the loaded data after an action, without asking the server again
  const update = useCallback((change: (data: T) => T) => {
    setStored((current) =>
      current.key === key && current.state.status === "ready"
        ? { key, state: { ...current.state, data: change(current.state.data) } }
        : current,
    );
  }, [key]);

  return { state, reload, retry, update };
}
