import type { Metadata } from "next";
import { Suspense } from "react";

import { ResetForm } from "./reset-form";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Choose a new password · Clublibrary" };

type SearchParams = PageProps<"/reset-password">["searchParams"];

// Reset password screen (wireframe M-05, task T-04).
// The reset e-mail links here as /reset-password?token=...; without a token
// the user can paste the code from the e-mail instead (FR-16).
export default function ResetPasswordPage(props: PageProps<"/reset-password">) {
  return (
    <AuthShell>
      <h1 className="font-display text-[26px] tracking-[-0.02em] text-foreground">Choose a new password</h1>
      <p className="mt-1 mb-6 text-[15px] text-muted-foreground">
        After this, only the new password will work.
      </p>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <ResetFromUrl searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function ResetFromUrl({ searchParams }: { searchParams: SearchParams }) {
  const { token } = await searchParams;
  return <ResetForm initialToken={typeof token === "string" ? token : ""} />;
}
