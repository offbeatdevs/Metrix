"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, LoaderCircle, X } from "lucide-react";
import { LogoMark, Wordmark } from "@/components/brand/logo";

export type WizardNav = {
  /** 1-based step number (Brand, Profile, Prompts, Engines). */
  current: number;
  canNext: boolean;
  onNext: () => void;
  /** Omit where going back isn't safe; Back renders disabled. */
  onBack?: () => void;
  nextLabel?: string;
};

const STEPS = [
  { title: "Brand", description: "Your website" },
  { title: "Profile", description: "Review the draft" },
  { title: "Prompts", description: "Questions to ask AI" },
  { title: "Engines", description: "Where to track" },
] as const;

// A light, calm shell: a soft top bar with a horizontal stepper, a warm wash behind the content and a
// floating frosted action bar. Pass `nav={null}` once the steps are done (running the first check,
// results). `wide` gives form-heavy steps a two-column width.
export function WizardShell({
  orgId,
  nav,
  busy,
  wide = false,
  children,
}: {
  orgId: string;
  nav: WizardNav | null;
  busy: boolean;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const current = nav?.current ?? STEPS.length + 1;
  const percent = nav ? Math.round(((nav.current - 1) / STEPS.length) * 100) : 100;
  const width = wide ? "max-w-4xl" : "max-w-2xl";

  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-clip bg-canvas">
      {/* Soft, warm light from the top; no grid, no hard edges. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px]">
        <span className="absolute -top-40 left-1/2 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-signal-wash blur-[90px] dark:bg-signal/10" />
        <span className="animate-ambient-drift absolute top-10 left-[12%] h-64 w-64 rounded-full bg-engine-gemini/[0.07] blur-[80px]" />
        <span className="animate-ambient-drift-reverse absolute top-24 right-[10%] h-64 w-64 rounded-full bg-engine-perplexity/[0.07] blur-[80px]" />
      </div>

      <header className="sticky top-0 z-20 bg-canvas/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <LogoMark className="h-3 w-auto shrink-0 text-text" />
            <Wordmark className="hidden text-[16px] text-text sm:inline" />
          </Link>

          {/* Stepper: dots and labels on wide screens, a compact count on phones. */}
          <ol aria-label="Setup progress" className="hidden items-center gap-1 md:flex">
            {STEPS.map((step, i) => {
              const n = i + 1;
              const state = n < current ? "done" : n === current ? "current" : "todo";
              return (
                <li key={step.title} aria-current={state === "current" ? "step" : undefined} className="flex items-center gap-1">
                  <span
                    className={`inline-flex h-8 items-center gap-2 rounded-full pr-3.5 pl-1.5 text-[13px] transition-colors duration-300 ${
                      state === "current" ? "bg-paper font-semibold text-text shadow-[0_1px_3px_rgba(23,26,31,0.08)] ring-1 ring-line" : state === "done" ? "text-text-muted" : "text-text-faint"
                    }`}
                  >
                    <span
                      className={`grid h-5 w-5 place-items-center rounded-full text-[10.5px] font-semibold transition-colors duration-300 ${
                        state === "done" ? "bg-signal-wash text-signal-strong" : state === "current" ? "bg-signal text-white" : "bg-paper text-text-faint ring-1 ring-line"
                      }`}
                    >
                      {state === "done" ? <Check className="h-3 w-3" strokeWidth={3} /> : n}
                    </span>
                    {step.title}
                  </span>
                  {i < STEPS.length - 1 && <span aria-hidden className={`h-px w-5 ${n < current ? "bg-signal/40" : "bg-line"}`} />}
                </li>
              );
            })}
          </ol>
          <p className="text-[13px] text-text-muted md:hidden">{nav ? `Step ${current} of ${STEPS.length} · ${STEPS[current - 1]?.title}` : "Setup complete"}</p>

          <Link
            href={`/orgs/${orgId}`}
            aria-label="Exit setup"
            title="Exit setup"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-text-faint transition-colors hover:bg-paper hover:text-text"
          >
            <X className="h-4 w-4" />
          </Link>
        </div>
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Setup progress" className="h-px bg-line/70">
          <div className="h-full origin-left bg-signal/70 transition-transform duration-700 ease-out" style={{ transform: `scaleX(${percent / 100})` }} />
        </div>
      </header>

      <main className="relative flex-1 px-5 pt-12 pb-32 sm:px-8 sm:pt-16">
        <div className={`mx-auto ${width}`}>{children}</div>
      </main>

      {nav && (
        <footer className="pointer-events-none sticky bottom-0 z-20 px-4 pb-5 sm:pb-7">
          <div
            className={`pointer-events-auto mx-auto flex ${width} items-center justify-between gap-3 rounded-2xl border border-line/80 bg-paper/75 p-2 shadow-[0_18px_44px_-22px_rgba(23,26,31,0.35),inset_0_1px_0_rgba(255,255,255,0.6)] backdrop-blur-xl backdrop-saturate-150 dark:shadow-[0_18px_44px_-22px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.05)]`}
          >
            {nav.current > 1 ? (
              <button
                type="button"
                onClick={nav.onBack}
                disabled={!nav.onBack || busy}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium text-text-muted transition-colors hover:bg-canvas hover:text-text disabled:cursor-not-allowed disabled:text-text-faint disabled:hover:bg-transparent"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
            ) : (
              <span className="hidden pl-3 text-[12.5px] text-text-faint sm:block">You can change any of this later in Settings.</span>
            )}
            <button
              type="button"
              onClick={nav.onNext}
              disabled={!nav.canNext || busy}
              className={`group ml-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-5 text-sm font-semibold transition-[background-color,color,box-shadow,transform] disabled:cursor-not-allowed ${
                nav.canNext || busy
                  ? "bg-signal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_10px_22px_-12px_var(--color-signal)] hover:bg-signal-strong active:scale-[0.98]"
                  : "bg-text/[0.06] text-text-faint"
              }`}
            >
              {busy ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  Working…
                </>
              ) : (
                <>
                  {nav.nextLabel ?? "Continue"}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
