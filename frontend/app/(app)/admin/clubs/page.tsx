import type { Metadata } from "next";

import { AdminClubs } from "@/components/admin/admin-clubs";

export const metadata: Metadata = { title: "Clubs · Clublibrary" };

// The clubs and their Captains, for administrators (WBS-7.2, wireframe W-02).
export default function AdminClubsRoute() {
  return <AdminClubs />;
}
