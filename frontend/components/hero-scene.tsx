"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

// The moving picture of the screens before login: a slowly turning blob of
// the palette colours with photos from real club events floating around it.
// The posters lean towards the mouse a little. In "form" mode (log in, sign up
// and the other forms) the circle grows behind the card and the posters step
// aside; both change smoothly because the scene stays on screen between pages. Purely decorative: screen readers skip it,
// and people who ask their system for reduced motion get a still picture.
// The motion itself is CSS (app/globals.css, "Hero scene").

type Poster = {
  src: string; // photo in frontend/public/events/, cropped to 4:5
  x: number; // position of the centre, % of the scene
  y: number;
  w: number; // width in px on wide screens
  tilt: number; // degrees
  depth: number; // how strongly it follows the mouse, 0.3 to 1.2
  float: number; // seconds per float cycle
  title?: string; // caption; left out for photos that are posters themselves
  club?: string;
  sticker?: { label: string; color: string }; // category label, as in the feed
};

const TECH = { label: "TECH", color: "#2F7FA3" };
const ARTS = { label: "ARTS", color: "#B4552D" };
const CAREER = { label: "CAREER", color: "#8A6A2F" };

// Use only photos the club has allowed us to use: the repository is public.
const POSTERS: Poster[] = [
  { src: "/events/imk-btz.jpg", x: 12, y: 22, w: 190, tilt: -6, depth: 1.1, float: 7 },
  { src: "/events/itu-acm.jpg", x: 85, y: 27, w: 190, tilt: 5, depth: 0.7, float: 8, title: "ITU ACM", club: "ACM student chapter", sticker: TECH },
  { src: "/events/solar-car.jpg", x: 10, y: 66, w: 200, tilt: 4, depth: 0.9, float: 9, title: "Solar car team", club: "Building the car", sticker: TECH },
  { src: "/events/kimya.jpg", x: 90, y: 64, w: 170, tilt: -4, depth: 1.2, float: 6.5 },
  { src: "/events/emos.jpg", x: 25, y: 82, w: 180, tilt: 7, depth: 0.5, float: 8.5, title: "33. İTÜ EMÖS", club: "Endüstri Müh. Kulübü", sticker: CAREER },
  { src: "/events/clay-workshop.jpg", x: 73, y: 82, w: 200, tilt: -7, depth: 0.8, float: 7.5, title: "Clay workshop", club: "Art club", sticker: ARTS },
  { src: "/events/tennis.jpg", x: 32, y: 13, w: 150, tilt: 3, depth: 0.4, float: 10, title: "Tennis", club: "Evening practice" },
  { src: "/events/ata-uav.jpg", x: 68, y: 12, w: 150, tilt: -3, depth: 0.6, float: 9.5, title: "ATA", club: "UAV team" },
];

export function HeroScene({
  mode = "home",
  children,
  className = "",
}: {
  mode?: "home" | "form";
  children?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Posters lean towards the mouse; stored as CSS variables so React does not re-render
  useEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    function onMove(event: PointerEvent) {
      const box = node!.getBoundingClientRect();
      node!.style.setProperty("--mx", String(((event.clientX - box.left) / box.width) * 2 - 1));
      node!.style.setProperty("--my", String(((event.clientY - box.top) / box.height) * 2 - 1));
    }
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <div ref={ref} data-mode={mode} className={`hero-scene ${className}`}>
      <div aria-hidden className="hero-blob" />
      <div aria-hidden className="absolute inset-0">
        {POSTERS.map((poster, i) => (
          <div
            key={poster.src}
            className="hero-poster"
            style={
              {
                left: `${poster.x}%`,
                top: `${poster.y}%`,
                "--w": `${poster.w}px`,
                "--tilt": `${poster.tilt}deg`,
                "--depth": poster.depth,
                "--float": `${poster.float}s`,
                "--delay": `${i * -1.3}s`,
                "--enter": `${i * 70}ms`,
                // in form mode posters step sideways, away from the centre
                "--dx": `${(poster.x - 50) * 1.8}px`,
              } as CSSProperties
            }
          >
            <div className="hero-poster-float">
              <div className="hero-poster-frame">
                {poster.sticker ? (
                  <span className="sticker" style={{ background: poster.sticker.color }}>
                    {poster.sticker.label}
                  </span>
                ) : null}
                <div className="poster" style={{ backgroundImage: `url(${poster.src})` }}>
                  {poster.title ? (
                    <>
                      <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                      <span className="poster-type">{poster.title}</span>
                      <span className="poster-small">{poster.club}</span>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}
