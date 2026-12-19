"use client";

import { motion, useReducedMotion } from "motion/react";
import { Heart, MessageCircle } from "lucide-react";
import type { ReactNode } from "react";

import { ClubBadge } from "@/components/profile/club-badge";
import type { EventType } from "@/lib/events";
import type { Wrapped } from "@/lib/wrapped";

// The pictures of the Wrapped cards: drawn from the user's own month where there is data (the days
// of the month with events, the week, the kinds of events), and only decoration elsewhere. They are
// all hidden from screen readers, because the words of the card say the same. With "reduce motion"
// set, each picture is shown in its final state and nothing loops.

type Events = Wrapped["events"]["list"];

// Bright enough on every card background
export const TYPE_TINT: Record<EventType, string> = { social: "#FFC56E", workshop: "#7FE0C4", lecture: "#A9B8FF", meeting: "#F59A7B" };

// The day (1–31) and weekday (0 = Monday) of an event in Istanbul, which is UTC+3 all year
function istanbulDay(startsAt: string) {
  const at = new Date(new Date(startsAt).getTime() + 3 * 60 * 60 * 1000);
  return { date: at.getUTCDate(), weekday: (at.getUTCDay() + 6) % 7 };
}

const Frame = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div aria-hidden className={`mb-7 ${className}`}>
    {children}
  </div>
);

// The month as a calendar page; the days with an event light up one after another
export function MonthDots({ month, events }: { month: string; events: Events }) {
  const still = useReducedMotion() ?? false;
  const [year, number] = month.split("-").map(Number);
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
  const busy = new Map<number, number>();
  for (const event of events) {
    const { date } = istanbulDay(event.starts_at);
    busy.set(date, (busy.get(date) ?? 0) + 1);
  }
  const order = new Map([...busy.keys()].sort((a, b) => a - b).map((date, at) => [date, at]));
  return (
    <Frame>
      <div className="grid w-fit grid-cols-7 gap-[5px]">
        {"MTWTFSS".split("").map((letter, at) => (
          <span key={at} className="grid h-4 place-items-center text-[10px] font-bold text-white/55">
            {letter}
          </span>
        ))}
        {Array.from({ length: offset }, (_, at) => (
          <span key={`gap-${at}`} />
        ))}
        {Array.from({ length: days }, (_, at) => {
          const count = busy.get(at + 1) ?? 0;
          const turn = order.get(at + 1) ?? 0;
          return (
            <motion.span
              key={at}
              className={`grid size-[22px] place-items-center rounded-[7px] text-[9px] font-bold ${count ? "bg-white text-[#123B38]" : "bg-white/12 text-white/45"}`}
              initial={still ? false : count ? { scale: 0, rotate: -30 } : { opacity: 0 }}
              animate={{ scale: count > 1 ? 1.12 : 1, rotate: 0, opacity: 1 }}
              transition={count ? { type: "spring", stiffness: 320, damping: 14, delay: 0.5 + turn * 0.09 } : { duration: 0.3, delay: at * 0.012 }}
            >
              {at + 1}
            </motion.span>
          );
        })}
      </div>
    </Frame>
  );
}

// Tickets of the first few events, dealt out like a hand of cards
export function Tickets({ events }: { events: Events }) {
  const still = useReducedMotion() ?? false;
  const shown = events.slice(0, 5);
  const middle = (shown.length - 1) / 2;
  if (shown.length === 0) return null;
  return (
    <Frame className="relative h-[150px]">
      {shown.map((event, at) => {
        const turn = (at - middle) * 12;
        const { date } = istanbulDay(event.starts_at);
        return (
          <motion.div
            key={event.id}
            className="absolute top-2 left-[calc(50%-74px)] w-[148px] origin-[50%_160%] rounded-[14px] bg-white p-3 text-[#2B1A12] shadow-xl lg:left-[calc(40%-74px)]"
            initial={still ? false : { rotate: 0, y: 60, opacity: 0 }}
            animate={{ rotate: turn, x: (at - middle) * 22, y: Math.abs(at - middle) * 8, opacity: 1 }}
            transition={{ type: "spring", stiffness: 160, damping: 16, delay: 0.35 + at * 0.1 }}
          >
            <div className="flex items-center justify-between text-[10px] font-bold tracking-wider text-[#AD512B] uppercase">
              <span>Ticket</span>
              <span>{date}</span>
            </div>
            <p className="mt-1.5 line-clamp-2 text-[13px] leading-tight font-bold">{event.title}</p>
            <div className="mt-2 border-t-2 border-dashed border-[#AD512B]/30 pt-1.5 text-[10px] font-semibold text-[#2B1A12]/60">{event.club.name}</div>
          </motion.div>
        );
      })}
    </Frame>
  );
}

