"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { cameFrom } from "./navigation";

// Leaves a form for the page it belongs to. Usually that is the page before it, and going back is
// right: opening it again would leave it in the browser's history twice.
export function useReturnTo() {
  const router = useRouter();
  return useCallback((path: string) => (cameFrom(path) ? router.back() : router.replace(path)), [router]);
}
