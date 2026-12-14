import type { Metadata } from "next";
import { Suspense } from "react";

import { Discover } from "@/components/discover/discover";

export const metadata: Metadata = { title: "Discover · Clublibrary" };

// Clubs, public events and popular posts (WBS-18.2, wireframe M-09).
export default function DiscoverRoute() {
  return (
    // The tab and the filters are in the address, which is only known in the browser
    <Suspense>
      <Discover />
    </Suspense>
  );
}
