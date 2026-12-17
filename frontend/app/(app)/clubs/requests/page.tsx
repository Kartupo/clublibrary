import type { Metadata } from "next";

import { MyRequests } from "@/components/club-request/my-requests";

export const metadata: Metadata = { title: "My club requests · Clublibrary" };

// The clubs and project teams the user asked for (WBS-6.2, wireframe M-18).
export default function MyRequestsRoute() {
  return <MyRequests />;
}
