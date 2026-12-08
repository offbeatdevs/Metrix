"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { INTRO_SEEN_KEY } from "@/lib/intro";

// The landing page intro: greetings flick past beside the Metrix mark, the full logo lands, and the
// sheet lifts away. Adapted from the "Words preloader" (skiper8) block, Skiper UI.

const GREETINGS = ["Hello", "Bonjour", "Ciao", "Olá", "やあ", "Hallå", "Guten tag", "नमस्ते", "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ"];
const CURVE = { duration: 0.7, ease: [0.76, 0, 0.24, 1] } as const;
const FIRST_MS = 700;
const EACH_MS = 150;
const LOGO_MS = 900;

function Sheet({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const atLogo = index === GREETINGS.length;

  useEffect(() => {
    const measure = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(
      () => (atLogo ? onDone() : setIndex(index + 1)),
      atLogo ? LOGO_MS : index === 0 ? FIRST_MS : EACH_MS,
    );
    return () => window.clearTimeout(timer);
  }, [index, atLogo, onDone]);

  // The sheet's lower edge: bowed while it waits, flat as it leaves.
  const { w, h } = size;
  const bowed = `M0 0 L${w} 0 L${w} ${h} Q${w / 2} ${h + 300} 0 ${h} L0 0`;
  const flat = `M0 0 L${w} 0 L${w} ${h} Q${w / 2} ${h} 0 ${h} L0 0`;

  return (
    <motion.div
      className="mx-intro-sheet fixed inset-0 z-[100] flex items-center justify-center bg-white text-ink"
      exit={{ y: "-100%", transition: { duration: 0.8, ease: CURVE.ease, delay: 0.15 } }}
      onClick={onDone}
      aria-hidden="true"
      data-lenis-prevent
    >
      {w > 0 && (
        <svg className="pointer-events-none absolute top-0 left-0 h-[calc(100%+300px)] w-full">
          <motion.path
            className="fill-white"
            initial={{ d: bowed }}
            animate={{ d: bowed }}
            exit={{ d: flat, transition: { ...CURVE, delay: 0.25 } }}
          />
        </svg>
      )}
      <motion.div
        key={atLogo ? "logo" : index}
        initial={atLogo ? { opacity: 0, scale: 0.85 } : { opacity: 0.2 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={atLogo ? { type: "spring", stiffness: 240, damping: 20 } : { duration: 0.2 }}
        className="relative flex items-center gap-4 px-6"
      >
        <LogoMark className={`w-auto shrink-0 text-signal ${atLogo ? "h-12 md:h-16" : "h-7 md:h-10"}`} />
        {atLogo ? (
          <Wordmark className="text-[52px] md:text-[72px]" />
        ) : (
          <span className="font-display text-4xl font-semibold tracking-tighter md:text-6xl">{GREETINGS[index]}</span>
        )}
      </motion.div>
    </motion.div>
  );
}

/** Plays once per browser session; skipped for reduced motion, and a click ends it early. */
export function IntroPreloader() {
  // Rendered by the server so it covers the page from the first paint; `INTRO_SCRIPT` hides it
  // before paint for visitors who should not see it.
  // "skipped" unmounts it outright, so a skipped intro never plays its exit.
  const [state, setState] = useState<"playing" | "finished" | "skipped">("playing");
  const show = state === "playing";

  useLayoutEffect(() => {
    let seen = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      seen ||= sessionStorage.getItem(INTRO_SEEN_KEY) === "1";
    } catch {
      // Storage can be blocked; the intro then plays on each visit.
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only state, read once before paint
    if (seen) setState("skipped");
  }, []);

  useEffect(() => {
    if (!show) return;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
    };
  }, [show]);

  const done = () => {
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, "1");
    } catch {
      // See above.
    }
    setState("finished");
  };

  if (state === "skipped") return null;
  return <AnimatePresence>{show && <Sheet onDone={done} />}</AnimatePresence>;
}
