"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { HeroScene } from "@/components/hero-scene";
import { Logo } from "@/components/logo";

// Pages before login. They share one moving scene, kept on screen while the
// user moves between them, so the posters keep floating instead of starting
// again on every page. Only the content in the middle changes.
const WELCOME_PAGES = ["/", "/login", "/signup", "/verify-email", "/verify", "/forgot-password", "/reset-password"];

export function WelcomeFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (!WELCOME_PAGES.includes(pathname)) return <>{children}</>;

  const home = pathname === "/";
  return (
    // "form" mode: the colour circle grows behind the form card and the posters step aside
    <HeroScene mode={home ? "home" : "form"} className="flex min-h-screen flex-1 flex-col">
      <header className="relative z-10 flex items-center justify-between px-6 pt-6 lg:px-10">
        <Link href="/" aria-label="Clublibrary home" className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-sand">
          <Logo size={34} tone="dark" />
        </Link>
        {home ? (
          <Link
            href="/login"
            className="rounded-xl bg-white/12 px-5 py-2.5 text-[15px] font-bold text-white backdrop-blur hover:bg-white/20"
          >
            Log in
          </Link>
        ) : null}
      </header>
      {children}
    </HeroScene>
  );
}
