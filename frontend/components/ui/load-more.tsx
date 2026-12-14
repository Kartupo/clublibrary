"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useRef } from "react";

import { buttons } from "@/lib/styles";

// The end of a list that loads page by page (lib/use-paged-list.ts). The next page is asked for a
// little before this comes into view; the button does the same for whoever gets here first. When a
// page fails, what was loaded stays and this says why.
export function LoadMore({
  list: { loading, hasNext, error, loadNext, retry },
  what,
  end,
}: {
  list: { loading: boolean; hasNext: boolean; error: string; loadNext: () => void; retry: () => void };
  what: string; // "posts"
  end?: string; // said when everything is shown
}) {
  const place = useRef<HTMLDivElement>(null);
  const waiting = hasNext && !loading && !error;
  useEffect(() => {
    if (!place.current || !waiting) return;
    const watcher = new IntersectionObserver(([entry]) => entry.isIntersecting && loadNext(), { rootMargin: "600px" });
    watcher.observe(place.current);
    return () => watcher.disconnect();
  }, [waiting, loadNext]);

  return (
    <div ref={place} className="flex flex-col items-center gap-3 py-2 text-center text-sm">
      {error ? (
        <>
          <p role="alert" className="text-destructive">
            {error}
          </p>
          <button type="button" onClick={retry} className={buttons.outline}>
            <RefreshCw className="size-4" aria-hidden /> Try again
          </button>
        </>
      ) : hasNext ? (
        <button type="button" aria-disabled={loading || undefined} onClick={loadNext} className={buttons.outline}>
          {loading ? `Loading ${what}…` : `Show more ${what}`}
        </button>
      ) : end ? (
        <p className="text-muted-foreground">{end}</p>
      ) : null}
    </div>
  );
}
