"use client";

import { useCallback, useSyncExternalStore } from "react";

// Whether a CSS media query fits the window right now. Only for what CSS alone cannot do; on the
// server, where there is no window, it is false.
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
