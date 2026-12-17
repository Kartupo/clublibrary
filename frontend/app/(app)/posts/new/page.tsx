import type { Metadata } from "next";
import { Suspense } from "react";

import { ComposerPage } from "@/components/post/composer-place";

export const metadata: Metadata = { title: "New post · Clublibrary" };

// New post, opened by its address (WBS-15.2, wireframe M-08). From a button of the website it opens
// in a window instead: app/(app)/@modal/(.)posts/new.
export default function NewPostRoute() {
  return (
    // The club to post as is in the address (?club=3), which is only known in the browser
    <Suspense>
      <ComposerPage />
    </Suspense>
  );
}
