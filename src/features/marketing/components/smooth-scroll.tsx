"use client";

import { useEffect } from "react";
import Lenis, { type LenisOptions } from "lenis";
import "lenis/dist/lenis.css";
import { useReducedMotion } from "framer-motion";

/** Lenis inertial wheel scrolling for a marketing page (off under prefers-reduced-motion). */
export function SmoothScroll({ anchors }: { anchors?: LenisOptions["anchors"] }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, anchors, autoRaf: true });
    // While Lenis is still gliding it overrides native scrollTo/scrollIntoView, so a click ends the
    // glide first and the page's own section jumps can take over.
    const settle = () => {
      if (lenis.isScrolling !== "smooth") return;
      lenis.stop();
      lenis.start();
    };
    window.addEventListener("click", settle, true);
    return () => {
      window.removeEventListener("click", settle, true);
      lenis.destroy();
    };
  }, [reduce, anchors]);
  return null;
}
