"use client";

import { useEffect, useState } from "react";

// A React key for a form: it changes when the user leaves the page. Next.js keeps a page that was
// left in memory, so without it a cancelled or saved form would come back with the old text in it.
export function useLeaveKey() {
  const [key, setKey] = useState(0);
  useEffect(() => () => setKey((current) => current + 1), []);
  return key;
}
