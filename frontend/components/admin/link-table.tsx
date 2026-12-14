"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";

import { card, focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

// A table for administrators on a computer (style guide: Table) whose rows open something: the name
// in the first column is the link, and a click anywhere in the row does the same.
export function LinkTable({ label, head, children }: { label: string; head: string[]; children: ReactNode }) {
  return (
    <div className={cn(card, "px-2 py-1.5")}>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            {head.map((name) => (
              <th key={name} scope="col" className="h-11 px-3 text-[13px] font-semibold text-muted-foreground">
                {name}
              </th>
            ))}
            <td className="w-10" />
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function LinkRow({
  href,
  name,
  before,
  after,
  cells,
  current = false,
  replace = false,
}: {
  href: string;
  name: string;
  before?: ReactNode; // a logo
  after?: ReactNode; // a badge
  cells: ReactNode[];
  current?: boolean; // what it opens is shown beside the table
  replace?: boolean; // Back then leaves the page, whichever rows were opened
}) {
  const link = useRef<HTMLAnchorElement>(null);
  return (
    <tr
      onClick={(event) => {
        if (!(event.target as Element).closest("a")) link.current?.click();
      }}
      className={cn("cursor-pointer border-t border-sand", current ? "bg-wash" : "hover:bg-background")}
    >
      <td className="h-12 px-3 py-2">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {before}
          <Link ref={link} href={href} replace={replace} scroll={!replace} aria-current={current || undefined} className={cn("min-w-0 rounded font-bold wrap-anywhere", focusRing)}>
            {name}
          </Link>
          {after}
        </span>
      </td>
      {cells.map((cell, index) => (
        <td key={index} className="px-3 py-2 wrap-anywhere">
          {cell}
        </td>
      ))}
      <td className="pr-3 text-muted-foreground">
        <ChevronRight className="ml-auto size-[18px]" aria-hidden />
      </td>
    </tr>
  );
}
