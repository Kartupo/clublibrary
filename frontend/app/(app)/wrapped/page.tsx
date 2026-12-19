import type { Metadata } from "next";

import { WrappedPage } from "@/components/wrapped/wrapped-page";

export const metadata: Metadata = { title: "Wrapped · Clublibrary" };

// The user's month on Clublibrary, as a story of cards
export default function WrappedRoute() {
  return <WrappedPage />;
}
