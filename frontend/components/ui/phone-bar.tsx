"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { Logo } from "@/components/logo";
import { canGoBack } from "@/lib/navigation";
import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

export const barButton = cn("grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl", focusRing);

// Stays at the top of a page while it scrolls, as wide as the window
export const barOnPage = "sticky top-0 z-20 -mx-4 -mt-6 mb-5 sm:-mx-8";

// On phones and small tablets, the bar of a page that is opened from another one (a post, a club, a
// form): what leads back, its name, and what can be done with it. The page hides the logo bar with
// usePhonePage.
export function PhoneBar({
  start,
  title,
  heading: Heading = "h1",
  end,
  className,
}: {
  start?: ReactNode; // left out on one of the five places, which is not opened from another page
  title: string;
  heading?: "h1" | "p"; // p: the page says the name again in its own heading
  end?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex h-14 shrink-0 items-center gap-1 border-b border-hairline bg-card px-2 lg:hidden", !start && "pl-4", className)}>
      {start}
      <Heading className="min-w-0 flex-1 truncate font-display text-[17px] tracking-[-0.02em]">{title}</Heading>
      {end}
    </div>
  );
}

// The bar of the five places: the logo, and on Home the button for a new post
export function LogoBar({ href, end, className }: { href: string; end?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex h-14 shrink-0 items-center justify-between gap-3 border-b border-hairline bg-card px-4 lg:hidden", className)}>
      <Link href={href} aria-label="Clublibrary" className={cn("rounded-lg py-1", focusRing)}>
        <Logo size={26} />
      </Link>
      {end}
    </div>
  );
}

// "← Home" above a page that is opened from another one
export function Crumb({ href, children, className }: { href: string; children: string; className?: string }) {
  return (
    <Link href={href} className={cn("mb-4 inline-flex items-center gap-1.5 self-start rounded-lg py-1 text-sm font-semibold text-primary hover:underline max-lg:-mt-3 max-lg:py-3", focusRing, className)}>
      <ArrowLeft className="size-4" aria-hidden /> {children}
    </Link>
  );
}

// The same arrow for a page with one place above it: My requests always leads to My clubs, also
// after the form that is opened from it
export function BackLink({ href }: { href: string }) {
  return (
    <Link href={href} aria-label="Back" className={barButton}>
      <ArrowLeft className="size-5" aria-hidden />
    </Link>
  );
}

// Back to the page before this one, or to `fallback` when this one was opened by its address
export function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <button type="button" aria-label="Back" onClick={() => (canGoBack() ? router.back() : router.push(fallback))} className={barButton}>
      <ArrowLeft className="size-5" aria-hidden />
    </button>
  );
}
