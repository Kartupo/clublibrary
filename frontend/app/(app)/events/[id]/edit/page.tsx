import type { Metadata } from "next";

import { EventForm } from "@/components/event/event-form";

export const metadata: Metadata = { title: "Edit event · Clublibrary" };

// Change an event (WBS-12.2, wireframe M-12).
export default async function EditEventRoute({ params }: PageProps<"/events/[id]/edit">) {
  const { id } = await params;
  return <EventForm key={id} eventId={Number(id)} />;
}
