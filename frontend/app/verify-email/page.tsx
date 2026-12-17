import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CheckEmail } from "./check-email";
import { AuthShell } from "@/components/auth-shell";
import { isUniversityEmail } from "@/lib/auth";

export const metadata: Metadata = { title: "Check your e-mail · Clublibrary" };

type SearchParams = PageProps<"/verify-email">["searchParams"];

// The sign-up form sends the user here as /verify-email?email=name@itu.edu.tr, and the log-in form
// with &sent=0: that account is not verified yet, and no e-mail was sent just now.
// The heading is prerendered; the part that reads the URL waits inside
// <Suspense>, as Next.js 16 requires for search params.
export default function VerifyEmailPage(props: PageProps<"/verify-email">) {
  return (
    <AuthShell>
      <h1 className="mb-3 font-display text-[26px] tracking-[-0.02em] text-foreground">Check your e-mail</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <CheckEmailFromUrl searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function CheckEmailFromUrl({ searchParams }: { searchParams: SearchParams }) {
  const { email, sent } = await searchParams;
  if (typeof email !== "string" || !isUniversityEmail(email)) {
    return (
      <p className="text-muted-foreground">
        We could not tell which e-mail address to check.{" "}
        <Link href="/signup" className="text-primary hover:underline">
          Go back to sign up
        </Link>
        .
      </p>
    );
  }
  return <CheckEmail key={`${email} ${sent}`} email={email} sent={sent !== "0"} />;
}
