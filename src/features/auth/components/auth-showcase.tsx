"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, FileText } from "lucide-react";
import { EngineLogo } from "@/components/brand/engine-logo";
import { LogoMark } from "@/components/brand/logo";
import { ENGINE_META, MARKETED_ENGINES } from "@/config/engines";
import { NORTHWIND } from "@/features/marketing/components/home/content";
import { EASE } from "@/features/marketing/components/motion-primitives";

// The decorative half of the auth screens: a Mac-style window replaying the landing page's example
// answer, with iOS-style notification and widgets around it. All of it is illustrative.

const SPRING = { type: "spring", stiffness: 260, damping: 26 } as const;
const GLASS =
  "border border-white/12 bg-white/[0.07] shadow-[inset_0_1px_0_color-mix(in_srgb,white_14%,transparent),0_30px_60px_-30px_black] backdrop-blur-2xl";

const WORDS = [
  ...NORTHWIND.answerLead.split(" ").map((text) => ({ text, own: false })),
  ...NORTHWIND.brand.split(" ").map((text) => ({ text, own: true })),
  ...NORTHWIND.answerTail.split(" ").map((text) => ({ text, own: false })),
];

// The loop's timeline, in milliseconds.
const TICK = 40;
const TYPE_AT = 700;
const SEND_AT = TYPE_AT + NORTHWIND.question.length * TICK + 350;
const ANSWER_AT = SEND_AT + 1100;
const WORD_EVERY = 90;
const SOURCES_AT = ANSWER_AT + WORDS.length * WORD_EVERY + 250;
const NOTIFY_AT = SOURCES_AT + 700;
const LOOP = NOTIFY_AT + 5600;

/** Milliseconds into the loop. Reduced motion holds the finished frame. */
function useTimeline() {
  const reduce = useReducedMotion();
  const [time, setTime] = useState(0);
  useEffect(() => {
    // The panel is hidden below the lg breakpoint, so there is nothing to drive there.
    if (reduce || !window.matchMedia("(min-width: 1024px)").matches) return;
    const timer = setInterval(() => setTime((t) => (t + TICK) % LOOP), TICK);
    return () => clearInterval(timer);
  }, [reduce]);
  return reduce ? NOTIFY_AT : time;
}

