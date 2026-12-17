"use client";

import { CircleAlert, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

import { LoadMore } from "@/components/ui/load-more";
import { Loading } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/states";
import { buttons } from "@/lib/styles";

type List<T> = {
  items: T[];
  loading: boolean;
  loaded: boolean;
  hasNext: boolean;
  error: string;
  failedPage: number;
  loadNext: () => void;
  retry: () => void;
};

// A list that loads page by page (lib/use-paged-list.ts) in all its states: the shapes of what will
// come, nothing found, failed, and the items with more as the user scrolls (FR-73, FR-79).
export function PagedList<T extends { id: number }>({
  list,
  what,
  className,
  skeleton,
  empty,
  children,
}: {
  list: List<T>;
  what: string; // "posts"
  className: string; // how the items stand: under each other, or in columns
  skeleton: ReactNode;
  empty: ReactNode;
  children: (item: T) => ReactNode;
}) {
  const retry = (
    <button type="button" onClick={list.retry} className={buttons.outline}>
      <RefreshCw className="size-4" aria-hidden /> Try again
    </button>
  );

  if (list.items.length === 0) {
    if (list.error) {
      return (
        <div role="alert">
          <EmptyState icon={CircleAlert} title={`Could not load the ${what}`} message={list.error} action={retry} />
        </div>
      );
    }
    if (list.loaded && !list.loading) return empty;
    return (
      <Loading label={`Loading ${what}`}>
        <div className={className}>{skeleton}</div>
      </Loading>
    );
  }

  // Loading the first page again failed: said above the items, which stay
  const notUpdated = Boolean(list.error) && list.failedPage === 1;
  return (
    <div className="flex flex-col gap-5">
      {notUpdated ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-error-wash px-4 py-3 text-sm font-semibold text-destructive">
          The newest {what} could not be loaded. {list.error}
          {retry}
        </div>
      ) : null}
      <div className={className}>{list.items.map(children)}</div>
      {notUpdated ? null : <LoadMore list={list} what={what} end="You are all caught up." />}
    </div>
  );
}
