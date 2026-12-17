import type { Metadata } from "next";

import { SignUpForm } from "./signup-form";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Sign up · Clublibrary" };

// Sign-up screen (wireframe M-01, task T-03). The form itself is a Client
// Component because it keeps state and reacts to typing.
export default function SignUpPage() {
  return (
    <AuthShell>
      <h1 className="font-display text-[26px] tracking-[-0.02em] text-foreground">Create account</h1>
      <p className="mt-1 mb-6 text-[15px] text-muted-foreground">
        Sign up with your university e-mail address.
      </p>
      <SignUpForm />
    </AuthShell>
  );
}
