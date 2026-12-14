"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useHere } from "./use-here";

// A window over a page with its own address (app/(app)/@modal): it is open while the address is its
// own, closing it is going back, and going back closes it.
export function useRouteWindow(path: string) {
  const router = useRouter();
  // Next.js leaves the window in its place when a link in it opens another page
  const open = usePathname() === path;

  // Goes back once, however often it is asked to, and never from the page that came after
  const here = useHere();
  const closing = useRef(false);
  useEffect(() => {
    closing.current = false;
  }, [open]);
  function close() {
    if (closing.current || !here.current) return;
    closing.current = true;
    router.back();
  }
  return { open, close };
}
