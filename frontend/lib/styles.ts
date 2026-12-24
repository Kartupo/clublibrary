// Looks used by many components (docs/design/StyleGuide.md §3, §4). Colours come from the
// tokens in app/globals.css.

export const focusRing = "outline-none focus-visible:ring-3 focus-visible:ring-ring/60";

// A white card that lifts a little off the page. min-w-0: in a grid or a row it keeps to its place,
// however long a name in it is.
export const card = "min-w-0 rounded-[18px] bg-card shadow-card";

// A list row: flat, with a thin line around it
export const row = "min-w-0 rounded-[14px] border border-hairline bg-card";

// 44 px tall on phones, where it is pressed with a finger, and 40 px beside a mouse
const button = `inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold whitespace-nowrap lg:h-10 ${focusRing} disabled:cursor-default disabled:opacity-60 aria-disabled:opacity-60`;

export const buttons = {
  outline: `${button} border border-hairline bg-card enabled:hover:bg-background [a]:hover:bg-background`,
  primary: `${button} bg-primary text-primary-foreground enabled:hover:bg-primary/85 [a]:hover:bg-primary/85`,
  accent: `${button} bg-accent text-accent-foreground enabled:hover:bg-accent/85 [a]:hover:bg-accent/85`,
  danger: `${button} bg-destructive text-on-destructive enabled:hover:bg-destructive/85`,
  quiet: `${button} px-2 text-primary enabled:hover:underline [a]:hover:underline`,
};

// Text fields, lists and text boxes
export const field =
  "w-full rounded-[10px] border border-input bg-surface px-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive";
