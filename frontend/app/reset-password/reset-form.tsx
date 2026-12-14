"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { errorMessage, passwordProblem, resetPassword } from "@/lib/auth";
import { useLeaveKey } from "@/lib/use-leave-key";

type Errors = Partial<Record<"token" | "password" | "confirm", string>>;

// Starts empty again when the page is opened a second time (Next.js keeps it in memory)
export function ResetForm({ initialToken }: { initialToken: string }) {
  return <Form key={`${useLeaveKey()} ${initialToken}`} initialToken={initialToken} />;
}

function Form({ initialToken }: { initialToken: string }) {
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Same password rules as sign-up (FR-05), new password entered twice (FR-18)
  function validate(): Errors {
    const next: Errors = {};
    if (!token.trim()) next.token = "Paste the reset code from the e-mail";
    const problem = passwordProblem(password);
    if (problem) next.password = problem;
    if (confirm !== password) next.confirm = "Passwords do not match";
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    try {
      const res = await resetPassword({ token: token.trim(), password });
      setDoneMessage(res.message);
    } catch (err) {
      // FR-19: an invalid, old (30 min) or already used link is rejected
      setFormError(errorMessage(err));
      setLoading(false);
    }
  }

  if (doneMessage) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-base text-success">{doneMessage}</p>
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
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
      {/* The code field is only shown when the page was opened without a link */}
      {initialToken ? null : (
        <TextField
          id="token"
          label="Reset code"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          error={errors.token}
          autoComplete="one-time-code"
        />
      )}
      <TextField
        id="password"
        label="New password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        autoComplete="new-password"
      />
      <TextField
        id="confirm"
        label="Confirm new password"
        type="password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
        autoComplete="new-password"
      />

      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}{" "}
          <Link href="/forgot-password" className="text-primary hover:underline">
            Request a new link
          </Link>
        </p>
      ) : null}

      <Button type="submit" disabled={loading} className="mt-2 h-12 w-full text-base">
        {loading ? "Updating…" : "Update password"}
      </Button>
    </form>
  );
}
