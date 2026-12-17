"use client";

import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, type Variants } from "motion/react";
import { Pause, Play, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { ClubBadge } from "@/components/profile/club-badge";
import { CATEGORY, EVENT_TYPE } from "@/lib/display";
import type { EventType } from "@/lib/events";
import { focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";
import { Bob, Clock, Confetti, Hearts, MonthDots, Orbit, Tickets, TypeRing, WeekBars } from "./wrapped-figures";
import { currentMonth, monthName, previousMonth, weekdayName, type Wrapped } from "@/lib/wrapped";

// The month told as cards, one after another, like a story: bars at the top fill while a card is
// shown, then the next one comes. A tap on the right goes on, on the left goes back; holding a
// finger or the mouse down, Space or the pause button stops the clock. With "reduce motion" set,
// nothing moves on its own: the numbers are shown at once and the cards change only when asked.

export const CARD_SECONDS = 6;

type Slide = { key: string; palette: [string, string, string]; content: ReactNode };

// Dark enough everywhere that white text stays readable (NFR-13)
const TEAL: Slide["palette"] = ["#123B38", "#1F5F5B", "#2F8C74"];
const EMBER: Slide["palette"] = ["#4A1D0F", "#AD512B", "#D9823F"];
const NIGHT: Slide["palette"] = ["#151A33", "#3A2E73", "#236B8E"];
const FOREST: Slide["palette"] = ["#10291F", "#1F6E52", "#7D6029"];
const PLUM: Slide["palette"] = ["#2B1328", "#7A2E52", "#AD512B"];

const plural = (count: number, one: string, many = `${one}s`) => (count === 1 ? one : many);
const TYPE_WORDS: Record<EventType, (count: number) => string> = {
  social: (count) => plural(count, "a social event", "social events"),
  lecture: (count) => plural(count, "a talk", "talks"),
  meeting: (count) => plural(count, "a meeting", "meetings"),
  workshop: (count) => plural(count, "a workshop", "workshops"),
};

export function WrappedStory({
  wrapped,
  name,
  onClose,
  onMonth,
  seconds = CARD_SECONDS,
}: {
  wrapped: Wrapped;
  name: string;
  onClose: () => void;
  onMonth: (month: string) => void;
  seconds?: number; // how long a card stays
}) {
  const reduce = useReducedMotion() ?? false;
  const slides = buildSlides(wrapped, name, { onMonth, onAgain: () => go(0) });
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const progress = useMotionValue(0);
  const frame = useRef<HTMLDivElement>(null);
  const last = slides.length - 1;
  const slide = slides[Math.min(index, last)];

  function go(next: number) {
    progress.set(0);
    setIndex(Math.max(0, Math.min(next, last)));
  }
  const forward = () => (index < last ? go(index + 1) : undefined);
  const back = () => go(index - 1);

  // The clock of the card on screen; the last card stays until the user leaves
  const stopped = paused || reduce || index === last;
  useEffect(() => {
    if (stopped) return;
    const run = animate(progress, 1, {
      duration: seconds * (1 - progress.get()),
      ease: "linear",
      onComplete: () => {
        progress.set(0);
        setIndex((now) => Math.min(now + 1, last));
      },
    });
    return () => run.stop();
  }, [stopped, index, progress, last, seconds]);

  // A card the browser hid (another tab) waits
  useEffect(() => {
    const look = () => document.hidden && setPaused(true);
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);

  useEffect(() => frame.current?.focus(), []);

  function onKey(event: React.KeyboardEvent) {
    if (event.key === "Escape") onClose();
    else if (event.key === "ArrowRight") forward();
    else if (event.key === "ArrowLeft") back();
    else if (event.key === " " && (event.target as HTMLElement).tagName !== "BUTTON" && (event.target as HTMLElement).tagName !== "A") {
      event.preventDefault();
      setPaused((now) => !now);
    } else return;
  }

  // Holding down stops the clock; letting go starts it again. A short press is a tap.
  const pressed = useRef<{ at: number; wasPaused: boolean } | null>(null);
  const holdStart = () => {
    pressed.current = { at: Date.now(), wasPaused: paused };
    setPaused(true);
  };
  const holdEnd = () => {
    if (pressed.current) setPaused(pressed.current.wasPaused);
  };
  const tap = (move: () => void) => () => {
    const held = pressed.current && Date.now() - pressed.current.at > 300;
    pressed.current = null;
    if (!held) move();
  };

  const month = monthName(wrapped.month);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-[#0E1413]">
      <div
        ref={frame}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Your ${month} on Clublibrary`}
        onKeyDown={onKey}
        className="relative h-dvh w-full overflow-hidden text-white outline-none select-none lg:aspect-[9/16] lg:h-[min(90vh,840px)] lg:w-auto lg:rounded-[28px] lg:shadow-2xl"
      >
        <AnimatePresence initial={false}>
          <Backdrop key={slide.key} palette={slide.palette} still={reduce} />
        </AnimatePresence>

        {/* The two halves to tap: back on the left third, on everywhere else */}
        <button
          type="button"
          aria-label="Previous card"
          disabled={index === 0}
          onPointerDown={holdStart}
          onPointerUp={holdEnd}
          onPointerLeave={holdEnd}
          onClick={tap(back)}
          className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-default outline-none focus-visible:bg-white/5"
        />
        <button
          type="button"
          aria-label="Next card"
          disabled={index === last}
          onPointerDown={holdStart}
          onPointerUp={holdEnd}
          onPointerLeave={holdEnd}
          onClick={tap(forward)}
          className="absolute inset-y-0 right-0 z-10 w-2/3 cursor-default outline-none focus-visible:bg-white/5"
        />

        <header className="absolute inset-x-0 top-0 z-30 px-3 pt-3 lg:px-4 lg:pt-4">
          <div className="flex gap-1" aria-hidden>
            {slides.map((item, at) => (
              <div key={item.key} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                <motion.div className="h-full origin-left rounded-full bg-white" style={{ scaleX: at < index ? 1 : at > index ? 0 : reduce ? 1 : progress }} />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="text-sm font-bold tracking-wide">
              Clublibrary <span className="font-semibold text-white/70">Wrapped · {month}</span>
            </p>
            <div className="flex items-center gap-1">
              {reduce ? null : (
                <button
                  type="button"
                  onClick={() => setPaused((now) => !now)}
                  aria-label={paused ? "Play" : "Pause"}
                  className={cn("grid size-10 cursor-pointer place-items-center rounded-full hover:bg-white/15", focusRing)}
                >
                  {paused ? <Play className="size-5" aria-hidden /> : <Pause className="size-5" aria-hidden />}
                </button>
              )}
              <button type="button" onClick={onClose} aria-label="Close" className={cn("grid size-10 cursor-pointer place-items-center rounded-full hover:bg-white/15", focusRing)}>
                <X className="size-5" aria-hidden />
              </button>
            </div>
          </div>
        </header>

        <p className="sr-only" aria-live="polite">
          Card {index + 1} of {slides.length}
        </p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={slide.key}
            aria-roledescription="card"
            variants={reduce ? undefined : stack}
            initial="hidden"
            animate="shown"
            exit={reduce ? undefined : { opacity: 0, y: -18, transition: { duration: 0.22 } }}
            className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-center px-7 pt-24 pb-14 lg:px-9 [&_:is(a,button)]:pointer-events-auto"
          >
            {slide.content}
          </motion.section>
        </AnimatePresence>
      </div>
    </div>
  );
}

const stack: Variants = { hidden: {}, shown: { transition: { staggerChildren: 0.13, delayChildren: 0.12 } } };
const rise: Variants = {
  hidden: { opacity: 0, y: 28 },
  shown: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 240, damping: 24 } },
};
const pop: Variants = {
  hidden: { opacity: 0, scale: 0.6, rotate: -8 },
  shown: { opacity: 1, scale: 1, rotate: 0, transition: { type: "spring", stiffness: 200, damping: 14 } },
};

// One line of a card; they come in one after another
const Line = ({ children, className }: { children: ReactNode; className?: string }) => (
  <motion.div variants={rise} className={className}>
    {children}
  </motion.div>
);
const Kicker = ({ children }: { children: ReactNode }) => <Line className="mb-3 text-sm font-bold tracking-[0.14em] text-white/75 uppercase">{children}</Line>;
const Big = ({ children }: { children: ReactNode }) => (
  <Line className="font-display text-[clamp(56px,19vw,104px)] leading-[0.92] tracking-[-0.03em] lg:text-[96px]">{children}</Line>
);
// A word as big as fits on one line: a letter of the display font is about 0.72 of its size wide.
// The card is the whole width on a phone (28 px margins) and about 400 px inside on a computer.
const BigWord = ({ word }: { word: string }) => {
  const letters = Math.max(word.length, 4) * 0.72;
  return (
    <Line className="font-display leading-[0.95] tracking-[-0.03em] whitespace-nowrap">
      <span style={{ fontSize: `min(${(84 / letters).toFixed(2)}vw, ${Math.min(96, 396 / letters).toFixed(0)}px)` }}>{word}</span>
    </Line>
  );
};
const Title = ({ children }: { children: ReactNode }) => <Line className="mt-3 font-display text-[26px] leading-tight tracking-[-0.02em]">{children}</Line>;
const Sub = ({ children }: { children: ReactNode }) => <Line className="mt-4 text-lg leading-snug text-white/85">{children}</Line>;

// A number that counts up from 0 when its card comes in; screen readers get the final number
export function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const reduce = useReducedMotion() ?? false;
  const shown = useRef<HTMLSpanElement>(null);
  const text = (number: number) => number.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  useEffect(() => {
    if (reduce || !shown.current) return;
    const run = animate(0, value, {
      duration: Math.min(1.8, 0.7 + value / 40),
      delay: 0.25,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (now) => {
        if (shown.current) shown.current.textContent = text(now);
      },
    });
    return () => run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- text only formats
  }, [value, reduce]);
  return (
    <>
      <span ref={shown} aria-hidden className="tabular-nums">
        {text(reduce ? value : 0)}
      </span>
      <span className="sr-only">{text(value)}</span>
    </>
  );
}

// Colours that drift slowly behind the card
function Backdrop({ palette, still }: { palette: Slide["palette"]; still: boolean }) {
  const [base, middle, light] = palette;
  const drift = (x: number[], y: number[], seconds: number) =>
    still
      ? {}
      : {
          animate: { x: x.map((v) => `${v}%`), y: y.map((v) => `${v}%`), scale: [1, 1.15, 0.95] },
          transition: { duration: seconds, repeat: Infinity, repeatType: "mirror" as const, ease: "easeInOut" as const },
        };
  return (
    <motion.div
      aria-hidden
      className="absolute inset-0 overflow-hidden"
      style={{ background: base }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.7 }}
    >
      <motion.div className="absolute -top-1/4 -left-1/4 size-[90%] rounded-full opacity-90 blur-3xl" style={{ background: middle }} {...drift([0, 30, -10], [0, 20, 35], 13)} />
      <motion.div
        className="absolute -right-1/3 -bottom-1/4 size-[95%] rounded-full opacity-70 blur-3xl"
        style={{ background: light }}
        {...drift([0, -25, 10], [0, -30, -10], 17)}
      />
      <motion.div className="absolute top-1/3 left-1/4 size-[55%] rounded-full opacity-40 blur-3xl" style={{ background: middle }} {...drift([0, 35, -20], [0, -25, 15], 11)} />
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/45" />
    </motion.div>
  );
}

function ClubRow({ clubs }: { clubs: Wrapped["followed_clubs"] }) {
  return (
    <motion.ul variants={stack} className="mt-6 flex flex-wrap gap-2.5">
      {clubs.slice(0, 8).map((club) => (
        <motion.li key={club.id} variants={pop} title={club.name} className="rounded-[14px] bg-white/15 p-1 backdrop-blur">
          <Bob at={clubs.indexOf(club)}>
            <ClubBadge club={club} size={48} />
          </Bob>
          <span className="sr-only">{club.name}</span>
        </motion.li>
      ))}
    </motion.ul>
  );
}

const cardButton = cn("inline-flex h-11 cursor-pointer items-center justify-center rounded-full px-5 text-sm font-bold", focusRing);

function buildSlides(wrapped: Wrapped, name: string, actions: { onMonth: (month: string) => void; onAgain: () => void }): Slide[] {
  const month = monthName(wrapped.month);
  const { events } = wrapped;
  const newClubs = [...wrapped.joined_clubs, ...wrapped.followed_clubs];
  const slides: Slide[] = [
    {
      key: "intro",
      palette: TEAL,
      content: (
        <>
          <MonthDots month={wrapped.month} events={events.list} />
          <Kicker>Your month on Clublibrary</Kicker>
          <BigWord word={month} />
          <Title>
            {name ? `${name}, here is your ${wrapped.is_current_month ? "month so far" : "month"}.` : `Here is your ${wrapped.is_current_month ? "month so far" : "month"}.`}
          </Title>
          <Sub>Tap to go on.</Sub>
        </>
      ),
    },
  ];

  if (events.going === 0 && newClubs.length === 0 && wrapped.likes === 0 && wrapped.comments === 0) {
    slides.push({
      key: "quiet",
      palette: NIGHT,
      content: (
        <>
          <Kicker>So far</Kicker>
          <Title>A quiet {month}.</Title>
          <Sub>Answer &ldquo;Going&rdquo; to an event, and it shows up in your next Wrapped.</Sub>
          <Line className="mt-7 flex flex-wrap gap-2.5">
            <Link href="/discover" className={cn(cardButton, "bg-white text-[#123B38]")}>
              Find events
            </Link>
            <button type="button" onClick={() => actions.onMonth(previousMonth(wrapped.month))} className={cn(cardButton, "bg-white/15 hover:bg-white/25")}>
              See {monthName(previousMonth(wrapped.month))}
            </button>
          </Line>
        </>
      ),
    });
    return slides;
  }

  if (events.going > 0) {
    slides.push({
      key: "events",
      palette: EMBER,
      content: (
        <>
          <Tickets events={events.list} />
          <Kicker>Events</Kicker>
          <Big>
            <CountUp value={events.going} />
          </Big>
          <Title>{plural(events.going, "event")} you said you are going to.</Title>
          <Sub>
            {wrapped.is_current_month && events.upcoming > 0
              ? `${events.attended} already behind you, ${events.upcoming} still to come.`
              : `With ${events.clubs} different ${plural(events.clubs, "club")}.`}
          </Sub>
        </>
      ),
    });
  }
  if (events.hours >= 1) {
    slides.push({
      key: "hours",
      palette: NIGHT,
      content: (
        <>
          <Clock hours={events.hours} />
          <Kicker>Time well spent</Kicker>
          <Big>
            <CountUp value={events.hours} decimals={Number.isInteger(events.hours) ? 0 : 1} />
          </Big>
          <Title>{plural(events.hours, "hour")} at events.</Title>
          <Sub>
            Across {events.clubs} different {plural(events.clubs, "club")}.
          </Sub>
        </>
      ),
    });
  }
  if (wrapped.top_club) {
    const club = wrapped.top_club;
    const color = CATEGORY[club.category]?.color ?? TEAL[1];
    slides.push({
      key: "top-club",
      palette: ["#141414", color, TEAL[2]],
      content: (
        <>
          <Kicker>Your club of the month</Kicker>
          <Orbit club={club} />
          <Line className="font-display text-[clamp(34px,10vw,48px)] leading-[1.02] tracking-[-0.02em]">{club.name}</Line>
          <Sub>
            <CountUp value={club.events} /> {plural(club.events, "event")} with them this month.
          </Sub>
        </>
      ),
    });
  }
  if (wrapped.busiest_weekday && events.going > 1) {
    const { weekday, events: count } = wrapped.busiest_weekday;
    slides.push({
      key: "weekday",
      palette: FOREST,
      content: (
        <>
          <WeekBars events={events.list} busiest={wrapped.busiest_weekday} />
          <Kicker>Your busiest day</Kicker>
          <BigWord word={`${weekdayName(weekday)}s`} />
          <Sub>
            {count} of your events fell on a {weekdayName(weekday)}.
          </Sub>
        </>
      ),
    });
  }
  if (wrapped.favourite_type && events.going > 1) {
    const { event_type, events: count } = wrapped.favourite_type;
    const label = EVENT_TYPE[event_type] ?? event_type;
    slides.push({
      key: "type",
      palette: PLUM,
      content: (
        <>
          <TypeRing events={events.list} favourite={wrapped.favourite_type} />
          <Kicker>Your kind of event</Kicker>
          <BigWord word={label.split(" / ")[0]} />
          <Sub>
            {count} of your {events.going} events {count === 1 ? "was" : "were"} {TYPE_WORDS[event_type](count)}.
          </Sub>
        </>
      ),
    });
  }
  if (newClubs.length > 0) {
    const joined = wrapped.joined_clubs.length;
    const followed = wrapped.followed_clubs.length;
    slides.push({
      key: "new-clubs",
      palette: TEAL,
      content: (
        <>
          <Kicker>New this month</Kicker>
          <Big>
            <CountUp value={newClubs.length} />
          </Big>
          <Title>new {plural(newClubs.length, "club")} in your life.</Title>
          <Sub>{[joined ? `You joined ${joined}` : "", followed ? `${joined ? "followed" : "You followed"} ${followed}` : ""].filter(Boolean).join(" and ")}.</Sub>
          <ClubRow clubs={newClubs} />
        </>
      ),
    });
  }
  if (wrapped.likes + wrapped.comments > 0) {
    slides.push({
      key: "posts",
      palette: EMBER,
      content: (
        <>
          <Hearts comments={wrapped.comments} />
          <Kicker>On the feed</Kicker>
          <Big>
            <CountUp value={wrapped.likes} />
          </Big>
          <Title>{plural(wrapped.likes, "post")} you liked.</Title>
          <Sub>
            And {wrapped.comments} {plural(wrapped.comments, "comment")} you wrote.
          </Sub>
        </>
      ),
    });
  }

  const stats: [number, string][] = [
    [events.going, plural(events.going, "event")],
    [Math.round(events.hours), plural(Math.round(events.hours), "hour")],
    [newClubs.length, `new ${plural(newClubs.length, "club")}`],
    [wrapped.likes, plural(wrapped.likes, "like")],
  ];
  slides.push({
    key: "outro",
    palette: TEAL,
    content: (
      <>
        <Confetti />
        <Kicker>That was {month}</Kicker>
        <Title>{wrapped.is_current_month ? "And the month is not over yet." : "See you next month."}</Title>
        <motion.dl variants={stack} className="mt-6 grid grid-cols-2 gap-2.5">
          {stats.map(([value, label]) => (
            <motion.div key={label} variants={pop} className="rounded-[18px] bg-white/12 px-4 py-3.5 backdrop-blur">
              <dd className="font-display text-[34px] leading-none">
                <CountUp value={value} />
              </dd>
              <dt className="mt-1.5 text-sm font-semibold text-white/80">{label}</dt>
            </motion.div>
          ))}
        </motion.dl>
        {wrapped.top_club ? <Sub>Club of the month: {wrapped.top_club.name}</Sub> : null}
        <Line className="mt-7 flex flex-wrap gap-2.5">
          <Link href="/calendar" className={cn(cardButton, "bg-white text-[#123B38]")}>
            Open calendar
          </Link>
          <button type="button" onClick={actions.onAgain} className={cn(cardButton, "bg-white/15 hover:bg-white/25")}>
            Watch again
          </button>
          {wrapped.is_current_month ? (
            <button type="button" onClick={() => actions.onMonth(previousMonth(wrapped.month))} className={cn(cardButton, "bg-white/15 hover:bg-white/25")}>
              See {monthName(previousMonth(wrapped.month))}
            </button>
          ) : (
            <button type="button" onClick={() => actions.onMonth(currentMonth())} className={cn(cardButton, "bg-white/15 hover:bg-white/25")}>
              See this month
            </button>
          )}
        </Line>
      </>
    ),
  });
  return slides;
}
