import type { Metadata } from "next";

import { MyClubs } from "@/components/club/my-clubs";

export const metadata: Metadata = { title: "My clubs · Clublibrary" };

// My clubs (WBS-10.2, 11.2; wireframe M-13).
export default function MyClubsRoute() {
  return <MyClubs />;
}
