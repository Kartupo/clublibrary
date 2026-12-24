import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ThemeSwitch } from "@/components/theme-switch";
import { THEME_KEY, THEME_SCRIPT } from "@/lib/theme";

// The light and dark theme (lib/theme.ts, components/theme-switch.tsx)
function systemIsDark(dark: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: dark && query.includes("dark"), media: query, addEventListener() {}, removeEventListener() {} }));
}

afterEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});

describe("the theme", () => {
  it("stays light until the user chooses, even on a dark device", () => {
    systemIsDark(true);
    render(<ThemeSwitch />);
    expect(screen.getByRole("button", { name: "Light" }).getAttribute("aria-pressed")).toBe("true");
    new Function(THEME_SCRIPT)();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("keeps the user's choice in this browser and changes the page at once", () => {
    systemIsDark(false);
    render(<ThemeSwitch />);
    fireEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(screen.getByRole("button", { name: "Dark" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Light" }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });

  it("follows the device only when the user picks System", () => {
    systemIsDark(true);
    render(<ThemeSwitch />);
    act(() => fireEvent.click(screen.getByRole("button", { name: "System" })));
    expect(localStorage.getItem(THEME_KEY)).toBe("system");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    document.documentElement.classList.remove("dark");
    new Function(THEME_SCRIPT)();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("is dark before the page is drawn when the user chose dark", () => {
    systemIsDark(false);
    localStorage.setItem(THEME_KEY, "dark");
    new Function(THEME_SCRIPT)();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("names the buttons for screen readers when only the icons show", () => {
    render(<ThemeSwitch compact />);
    expect(screen.getByRole("group", { name: "Theme" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Light" })).toBeTruthy();
  });
});
