// Clublibrary logo: a "C" made of four arcs, one per club category colour
// (Technology, Sports, Culture & Arts, Career), with a terracotta bar in the
// opening. LogoMark is the symbol alone; Logo adds the word "Clublibrary".

const ARCS = [
  { color: "#2F7FA3", d: "M74.0 74.0 A34 34 0 0 1 41.2 82.8" }, // Technology
  { color: "#2F8F6B", d: "M36.7 81.3 A34 34 0 0 1 16.3 54.1" }, // Sports
  { color: "#B4552D", d: "M16.0 49.4 A34 34 0 0 1 33.5 20.3" }, // Culture & Arts
  { color: "#E3C9A0", d: "M37.8 18.3 A34 34 0 0 1 71.4 23.6" }, // Career / sand
];

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className={className}>
      {ARCS.map((arc) => (
        <path key={arc.color} d={arc.d} stroke={arc.color} strokeWidth="14" fill="none" />
      ))}
      <rect x="58" y="44" width="26" height="12" rx="6" fill="#B4552D" />
    </svg>
  );
}

// tone="dark" is for dark backgrounds: light word, sand "library". The default follows the theme:
// the text and teal colours of the page (app/globals.css), so it stays readable in the dark theme.
export function Logo({ size = 32, tone = "light" }: { size?: number; tone?: "light" | "dark" }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span
        className="font-display tracking-[-0.03em]"
        style={{ fontSize: size * 0.66, color: tone === "dark" ? "#F5F3EF" : "var(--foreground)" }}
      >
        Club<span style={{ color: tone === "dark" ? "#E3C9A0" : "var(--primary)" }}>library</span>
      </span>
    </span>
  );
}
