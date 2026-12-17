import type { Metadata } from "next";

import { CalendarPage } from "@/components/calendar/calendar-page";

export const metadata: Metadata = { title: "Calendar · Clublibrary" };

// The personal calendar (WBS-14.2, wireframe M-10).
export default function CalendarRoute() {
  return <CalendarPage />;
}