function Backdrop() {
  const reduce = useReducedMotion();
  const lights = [
    { color: "var(--color-engine-gemini)", className: "-top-32 -left-24 h-[460px] w-[460px]", x: [0, 70, 0], y: [0, 50, 0], duration: 18 },
    { color: "var(--color-signal)", className: "-right-32 top-1/4 h-[420px] w-[420px]", x: [0, -60, 0], y: [0, 70, 0], duration: 22 },
    { color: "var(--color-engine-perplexity)", className: "-bottom-40 left-1/4 h-[480px] w-[480px]", x: [0, 80, 0], y: [0, -40, 0], duration: 26 },
  ];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {lights.map((light) => (
        <motion.div
          key={light.color}
          className={`absolute rounded-full opacity-30 ${light.className}`}
          style={{ background: `radial-gradient(closest-side, ${light.color}, transparent)` }}
          animate={reduce ? undefined : { x: light.x, y: light.y }}
          transition={{ duration: light.duration, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}

function ChatWindow({ time }: { time: number }) {
  const sent = time >= SEND_AT;
  const typed = sent ? "" : NORTHWIND.question.slice(0, Math.max(0, Math.floor((time - TYPE_AT) / TICK)));
  const shown = Math.max(0, Math.min(WORDS.length, Math.floor((time - ANSWER_AT) / WORD_EVERY)));

  return (
    <div className={`overflow-hidden rounded-2xl ${GLASS}`}>
      <div className="relative flex h-11 items-center border-b border-white/10 px-4">
        <div className="flex gap-2">
          <i className="h-3 w-3 rounded-full bg-red-400" />
          <i className="h-3 w-3 rounded-full bg-amber-300" />
          <i className="h-3 w-3 rounded-full bg-green-400" />
        </div>
        <p className="absolute inset-x-0 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-white/80">
          <EngineLogo id="chatgpt" variant="mono" className="h-3.5 w-3.5" />
          {ENGINE_META.chatgpt.label}
        </p>
      </div>

      <div className="flex h-[232px] flex-col gap-3 p-4 text-[13.5px] leading-6">
        {sent && (
          <motion.p
            initial={{ opacity: 0, y: 40, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={SPRING}
            className="max-w-[82%] self-end rounded-[20px] rounded-br-md bg-white px-4 py-2.5 font-medium text-ink"
          >
            {NORTHWIND.question}
          </motion.p>
        )}

        {sent && time < ANSWER_AT && (
          <div className="flex w-fit gap-1.5 rounded-[20px] rounded-bl-md bg-white/10 px-4 py-3.5">
            {[0, 1, 2].map((i) => (
              <motion.i
                key={i}
                className="h-1.5 w-1.5 rounded-full bg-white"
                animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
              />
            ))}
          </div>
        )}

        {shown > 0 && (
          <p className="max-w-[88%] rounded-[20px] rounded-bl-md bg-white/10 px-4 py-2.5 text-white/90">
            {WORDS.slice(0, shown).map((word, i) => (
              <motion.span key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <span className={word.own ? "bg-signal/35 py-0.5 font-semibold text-white" : undefined}>{word.text}</span>{" "}
              </motion.span>
            ))}
          </p>
        )}

        {time >= SOURCES_AT && (
          <div className="flex flex-wrap gap-2">
            {["Stride Review", "Run Journal"].map((name, i) => (
              <motion.span
                key={name}
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ ...SPRING, delay: i * 0.12 }}
                className="flex items-center gap-1.5 rounded-full border border-white/12 px-3 py-0.5 text-[12px] font-medium text-white/70"
              >
                <FileText className="h-3 w-3" />
                {name}
              </motion.span>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-white/10 p-3">
        <p className="flex h-9 min-w-0 flex-1 items-center overflow-hidden rounded-full bg-black/25 px-4 text-[13px] whitespace-nowrap text-white/90">
          {typed ? (
            // Right-aligned once it overflows, so the caret stays in view like a real input.
            <span className="flex min-w-0 justify-end overflow-hidden">
              <span className="shrink-0">{typed}</span>
            </span>
          ) : (
            <span className="text-white/35">Ask anything</span>
          )}
          {!sent && <i className="ml-px h-4 w-px shrink-0 animate-pulse bg-white" />}
        </p>
        <motion.span
          animate={{ scale: typed.length === NORTHWIND.question.length ? [1, 0.82, 1] : 1 }}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-ink"
        >
          <ArrowUp className="h-4 w-4" />
        </motion.span>
      </div>
    </div>
  );
}

function Notification({ time }: { time: number }) {
  return (
    <AnimatePresence>
      {time >= NOTIFY_AT && (
        <motion.div
          initial={{ opacity: 0, y: -28, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -16, scale: 0.95 }}
          transition={SPRING}
          className="absolute inset-x-0 -top-3 z-10 mx-auto flex w-[300px] items-center gap-3 rounded-[22px] border border-white/40 bg-white/85 p-3 text-ink shadow-2xl backdrop-blur-2xl"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-ink">
            <LogoMark className="h-3.5 w-auto text-signal" />
          </span>
          <span className="min-w-0 text-[12.5px] leading-snug">
            <span className="flex items-baseline justify-between gap-2">
              <b className="font-semibold">Metrix</b>
              <span className="text-[11px] text-ink/45">now</span>
            </span>
            Northwind was mentioned at #2
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Widgets() {
  const months = NORTHWIND.months;
  const latest = months[months.length - 1];
  const line = months.map((m) => `${m.x},${m.y}`).join(" ");
  return (
    <div className="grid grid-cols-2 gap-3 [@media(max-height:760px)]:hidden">
      <div className={`flex items-center gap-4 rounded-[22px] p-4 ${GLASS}`}>
        <svg viewBox="0 0 44 44" className="h-14 w-14 shrink-0 -rotate-90" aria-hidden>
          <circle cx="22" cy="22" r="18" fill="none" strokeWidth="5" className="stroke-white/12" />
          <motion.circle
            cx="22"
            cy="22"
            r="18"
            fill="none"
            strokeWidth="5"
            strokeLinecap="round"
            className="stroke-signal"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: latest.value / 100 }}
            transition={{ duration: 1.8, ease: EASE, delay: 0.6 }}
          />
        </svg>
        <p>
          <span className="block font-display text-[26px] leading-none font-extrabold tracking-tight">{latest.value}%</span>
          <span className="mt-1 block text-[12px] font-medium text-white/55">Visibility</span>
        </p>
      </div>
      <div className={`rounded-[22px] p-4 ${GLASS}`}>
        <p className="flex justify-between text-[12px] font-medium text-white/55">
          Trend <span>{`${months[0].short} – ${latest.short}`}</span>
        </p>
        <svg viewBox="0 0 300 48" preserveAspectRatio="none" className="mt-3 h-8 w-full overflow-visible" aria-hidden>
          <motion.polyline
            points={line}
            fill="none"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-signal"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.6, ease: EASE, delay: 0.8 }}
          />
        </svg>
      </div>
    </div>
  );
}

function Dock() {
  return (
    <ul className={`flex items-end gap-2 rounded-[22px] p-2 ${GLASS}`} aria-label="AI engines tracked">
      {MARKETED_ENGINES.map((id, i) => (
        <motion.li
          key={id}
          title={ENGINE_META[id].label}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={{ y: -10, scale: 1.22 }}
          transition={{ ...SPRING, delay: 0 }}
          className="relative grid h-11 w-11 place-items-center rounded-[13px] bg-white text-ink shadow-lg"
        >
          <EngineLogo id={id} variant="mono" className="h-5 w-5" />
          <span className="sr-only">{ENGINE_META[id].label}</span>
          {i === 0 && <i aria-hidden className="absolute -bottom-1.5 h-1 w-1 rounded-full bg-white/80" />}
        </motion.li>
      ))}
    </ul>
  );
}

function Rise({ delay, className, children }: { delay: number; className?: string; children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE, delay }} className={className}>
      {children}
    </motion.div>
  );
}

export function AuthShowcase() {
  const time = useTimeline();
  return (
    <aside className="sticky top-3 m-3 ml-0 hidden h-[calc(100vh-1.5rem)] flex-col items-center justify-center gap-7 overflow-hidden rounded-3xl bg-ink px-10 py-6 text-white lg:flex">
      <Backdrop />
      <Rise delay={0.05} className="relative text-center [@media(max-height:660px)]:hidden">
        <p className="font-display text-[30px] leading-[1.12] font-extrabold tracking-[-0.035em] text-balance xl:text-[36px]">
          Your next customer is asking AI.
        </p>
        <p className="mt-2 text-[14px] text-white/55">See what it answers about your brand.</p>
      </Rise>
      <Rise delay={0.15} className="relative w-full max-w-[460px]">
        <Notification time={time} />
        <ChatWindow time={time} />
      </Rise>
      <Rise delay={0.28} className="relative w-full max-w-[460px] [@media(max-height:760px)]:hidden">
        <Widgets />
      </Rise>
      <Rise delay={0.4} className="relative">
        <Dock />
      </Rise>
    </aside>
  );
}
