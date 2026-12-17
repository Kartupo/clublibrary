"use client";

import { Trash2, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";

import { buttons } from "@/lib/styles";
import { FILE_RULES, fileProblem, type UploadPurpose } from "@/lib/uploads";
import { cn } from "@/lib/utils";

type Uploaded = { url: string; publicId: string };

// One picture of a form (profile photo, club logo): the saved one, a newly chosen one, or none.
// The new file is sent only when the form is saved, and not a second time when saving is tried again.
export function usePhotoChoice(purpose: UploadPurpose, savedUrl: string | null, send: (file: File) => Promise<Uploaded>) {
  const [chosen, setChosen] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState("");
  const sent = useRef<{ file: File; result: Uploaded } | null>(null);

  // The preview lives as long as the form is shown: it is made here, so it is made again when the
  // user comes back to a page that Next.js kept in memory
  useEffect(() => {
    if (!chosen) return;
    const url = URL.createObjectURL(chosen);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address belongs to this effect, which also frees it
    setPreview(url);
    return () => {
      setPreview(null);
      URL.revokeObjectURL(url);
    };
  }, [chosen]);

  function choose(file: File) {
    const problem = fileProblem(purpose, file);
    setError(problem ?? "");
    if (problem) return;
    setChosen(file);
    setRemoved(false);
  }

  function remove() {
    setChosen(null);
    setRemoved(true);
    setError("");
  }

  // The address of the new picture, or null when none was chosen
  async function upload(): Promise<Uploaded | null> {
    if (!chosen) return null;
    if (sent.current?.file !== chosen) sent.current = { file: chosen, result: await send(chosen) };
    return sent.current.result;
  }

  return {
    shown: chosen ? preview : removed ? null : savedUrl,
    chosen: chosen !== null,
    removed: removed && savedUrl !== null,
    accept: FILE_RULES[purpose].types.join(","),
    error,
    choose,
    remove,
    upload,
  };
}

export function PhotoButtons({
  choice,
  icon: Icon,
  addLabel,
  changeLabel,
  removeLabel,
  hint,
  disabled,
}: {
  choice: ReturnType<typeof usePhotoChoice>;
  icon: LucideIcon;
  addLabel: string;
  changeLabel: string;
  removeLabel: string;
  hint: string;
  disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // lets the same file be chosen again
    if (file) choice.choose(file);
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap gap-2">
        {/* The button opens it; on its own it would be a second stop for the keyboard */}
        <input ref={input} type="file" accept={choice.accept} onChange={onChange} disabled={disabled} tabIndex={-1} aria-hidden className="hidden" />
        <button type="button" onClick={() => input.current?.click()} disabled={disabled} aria-describedby={hintId} className={buttons.outline}>
          <Icon className="size-4" aria-hidden /> {choice.shown ? changeLabel : addLabel}
        </button>
        {choice.shown ? (
          <button type="button" onClick={choice.remove} disabled={disabled} className={cn(buttons.quiet, "text-destructive")}>
            <Trash2 className="size-4" aria-hidden /> {removeLabel}
          </button>
        ) : null}
      </div>
      <p id={hintId} role={choice.error ? "alert" : undefined} className={cn("mt-1.5 text-[13px]", choice.error ? "text-destructive" : "text-muted-foreground")}>
        {choice.error || hint}
      </p>
    </div>
  );
}
