import { Search } from "lucide-react";

import { field } from "@/lib/styles";
import { cn } from "@/lib/utils";

// A field that narrows the list under it while the user types
export function SearchBox({
  label,
  placeholder = label,
  value,
  onChange,
  className,
}: {
  label: string;
  placeholder?: string; // shorter, where the whole label does not fit
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} className={cn(field, "h-12 pl-10")} />
    </div>
  );
}
