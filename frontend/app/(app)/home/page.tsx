import type { Metadata } from "next";

import { HomePage } from "@/components/home/home-page";

export const metadata: Metadata = { title: "Home · Clublibrary" };

// Home feed (WBS-17.2, wireframe M-06).
export default function HomeRoute() {
  return <HomePage />;
}
