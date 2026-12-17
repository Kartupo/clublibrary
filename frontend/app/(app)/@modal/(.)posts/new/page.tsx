import type { Metadata } from "next";
import { Suspense } from "react";

import { ComposerWindow } from "@/components/post/composer-place";

export const metadata: Metadata = { title: "New post · Clublibrary" };

// New post in a window over the page the user is on; see (.)posts/[id] beside this.
export default function NewPostWindowRoute() {
  return (
    <Suspense>
      <ComposerWindow />
    </Suspense>
  );
}
