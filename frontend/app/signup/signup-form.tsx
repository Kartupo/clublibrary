"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import {
  errorMessage,
  isUniversityEmail,
  normalizeEmail,
  passwordProblem,
  register,
  UNIVERSITY_DOMAIN,
} from "@/lib/auth";

type Errors = Partial<Record<"name" | "email" | "password" | "confirm", string>>;

export function SignUpForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  // Next.js keeps this form in memory: back from "Use a different e-mail" it is ready again, with the
  // name and the address to correct, but without the password
  useEffect(
    () => () => {
      setPassword("");
      setConfirm("");
      setLoading(false);
    },
    [],
  );

  // Checks done in the browser before anything is sent (FR-01, FR-02, FR-05, FR-06).
  // The backend checks the same rules again.
  function validate(): Errors {
    const next: Errors = {};
    if (!name.trim()) next.name = "Enter your name";
    if (!isUniversityEmail(email)) next.email = `Use your ${UNIVERSITY_DOMAIN} e-mail address`;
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

    const cleanEmail = normalizeEmail(email);
    setLoading(true);
    try {
      await register({ name: name.trim(), email: cleanEmail, password });
      // FR-07: the backend sent the verification e-mail; show the "check your e-mail" screen
      router.push(`/verify-email?email=${encodeURIComponent(cleanEmail)}`);
    } catch (err) {
      setFormError(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
      <TextField
        id="name"
        label="Full name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={errors.name}
        autoComplete="name"
      />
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
        autoComplete="new-password"
      />
      <TextField
        id="confirm"
        label="Confirm password"
        type="password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
        autoComplete="new-password"
      />

      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      <Button type="submit" disabled={loading} className="mt-2 h-12 w-full text-base">
        {loading ? "Signing up…" : "Sign up"}
      </Button>

      <p className="text-[15px] text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="text-primary hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
