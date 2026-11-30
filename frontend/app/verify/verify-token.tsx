"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import {
  errorMessage,
  isUniversityEmail,
  normalizeEmail,
  resendVerification,
  UNIVERSITY_DOMAIN,
  verifyEmail,
} from "@/lib/auth";

type Status = "checking" | "verified" | "failed";

// Web page for a verification link: /verify?token=...
// FR-08: a valid link activates the account, in any web browser.
// FR-09: an invalid or expired link is rejected and a new one can be requested.
export function VerifyToken({ token }: { token: string }) {
  const [status, setStatus] = useState<Status>(token ? "checking" : "failed");
  const [error, setError] = useState(token ? "" : "This verification link is not valid.");

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    verifyEmail(token)
      .then(() => {
        if (!cancelled) setStatus("verified");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(errorMessage(err));
        setStatus("failed");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (status === "checking") {
    return <p className="text-muted-foreground">Checking your link…</p>;
  }

  if (status === "verified") {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-base text-success">Your account is now active.</p>
        <Link
          href="/login"
          className="flex h-12 items-center justify-center rounded-[10px] bg-primary text-base font-medium text-primary-foreground hover:bg-primary/80"
        >
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p role="alert" className="text-base text-destructive">
        {error}
      </p>
      <ResendForm />
    </div>
  );
}

// Lets the user ask for a new link after an invalid or expired one (FR-09, FR-10).
function ResendForm() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!isUniversityEmail(email)) {
      setFieldError(`Use your ${UNIVERSITY_DOMAIN} e-mail address`);
      return;
    }
    setFieldError("");
    setLoading(true);
    try {
      const res = await resendVerification(normalizeEmail(email));
      setMessage(res.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <p className="text-[15px] text-muted-foreground">
        Enter your university e-mail address and we will send you a new link.
      </p>
      <TextField
        id="resend-email"
        label="University e-mail"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldError}
        placeholder={`name${UNIVERSITY_DOMAIN}`}
        autoComplete="email"
      />
      {message ? <p className="text-sm text-success">{message}</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={loading} className="h-12 w-full text-base">
        {loading ? "Sending…" : "Send a new link"}
      </Button>
    </form>
  );
}
