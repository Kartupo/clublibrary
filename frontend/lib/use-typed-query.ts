"use client";

import { useEffect, useRef, useState } from "react";

const WAIT = 300; // ms after the last key, so that not every letter asks the server

// What is typed in a search field whose value lives in the address: the address follows a moment
// after the last key, and the field follows the address when something else changes it (Reset, Back,
// the menu).
export function useTypedQuery(query: string, commit: (query: string) => void) {
  const [text, setText] = useState(query);
  const [seen, setSeen] = useState({ query, sent: query });
  if (query !== seen.query) {
    if (query !== seen.sent) setText(query);
    setSeen({ query, sent: query });
  }

  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });
  const typed = text.trim();
  const { sent } = seen;
  useEffect(() => {
    if (typed === sent) return;
    const timer = setTimeout(
      () => {
        setSeen((current) => ({ ...current, sent: typed }));
        commitRef.current(typed);
      },
      typed ? WAIT : 0,
    );
    return () => clearTimeout(timer);
  }, [typed, sent]);

  return { text, setText, searched: typed === query };
}
