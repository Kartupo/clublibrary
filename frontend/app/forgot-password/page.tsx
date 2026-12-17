import type { Metadata } from "next";

import { ForgotForm } from "./forgot-form";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Reset password · Clublibrary" };

// Forgot password screen (wireframe M-04, task T-04).
export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <h1 className="font-display text-[26px] tracking-[-0.02em] text-foreground">Reset password</h1>
      <p className="mt-1 mb-6 text-[15px] text-muted-foreground">
        Enter your university e-mail address and we will send you a reset link.
      </p>
      <ForgotForm />
    </AuthShell>
  );
}
