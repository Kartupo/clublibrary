import { ExternalLink } from "lucide-react";

import { mapEmbedUrl, mapOpenUrl, mapTarget } from "@/lib/campus-map";
import { buttons } from "@/lib/styles";
import { cn } from "@/lib/utils";

// The event's place on a map, with a button that opens it in Google Maps
export function EventMap({ location }: { location: string | null | undefined }) {
  const target = mapTarget(location);
  if (!target) return null;
  const label = target.kind === "place" ? target.place.name : location;
  return (
    <figure className="flex flex-col gap-2.5">
      <div className="overflow-hidden rounded-[14px] border border-hairline bg-wash">
        <iframe
          title={`Map: ${label}`}
          src={mapEmbedUrl(target)}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="block h-[220px] w-full border-0 lg:h-[260px]"
        />
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
        <span className="min-w-0 break-words">
          {target.kind === "place" ? (
            <>
              Shown on the map: <span className="font-semibold text-foreground">{target.place.name}</span>
            </>
          ) : (
            "Shown by a Google Maps search for the place"
          )}
        </span>
        <a href={mapOpenUrl(target)} target="_blank" rel="noopener noreferrer" className={cn(buttons.quiet, "h-auto min-h-11 px-0 lg:min-h-10")}>
          <ExternalLink className="size-4" aria-hidden /> Open in Google Maps
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </figcaption>
    </figure>
  );
}
