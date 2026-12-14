"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, errorMessage } from "./api";
import { endSession } from "./session";
import { useHere } from "./use-here";

export type Feedback = { ok: boolean; text: string };

// Runs one button's request at a time and says how it went: a short message when it worked, the
// server's reason when it did not, and a 401 ends the session.
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const running = useRef(false);
  const here = useHere();

  // Next.js keeps the page in memory: coming back must not show an old message
  useEffect(() => () => setFeedback(null), []);

  // Answers true when it worked and the user is still here. `key` names the busy button.
  const run = useCallback(async (key: string, action: () => Promise<unknown>, success?: string): Promise<boolean> => {
    if (running.current) return false; // a double click must not send the same request twice
    running.current = true;
    setBusy(key);
    setFeedback(null);
    try {
      await action();
      if (success && here.current) setFeedback({ ok: true, text: success });
      return here.current;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) endSession();
      else if (here.current) setFeedback({ ok: false, text: errorMessage(err) });
      return false;
    } finally {
      running.current = false;
      setBusy(null);
    }
  }, [here]);

  return { busy, feedback, run, setFeedback };
}
