"use client";

import { Monitor, Moon, Sun } from "lucide-react";

import { focusRing } from "@/lib/styles";
import { setTheme, useTheme, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

const CHOICES: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

// Three buttons for the theme: Light, Dark, or what the device is set to.
// `compact` shows only the icons (the administrator's bar); their names stay for screen readers.
export function ThemeSwitch({ compact = false, className }: { compact?: boolean; className?: string }) {
  const theme = useTheme();
  return (
    <div role="group" aria-label="Theme" className={cn("flex gap-0.5 rounded-xl bg-wash p-1", className)}>
      {CHOICES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          title={label}
          onClick={() => setTheme(value)}
          className={cn(
            "flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[12.5px] font-semibold text-muted-foreground hover:text-foreground",
            theme === value && "bg-card text-foreground shadow-card",
            focusRing,
          )}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden />
          <span className={cn(compact && "sr-only")}>{label}</span>
        </button>
      ))}
    </div>
  );
}
