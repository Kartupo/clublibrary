"use client";

import { FileCheck, LogOut, Users } from "lucide-react";
import Link from "next/link";

import { usePendingRequests } from "@/components/admin/pending-requests";
import { Logo, LogoMark } from "@/components/logo";
import { ThemeSwitch } from "@/components/theme-switch";
import { useShell } from "@/components/shell-context";
import { Badge } from "@/components/ui/badge";
import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

const PLACES = [
  { href: "/admin/requests", label: "Club requests", icon: FileCheck },
  { href: "/admin/clubs", label: "Clubs", icon: Users },
];

// The menu of an administrator, who has no feed, calendar or clubs of their own (style guide §5):
// one bar at the top, and on phones the two places in a second row.
export function AdminBars({ place, onPhones }: { place: string; onPhones: boolean }) {
  const { logOut, leaving } = useShell();
  const { state } = usePendingRequests();
  const waiting = state.status === "ready" ? state.data.length : 0;

  return (
    <header data-admin-bar className={cn("z-20 flex flex-wrap items-center border-b border-hairline bg-card px-4 lg:sticky lg:top-0 lg:h-[68px] lg:gap-1.5 lg:px-8", !onPhones && "max-lg:hidden")}>
      <Link href="/admin/requests" aria-label="Clublibrary" className={cn("flex h-14 items-center gap-2.5 rounded-lg lg:mr-6 lg:h-11", focusRing)}>
        <span className="flex max-lg:hidden">
          <Logo size={28} />
        </span>
        <LogoMark size={28} className="lg:hidden" />
        <Badge>Admin</Badge>
      </Link>
      <nav aria-label="Main" className="flex gap-1.5 max-lg:order-last max-lg:w-full max-lg:border-t max-lg:border-hairline max-lg:py-2">
        {PLACES.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={href === place ? "page" : undefined}
            className={cn("flex h-11 items-center justify-center gap-2.5 rounded-xl px-3.5 text-[15px] whitespace-nowrap hover:bg-wash max-lg:flex-auto max-lg:gap-2 max-lg:px-2 max-lg:text-sm", href === place && "bg-wash font-bold", focusRing)}
          >
            <Icon className="size-5 max-lg:hidden" strokeWidth={1.8} aria-hidden /> {label}
            {href === "/admin/requests" && waiting > 0 ? (
              <Badge tone="accent">
                {waiting}
                <span className="sr-only"> waiting</span>
              </Badge>
            ) : null}
          </Link>
        ))}
      </nav>
      <ThemeSwitch compact className="ml-auto" />
      <button
        type="button"
        onClick={logOut}
        disabled={leaving}
        className={cn("ml-1.5 flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2.5 rounded-xl px-3 text-[15px] hover:bg-wash disabled:opacity-60", focusRing)}
      >
        <LogOut className="size-5" strokeWidth={1.8} aria-hidden />
        <span className="max-lg:sr-only">{leaving ? "Logging out…" : "Log out"}</span>
      </button>
    </header>
  );
}
