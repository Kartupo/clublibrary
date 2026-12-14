"use client";

import { Tabs } from "@base-ui/react/tabs";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

export type PillTab<T extends string> = {
  value: T;
  label: string;
  icon: LucideIcon;
  count?: number;
  waiting?: number; // what still has to be answered, e.g. join requests
};

// Tabs as pills, the chosen one filled with teal: the lists of a club and of Discover. The arrow
// keys move between them. `action` stands at the right end of the row (New post, New event).
// Children are the panels: <PillPanel value="posts">…</PillPanel>.
export function PillTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  action,
  children,
}: {
  label: string; // names the row for screen readers
  tabs: PillTab<T>[];
  value: T;
  onChange: (value: T) => void;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Tabs.Root value={value} onValueChange={(next) => onChange(next as T)}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs.List activateOnFocus aria-label={label} className="flex flex-wrap gap-2">
          {tabs.map(({ value: tab, label: text, icon: Icon, count, waiting }) => (
            <Tabs.Tab
              key={tab}
              value={tab}
              className={cn(
                "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-hairline bg-card px-4 text-sm font-bold hover:bg-background lg:h-10",
                "data-active:border-primary data-active:bg-primary data-active:text-primary-foreground data-active:hover:bg-primary",
                // Three of them fit beside each other on a phone only without their icons
                tabs.length > 2 && "max-sm:gap-1.5 max-sm:px-3.5 max-sm:[&_svg]:hidden",
                focusRing,
              )}
            >
              <Icon className="size-4" strokeWidth={2} aria-hidden />
              {text}
              {count === undefined ? null : <span className={tab === value ? "" : "text-muted-foreground"}>{count}</span>}
              {waiting ? (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs text-accent-foreground">
                  {waiting}
                  <span className="sr-only"> waiting</span>
                </span>
              ) : null}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {action ? <div className="ml-auto max-sm:w-full max-sm:*:w-full">{action}</div> : null}
      </div>
      {children}
    </Tabs.Root>
  );
}

// keepMounted: a list that loads page by page stays as it was while another tab is open
export function PillPanel({
  value,
  children,
  keepMounted = false,
  className,
}: {
  value: string;
  children: ReactNode;
  keepMounted?: boolean;
  className?: string;
}) {
  return (
    <Tabs.Panel value={value} keepMounted={keepMounted} className={cn("rounded-[18px]", focusRing, className)}>
      {children}
    </Tabs.Panel>
  );
}
