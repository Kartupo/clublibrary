import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

// An id from the URL (/clubs/12): a positive whole number, or NaN for anything else
export function numericParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && /^\d+$/.test(raw) && Number(raw) > 0 ? Number(raw) : NaN;
}

// Goes back, or to `fallback` when the screen was opened directly (e.g. from a link)
export function goBackOr(fallback: string) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback as never);
}

// A number that changes each time the screen comes back into view (not the first time),
// so a screen shows what was changed on the screens opened over it
export function useFocusRefreshKey() {
  const [key, setKey] = useState(0);
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!seen.current) {
        seen.current = true;
        return;
      }
      setKey((current) => current + 1);
    }, []),
  );
  return key;
}
