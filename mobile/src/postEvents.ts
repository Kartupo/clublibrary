import { useEffect, useLayoutEffect, useRef } from 'react';

// Tells the screens that show posts (home feed, club page, Discover, the post's own page) what
// happened to a post on another screen, so they show it at once, also on a page further down
// that a quiet refresh of page 1 would not reach.

function postEvent<Args extends unknown[]>() {
  type Listener = (...args: Args) => void;
  const listeners = new Set<Listener>();

  function announce(...args: Args) {
    for (const listener of listeners) listener(...args);
  }

  function useListener(onEvent: Listener) {
    const latest = useRef(onEvent);
    useLayoutEffect(() => {
      latest.current = onEvent;
    });
    useEffect(() => {
      const listener: Listener = (...args) => latest.current(...args);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }, []);
  }

  return [announce, useListener] as const;
}

// The post was deleted (FR-66): it leaves every list
export const [announcePostDeleted, usePostDeleted] = postEvent<[postId: number]>();

// The server's answer to a like or an unlike (FR-68): every list shows the same heart and count
export const [announcePostLiked, usePostLiked] = postEvent<[postId: number, liked: boolean, likeCount: number]>();
