"use client";

import { useEffect, useRef, type ReactNode } from "react";

// A dialog box over the page (the browser's own <dialog>): Esc and the
// backdrop close it, and keyboard focus stays inside while it is open.
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose(); // click on the dark backdrop
      }}
      aria-labelledby="modal-title"
      className="m-auto w-[min(92vw,480px)] rounded-[18px] bg-white p-0 text-foreground shadow-[0_20px_60px_rgba(0,0,0,.25)] backdrop:bg-[rgba(18,53,50,.45)]"
    >
      {open ? (
        <div className="p-6">
          <h2 id="modal-title" className="font-display text-[20px] tracking-[-0.02em]">
            {title}
          </h2>
          <div className="mt-3">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}
