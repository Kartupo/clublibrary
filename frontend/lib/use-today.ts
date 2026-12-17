"use client";

import { useEffect, useState } from "react";

import { dayKey, keyToDate, shiftDay } from "./dates";

// Today's date as a day key. It moves on at midnight, and when the user comes back to the tab or the
// page (a computer that slept has missed midnight): a calendar is often left open.
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey(new Date()));
  useEffect(() => {
    const look = () => setToday(dayKey(new Date()));
    look();
    const midnight = setTimeout(look, keyToDate(shiftDay(today, 1)).getTime() - Date.now() + 1000);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => {
      clearTimeout(midnight);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
    };
  }, [today]);
  return today;
}
