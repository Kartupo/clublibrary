"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { ApiError } from "@/lib/api";
import { errorMessage, isUniversityEmail, login, normalizeEmail, UNIVERSITY_DOMAIN } from "@/lib/auth";
import { safeNextPath, startPage } from "@/lib/navigation";
import { saveSession, sessionEnded, subscribeToSession } from "@/lib/session";

type Errors = Partial<Record<"email" | "password", string>>;

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [notVerified, setNotVerified] = useState(false);
  const [loading, setLoading] = useState(false);

  const ended = useSyncExternalStore(subscribeToSession, sessionEnded, () => false);

  // Next.js can keep this form in memory: after a log out it must not come back with the password in
  // it and a button that is still "Logging in…"
  useEffect(
    () => () => {
      setPassword("");
      setLoading(false);
    },
    [],
  );

  function validate(): Errors {
    const next: Errors = {};
    if (!isUniversityEmail(email)) next.email = `Use your ${UNIVERSITY_DOMAIN} e-mail address`;
    if (!password) next.password = "Enter your password";
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    setFormError("");
    setNotVerified(false);
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    try {
      const result = await login({ email: normalizeEmail(email), password });
      // FR-13: keep the user logged in on this device
      saveSession({ token: result.access_token, user: result.user });
      // Back to the page that asked for login (?next=/clubs/3), else the start page
      const next = new URLSearchParams(window.location.search).get("next");
      // replace: Back must not lead to this form again
      router.replace(safeNextPath(next, window.location.origin, startPage(result.user)));
    } catch (err) {
      // FR-14: the backend sends one message for a wrong e-mail or a wrong password.
      // FR-12: an unverified account gets 403 and can ask for a new verification e-mail.
      setNotVerified(err instanceof ApiError && err.status === 403);
      setFormError(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
      {ended && !formError ? (
        <p role="alert" className="text-sm font-semibold">
          Your session has ended. Please log in again.
        </p>
      ) : null}
      <TextField
        id="email"
        label="University e-mail"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={errors.email}
        placeholder={`name${UNIVERSITY_DOMAIN}`}
        autoComplete="email"
      />
      <TextField
        id="password"
        label="Password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        autoComplete="current-password"
        labelAside={
          <Link href="/forgot-password" className="text-sm text-primary hover:underline">
            Forgot password?
          </Link>
        }
      />

      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
          {notVerified ? (
            <>
              {" "}
              <Link
                href={`/verify-email?sent=0&email=${encodeURIComponent(normalizeEmail(email))}`}
                className="text-primary hover:underline"
              >
                Resend verification e-mail
              </Link>
            </>
          ) : null}
        </p>
      ) : null}

      <Button type="submit" disabled={loading} className="mt-2 h-12 w-full text-base">
        {loading ? "Logging in…" : "Log in"}
      </Button>

      <p className="text-[15px] text-muted-foreground">
        No account?{" "}
        <Link href="/signup" className="text-primary hover:underline">
          Sign up
        </Link>
      </p>
    </form>
  );
}
