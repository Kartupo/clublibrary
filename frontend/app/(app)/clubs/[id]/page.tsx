import type { Metadata } from "next";

import { ClubPage } from "@/components/club/club-page";

export const metadata: Metadata = { title: "Club · Clublibrary" };

// Club or project team page (WBS-9.2, 10.2, 11.2; wireframe M-14).
export default async function ClubRoute({ params }: PageProps<"/clubs/[id]">) {
  const { id } = await params;
  return <ClubPage id={Number(id)} />;
}
