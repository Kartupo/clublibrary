import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { ApiError, errorMessage } from '../api/client';

export const SESSION_ENDED = 'Your session has ended. Please log in again.';

export type RemoteState<T> =
  | { status: 'loading' }
  // not_found: 404; forbidden: 403 (e.g. a member-only event); failed: anything else (can be retried)
  | { status: 'error'; message: string; reason: 'not_found' | 'forbidden' | 'failed' }
  // refreshError: a later refresh failed, so the screen keeps the last data that loaded
  | { status: 'ready'; data: T; refreshError?: string };

// Loads what a screen shows and keeps it fresh. Only the newest request may change the
// screen, a 401 ends the session (FR-15, FR-35), and a failed refresh keeps the old data.
// `key` reloads from scratch when it changes (e.g. another club id).
export function useRemoteData<T>(key: string, load: () => Promise<T>, onSessionEnded: (message: string) => void) {
  const [state, setState] = useState<RemoteState<T>>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  const sessionEndedRef = useRef(onSessionEnded);
  const latest = useRef(0);
  const mounted = useRef(true);

  useLayoutEffect(() => {
    loadRef.current = load;
    sessionEndedRef.current = onSessionEnded;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async (mode: 'fresh' | 'refresh') => {
    const id = ++latest.current;
    const isCurrent = () => mounted.current && id === latest.current;
    try {
      const data = await loadRef.current();
      if (isCurrent()) setState({ status: 'ready', data });
    } catch (err) {
      if (!isCurrent()) return;
      if (err instanceof ApiError && err.status === 401) {
        sessionEndedRef.current(err.message || SESSION_ENDED);
        return;
      }
      const message = errorMessage(err);
      const status = err instanceof ApiError ? err.status : 0;
      const reason = status === 404 ? 'not_found' : status === 403 ? 'forbidden' : 'failed';
      setState((current) =>
        mode === 'refresh' && current.status === 'ready'
          ? { ...current, refreshError: message }
          : { status: 'error', message, reason },
      );
    }
  }, []);

  useEffect(() => {
    setState({ status: 'loading' });
    void run('fresh');
  }, [key, run]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await run('refresh');
    if (mounted.current) setRefreshing(false);
  }, [run]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    void run('fresh');
  }, [run]);

  // Changes the loaded data after an action succeeds, without asking the server again
  const update = useCallback((change: (data: T) => T) => {
    setState((current) => (current.status === 'ready' ? { ...current, data: change(current.data) } : current));
  }, []);

  // A refresh without the pull-to-refresh spinner, e.g. when the screen comes back into view
  const reload = useCallback(() => run('refresh'), [run]);

  return { state, refreshing, refresh, retry, update, reload };
}
