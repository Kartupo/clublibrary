import type { Metadata } from "next";
import { Suspense } from "react";

import { VerifyToken } from "./verify-token";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Verify e-mail · Clublibrary" };

type SearchParams = PageProps<"/verify">["searchParams"];

// Web page for a verification link: /verify?token=...
export default function VerifyPage(props: PageProps<"/verify">) {
  return (
    <AuthShell>
      <h1 className="mb-3 font-display text-[26px] tracking-[-0.02em] text-foreground">Verify your e-mail</h1>
      <Suspense fallback={<p className="text-muted-foreground">Checking your link…</p>}>
        <VerifyFromUrl searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function VerifyFromUrl({ searchParams }: { searchParams: SearchParams }) {
  const { token } = await searchParams;
  return <VerifyToken token={typeof token === "string" ? token : ""} />;
}
