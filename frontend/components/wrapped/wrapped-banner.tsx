"use client";

import { motion, useReducedMotion } from "motion/react";
import { ChevronRight, Sparkles } from "lucide-react";
import Link from "next/link";

import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";
import { currentMonth, monthName } from "@/lib/wrapped";

// The way in to Wrapped, at the top of Home: a card whose colours drift slowly
export function WrappedBanner({ className }: { className?: string }) {
  const reduce = useReducedMotion() ?? false;
  const month = monthName(currentMonth());
  return (
    <Link
      href="/wrapped"
      className={cn("group relative isolate flex min-h-[92px] items-center gap-4 overflow-hidden rounded-[18px] px-5 py-4 text-white shadow-card", focusRing, className)}
    >
      <motion.span
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(115deg,#123B38,#1F5F5B_30%,#AD512B_65%,#3A2E73)] bg-[length:220%_220%]"
        animate={reduce ? undefined : { backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-white/15 backdrop-blur">
        <Sparkles className="size-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[20px] leading-tight tracking-[-0.02em]">Your {month} Wrapped</span>
        <span className="mt-0.5 block text-sm text-white/85">Your month on Clublibrary, in a few cards</span>
      </span>
      <ChevronRight className="size-6 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}
