"use client";

import { useLayoutEffect, useRef, useState } from "react";

import type { ClubDetail } from "@/lib/clubs";
import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

// What a club says about itself, and how to reach it. `folded`: on phones it stands above the posts,
// so a long text shows three lines and "More", as in the app.
export function ClubAbout({ club, folded = false }: { club: ClubDetail; folded?: boolean }) {
  const text = useRef<HTMLParagraphElement>(null);
  const [cut, setCut] = useState(false); // the text is longer than three lines
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const line = text.current;
    if (!folded || !line || open) return;
    // Measured again when the width changes, e.g. when the phone is turned
    const watcher = new ResizeObserver(() => setCut(line.scrollHeight > line.clientHeight + 1));
    watcher.observe(line);
    return () => watcher.disconnect();
  }, [folded, open, club.description]);

  if (folded && !club.description && !club.contact_info) return null;
  return (
    <div className="flex flex-col items-start gap-2 text-[14.5px]">
      {club.description ? (
        <p ref={text} className={cn("max-w-full leading-relaxed break-words whitespace-pre-line", folded && !open && "line-clamp-3")}>
          {club.description}
        </p>
      ) : folded ? null : (
        <p className="text-muted-foreground">No description yet.</p>
      )}
      {cut ? (
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "Less about the club" : "More about the club"}
          onClick={() => setOpen((now) => !now)}
          className={cn("-my-2 cursor-pointer rounded py-2 font-bold text-primary hover:underline", focusRing)}
        >
          {open ? "Less" : "More"}
        </button>
      ) : null}
      {club.contact_info ? (
        <p className="text-[13.5px] text-muted-foreground">
          Contact: <b className="font-semibold break-all text-foreground">{club.contact_info}</b>
        </p>
      ) : null}
    </div>
  );
}
