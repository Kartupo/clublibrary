"use client";

import { useEffect, useRef } from "react";

// false once the user has left the page, true again when they are back. For what must not happen
// when an answer arrives after that: showing a message, going to another page.
export function useHere() {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return here;
}
