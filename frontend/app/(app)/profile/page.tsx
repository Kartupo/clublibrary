import type { Metadata } from "next";

import { MyProfile } from "@/components/profile/my-profile";

export const metadata: Metadata = { title: "My profile · Clublibrary" };

// Own profile page (WBS-5.2, UC-04).
export default function ProfilePage() {
  return <MyProfile />;
}
