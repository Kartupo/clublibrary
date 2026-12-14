"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

type DialogProps = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  closeOnBackdrop?: boolean; // false for a form: a click beside it would throw away what was typed
  locked?: boolean; // true while a request is on its way: the window stays until the answer is there
  mayClose?: () => boolean; // asked when Esc is pressed; false keeps the window, e.g. to ask something first
};

// A window over the page (the browser's own <dialog>): Esc closes it, and keyboard focus stays
// inside while it is open and goes back where it was afterwards. app/globals.css keeps the page
// behind it from scrolling.
export function Dialog({
  open,
  onClose,
  children,
  closeOnBackdrop = true,
  locked = false,
  mayClose,
  className,
  ...names
}: DialogProps & { className?: string } & ({ "aria-label": string } | { "aria-labelledby": string })) {
  const ref = useRef<HTMLDialogElement>(null);
  // Where the mouse went down: text that is selected from inside to outside is not a click beside it
  const pressed = useRef<EventTarget | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    const before = document.activeElement;
    // Whether the page has a scrollbar, whose place app/globals.css keeps while it cannot scroll
    const root = document.documentElement;
    root.style.setProperty("--scrollbar-place", window.innerWidth > root.clientWidth ? "stable" : "auto");
    if (!dialog.open) dialog.showModal();
    // Also when the user leaves the page with the window open: Next.js keeps that page hidden in
    // the document, and an open window would keep blocking every click on the new one
    return () => {
      dialog.close();
      // The browser gives the focus back itself, but not from a window that was hidden first: one
      // with its own address (components/post/post-window.tsx)
      if (document.activeElement === document.body && before instanceof HTMLElement) before.focus({ preventScroll: true });
      // What opened it can be gone, e.g. the request that was just answered
      if (document.activeElement === document.body) document.getElementById("content")?.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      {...names}
      onClose={(event) => {
        if (open && !event.currentTarget.open) onClose();
      }}
      onCancel={(event) => {
        // Also a file field in the window sends this event, when nothing was chosen
        if (event.target !== ref.current) return;
        if (locked || mayClose?.() === false) event.preventDefault();
      }}
      onPointerDown={(event) => {
        pressed.current = event.target;
      }}
      onClick={(event) => {
        const beside = event.target === ref.current && pressed.current === ref.current; // the dark backdrop
        if (closeOnBackdrop && !locked && beside) onClose();
      }}
      className={cn("bg-card p-0 text-foreground shadow-[0_20px_60px_rgba(0,0,0,.25)] backdrop:bg-[rgba(18,53,50,.45)]", className)}
    >
      {open ? children : null}
    </dialog>
  );
}

// A small window with a title: a question, or a short form
export function Modal({ title, children, ...dialog }: DialogProps & { title: string }) {
  const titleId = useId();
  return (
    <Dialog {...dialog} aria-labelledby={titleId} className="m-auto max-h-[92dvh] w-[min(92vw,480px)] overflow-y-auto overscroll-contain rounded-[18px]">
      <div className="p-6">
        <h2 id={titleId} className="font-display text-[20px] leading-tight tracking-[-0.02em] break-words">
          {title}
        </h2>
        <div className="mt-3">{children}</div>
      </div>
    </Dialog>
  );
}
