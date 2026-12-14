"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import {
  errorMessage,
  forgotPassword,
  isUniversityEmail,
  normalizeEmail,
  UNIVERSITY_DOMAIN,
} from "@/lib/auth";
import { useLeaveKey } from "@/lib/use-leave-key";

// Next.js keeps this page in memory: opened again, it must ask for the address again, e.g. after a
// typing mistake or when the first link is too old (FR-16)
export function ForgotForm() {
  return <Form key={useLeaveKey()} />;
}

function Form() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [formError, setFormError] = useState("");
  const [sentMessage, setSentMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    if (!isUniversityEmail(email)) {
      setFieldError(`Use your ${UNIVERSITY_DOMAIN} e-mail address`);
      return;
    }
    setFieldError("");
    setLoading(true);
    try {
      // FR-16, FR-17: the answer is the same whether or not the address has an account
      const res = await forgotPassword(normalizeEmail(email));
      setSentMessage(res.message);
    } catch (err) {
      // For example 429 when a new e-mail is asked for within 30 seconds (FR-11)
      setFormError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  if (sentMessage) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-base text-success">{sentMessage}</p>
        <p className="text-[15px] text-muted-foreground">
          The link is valid for 30 minutes. Open it in this browser, or paste the code from the
          e-mail on the next screen.
        </p>
        <Link
          href="/reset-password"
          className="flex h-12 items-center justify-center rounded-[10px] bg-primary text-base font-medium text-primary-foreground hover:bg-primary/80"
        >
          I have a reset code
        </Link>
        <Link href="/login" className="text-[15px] text-primary hover:underline">
          Back to log in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
      <TextField
        id="email"
        label="University e-mail"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldError}
        placeholder={`name${UNIVERSITY_DOMAIN}`}
        autoComplete="email"
      />

      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      <Button type="submit" disabled={loading} className="mt-2 h-12 w-full text-base">
        {loading ? "Sending…" : "Send reset link"}
      </Button>

      <Link href="/reset-password" className="text-[15px] text-primary hover:underline">
        I have a reset code
      </Link>
      <Link href="/login" className="text-[15px] text-primary hover:underline">
        Back to log in
      </Link>
    </form>
  );
}
