import type { Metadata } from "next";

import { EventPage } from "@/components/event/event-page";

export const metadata: Metadata = { title: "Event · Clublibrary" };

// An event with its answers (WBS-12.2, 13.2; wireframe M-11).
export default async function EventRoute({ params }: PageProps<"/events/[id]">) {
  const { id } = await params;
  return <EventPage key={id} id={Number(id)} />;
}
