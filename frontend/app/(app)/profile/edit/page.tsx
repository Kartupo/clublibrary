import type { Metadata } from "next";

import { EditProfileForm } from "@/components/profile/edit-profile-form";

export const metadata: Metadata = { title: "Edit profile · Clublibrary" };

// Edit own profile (WBS-5.2, UC-04, FR-21).
export default function EditProfilePage() {
  return <EditProfileForm />;
}
