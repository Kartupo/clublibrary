import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { ApiError, errorMessage } from '../api/client';
import { SESSION_ENDED } from './useRemoteData';

export type Page<T> = { items: T[]; hasNext: boolean };

export type PagedList<T> = {
  items: T[];
  page: number;
  hasNext: boolean;
  // true while a page is loading (the first one, a refresh or the next one)
  loading: boolean;
  // the first page has answered (with items or an error)
  loaded: boolean;
  error: string;
  // The page that failed to load (1 is a failed refresh), 0 when nothing failed
  failedPage: number;
};

const EMPTY = { items: [], page: 0, hasNext: false, loading: true, loaded: false, error: '', failedPage: 0 };

// A list that loads page by page (FR-69, FR-73). Only the newest request changes the list, an
// item that moved to the next page while loading is shown once, a failed refresh keeps the
// items already shown, and a 401 ends the session. `key` starts again from page 1.
export function usePagedList<T extends { id: number }>(
  key: string,
  loadPage: (page: number) => Promise<Page<T>>,
  onSessionEnded: (message: string) => void,
) {
  const [list, setList] = useState<PagedList<T>>(EMPTY);
  const loadRef = useRef(loadPage);
  const sessionEndedRef = useRef(onSessionEnded);
  const latest = useRef(0);
  const mounted = useRef(true);
  const current = useRef(list);

  useLayoutEffect(() => {
    loadRef.current = loadPage;
    sessionEndedRef.current = onSessionEnded;
    current.current = list;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async (page: number) => {
    const id = ++latest.current;
    setList((state) => ({ ...state, loading: true, error: '', failedPage: 0 }));
    try {
      const result = await loadRef.current(page);
      if (!mounted.current || id !== latest.current) return;
      setList((state) => {
        const seen = new Set(page === 1 ? [] : state.items.map((item) => item.id));
        const items = page === 1 ? result.items : [...state.items, ...result.items.filter((item) => !seen.has(item.id))];
        return { items, page, hasNext: result.hasNext, loading: false, loaded: true, error: '', failedPage: 0 };
      });
    } catch (err) {
      if (!mounted.current || id !== latest.current) return;
      if (err instanceof ApiError && err.status === 401) {
        sessionEndedRef.current(err.message || SESSION_ENDED);
        return;
      }
      setList((state) => ({ ...state, loading: false, loaded: true, error: errorMessage(err), failedPage: page }));
    }
  }, []);

  useEffect(() => {
    setList(EMPTY);
    void load(1);
  }, [key, load]);

  // Pull to refresh: page 1 again; the shown items stay until it answers
  const refresh = useCallback(() => load(1), [load]);

  // FR-73: the next page, when the end of the list is reached
  const loadNext = useCallback(() => {
    const state = current.current;
    if (state.loading || !state.hasNext || state.error) return;
    void load(state.page + 1);
  }, [load]);

  // After a failure: the page that failed again
  const retry = useCallback(() => {
    void load(current.current.failedPage || 1);
  }, [load]);

  // Changes the shown items after an action, without asking the server again
  const setItems = useCallback((change: (items: T[]) => T[]) => {
    setList((state) => ({ ...state, items: change(state.items) }));
  }, []);

  // Takes an item off the list once the server deleted it. Every later item then moves up one
  // place, so the first one of the next page is now on the last shown page: that page is asked
  // for again, or loadNext would skip the item.
  const removeItem = useCallback(
    (id: number) => {
      const { page, hasNext } = current.current;
      setItems((items) => items.filter((item) => item.id !== id));
      if (hasNext) void load(page);
    },
    [load, setItems],
  );

  return { ...list, refresh, loadNext, retry, setItems, removeItem };
}
