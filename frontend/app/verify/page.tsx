import type { Metadata } from "next";
import { Suspense } from "react";

import { VerifyToken } from "./verify-token";

export const metadata: Metadata = { title: "Verify e-mail · Clublibrary" };

type SearchParams = PageProps<"/verify">["searchParams"];

// Web page for a verification link: /verify?token=...
export default function VerifyPage(props: PageProps<"/verify">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12">
      <h1 className="mb-3 text-[26px] font-bold text-foreground">Verify your e-mail</h1>
      <Suspense fallback={<p className="text-muted-foreground">Checking your link…</p>}>
        <VerifyFromUrl searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function VerifyFromUrl({ searchParams }: { searchParams: SearchParams }) {
  const { token } = await searchParams;
  return <VerifyToken token={typeof token === "string" ? token : ""} />;
}
