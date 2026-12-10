import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { ApiError, errorMessage } from '../api/client';
import { useAnnouncement } from './useAnnouncement';
import { SESSION_ENDED } from './useRemoteData';

export type Feedback = { kind: 'success' | 'error'; text: string };

// Runs one button's request at a time and says how it went: a short message on success,
// the server's reason on failure (never silent), and a 401 ends the session.
export function useAction(onSessionEnded: (message: string) => void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const running = useRef(false);
  const mounted = useRef(true);
  const sessionEndedRef = useRef(onSessionEnded);
  useLayoutEffect(() => {
    sessionEndedRef.current = onSessionEnded;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useAnnouncement(feedback?.text);

  // Resolves to the request's result, or undefined when it failed. `key` names the busy button.
  const run = useCallback(async <T,>(key: string, action: () => Promise<T>, success?: string): Promise<T | undefined> => {
    // A double tap must not send the same request twice
    if (running.current) return undefined;
    running.current = true;
    setBusy(key);
    setFeedback(null);
    try {
      const result = await action();
      // The user left the screen meanwhile: nothing may navigate or change it any more
      if (!mounted.current) return undefined;
      if (success) setFeedback({ kind: 'success', text: success });
      return result;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        sessionEndedRef.current(err.message || SESSION_ENDED);
      } else if (mounted.current) {
        setFeedback({ kind: 'error', text: errorMessage(err) });
      }
      return undefined;
    } finally {
      running.current = false;
      if (mounted.current) setBusy(null);
    }
  }, []);

  const clearFeedback = useCallback(() => setFeedback(null), []);

  return { busy, feedback, run, setFeedback, clearFeedback };
}
