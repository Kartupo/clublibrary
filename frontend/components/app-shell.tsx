"use client";

import { CalendarDays, Compass, LogOut, Rows3, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { Logo, LogoMark } from "@/components/logo";
import { logout } from "@/lib/auth";
import { clearSession } from "@/lib/session";
import { useSession } from "@/lib/use-session";

// Pages after login: a menu on the left (a bar on top on phones) and the page
// next to it. Feed, Explore and Calendar come in later tasks, so they are
// shown but not clickable yet.
const NAV = [
  { href: "/feed", label: "Feed", icon: Rows3, ready: false },
  { href: "/clubs", label: "Explore clubs", icon: Compass, ready: false },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, ready: false },
  { href: "/profile", label: "My profile", icon: UserRound, ready: true },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { ready, session } = useSession();
  const [leaving, setLeaving] = useState(false);

  // Only logged-in users can see these pages (FR-35); others go to the login page and come back after.
  useEffect(() => {
    if (ready && !session && !leaving) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, session, leaving, pathname, router]);

  async function handleLogout() {
    if (!session) return;
    setLeaving(true);
    try {
      await logout(session.token); // FR-15: the old token stops working on the server too
    } catch {
      // Even if the server cannot be reached, the user is logged out on this device
    }
    clearSession();
    router.replace("/");
  }

  return (
    <div className="min-h-screen bg-background text-foreground lg:pl-[232px]">
      <nav
        aria-label="Main"
        className="sticky top-0 z-20 flex items-center gap-1 border-b border-[#E7DCC8] bg-white px-3 py-2 lg:fixed lg:inset-y-0 lg:left-0 lg:w-[232px] lg:flex-col lg:items-stretch lg:border-r lg:border-b-0 lg:px-3.5 lg:py-6"
      >
        <Link href="/profile" className="mr-auto rounded-lg px-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 lg:mr-0 lg:mb-6 lg:px-2.5">
          <span className="lg:hidden"><LogoMark size={30} /></span>
          <span className="hidden lg:inline"><Logo size={28} /></span>
          <span className="sr-only">Clublibrary</span>
        </Link>
        {NAV.map(({ href, label, icon: Icon, ready: open }) => {
          const active = open && (pathname === href || pathname.startsWith(`${href}/`));
          const look = `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] ${active ? "bg-[#EFE8DC] font-bold" : ""}`;
          return open ? (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`${look} outline-none hover:bg-[#EFE8DC] focus-visible:ring-3 focus-visible:ring-ring/40`}>
              <Icon className="size-5" strokeWidth={1.8} aria-hidden />
              <span className="sr-only lg:not-sr-only">{label}</span>
            </Link>
          ) : (
            <span key={href} aria-disabled className={`${look} cursor-default text-muted-foreground/70`} title="Coming soon">
              <Icon className="size-5" strokeWidth={1.8} aria-hidden />
              <span className="sr-only lg:not-sr-only">{label}</span>
              <span className="ml-auto hidden rounded-md bg-[#EFE8DC] px-1.5 py-0.5 text-[11px] font-semibold lg:inline">Soon</span>
            </span>
          );
        })}
        <button
          type="button"
          onClick={handleLogout}
          disabled={leaving}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] outline-none hover:bg-[#EFE8DC] focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60 lg:mt-auto"
        >
          <LogOut className="size-5" strokeWidth={1.8} aria-hidden />
          <span className="sr-only lg:not-sr-only">{leaving ? "Logging out…" : "Log out"}</span>
        </button>
      </nav>
      <main className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-8 lg:py-8">
        {ready && session ? children : <p className="py-20 text-center text-muted-foreground">Loading…</p>}
      </main>
    </div>
  );
}
