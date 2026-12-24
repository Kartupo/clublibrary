"use client";

import { useSyncExternalStore } from "react";

// Light or dark theme for the pages after log in. Light is the default, so the site looks as it
// always has until the user chooses otherwise. "dark" is the user's own choice; "system" follows the
// computer's or phone's own setting and changes with it. The choice is kept in this browser.
// The dark colours are in app/globals.css (.dark). The screens before log in look the same in both.

export type ThemeChoice = "system" | "light" | "dark";
export const THEME_KEY = "clublibrary.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function stored(): ThemeChoice {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "dark" || value === "system" ? value : "light";
  } catch {
    return "light"; // storage can be blocked; the page stays light
  }
}

function apply(choice: ThemeChoice) {
  const dark = choice === "dark" || (choice === "system" && window.matchMedia(DARK_QUERY).matches);
  document.documentElement.classList.toggle("dark", dark);
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = window.matchMedia(DARK_QUERY);
  const onSystem = () => {
    if (stored() === "system") apply("system");
  };
  // Another tab changed the choice
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY) {
      apply(stored());
      listener();
    }
  };
  media.addEventListener("change", onSystem);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
  };
}

export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === "light") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Not kept, but the page still changes now
  }
  apply(choice);
  listeners.forEach((listener) => listener());
}

// The choice for a component; "light" while the page is drawn on the server
export function useTheme(): ThemeChoice {
  return useSyncExternalStore(subscribe, stored, () => "light");
}

// Runs in <head> before the page is drawn, so a dark page never flashes white first
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||(t==="system"&&matchMedia("${DARK_QUERY}").matches))document.documentElement.classList.add("dark")}catch(e){}`;
