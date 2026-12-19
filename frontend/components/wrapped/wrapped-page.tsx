"use client";

import { LoaderCircle, RefreshCw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { usePhonePage } from "@/components/shell-context";
import { WrappedStory } from "@/components/wrapped/wrapped-story";
import { canGoBack } from "@/lib/navigation";
import { focusRing } from "@/lib/styles";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";
import { getWrapped } from "@/lib/wrapped";

// Loads the month and shows it as a story over the whole screen. "See November" on the last card
// loads that month in its place.
export function WrappedPage() {
  const router = useRouter();
  const { session } = useSession();
  const token = session?.token ?? "";
  const [month, setMonth] = useState<string | undefined>(undefined); // this month
  const { state, reload } = useRemoteData(token ? `wrapped-${month ?? "now"}` : null, () => getWrapped(token, month));
  usePhonePage({ bar: false, tabs: false });

  const close = () => (canGoBack() ? router.back() : router.push("/home"));
  const firstName = session?.user.name.trim().split(/\s+/)[0] ?? "";

  if (state.status === "ready") return <WrappedStory key={state.data.month} wrapped={state.data} name={firstName} onClose={close} onMonth={setMonth} />;
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-[#0E1413] p-6 text-center text-white">
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        className={cn("absolute top-4 right-4 grid size-10 cursor-pointer place-items-center rounded-full hover:bg-white/15", focusRing)}
      >
        <X className="size-5" aria-hidden />
      </button>
      {state.status === "loading" ? (
        <p role="status" className="flex items-center gap-2.5 text-white/80">
          <LoaderCircle className="size-5 animate-spin" aria-hidden /> Wrapping up your month…
        </p>
      ) : (
        <div role="alert" className="flex max-w-sm flex-col items-center gap-4">
          <h1 className="font-display text-2xl">Could not load your month</h1>
          <p className="text-white/80">{state.message}</p>
          {state.reason === "failed" ? (
            <button
              type="button"
              onClick={reload}
              className={cn("inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-[#123B38]", focusRing)}
            >
              <RefreshCw className="size-4" aria-hidden /> Try again
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