// A clock whose hands race round once for every hour, up to twelve
export function Clock({ hours }: { hours: number }) {
  const still = useReducedMotion() ?? false;
  const turns = Math.min(12, Math.max(1, Math.round(hours)));
  const ease = [0.16, 1, 0.3, 1] as const;
  return (
    <Frame>
      <svg viewBox="0 0 160 160" className="size-[150px] overflow-visible">
        <circle cx="80" cy="80" r="70" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.25)" strokeWidth="2" />
        <motion.circle
          cx="80"
          cy="80"
          r="70"
          fill="none"
          stroke="white"
          strokeWidth="6"
          strokeLinecap="round"
          transform="rotate(-90 80 80)"
          initial={still ? false : { pathLength: 0 }}
          animate={{ pathLength: Math.min(1, hours / 100) || 0.05 }}
          transition={{ duration: 1.8, delay: 0.25, ease }}
        />
        {Array.from({ length: 12 }, (_, at) => (
          <line
            key={at}
            x1="80"
            y1="18"
            x2="80"
            y2={at % 3 ? 24 : 28}
            stroke="rgba(255,255,255,0.6)"
            strokeWidth="2.5"
            strokeLinecap="round"
            transform={`rotate(${at * 30} 80 80)`}
          />
        ))}
        <motion.line
          x1="80"
          y1="80"
          x2="80"
          y2="52"
          stroke="white"
          strokeWidth="6"
          strokeLinecap="round"
          style={{ transformBox: "view-box", transformOrigin: "80px 80px" }}
          initial={still ? false : { rotate: 0 }}
          animate={{ rotate: 30 * turns + 60 }}
          transition={{ duration: 1.8, delay: 0.25, ease }}
        />
        <motion.line
          x1="80"
          y1="80"
          x2="80"
          y2="34"
          stroke="#FFC56E"
          strokeWidth="4"
          strokeLinecap="round"
          style={{ transformBox: "view-box", transformOrigin: "80px 80px" }}
          initial={still ? false : { rotate: 0 }}
          animate={{ rotate: 360 * turns }}
          transition={{ duration: 1.8, delay: 0.25, ease }}
        />
        <circle cx="80" cy="80" r="6" fill="white" />
      </svg>
    </Frame>
  );
}

// The club's logo with rings and little moons going round it
export function Orbit({ club }: { club: NonNullable<Wrapped["top_club"]> }) {
  const still = useReducedMotion() ?? false;
  const spin = (seconds: number, way = 1) => (still ? {} : { animate: { rotate: 360 * way }, transition: { duration: seconds, repeat: Infinity, ease: "linear" as const } });
  return (
    <Frame className="relative grid size-[190px] place-items-center">
      <motion.div className="absolute inset-0 rounded-full border-2 border-dashed border-white/30" {...spin(26)}>
        <span className="absolute top-[12%] left-[12%] size-3 rounded-full bg-[#FFC56E]" />
      </motion.div>
      <motion.div className="absolute inset-[22px] rounded-full border border-white/25" {...spin(14, -1)}>
        <span className="absolute -top-1.5 left-1/2 size-3 rounded-full bg-white" />
        <span className="absolute right-[6%] bottom-[18%] size-2 rounded-full bg-[#7FE0C4]" />
      </motion.div>
      <motion.div
        className="relative rounded-[26px] bg-white/15 p-2 shadow-xl backdrop-blur"
        initial={still ? false : { scale: 0.4, rotate: -12, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 13, delay: 0.2 }}
      >
        <ClubBadge club={club} size={96} />
      </motion.div>
    </Frame>
  );
}

// The week as bars, the busiest day picked out
export function WeekBars({ events, busiest }: { events: Events; busiest: { weekday: number; events: number } }) {
  const still = useReducedMotion() ?? false;
  const counts: number[] = Array.from({ length: 7 }, () => 0);
  for (const event of events) counts[istanbulDay(event.starts_at).weekday] += 1;
  if (Math.max(...counts) === 0) counts[busiest.weekday] = busiest.events;
  const top = Math.max(...counts, 1);
  return (
    <Frame className="flex h-[150px] items-end gap-2.5">
      {counts.map((count, day) => {
        const best = day === busiest.weekday;
        return (
          <div key={day} className="flex h-full w-8 flex-col items-center justify-end gap-1.5">
            {best ? (
              <motion.span className="text-xs font-bold" initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }}>
                {count}
              </motion.span>
            ) : null}
            <motion.div
              className={`w-full origin-bottom rounded-[8px] ${best ? "bg-white shadow-[0_0_24px_rgba(255,255,255,0.45)]" : "bg-white/30"}`}
              style={{ height: `${Math.max(8, (count / top) * 100)}px` }}
              initial={still ? false : { scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ type: "spring", stiffness: 140, damping: 15, delay: 0.3 + day * 0.08 }}
            />
            <span className={`text-[11px] font-bold ${best ? "text-white" : "text-white/55"}`}>{"MTWTFSS"[day]}</span>
          </div>
        );
      })}
    </Frame>
  );
}

