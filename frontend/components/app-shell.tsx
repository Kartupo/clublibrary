"use client";

import { CalendarDays, House, LogOut, Search, UserRound, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSelectedLayoutSegment, useSelectedLayoutSegments } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { AdminBars } from "@/components/admin/admin-bars";
import { PendingRequests } from "@/components/admin/pending-requests";
import { Logo } from "@/components/logo";
import { ThemeSwitch } from "@/components/theme-switch";
import { ShellContext } from "@/components/shell-context";
import { LogoBar } from "@/components/ui/phone-bar";
import { logout } from "@/lib/auth";
import { mayOpen, startPage } from "@/lib/navigation";
import { clearSession } from "@/lib/session";
import { focusRing } from "@/lib/styles";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// The five places of the app (style guide §5)
const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/discover", label: "Discover", icon: Search },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/clubs", label: "Clubs", icon: Users },
  { href: "/profile", label: "Profile", icon: UserRound },
];

// Pages that belong to one of them, though their address does not say so
const PLACE_OF: Record<string, string> = { posts: "/home", events: "/calendar" };

// Pages after login: the menu on the left, and on phones and small tablets the logo at the top and
// the five places as tabs at the bottom. A page can bring its own bars instead (usePhonePage).
// An administrator has a bar with two places instead (components/admin/admin-bars.tsx).
// `modal` is a window over the page, with its own address (app/(app)/@modal).
export function AppShell({ children, modal }: { children: ReactNode; modal: ReactNode }) {
  const pathname = usePathname();
  // The first part of the address of the page; under a window still that of the page behind it
  const page = useSelectedLayoutSegment();
  const segments = useSelectedLayoutSegments();
  const router = useRouter();
  const { ready, session } = useSession();
  const [leaving, setLeaving] = useState<"admin" | "student" | null>(null); // who is logging out
  // Until the browser has read who is logged in, and after the log out, the menu does not jump
  const isAdmin = session ? session.user.is_admin : leaving ? leaving === "admin" : page === "admin";
  const allowed = session !== null && mayOpen(session.user, pathname);
  // Where the page is in the menu. An administrator sees clubs, posts and events from Clubs.
  const place = isAdmin ? (page === "admin" ? `/${segments.slice(0, 2).join("/")}` : "/admin/clubs") : (PLACE_OF[page ?? ""] ?? `/${page}`);
  // How many shown pages hide the bar and the tabs: two for a moment, while one takes over from another
  const [hidden, setHidden] = useState({ bar: 0, tabs: 0 });
  const token = session?.token;

  // Only logged-in users can see these pages (FR-35); others go to the login page and come back after.
  useEffect(() => {
    if (ready && !token && !leaving) router.replace(`/login?next=${encodeURIComponent(pathname + window.location.search)}`);
  }, [ready, token, leaving, pathname, router]);

  // A page for another kind of user, e.g. an old link to /home for an administrator
  const start = startPage(session?.user);
  useEffect(() => {
    if (token && !allowed) router.replace(start);
  }, [token, allowed, start, router]);

  // A window without a page behind it: the user came to a post from outside the menu, by logging in
  // (/login?next=/posts/7). Loaded again, the same address opens as a page.
  useEffect(() => {
    if (page === null) window.location.reload();
  }, [page]);

  // Next.js can keep this menu in memory after log out: the next log in starts without "Logging out…"
  useEffect(() => () => setLeaving(null), []);

  const logOut = useCallback(async () => {
    if (!token) return;
    setLeaving(isAdmin ? "admin" : "student");
    try {
      await logout(token); // FR-15: the old token stops working on the server too
    } catch {
      // Even if the server cannot be reached, the user is logged out on this device
    }
    clearSession();
    router.replace("/");
  }, [token, isAdmin, router]);

  const hide = useCallback((parts: { bar: boolean; tabs: boolean }) => {
    const change = (by: number) =>
      setHidden((now) => ({ bar: now.bar + (parts.bar ? by : 0), tabs: now.tabs + (parts.tabs ? by : 0) }));
    change(1);
    return () => change(-1);
  }, []);

  const shell = useMemo(() => ({ logOut, leaving: leaving !== null, hide }), [logOut, leaving, hide]);

  return (
    <ShellContext value={shell}>
      <PendingRequests>
        <div className={cn("min-h-dvh bg-background text-foreground", !isAdmin && "lg:pl-[232px]")}>
          <a
            href="#content"
            className={cn("sr-only rounded-xl bg-card px-4 py-2.5 font-bold focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50", focusRing)}
          >
            Skip to the page
          </a>

          {isAdmin ? (
            <AdminBars place={place} onPhones={hidden.bar === 0} />
          ) : (
            <>
              <nav aria-label="Main" className="fixed inset-y-0 left-0 z-20 flex w-[232px] flex-col gap-1 overflow-y-auto border-r border-hairline bg-card px-3.5 py-6 max-lg:hidden">
                <Link href={start} aria-label="Clublibrary" className={cn("mb-5 self-start rounded-lg px-2.5 py-1", focusRing)}>
                  <Logo size={28} />
                </Link>
                {NAV.map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    aria-current={href === place ? "page" : undefined}
                    className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] hover:bg-wash", href === place && "bg-wash font-bold", focusRing)}
                  >
                    <Icon className="size-5" strokeWidth={1.8} aria-hidden /> {label}
                  </Link>
                ))}
                <ThemeSwitch className="mt-auto mb-2" />
                <button
                  type="button"
                  onClick={logOut}
                  disabled={leaving !== null}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] hover:bg-wash disabled:opacity-60", focusRing)}
                >
                  <LogOut className="size-5" strokeWidth={1.8} aria-hidden /> {leaving ? "Logging out…" : "Log out"}
                </button>
              </nav>

              {hidden.bar ? null : (
                <header className="sticky top-0 z-20 lg:hidden">
                  <LogoBar href={start} />
                </header>
              )}
            </>
          )}

          <main
            id="content"
            tabIndex={-1}
            className={cn("mx-auto w-full max-w-[1180px] px-4 py-6 outline-none sm:px-8 lg:py-8", !hidden.tabs && !isAdmin && "max-lg:pb-[98px]")}
          >
            {/* The key: another account in a second tab must not leave this one's pages behind */}
            {ready && session && allowed ? <Fragment key={session.user.id}>{children}</Fragment> : <p className="py-20 text-center text-muted-foreground">Loading…</p>}
          </main>

          {hidden.tabs || isAdmin ? null : (
            <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid h-[66px] grid-cols-5 border-t border-hairline bg-card lg:hidden">
              {NAV.map(({ href, label, icon: Icon }) => {
                const active = href === place;
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn("flex flex-col items-center justify-center gap-0.5 text-xs font-semibold focus-visible:ring-inset", active && "font-extrabold text-primary", focusRing)}
                  >
                    <span aria-hidden className={cn("grid h-7 w-[50px] place-items-center rounded-full", active && "bg-primary text-primary-foreground")}>
                      <Icon className="size-[21px]" strokeWidth={1.8} />
                    </span>
                    {label}
                  </Link>
                );
              })}
            </nav>
          )}

          {ready && session && allowed && page ? <Fragment key={session.user.id}>{modal}</Fragment> : null}
        </div>
      </PendingRequests>
    </ShellContext>
  );
}
