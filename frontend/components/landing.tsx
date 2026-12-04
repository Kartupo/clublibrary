"use client";

import { useRouter } from "next/navigation";

import { SessionStatus } from "@/components/session-status";

// Home page content before the feed exists (T-17 will replace it after login).
// The moving scene around it comes from WelcomeFrame (app/layout.tsx).
export function Landing() {
  const router = useRouter();
  return (
    <main className="auth-content relative z-10 flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <h1 className="font-display text-[44px] leading-[0.92] tracking-[-0.035em] text-white sm:text-[64px] lg:text-[76px]">
        Everything
        <br />
        on at İTÜ,
        <br />
        in one feed.
      </h1>
      <p className="mt-5 max-w-[32ch] text-[17px] leading-relaxed text-white/85 lg:text-[18px]">
        Follow clubs and project teams, sign up for their events and never miss an announcement.
      </p>
      <div className="mt-8">
        <SessionStatus onLeave={(href) => router.push(href)} />
      </div>
    </main>
  );
}
