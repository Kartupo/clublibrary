import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminRequests } from "@/components/admin/admin-requests";

export const metadata: Metadata = { title: "Club requests · Clublibrary" };

// Administrators answer requests for new clubs (WBS-7.2, wireframe W-01).
export default function AdminRequestsRoute() {
  return (
    // The chosen request is in the address, which is only known in the browser
    <Suspense>
      <AdminRequests />
    </Suspense>
  );
}
