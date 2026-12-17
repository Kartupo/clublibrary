"use client";

import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useRef, useState } from "react";

import { Dialog } from "@/components/ui/modal";
import { barButton } from "@/components/ui/phone-bar";
import { SearchBox } from "@/components/ui/search-box";
import { CATEGORIES, EVENT_TYPES, KINDS, type DiscoverFilters } from "@/lib/discover";
import { categoryOf, EVENT_TYPE } from "@/lib/display";
import { buttons, focusRing } from "@/lib/styles";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";

type Change = (next: Partial<DiscoverFilters>) => void;
type Choice = { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void };

// The lists that narrow the shown tab: clubs have a type and a category, events their own types,
// posts only a category (FR-77). "" means All.
function choicesOf(filters: DiscoverFilters, change: Change): Choice[] {
  const category: Choice = {
    label: "Category",
    value: filters.category ?? "",
    options: CATEGORIES.map((value) => ({ value, label: categoryOf(value).label })),
    onChange: (value) => change({ category: (value || null) as DiscoverFilters["category"] }),
  };
  if (filters.tab === "clubs") {
    return [
      {
        label: "Type",
        value: filters.kind ?? "",
        options: KINDS.map((value) => ({ value, label: value === "club" ? "Clubs" : "Project teams" })),
        onChange: (value) => change({ kind: (value || null) as DiscoverFilters["kind"] }),
      },
      category,
    ];
  }
  if (filters.tab === "events") {
    return [
      {
        label: "Type",
        value: filters.eventType ?? "",
        options: EVENT_TYPES.map((value) => ({ value, label: EVENT_TYPE[value] })),
        onChange: (value) => change({ eventType: (value || null) as DiscoverFilters["eventType"] }),
      },
      category,
    ];
  }
  return [category];
}

// The search field and the lists in one row. On phones a button opens the lists in a sheet from the
// bottom; popular posts have no search and one list, so that one stands there itself.
export function Filters({
  filters,
  text,
  onType,
  onChange,
  onReset,
  results,
}: {
  filters: DiscoverFilters;
  text: string; // what is typed so far
  onType: (text: string) => void;
  onChange: Change;
  onReset: () => void;
  results: string | null; // "3 clubs", null while they load
}) {
  const wide = useMediaQuery("(min-width: 1024px)");
  const [open, setOpen] = useState(false);
  const done = useRef<HTMLButtonElement>(null);
  const choices = choicesOf(filters, onChange);
  const chosen = choices.filter((choice) => choice.value).length;
  const hasSearch = filters.tab !== "posts";

  return (
    <div className="flex gap-2 lg:gap-3">
      {hasSearch ? (
        <SearchBox
          label={filters.tab === "clubs" ? "Search clubs and project teams" : "Search public events"}
          placeholder={wide ? undefined : filters.tab === "clubs" ? "Search clubs" : "Search events"}
          value={text}
          onChange={onType}
          className="min-w-0 flex-1"
        />
      ) : null}
      <div className={cn("flex gap-3", hasSearch && "max-lg:hidden", !hasSearch && "max-lg:flex-1")}>
        {choices.map((choice) => (
          <FilterList key={choice.label} {...choice} className={cn("lg:w-[190px]", !hasSearch && "max-lg:flex-1")} />
        ))}
      </div>

      {hasSearch ? (
        <>
          <button
            type="button"
            aria-label={chosen ? `Filters, ${chosen} chosen` : "Filters"}
            onClick={() => setOpen(true)}
            className={cn("relative grid size-12 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-input bg-card hover:bg-background lg:hidden", focusRing)}
          >
            <SlidersHorizontal className="size-5" aria-hidden />
            {chosen ? (
              <span aria-hidden className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                {chosen}
              </span>
            ) : null}
          </button>
          {/* Not on a wide window, e.g. after a tablet was turned: there the lists stand in the row */}
          <Dialog open={open && !wide} onClose={() => setOpen(false)} aria-label="Filters" className="mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-[560px] overflow-y-auto overscroll-contain rounded-t-[24px]">
            <div className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <h2 className="flex-1 font-display text-lg tracking-[-0.02em]">Filters</h2>
                {chosen ? (
                  <button
                    type="button"
                    onClick={() => {
                      onReset();
                      done.current?.focus(); // this button goes with the filters
                    }}
                    className={buttons.quiet}
                  >
                    Reset
                  </button>
                ) : null}
                <button type="button" aria-label="Close" onClick={() => setOpen(false)} className={barButton}>
                  <X className="size-5" aria-hidden />
                </button>
              </div>
              {choices.map((choice) => (
                <FilterChips key={choice.label} {...choice} />
              ))}
              <button ref={done} type="button" onClick={() => setOpen(false)} className={cn(buttons.primary, "mt-1 h-12 w-full text-base")}>
                {results ? `Show ${results}` : "Show results"}
              </button>
            </div>
          </Dialog>
        </>
      ) : null}
    </div>
  );
}

// "Type: All" — the browser's own list, with its name in front of the choice
function FilterList({ label, value, options, onChange, className }: Choice & { className?: string }) {
  return (
    <label className={cn("relative flex h-12 items-center rounded-[10px] border border-input bg-card text-[15px] has-focus-visible:ring-3 has-focus-visible:ring-ring/40", className)}>
      <span className="pl-3">{label}:</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-full min-w-0 flex-1 cursor-pointer appearance-none truncate rounded-[10px] bg-transparent pr-9 pl-1.5 font-bold outline-none"
      >
        <option value="">All</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 size-[17px] text-muted-foreground" aria-hidden />
    </label>
  );
}

// The same choices as buttons in the sheet; underneath they are radio buttons, for the keyboard
function FilterChips({ label, value, options, onChange }: Choice) {
  return (
    <fieldset className="mb-4">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {[{ value: "", label: "All" }, ...options].map((option) => (
          <label
            key={option.value}
            className="inline-flex h-11 cursor-pointer items-center rounded-full border border-hairline bg-card px-4 text-sm font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
          >
            <input type="radio" name={`filter-${label}`} checked={value === option.value} onChange={() => onChange(option.value)} className="sr-only" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
