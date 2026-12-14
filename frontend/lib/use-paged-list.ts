"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { ApiError, errorMessage } from "./api";
import { endSession } from "./session";

type List<T> = {
  items: T[];
  page: number;
  hasNext: boolean;
  total: number | null; // how many there are on the server, when it says so
  loading: boolean;
  loaded: boolean; // the first page has answered, with items or an error
  error: string;
  failedPage: number; // the page that could not be loaded, 0 when nothing failed
};

const START = { page: 0, hasNext: false, total: null, loading: true, loaded: false, error: "", failedPage: 0 };

// A list that loads page by page (FR-69, FR-73, FR-79). Only the newest request changes it, an
// item that moved to the next page while loading is shown once, a page that fails keeps what is
// already there, and a 401 ends the session. Another `key` (a filter, another club) starts again
// from page 1; null waits. Back on a page that was left, page 1 is updated quietly, unless the
// user had loaded further pages: then they keep their place.
export function usePagedList<T extends { id: number }>(
  key: string | null,
  loadPage: (page: number) => Promise<{ items: T[]; hasNext: boolean; total?: number }>,
) {
  const [stored, setStored] = useState<{ key: string | null; list: List<T> }>({ key: null, list: { items: [], ...START } });
  const list: List<T> = stored.key === key ? stored.list : { items: [], ...START };
  const loadRef = useRef(loadPage);
  const listRef = useRef(list);
  const latest = useRef(0);
  const asked = useRef(0); // the page that is on its way, 0 when none is
  useLayoutEffect(() => {
    loadRef.current = loadPage;
    listRef.current = list;
  });

  const dropAnswers = useCallback(() => {
    latest.current++;
    asked.current = 0;
  }, []);

  const load = useCallback(
    async (page: number) => {
      if (key === null) return;
      const id = ++latest.current;
      asked.current = page;
      const change = (next: (list: List<T>) => List<T>) =>
        setStored((current) => ({ key, list: next(current.key === key ? current.list : { items: [], ...START }) }));
      try {
        const { items, hasNext, total } = await loadRef.current(page);
        if (id !== latest.current) return;
        asked.current = 0;
        change((current) => {
          const seen = new Set(page === 1 ? [] : current.items.map((item) => item.id));
          return {
            ...START,
            items: page === 1 ? items : [...current.items, ...items.filter((item) => !seen.has(item.id))],
            page,
            hasNext,
            total: total ?? null,
            loading: false,
            loaded: true,
          };
        });
      } catch (err) {
        if (id !== latest.current) return;
        asked.current = 0;
        if (err instanceof ApiError && err.status === 401) {
          endSession();
          return;
        }
        change((current) => ({ ...current, loading: false, loaded: true, error: errorMessage(err), failedPage: page }));
      }
    },
    [key],
  );

  useEffect(() => {
    if (listRef.current.page <= 1) void load(1);
    return () => {
      dropAnswers();
      // The page was left while a request was on its way: its answer is dropped, so nothing loads
      setStored((current) => (current.list.loading ? { ...current, list: { ...current.list, loading: false } } : current));
    };
  }, [load, dropAnswers]);

  const start = useCallback(
    (page: number) => {
      setStored((current) => (current.key === key ? { key, list: { ...current.list, loading: true, error: "", failedPage: 0 } } : current));
      void load(page);
    },
    [key, load],
  );

  // The next page, when the end of the list comes into view. Not while one is loading or after a
  // failure: that one has its own "Try again".
  const loadNext = useCallback(() => {
    const { loading, hasNext, error, page } = listRef.current;
    if (!loading && hasNext && !error) start(page + 1);
  }, [start]);

  const retry = useCallback(() => start(listRef.current.failedPage || 1), [start]);
  const refresh = useCallback(() => start(1), [start]);

  const setItems = useCallback(
    (change: (items: T[]) => T[]) =>
      setStored((current) => (current.key === key ? { key, list: { ...current.list, items: change(current.list.items) } } : current)),
    [key],
  );

  // Takes out an item the server deleted. Every later item then moves up one place, so the last
  // shown page is asked for again, or loadNext would skip one.
  const removeItem = useCallback(
    (id: number) => {
      const { page, hasNext } = listRef.current;
      setItems((items) => items.filter((item) => item.id !== id));
      if (hasNext) start(page);
    },
    [setItems, start],
  );

  // Puts an item the server just added at the end, and answers whether it is in the list now: while
  // later pages are missing it comes with the last one. A page that is on its way may be older than
  // the item, so it is asked for again.
  const addItem = useCallback(
    (item: T): boolean => {
      const { loaded, hasNext, error } = listRef.current;
      if (asked.current) void load(asked.current);
      if (!loaded || hasNext || error) return false;
      setItems((items) => [...items, item]);
      return true;
    },
    [load, setItems],
  );

  return { ...list, loadNext, retry, refresh, setItems, removeItem, addItem };
}
