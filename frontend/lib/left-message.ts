"use client";

import { useEffect } from "react";

import type { Feedback } from "./use-action";

// A message for the page the user is sent to next: "Request sent…" is said on My requests, not on
// the form that is gone by then.
let message: Feedback | null = null;
const listeners = new Set<() => void>();

export function leaveMessage(text: string, ok = true) {
  message = { ok, text };
  listeners.forEach((listener) => listener());
}

// Hands it over once: when the page opens or is opened again, and also when the page was open
// already (`late`: the user did not wait for the answer). `show` must stay the same function.
export function useLeftMessage(show: (feedback: Feedback, late: boolean) => void) {
  useEffect(() => {
    const read = (late: boolean) => {
      if (!message) return;
      show(message, late);
      // A moment later: in development React runs this effect twice, and both must find it
      setTimeout(() => {
        message = null;
      });
    };
    const listener = () => read(true);
    read(false);
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, [show]);
}
