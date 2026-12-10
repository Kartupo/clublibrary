import { useEffect, useLayoutEffect, useRef } from 'react';

// Tells the lists that show posts (home feed, club page, Discover) that a post was deleted on
// its own page, so it leaves them at once, also from a page further down that a quiet refresh
// of page 1 would not reach (FR-66).

type Listener = (postId: number) => void;

const listeners = new Set<Listener>();

export function announcePostDeleted(postId: number) {
  for (const listener of listeners) listener(postId);
}

export function usePostDeleted(onDeleted: Listener) {
  const latest = useRef(onDeleted);
  useLayoutEffect(() => {
    latest.current = onDeleted;
  });
  useEffect(() => {
    const listener: Listener = (postId) => latest.current(postId);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
}
