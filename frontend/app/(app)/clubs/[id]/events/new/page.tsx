import type { Metadata } from "next";

import { EventForm } from "@/components/event/event-form";

export const metadata: Metadata = { title: "New event · Clublibrary" };

// New event of a club (WBS-12.2, wireframe M-12).
export default async function NewEventRoute({ params }: PageProps<"/clubs/[id]/events/new">) {
  const { id } = await params;
  return <EventForm key={id} clubId={Number(id)} />;
}