// A ring cut into the kinds of the user's events, drawn piece after piece
export function TypeRing({ events, favourite }: { events: Events; favourite: { event_type: EventType; events: number } }) {
  const still = useReducedMotion() ?? false;
  const counts = new Map<EventType, number>();
  for (const event of events) counts.set(event.event_type, (counts.get(event.event_type) ?? 0) + 1);
  if (counts.size === 0) counts.set(favourite.event_type, favourite.events);
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const parts = [...counts.entries()].sort((a, b) => (a[0] === favourite.event_type ? -1 : b[0] === favourite.event_type ? 1 : b[1] - a[1]));
  const starts = parts.map((_, at) => parts.slice(0, at).reduce((sum, [, count]) => sum + count / total, 0));
  return (
    <Frame className="flex items-center gap-5">
      <svg viewBox="0 0 120 120" className="size-[140px] -rotate-90">
        <circle cx="60" cy="60" r="44" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="20" />
        {parts.map(([type, count], at) => {
          const share = count / total;
          const from = starts[at];
          return (
            <motion.circle
              key={type}
              cx="60"
              cy="60"
              r="44"
              fill="none"
              stroke={TYPE_TINT[type]}
              strokeWidth={type === favourite.event_type ? 24 : 16}
              style={{ rotate: from * 360, transformBox: "view-box", transformOrigin: "60px 60px" }}
              initial={still ? false : { pathLength: 0 }}
              animate={{ pathLength: Math.max(0.001, share - 0.012) }}
              transition={{ duration: 0.7, delay: 0.35 + at * 0.45, ease: "easeOut" }}
            />
          );
        })}
      </svg>
      <ul className="space-y-1.5 text-[13px] font-semibold">
        {parts.map(([type, count]) => (
          <li key={type} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: TYPE_TINT[type] }} />
            <span className="text-white/85 capitalize">{type}</span>
            <span className="text-white/55">{count}</span>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

// A heart that beats, little hearts rising round it, and a speech bubble
export function Hearts({ comments }: { comments: number }) {
  const still = useReducedMotion() ?? false;
  const rising = [12, 30, 62, 80, 46, 22, 70];
  return (
    <Frame className="relative h-[150px] w-[220px]">
      {still
        ? null
        : rising.map((left, at) => (
            <motion.span
              key={at}
              className="absolute bottom-0"
              style={{ left: `${left}%` }}
              initial={{ y: 0, opacity: 0, scale: 0.6 }}
              animate={{ y: -150, opacity: [0, 1, 0], scale: [0.6, 1, 0.8], x: [0, at % 2 ? 10 : -10, 0] }}
              transition={{ duration: 2.6, delay: 0.4 + at * 0.45, repeat: Infinity, repeatDelay: 0.6, ease: "easeOut" }}
            >
              <Heart className="size-4 fill-white/80 text-white/80" />
            </motion.span>
          ))}
      <motion.div
        className="absolute top-6 left-[54px] grid size-[96px] place-items-center rounded-full bg-white/15 backdrop-blur"
        initial={still ? false : { scale: 0 }}
        animate={still ? { scale: 1 } : { scale: [0, 1.15, 1, 1.08, 1] }}
        transition={{ duration: 1.1, delay: 0.2, times: [0, 0.4, 0.6, 0.8, 1] }}
      >
        <Heart className="size-12 fill-[#FF6B6B] text-[#FF6B6B]" />
      </motion.div>
      {comments > 0 ? (
        <motion.div
          className="absolute top-0 right-0 grid size-12 place-items-center rounded-full bg-white text-[#AD512B] shadow-lg"
          initial={still ? false : { scale: 0, rotate: 20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 12, delay: 0.9 }}
        >
          <MessageCircle className="size-6" />
        </motion.div>
      ) : null}
    </Frame>
  );
}

// A club logo that bobs gently
export function Bob({ at, children }: { at: number; children: ReactNode }) {
  const still = useReducedMotion() ?? false;
  if (still) return <>{children}</>;
  return (
    <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 2.4, delay: at * 0.2, repeat: Infinity, ease: "easeInOut" }}>
      {children}
    </motion.div>
  );
}

// Paper falling over the last card, once
const CONFETTI = ["#FFC56E", "#7FE0C4", "#F59A7B", "#A9B8FF", "#FFFFFF"];
export function Confetti() {
  const still = useReducedMotion() ?? false;
  if (still) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 36 }, (_, at) => {
        const left = (at * 37) % 100;
        const wide = at % 3 === 0;
        return (
          <motion.span
            key={at}
            className="absolute top-0 rounded-[2px]"
            style={{ left: `${left}%`, width: wide ? 10 : 6, height: wide ? 6 : 12, background: CONFETTI[at % CONFETTI.length] }}
            initial={{ y: -30, rotate: 0, opacity: 1 }}
            animate={{ y: "105vh", rotate: (at % 2 ? 1 : -1) * (360 + at * 20), x: [0, at % 2 ? 24 : -24, 0], opacity: [1, 1, 0.6] }}
            transition={{ duration: 2.6 + (at % 5) * 0.35, delay: 0.15 + (at % 9) * 0.12, ease: "easeIn" }}
          />
        );
      })}
    </div>
  );
}
