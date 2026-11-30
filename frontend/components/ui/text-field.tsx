import type { InputHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

// Text field from the style guide (section 4): label above, white fill,
// 1 px sand border, 10 px radius, and the error text below in the error color.
type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  error?: string;
};

export function TextField({ id, label, error, className, ...props }: TextFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "h-12 rounded-[10px] border border-input bg-surface px-3 text-base text-foreground",
          "placeholder:text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
          error && "border-destructive",
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={errorId} className="text-[13px] text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
