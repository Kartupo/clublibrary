import type { Metadata } from "next";

import { SignUpForm } from "./signup-form";

export const metadata: Metadata = { title: "Sign up · Clublibrary" };

// Sign-up screen (wireframe M-01, task T-03). The form itself is a Client
// Component because it keeps state and reacts to typing.
export default function SignUpPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12">
      <h1 className="text-[26px] font-bold text-foreground">Create account</h1>
      <p className="mt-1 mb-6 text-[15px] text-muted-foreground">
        Sign up with your university e-mail address.
      </p>
      <SignUpForm />
    </main>
  );
}
