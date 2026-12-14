"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { errorMessage, RESEND_COOLDOWN_SECONDS, resendVerification } from "@/lib/auth";

// "Check your e-mail" screen shown after sign-up, and after a log in with an account that is not
// verified yet (wireframe M-02). The resend button waits 30 seconds between requests (FR-10, FR-11).
export function CheckEmail({ email, sent }: { email: string; sent: boolean }) {
  const [cooldown, setCooldown] = useState(sent ? RESEND_COOLDOWN_SECONDS : 0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleResend() {
    setLoading(true);
    setMessage("");
    setError("");
    try {
      const res = await resendVerification(email);
      setMessage(res.message);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(errorMessage(err)); // e.g. "try again later" from the backend (FR-11)
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-base leading-relaxed break-words text-muted-foreground">
        {sent ? (
          <>
            We sent a verification link to <span className="font-semibold text-foreground">{email}</span>.
            Open it to activate your account. The link is valid for 24 hours.
          </>
        ) : (
          <>
            <span className="font-semibold text-foreground">{email}</span> is not verified yet. Open the link in the e-mail we sent when
            you signed up, or ask for a new one below. A link is valid for 24 hours.
          </>
        )}
      </p>

      <p role="status" className="text-sm text-success empty:hidden">
        {message}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Button
        onClick={handleResend}
        disabled={cooldown > 0 || loading}
        className="mt-3 h-12 w-full text-base"
      >
        {loading ? "Sending…" : `${sent ? "Resend e-mail" : "Send verification e-mail"}${cooldown > 0 ? ` (${cooldown}s)` : ""}`}
      </Button>

      <Link href="/login" className="text-[15px] text-primary hover:underline">
        I have verified, log in
      </Link>
      <Link href="/signup" className="text-[15px] text-primary hover:underline">
        Use a different e-mail
      </Link>
    </div>
  );
}
