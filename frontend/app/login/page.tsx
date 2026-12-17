import type { Metadata } from "next";

import { LoginForm } from "./login-form";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Log in · Clublibrary" };

// Login screen (wireframe M-03, task T-04).
export default function LoginPage() {
  return (
    <AuthShell>
      <h1 className="font-display text-[26px] tracking-[-0.02em] text-foreground">Log in</h1>
      <p className="mt-1 mb-6 text-[15px] text-muted-foreground">Welcome back to Clublibrary.</p>
      <LoginForm />
    </AuthShell>
  );
}
