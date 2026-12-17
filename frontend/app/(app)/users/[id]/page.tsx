import type { Metadata } from "next";

import { UserProfile } from "@/components/profile/user-profile";

export const metadata: Metadata = { title: "Profile · Clublibrary" };

// Another student's profile, read only (WBS-5.2, FR-22).
export default async function UserPage({ params }: PageProps<"/users/[id]">) {
  const { id } = await params;
  return <UserProfile id={Number(id)} />;
}
