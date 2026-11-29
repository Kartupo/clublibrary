import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CheckEmail } from "./check-email";

export const metadata: Metadata = { title: "Check your e-mail · Clublibrary" };

type SearchParams = PageProps<"/verify-email">["searchParams"];

// The sign-up form sends the user here as /verify-email?email=name@itu.edu.tr
// The heading is prerendered; the part that reads the URL waits inside
// <Suspense>, as Next.js 16 requires for search params.
export default function VerifyEmailPage(props: PageProps<"/verify-email">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12">
      <h1 className="mb-3 text-[26px] font-bold text-foreground">Check your e-mail</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <CheckEmailFromUrl searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function CheckEmailFromUrl({ searchParams }: { searchParams: SearchParams }) {
  const { email } = await searchParams;
  if (typeof email !== "string" || !email) {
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
  return <CheckEmail email={email} />;
}
