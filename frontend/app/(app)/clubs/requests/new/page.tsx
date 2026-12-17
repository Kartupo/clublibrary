import type { Metadata } from "next";

import { RequestClubForm } from "@/components/club-request/request-form";

export const metadata: Metadata = { title: "New club or team · Clublibrary" };

// Ask for a new club or project team (WBS-6.2, wireframe M-17).
export default function RequestClubRoute() {
  return <RequestClubForm />;
}
