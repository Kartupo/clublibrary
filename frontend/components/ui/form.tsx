"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, type ComponentProps, type FormEvent, type MouseEvent, type ReactNode } from "react";

import { usePhonePage } from "@/components/shell-context";
import { barButton, barOnPage, PhoneBar } from "@/components/ui/phone-bar";
import { Notice } from "@/components/ui/states";
import { cameFrom } from "@/lib/navigation";
import { buttons, card, field } from "@/lib/styles";
import { cn } from "@/lib/utils";

const MISTAKE = '[aria-invalid="true"], [data-invalid]';

// Every form of the website after log in: a page with one card per topic and Save always in view,
// at the bottom of the window on a computer and at the top on a phone, as in the app.
export function FormPage({
  title,
  intro,
  cancelHref,
  saveLabel,
  shortSaveLabel = saveLabel,
  savingLabel = "Saving…",
  saving,
  error,
  onSubmit,
  children,
}: {
  title: string;
  intro?: ReactNode;
  cancelHref: string;
  saveLabel: string;
  shortSaveLabel?: string; // beside the title on a phone, where there is little room
  savingLabel?: string;
  saving: boolean;
  error?: string; // why saving failed
  onSubmit: () => void;
  children: ReactNode;
}) {
  usePhonePage({ bar: false, tabs: false });

  // Save is always in view, so the reason it failed must be too. The field that had the focus lost it
  // when the form was locked: the focus goes to the mistake, or to the reason.
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const reason = errorRef.current;
    if (!error || !reason) return;
    if (document.activeElement === document.body) (reason.closest("form")?.querySelector<HTMLElement>(MISTAKE) ?? reason).focus();
    reason.scrollIntoView({ block: "center" });
  }, [error]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    onSubmit();
    // To the first mistake, once it is marked
    requestAnimationFrame(() => form.querySelector<HTMLElement>(MISTAKE)?.focus());
  }

  // Nothing to cancel once the form is on its way. Back must not open the form again, so it is
  // replaced, or left by going back when that is the page before it (lib/use-return-to.ts).
  const router = useRouter();
  const cancel = {
    replace: true,
    "aria-disabled": saving || undefined,
    onClick: (event: MouseEvent) => {
      const back = !saving && cameFrom(cancelHref);
      if (saving || back) event.preventDefault();
      if (back) router.back();
    },
  };

  return (
    // The scroll margins keep the field that has the keyboard focus clear of the two bars
    <form onSubmit={submit} noValidate className="lg:pb-20 [&_:is(input,select,textarea,button)]:scroll-my-24">
      <PhoneBar
        className={barOnPage}
        title={title}
        start={
          <Link href={cancelHref} {...cancel} aria-label="Cancel" className={cn(barButton, "aria-disabled:opacity-60")}>
            <X className="size-5" aria-hidden />
          </Link>
        }
        end={
          <button type="submit" disabled={saving} className={buttons.primary}>
            {saving ? savingLabel : shortSaveLabel}
          </button>
        }
      />

      <h1 className="font-display text-[28px] leading-tight tracking-[-0.02em] max-lg:hidden">{title}</h1>
      {intro ? <p className="mt-1 max-w-[720px] text-muted-foreground">{intro}</p> : null}
      <div className="mt-5 flex max-w-[720px] flex-col gap-6">
        {error ? (
          <div ref={errorRef} tabIndex={-1} className="outline-none">
            <Notice feedback={{ ok: false, text: error }} />
          </div>
        ) : null}
        {/* Locked while it is saved: what is typed then would not be in it */}
        <fieldset disabled={saving} className="contents">
          {children}
        </fieldset>
      </div>

      {/* 232 px: the side menu (components/app-shell.tsx) */}
      <div className="fixed right-0 bottom-0 left-[232px] z-20 border-t border-hairline bg-card max-lg:hidden">
        <div className="mx-auto flex w-full max-w-[1180px] px-8 py-3.5">
          <div className="flex w-full max-w-[720px] justify-end gap-2.5">
            <Link href={cancelHref} {...cancel} className={buttons.outline}>
              Cancel
            </Link>
            <button type="submit" disabled={saving} className={buttons.primary}>
              {saving ? savingLabel : saveLabel}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

// One topic of a form: its title, then its fields in a white card. `note` stands beside the title
// ("2/10"). A card that explains itself, such as a photo with its buttons, has no title.
export function FormCard({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section aria-labelledby={title ? titleId : undefined}>
      {title ? (
        <div className="mb-2.5 flex items-baseline justify-between gap-3">
          <h2 id={titleId} className="font-display text-[17px] tracking-[-0.02em]">
            {title}
          </h2>
          {note ? <span className="text-[13px] font-semibold text-muted-foreground">{note}</span> : null}
        </div>
      ) : null}
      <div className={cn(card, "flex flex-col gap-4 p-4 sm:p-5")}>{children}</div>
    </section>
  );
}

type FieldProps = {
  label: string;
  error?: string;
  hint?: ReactNode; // what to know before typing; a mistake takes its place
  count?: { now: number; max: number }; // characters typed, in red when there are too many
};

// The label, the control, and under it the mistake or the hint, tied to the control for screen readers
function FieldFrame({ id, label, error, hint, count, children }: FieldProps & { id: string; children: ReactNode }) {
  const tooLong = count !== undefined && count.now > count.max;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {count ? (
          <span className={cn("text-xs", tooLong ? "font-bold text-destructive" : "text-muted-foreground")}>
            {count.now}/{count.max}
          </span>
        ) : null}
      </div>
      {children}
      {error || hint ? (
        <p id={`${id}-help`} className={cn("text-[13px]", error ? "text-destructive" : "text-muted-foreground")}>
          {error || hint}
        </p>
      ) : null}
    </div>
  );
}

const described = (id: string, { error, hint }: FieldProps) => ({
  id,
  "aria-invalid": error ? (true as const) : undefined,
  "aria-describedby": error || hint ? `${id}-help` : undefined,
});

export function InputField({ label, error, hint, count, className, ...props }: FieldProps & Omit<ComponentProps<"input">, "id">) {
  const id = useId();
  const frame = { label, error, hint, count };
  return (
    <FieldFrame id={id} {...frame}>
      <input {...props} {...described(id, frame)} className={cn(field, "h-12", className)} />
    </FieldFrame>
  );
}

export function TextAreaField({ label, error, hint, count, className, ...props }: FieldProps & Omit<ComponentProps<"textarea">, "id">) {
  const id = useId();
  const frame = { label, error, hint, count };
  return (
    <FieldFrame id={id} {...frame}>
      <textarea rows={5} {...props} {...described(id, frame)} className={cn(field, "py-2.5", className)} />
    </FieldFrame>
  );
}

// The browser's own list: it works with the keyboard, and as a wheel on phones
export function SelectField({ label, error, hint, count, className, ...props }: FieldProps & Omit<ComponentProps<"select">, "id">) {
  const id = useId();
  const frame = { label, error, hint, count };
  return (
    <FieldFrame id={id} {...frame}>
      <select {...props} {...described(id, frame)} className={cn(field, "h-12", className)} />
    </FieldFrame>
  );
}
