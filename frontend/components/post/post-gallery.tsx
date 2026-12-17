"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { videoPosterUrl, type PostMedia } from "@/lib/posts";
import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

// On phones the gallery is as tall as the photo in view. From a phone screenshot (9:16) to a
// panorama (3:1) a photo fills the width; beyond that it is drawn whole inside that frame.
const TALLEST = 9 / 16;
const WIDEST = 3;
const FIRST_GUESS = { image: 3 / 4, video: 16 / 9 }; // until the file is there: posts do not say their shapes

// The photos and videos of an open post (FR-67), never cut. Several are side by side: swipe, the
// arrow buttons or the arrow keys move between them, and "1 / 2" says which one is in view.
export function PostGallery({ media, className }: { media: PostMedia[]; className?: string }) {
  const row = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [shapes, setShapes] = useState<Record<number, number>>({});
  const several = media.length > 1;
  const shown = media[Math.min(index, media.length - 1)];
  const shape = Math.min(WIDEST, Math.max(TALLEST, shapes[shown.id] ?? FIRST_GUESS[shown.media_type]));

  // Which one is in view follows from how far the row is scrolled, whatever moved it
  function follow() {
    const { scrollLeft = 0, clientWidth = 0 } = row.current ?? {};
    if (clientWidth > 0) setIndex(Math.min(media.length - 1, Math.max(0, Math.round(scrollLeft / clientWidth))));
  }
  // Some browsers forget that place while the page is hidden
  useEffect(follow, [media.length]);

  // A second quick press goes on from where the first one is still moving to
  const moving = useRef({ to: 0, until: 0 });
  function go(step: number) {
    const now = performance.now();
    const from = now < moving.current.until ? moving.current.to : index;
    const to = Math.min(media.length - 1, Math.max(0, from + step));
    moving.current = { to, until: now + 600 };
    row.current?.scrollTo({ left: to * row.current.clientWidth });
  }

  function handleKey(event: KeyboardEvent) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    // The arrow keys of a video move through the video
    if (!several || step === 0 || event.target instanceof HTMLVideoElement) return;
    event.preventDefault();
    go(step);
  }

  return (
    <div
      role="group"
      aria-label="Photos and videos"
      onKeyDown={handleKey}
      style={{ ["--shape" as string]: shape }}
      className={cn("relative aspect-(--shape) max-h-[85dvh] w-full bg-wash", className)}
    >
      <div
        ref={row}
        tabIndex={-1} // the arrow buttons do the same: without this the row itself is a tab stop
        onScroll={follow}
        className="flex size-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-smooth outline-none [scrollbar-width:none] motion-reduce:scroll-auto"
      >
        {media.map((item, position) => {
          const label = `${item.media_type === "image" ? "Photo" : "Video"}${several ? ` ${position + 1} of ${media.length}` : ""}`;
          const measured = (width: number, height: number) => {
            if (width > 0 && height > 0) setShapes((current) => ({ ...current, [item.id]: width / height }));
          };
          return (
            // inert: what is out of view is out of reach of the keyboard and of screen readers too
            <div key={item.id} inert={position !== index} className="size-full shrink-0 snap-center">
              {item.media_type === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element -- Cloudinary already serves resized images
                <img
                  src={item.url}
                  alt={label}
                  loading={position === 0 ? "eager" : "lazy"}
                  onLoad={(event) => measured(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
                  className="size-full object-contain"
                />
              ) : (
                <Video url={item.url} label={label} active={position === index} onMeasured={measured} />
              )}
            </div>
          );
        })}
      </div>

      {several ? (
        <>
          <Arrow label="Previous" icon={ChevronLeft} off={index === 0} onClick={() => go(-1)} className="left-3" />
          <Arrow label="Next" icon={ChevronRight} off={index === media.length - 1} onClick={() => go(1)} className="right-3" />
          <span aria-hidden className="pointer-events-none absolute top-3 right-3 rounded-[10px] bg-[rgba(15,42,40,.8)] px-2.5 py-1 text-sm font-bold text-white">
            {index + 1} / {media.length}
          </span>
          <span role="status" className="sr-only">
            {index + 1} of {media.length}
          </span>
        </>
      ) : null}
    </div>
  );
}

// aria-disabled and not disabled: the button keeps the focus at the first and the last one
function Arrow({ label, icon: Icon, off, onClick, className }: { label: string; icon: typeof ChevronLeft; off: boolean; onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={off || undefined}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-card shadow-raised hover:bg-background aria-disabled:cursor-default aria-disabled:opacity-60 aria-disabled:hover:bg-card",
        focusRing,
        className,
      )}
    >
      <Icon className="size-6" aria-hidden />
    </button>
  );
}

// The browser's own player. It loads only the still until play is pressed, and stops when another
// photo comes into view or the post is left.
function Video({ url, label, active, onMeasured }: { url: string; label: string; active: boolean; onMeasured: (width: number, height: number) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const poster = videoPosterUrl(url);
  useEffect(() => {
    if (!active) return;
    const video = ref.current;
    return () => video?.pause();
  }, [active]);

  if (failed) {
    return (
      <div className="grid size-full place-content-center gap-2 bg-[#0F2A28] p-6 text-center text-white">
        <p role="alert">This browser cannot play the video.</p>
        <a href={url} target="_blank" rel="noreferrer" className={cn("rounded font-bold underline", focusRing)}>
          Open the video file
        </a>
      </div>
    );
  }
  return (
    <video
      ref={ref}
      src={url}
      poster={poster ?? undefined}
      preload={poster ? "none" : "metadata"}
      controls
      playsInline
      aria-label={label}
      onLoadedMetadata={(event) => onMeasured(event.currentTarget.videoWidth, event.currentTarget.videoHeight)}
      onError={() => setFailed(true)}
      className={cn("size-full bg-[#0F2A28] object-contain focus-visible:ring-inset", focusRing)}
    />
  );
}
