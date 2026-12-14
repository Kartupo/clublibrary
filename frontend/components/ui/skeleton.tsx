import type { ReactNode } from "react";

import { card, row } from "@/lib/styles";
import { cn } from "@/lib/utils";

// Grey shapes where the content will be, so the page does not jump when it arrives.
export function Bone({ className }: { className?: string }) {
  return <div className={cn("rounded-md bg-wash", className)} />;
}

// Around the shapes: they pulse (not with reduced motion), and a screen reader hears the label
export function Loading({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("min-w-0", className)}>
      <span className="sr-only">{label}</span>
      <div aria-hidden className="animate-pulse motion-reduce:animate-none">
        {children}
      </div>
    </div>
  );
}

// A club or person in a list
export function RowSkeleton() {
  return (
    <div className={cn(row, "flex items-center gap-3 p-3")}>
      <Bone className="size-11 rounded-xl" />
      <div className="flex-1">
        <Bone className="h-4 w-1/2" />
        <Bone className="mt-2 h-3 w-1/3" />
      </div>
    </div>
  );
}

export function PostCardSkeleton({ showClub = true }: { showClub?: boolean }) {
  return (
    <div className={cn(card, "overflow-hidden")}>
      <div className="p-4">
        {showClub ? (
          <div className="flex items-center gap-2.5">
            <Bone className="size-10 rounded-xl" />
            <div className="flex-1">
              <Bone className="h-4 w-40" />
              <Bone className="mt-2 h-3 w-16" />
            </div>
          </div>
        ) : (
          <Bone className="h-3 w-16" />
        )}
        <Bone className="mt-4 h-3.5" />
        <Bone className="mt-2 h-3.5 w-4/5" />
      </div>
      <Bone className="aspect-square rounded-none" />
      <div className="h-[62px]" />
    </div>
  );
}

// The band, the round or square picture and the name: the top of a club page and of a profile
export function HeaderSkeleton({ round = false }: { round?: boolean }) {
  return (
    <div className={cn(card, "flex flex-col gap-5 px-5 pt-10 pb-6 sm:px-7 md:flex-row md:items-end md:gap-7")}>
      <Bone className={cn("size-[124px]", round ? "rounded-full" : "rounded-[35px]")} />
      <div className="flex-1">
        <Bone className="h-8 w-3/5" />
        <Bone className="mt-3 h-4 w-2/5" />
      </div>
    </div>
  );
}
