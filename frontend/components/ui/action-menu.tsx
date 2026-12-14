"use client";

import { Menu } from "@base-ui/react/menu";
import { Ellipsis, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useId, useLayoutEffect, useRef, useState } from "react";

import { focusRing } from "@/lib/styles";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";

export type MenuAction = {
  label: string;
  icon: LucideIcon;
  destructive?: boolean; // deleting, leaving or removing: the row is red
} & (
  | { href: string; overPage?: boolean; onSelect?: never } // overPage: opens a window, so the page under it keeps its place
  | { href?: never; overPage?: never; onSelect: () => void }
);

const item =
  "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold outline-none select-none data-highlighted:bg-background max-sm:min-h-[52px] max-sm:text-base";

// The three dots beside a post, an event, a club or a member: what the viewer may do with it. A
// small menu at the button, and on phones the same rows in a sheet from the bottom (style guide:
// Three dots, Sheet). The arrow keys move through it, Esc closes it. Draws nothing without actions.
export function ActionMenu({
  label,
  actions,
  note,
  className,
}: {
  label: string; // what a screen reader says for the button, e.g. "Post options"
  actions: MenuAction[];
  note?: string; // a line under the actions, e.g. why one of them is missing
  className?: string;
}) {
  const sheet = useMediaQuery("(max-width: 639px)");
  const noteId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  // The chosen action waits until the menu is gone and the three dots have the focus again: a
  // window it opens then gives the focus back to them when it closes
  const chosen = useRef<(() => void) | null>(null);

  // The menu is drawn inside its own page (or its window), not at the end of the document as usual:
  // Next.js keeps a page that was left, hidden, and what is outside it would stay on the next one
  const place = useRef<HTMLElement | null>(null);
  const open = useRef(false);
  const [visit, setVisit] = useState(0);
  // Runs again when the user comes back to the page: a menu that was open then starts closed
  useLayoutEffect(() => {
    if (!open.current) return;
    open.current = false;
    chosen.current = null;
    setVisit((current) => current + 1);
  }, []);

  function closed() {
    const action = chosen.current;
    chosen.current = null;
    if (!action) return;
    trigger.current?.focus();
    action();
  }

  if (actions.length === 0) return null;
  return (
    <Menu.Root
      key={visit}
      onOpenChange={(next) => {
        open.current = next;
        if (next) place.current = trigger.current?.closest<HTMLElement>("dialog, #content > *") ?? null;
      }}
      onOpenChangeComplete={(isOpen) => !isOpen && closed()}
    >
      <Menu.Trigger
        ref={trigger}
        aria-label={label}
        className={cn("grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-hairline bg-card hover:bg-background data-popup-open:bg-wash lg:size-10", focusRing, className)}
      >
        <Ellipsis className="size-5" aria-hidden />
      </Menu.Trigger>
      {/* absolute: takes no room among the parts of the page */}
      <Menu.Portal container={place} className="absolute">
        {sheet ? <Menu.Backdrop className="fixed inset-0 z-40 bg-[rgba(18,53,50,.45)]" /> : null}
        <Menu.Positioner
          align="end"
          sideOffset={6}
          // The sheet keeps to the bottom of the window, whatever place the menu works out for itself
          className={cn("z-50 outline-none", sheet && "fixed! inset-x-0! top-auto! bottom-0! w-full! transform-none!")}
        >
          <Menu.Popup
            aria-describedby={note ? noteId : undefined}
            className={cn(
              "bg-card text-foreground outline-none",
              sheet
                ? "w-full rounded-t-[24px] px-4 pt-2.5 pb-5"
                : "min-w-48 rounded-xl border border-hairline p-1.5 shadow-menu",
            )}
          >
            {sheet ? <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-sand" /> : null}
            {actions.map(({ label: text, icon: Icon, destructive, href, overPage, onSelect }) => {
              const look = cn(item, destructive && "text-destructive");
              const content = (
                <>
                  <Icon className="size-[18px]" strokeWidth={1.8} aria-hidden /> {text}
                </>
              );
              return href !== undefined ? (
                <Menu.LinkItem key={text} closeOnClick className={look} render={<Link href={href} scroll={!overPage} />}>
                  {content}
                </Menu.LinkItem>
              ) : (
                <Menu.Item
                  key={text}
                  className={look}
                  onClick={() => {
                    chosen.current = onSelect;
                  }}
                >
                  {content}
                </Menu.Item>
              );
            })}
            {note ? <p id={noteId} className="max-w-64 px-3 py-2 text-[13px] text-muted-foreground max-sm:max-w-none max-sm:text-sm">{note}</p> : null}
            {sheet ? (
              <Menu.Item className={cn(item, "mt-2 justify-center rounded-xl border border-hairline font-bold")}>Cancel</Menu.Item>
            ) : null}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
