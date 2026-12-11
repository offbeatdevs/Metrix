"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { ArrowDown, ArrowRight, Building2, Check, LoaderCircle, UserCheck } from "lucide-react";
import { createOrg } from "@/app/(workspace)/dashboard/actions";
import { EngineLogo } from "@/components/brand/engine-logo";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { DEMO_BRAND, DEMO_COMPETITORS } from "@/content/demo-data";
import { ENGINE_META, MARKETED_ENGINES, type MarketedEngineId } from "@/config/engines";

/* ------------------------------------------------------------------ */
/* 1. Hero: name the workspace, watch it come to life                  */
/* ------------------------------------------------------------------ */

const NAME_EXAMPLES = ["Northwind Running", "Acme Analytics", "Blue Harbor Coffee", "Lumen Studio"];

/** What happens after this screen, with honest time estimates. */
const LAUNCH_STEPS = [
  { title: "Name your workspace", time: "10 sec" },
  { title: "Add your brand's website", time: "30 sec" },
  { title: "Pick the questions buyers ask", time: "1 min" },
  { title: "Run your first AI check", time: "2 min" },
] as const;

function firstNameOf(email: string) {
  const part = (email.split("@")[0] ?? "").split(/[._\-+0-9]+/)[0] ?? "";
  return part ? part[0].toUpperCase() + part.slice(1) : "there";
}

/** A name that reads like a real first name; otherwise the greeting stays generic. */
function greetingName(displayName: string): string | null {
  const name = firstNameOf(displayName);
  return name !== "there" && name.length <= 12 ? name : null;
}

function CreateSubmit({ ready }: { ready: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={!ready || pending}
      className={`group/btn inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-[14px] font-semibold transition-[transform,background-color,color,box-shadow,opacity] active:scale-[0.98] disabled:cursor-not-allowed ${
        ready || pending
          ? "bg-signal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_10px_24px_-12px_var(--color-signal)] hover:bg-signal-strong"
          : "bg-text/[0.06] text-text-faint"
      }`}
    >
      {pending ? (
        <>
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Creating…
        </>
      ) : (
        <>
          Continue
          <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5" />
        </>
      )}
    </button>
  );
}

/** Dark "launch card": the workspace being made, live from the name, and what comes next. */
function LaunchCard({ name }: { name: string }) {
  const ready = name.length >= 2;
  return (
    <div className="relative isolate overflow-hidden rounded-[26px] bg-ink p-6 text-white shadow-[0_50px_90px_-45px_rgba(23,26,31,0.7)] sm:p-7">
      <span aria-hidden className="animate-ambient-drift absolute -top-24 -right-16 -z-10 h-72 w-72 rounded-full bg-signal/30 blur-[90px]" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-line-grid opacity-[0.07] [mask-image:radial-gradient(80%_70%_at_70%_0%,black,transparent)]" />
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-white/10 ring-inset" />

      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold tracking-[0.18em] text-white/45 uppercase">Your workspace</p>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset transition-colors duration-500 ${ready ? "bg-signal/15 text-white ring-signal/40" : "bg-white/5 text-white/50 ring-white/10"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${ready ? "animate-pulse bg-signal" : "bg-white/30"}`} />
          {ready ? "Ready to create" : "Waiting for a name"}
        </span>
      </div>

      <div className="mt-5 flex items-center gap-4">
        {ready ? (
          <EntityAvatar key={name[0]} name={name} size="xl" className="animate-in duration-300 zoom-in-75" />
        ) : (
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] border border-dashed border-white/20 text-white/40">
            <Building2 className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0">
          <p className={`font-display truncate text-[24px] leading-tight font-bold tracking-[-0.03em] ${ready ? "text-white" : "text-white/30"}`}>{ready ? name : "Untitled workspace"}</p>
          <p className="mt-0.5 text-[12.5px] text-white/50">Free trial · no card · rename anytime</p>
        </div>
      </div>

      <div className="mt-6 border-t border-white/10 pt-5">
        <p className="text-[10px] font-semibold tracking-[0.18em] text-white/45 uppercase">Tracks your brand in</p>
        <ul className="mt-3 grid grid-cols-5 gap-2">
          {MARKETED_ENGINES.map((id, i) => (
            <li key={id} className="flex flex-col items-center gap-1.5">
              <span
                className={`grid h-10 w-10 place-items-center rounded-xl bg-white ring-1 ring-white/10 transition-[opacity,transform] duration-500 ${ready ? "opacity-100" : "opacity-40"}`}
                style={{ transitionDelay: `${i * 70}ms`, transform: ready ? "translateY(0)" : "translateY(2px)" }}
              >
                <EngineLogo id={id} variant="brand" className="h-[18px] w-[18px] text-ink" />
              </span>
              <span className="truncate text-[10.5px] text-white/50">{ENGINE_META[id].label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6 border-t border-white/10 pt-5">
        <div className="flex items-baseline justify-between">
          <p className="text-[10px] font-semibold tracking-[0.18em] text-white/45 uppercase">Path to your first report</p>
          <p className="font-mono text-[11px] text-white/45">~3 min</p>
        </div>
        <ol className="mt-3 space-y-2.5">
          {LAUNCH_STEPS.map((step, i) => {
            const done = i === 0 && ready;
            const current = (i === 0 && !ready) || (i === 1 && ready);
            return (
              <li key={step.title} className="flex items-center gap-3">
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold transition-colors duration-300 ${
                    done ? "bg-signal text-white" : current ? "bg-white text-ink" : "bg-white/[0.06] text-white/40 ring-1 ring-white/10 ring-inset"
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className={`min-w-0 flex-1 truncate text-[13.5px] ${done ? "text-white/50 line-through decoration-white/25" : current ? "font-medium text-white" : "text-white/60"}`}>
                  {i === 1 && ready ? `Add ${name}'s website` : step.title}
                </span>
                <span className="font-mono text-[11px] text-white/35">{step.time}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function Hero({
  inputRef,
  userEmail,
  displayName,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  userEmail: string;
  displayName: string;
}) {
  const [name, setName] = useState("");
  const [focused, setFocused] = useState(false);
  const [exampleIndex, setExampleIndex] = useState(0);
  const trimmed = name.trim();
  const ready = trimmed.length >= 2;
  const greeting = greetingName(displayName);

  useEffect(() => {
    if (name || focused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setExampleIndex((i) => (i + 1) % NAME_EXAMPLES.length), 2400);
    return () => window.clearInterval(timer);
  }, [name, focused]);

  const fill = (value: string) => {
    setName(value);
    inputRef.current?.focus();
  };

  return (
    <section className="relative isolate">
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16">
        <div className="animate-rise-in min-w-0">
          <p className="inline-flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.18em] text-text-faint uppercase">
            <span className="font-mono tracking-normal text-signal-strong">01</span>
            <span className="h-px w-6 bg-line" />
            {greeting ? `Welcome, ${greeting}` : "Welcome to Metrix"}
          </p>

          <h1 className="font-display mt-5 max-w-[14ch] text-[40px] leading-[1.02] font-bold tracking-[-0.045em] text-balance text-text sm:text-[56px]">
            Let&apos;s set up your <span className="text-signal-strong">workspace.</span>
          </h1>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-pretty text-text-muted">
            One place for a brand or client: their AI visibility, competitors, reports and team. Name it and you&apos;re three minutes from your first report.
          </p>

          <form action={createOrg} className="mt-8 max-w-xl">
            <label htmlFor="studio-workspace-name" className="sr-only">
              Workspace name
            </label>
            <div
              className={`flex items-center gap-2 rounded-2xl border bg-paper p-2 pl-2.5 transition-[border-color,box-shadow] duration-200 ${
                focused ? "border-text/25 shadow-[0_0_0_5px_var(--color-signal-wash),0_20px_40px_-28px_rgba(23,26,31,0.5)]" : "border-line shadow-[0_20px_40px_-30px_rgba(23,26,31,0.45)]"
              }`}
            >
              {ready ? (
                <EntityAvatar key={trimmed[0]} name={trimmed} size="md" className="animate-in duration-200 zoom-in-90" />
              ) : (
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-canvas text-text-faint">
                  <Building2 className="h-4 w-4" />
                </span>
              )}
              <input
                ref={inputRef}
                id="studio-workspace-name"
                name="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder={NAME_EXAMPLES[exampleIndex]}
                autoComplete="organization"
                maxLength={80}
                className="h-11 min-w-0 flex-1 bg-transparent px-1 text-[17px] font-medium tracking-[-0.01em] text-text placeholder:font-normal placeholder:text-text-faint/70 focus:outline-none"
              />
              <CreateSubmit ready={ready} />
            </div>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] text-text-faint">Try:</span>
            {[greeting ? `${greeting}'s Agency` : "My Agency", "Personal brand", "Client: Lumen Studio"].map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => fill(example)}
                className="rounded-full border border-line bg-paper/70 px-3 py-1 text-[12.5px] text-text-muted transition-colors hover:border-text-faint/60 hover:text-text"
              >
                {example}
              </button>
            ))}
          </div>

          <p className="mt-8 flex items-center gap-2 text-[12.5px] text-text-faint">
            <UserCheck className="h-3.5 w-3.5" />
            Signed in as <span className="truncate font-medium text-text-muted">{userEmail}</span>
          </p>
        </div>

        <div className="animate-rise-in" style={{ animationDelay: "120ms" }}>
          <LaunchCard name={trimmed} />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 2. The story: six weeks of a sample brand using Metrix             */
/* ------------------------------------------------------------------ */

/** True once the element has scrolled into view (stays true). */
function useInView<T extends Element>(threshold = 0.35) {
  const ref = useRef<T | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);
  return [ref, seen] as const;
}

const QUESTION = "Best running shoes for flat feet in India?";
const [RIVAL_A, RIVAL_B, RIVAL_C] = DEMO_COMPETITORS;

/** Visibility per engine before and after, in percent of answers that name the brand. */
const ENGINE_SHIFT: Record<MarketedEngineId, [number, number]> = {
  chatgpt: [8, 52],
  gemini: [12, 47],
  claude: [5, 41],
  perplexity: [14, 58],
  grok: [4, 33],
};

const SOURCES = [
  { domain: "runnersworld.com", rival: 14, you: 0 },
  { domain: "reddit.com", rival: 11, you: 0 },
  { domain: "consumerreports.org", rival: 9, you: 1 },
  { domain: DEMO_BRAND.domain, rival: 0, you: 3, own: true },
];

const FIXES = [
  { title: "Get reviewed on runnersworld.com", body: "The site AI cites most for this question.", gain: 11 },
  { title: "Answer “flat feet” on the product page", body: "In plain words, in the first paragraph.", gain: 9 },
  { title: "Join the r/RunningShoeGeeks thread", body: "Real runners, real answers, linked by AI.", gain: 10 },
  { title: "Add FAQ and product schema", body: "So engines read price, fit and sizes correctly.", gain: 8 },
];

const TREND = [9, 10, 12, 17, 24, 31, 38, 44, 47];

/** One chapter of the story: copy on one side, a live visual on the other. */
function Chapter({
  index,
  when,
  title,
  body,
  stat,
  visual,
  flip = false,
}: {
  index: number;
  when: string;
  title: string;
  body: string;
  stat?: { value: string; label: string; good?: boolean };
  visual: (shown: boolean) => React.ReactNode;
  flip?: boolean;
}) {
  const [ref, shown] = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={`grid items-center gap-8 py-14 transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none sm:py-20 lg:grid-cols-2 lg:gap-16 ${shown ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
    >
      <div className={`min-w-0 ${flip ? "lg:order-2" : ""}`}>
        <p className="flex items-center gap-3 text-[11px] font-semibold tracking-[0.18em] text-text-faint uppercase">
          <span className="font-mono tracking-normal text-signal-strong">0{index}</span>
          <span className="h-px w-6 bg-line" />
          {when}
        </p>
        <h3 className="font-display mt-4 max-w-[18ch] text-[30px] leading-[1.06] font-bold tracking-[-0.035em] text-balance text-text sm:text-[38px]">{title}</h3>
        <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-pretty text-text-muted">{body}</p>
        {stat && (
          <p className="mt-6 flex items-baseline gap-3">
            <span className={`font-display text-[44px] leading-none font-bold tracking-[-0.04em] tabular-nums ${stat.good ? "text-signal-strong" : "text-text"}`}>{stat.value}</span>
            <span className="max-w-[22ch] text-[13px] leading-snug text-text-muted">{stat.label}</span>
          </p>
        )}
      </div>
      <div className={`min-w-0 ${flip ? "lg:order-1" : ""}`}>{visual(shown)}</div>
    </div>
  );
}

function Panel({ children, dark = false, className = "" }: { children: React.ReactNode; dark?: boolean; className?: string }) {
  return (
    <div
      className={`relative overflow-hidden rounded-[22px] p-5 sm:p-6 ${
        dark ? "bg-ink text-white shadow-[0_40px_80px_-40px_rgba(23,26,31,0.65)]" : "border border-line bg-paper shadow-[0_30px_60px_-40px_rgba(23,26,31,0.4)]"
      } ${className}`}
    >
      {dark && <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-white/10 ring-inset" />}
      {children}
    </div>
  );
}

/** A chat answer listing brands in order; `you` is where Northwind appears (or null). */
function AnswerCard({ order, you, shown }: { order: string[]; you: number | null; shown: boolean }) {
  return (
    <Panel>
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-canvas px-4 py-2.5 text-[14px] text-text">{QUESTION}</p>
      </div>
      <div className="mt-4 flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-canvas ring-1 ring-line">
          <EngineLogo id="chatgpt" variant="brand" className="h-4 w-4 text-text" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] text-text-muted">For flat feet, look for stability and good arch support. Runners in India often recommend:</p>
          <ol className="mt-3 space-y-2">
            {order.map((brand, i) => {
              const isYou = brand === DEMO_BRAND.name;
              return (
                <li
                  key={brand}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2 transition-[opacity,transform] duration-500 ${isYou ? "bg-signal-wash ring-1 ring-signal/30" : "bg-canvas/60"} ${shown ? "translate-x-0 opacity-100" : "translate-x-3 opacity-0"}`}
                  style={{ transitionDelay: `${200 + i * 140}ms` }}
                >
                  <span className="font-mono text-[12px] text-text-faint">{i + 1}.</span>
                  <EntityAvatar name={brand} size="xs" />
                  <span className={`text-[14px] ${isYou ? "font-semibold text-text" : "text-text"}`}>{brand}</span>
                  {isYou && <span className="ml-auto rounded-full bg-signal px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">You</span>}
                </li>
              );
            })}
          </ol>
          {you === null && (
            <p
              className={`mt-3 flex items-center gap-2 rounded-xl border border-dashed border-chart-negative/40 px-3 py-2 text-[12.5px] text-chart-negative transition-opacity duration-500 ${shown ? "opacity-100" : "opacity-0"}`}
              style={{ transitionDelay: "800ms" }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-chart-negative" />
              {DEMO_BRAND.name} isn&apos;t mentioned
            </p>
          )}
        </div>
      </div>
    </Panel>
  );
}

function EngineBars({ shown, after }: { shown: boolean; after: boolean }) {
  const avg = Math.round(MARKETED_ENGINES.reduce((sum, id) => sum + ENGINE_SHIFT[id][after ? 1 : 0], 0) / MARKETED_ENGINES.length);
  return (
    <Panel>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.16em] text-text-faint uppercase">AI visibility · 25 buyer questions</p>
          <p className="font-display mt-1 text-[32px] leading-none font-bold tracking-[-0.04em] text-text tabular-nums">{avg}%</p>
        </div>
        <span className="rounded-full bg-chart-negative/10 px-2.5 py-1 text-[11px] font-semibold text-chart-negative">Below every rival</span>
      </div>
      <ul className="mt-5 space-y-3">
        {MARKETED_ENGINES.map((id, i) => {
          const value = ENGINE_SHIFT[id][after ? 1 : 0];
          return (
            <li key={id} className="flex items-center gap-3">
              <EngineLogo id={id} variant="brand" className="h-4 w-4 shrink-0 text-text" />
              <span className="w-20 truncate text-[13px] text-text-muted">{ENGINE_META[id].label}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-canvas">
                <span
                  className="block h-full rounded-full transition-[width] duration-1000 ease-out"
                  style={{ width: shown ? `${value}%` : "0%", backgroundColor: ENGINE_META[id].colorVar, transitionDelay: `${i * 110}ms` }}
                />
              </span>
              <span className="w-10 text-right font-mono text-[12px] text-text tabular-nums">{value}%</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 border-t border-line pt-4 text-[12.5px] text-text-muted">
        <span className="font-semibold text-text">{RIVAL_A}</span> shows up in 61% of the same answers.
      </p>
    </Panel>
  );
}

function SourcesPanel({ shown }: { shown: boolean }) {
  return (
    <Panel dark>
      <p className="text-[10px] font-semibold tracking-[0.16em] text-white/45 uppercase">Sources AI cites for this question</p>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_64px_64px] gap-x-3 text-[10px] font-semibold tracking-[0.12em] text-white/40 uppercase">
        <span>Site</span>
        <span className="text-right">{RIVAL_A.split(" ")[0]}</span>
        <span className="text-right">You</span>
      </div>
      <ul className="mt-2 divide-y divide-white/10">
        {SOURCES.map((s, i) => (
          <li
            key={s.domain}
            className={`grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-x-3 py-3 transition-opacity duration-500 ${shown ? "opacity-100" : "opacity-0"}`}
            style={{ transitionDelay: `${i * 150}ms` }}
          >
            <span className="truncate text-[14px] text-white/85">{s.domain}</span>
            <span className="text-right font-mono text-[13px] text-white/70 tabular-nums">{s.rival}×</span>
            <span className={`text-right font-mono text-[13px] tabular-nums ${s.you === 0 ? "text-signal" : "text-white"}`}>{s.you === 0 ? "none" : `${s.you}×`}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 rounded-xl bg-white/[0.06] px-3.5 py-3 text-[13px] leading-relaxed text-white/75 ring-1 ring-white/10 ring-inset">
        <span className="font-semibold text-white">The gap:</span> AI learns about running shoes from three sites. {RIVAL_A} is on all of them. Northwind is on none.
      </p>
    </Panel>
  );
}

function FixList({ shown }: { shown: boolean }) {
  return (
    <Panel>
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold tracking-[0.16em] text-text-faint uppercase">Action plan · ranked by impact</p>
        <span className="font-mono text-[11px] text-text-faint">4 of 4 done</span>
      </div>
      <ul className="mt-4 space-y-2.5">
        {FIXES.map((fix, i) => (
          <li key={fix.title} className="flex items-start gap-3 rounded-xl border border-line px-3.5 py-3">
            <span
              className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full transition-[background-color,transform] duration-300 ${shown ? "scale-100 bg-signal text-white" : "scale-90 bg-canvas text-transparent ring-1 ring-line"}`}
              style={{ transitionDelay: `${400 + i * 350}ms` }}
            >
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-medium text-text">{fix.title}</p>
              <p className="mt-0.5 text-[12.5px] text-text-muted">{fix.body}</p>
            </div>
            <span
              className={`shrink-0 rounded-full bg-chart-positive/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-chart-positive transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`}
              style={{ transitionDelay: `${600 + i * 350}ms` }}
            >
              +{fix.gain} pts
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function ResultPanel({ shown }: { shown: boolean }) {
  const max = 50;
  const points = TREND.map((v, i) => `${(i / (TREND.length - 1)) * 100},${40 - (v / max) * 36}`).join(" ");
  return (
    <div className="space-y-4">
      <AnswerCard order={[DEMO_BRAND.name, RIVAL_A, RIVAL_B]} you={0} shown={shown} />
      <Panel dark>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.16em] text-white/45 uppercase">AI visibility · 6 weeks</p>
            <p className="font-display mt-1 text-[32px] leading-none font-bold tracking-[-0.04em] tabular-nums">
              9% <span className="text-white/40">→</span> <span className="text-signal">47%</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-white/45 uppercase">Share of voice</p>
            <p className="font-display mt-1 text-[22px] leading-none font-bold">#1</p>
          </div>
        </div>
        <svg
          viewBox="0 0 100 42"
          preserveAspectRatio="none"
          className="mt-5 h-24 w-full transition-[clip-path] duration-[1600ms] ease-out motion-reduce:transition-none"
          style={{ clipPath: shown ? "inset(0 0 0 0)" : "inset(0 100% 0 0)", transitionDelay: "300ms" }}
          aria-hidden
        >
          <defs>
            <linearGradient id="story-trend-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--color-signal)" stopOpacity="0.35" />
              <stop offset="100%" stopColor="var(--color-signal)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={`0,42 ${points} 100,42`} fill="url(#story-trend-fill)" />
          <polyline points={points} fill="none" stroke="var(--color-signal)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="mt-1 flex justify-between font-mono text-[10px] text-white/35">
          <span>Week 0</span>
          <span>Week 6</span>
        </div>
      </Panel>
    </div>
  );
}

function Story({ onStart, endRef }: { onStart: () => void; endRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <section aria-labelledby="story-title" className="relative">
      <div className="mx-auto max-w-2xl pt-10 text-center sm:pt-16">
        <p className="inline-flex items-center gap-2 rounded-full border border-dashed border-line px-3 py-1 text-[11px] font-medium text-text-faint">
          A sample story · {DEMO_BRAND.name} is a fictional brand
        </p>
        <h2 id="story-title" className="font-display mt-5 text-[34px] leading-[1.05] font-bold tracking-[-0.04em] text-balance text-text sm:text-[46px]">
          What six weeks with Metrix looks like.
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-[16px] leading-relaxed text-pretty text-text-muted">
          {DEMO_BRAND.name} makes great shoes. Their buyers had stopped asking Google and started asking AI. Here&apos;s what happened next.
        </p>
      </div>

      <div className="relative">
        <span aria-hidden className="absolute top-0 bottom-0 left-1/2 hidden w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-line to-transparent lg:block" />
        <Chapter
          index={1}
          when="Week 0 · Invisible"
          title="Buyers ask AI. AI names everyone else."
          body={`A runner asks ChatGPT which shoes to buy. It recommends ${RIVAL_A}, ${RIVAL_B} and ${RIVAL_C}. ${DEMO_BRAND.name} has better reviews, but the answer never mentions it. Nobody on the team knows this is happening.`}
          stat={{ value: "1 in 10", label: "answers mention Northwind at all" }}
          visual={(shown) => <AnswerCard order={[RIVAL_A, RIVAL_B, RIVAL_C]} you={null} shown={shown} />}
        />
        <Chapter
          index={2}
          when="Week 1 · Measured"
          title="Now they can see exactly where they stand."
          body="Metrix asks 25 real buyer questions across five AI assistants and reads every answer. For the first time the team has a number, per engine, next to every competitor."
          stat={{ value: "9%", label: "AI visibility, lowest in their market" }}
          visual={(shown) => <EngineBars shown={shown} after={false} />}
          flip
        />
        <Chapter
          index={3}
          when="Week 2 · Understood"
          title="They find out why AI ignores them."
          body={`AI repeats what trusted sites say. Metrix shows which sites shape these answers and who appears on them. ${RIVAL_A} is everywhere. Northwind is nowhere that counts.`}
          stat={{ value: "3", label: "sites decide most of the answers" }}
          visual={(shown) => <SourcesPanel shown={shown} />}
        />
        <Chapter
          index={4}
          when="Weeks 3–5 · Fixed"
          title="A short list of fixes, not a 40-page audit."
          body="Metrix ranks what to do by the visibility it should win back. The team ships four changes in three weeks, and Metrix re-measures each one so they know what worked."
          stat={{ value: "+38", label: "points from four changes", good: true }}
          visual={(shown) => <FixList shown={shown} />}
          flip
        />
        <Chapter
          index={5}
          when="Week 6 · Recommended"
          title="Same question. Now AI recommends them first."
          body="The runner asks again. Northwind is the first name in the answer, on every major assistant. The team gets a monthly report showing it, ready to share with the founders."
          stat={{ value: "47%", label: "AI visibility, up from 9%, now #1 in share of voice", good: true }}
          visual={(shown) => <ResultPanel shown={shown} />}
        />
      </div>

      <div ref={endRef} className="relative isolate mt-6 mb-16 overflow-hidden rounded-[28px] bg-ink px-6 py-14 text-center text-white sm:px-12">
        <span aria-hidden className="animate-ambient-drift absolute -top-24 left-1/2 -z-10 h-72 w-[36rem] -translate-x-1/2 rounded-full bg-signal/30 blur-[100px]" />
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-white/10 ring-inset" />
        <p className="text-[11px] font-semibold tracking-[0.18em] text-white/45 uppercase">Your turn</p>
        <h2 className="font-display mx-auto mt-4 max-w-[18ch] text-[32px] leading-[1.06] font-bold tracking-[-0.035em] text-balance sm:text-[42px]">
          Your brand&apos;s story starts with a name.
        </h2>
        <p className="mx-auto mt-4 max-w-md text-[15px] text-white/60">Create your workspace. Your first AI visibility report is about three minutes away.</p>
        <button
          type="button"
          onClick={onStart}
          className="group mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-signal px-6 text-[15px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_14px_30px_-14px_var(--color-signal)] transition-[transform,background-color] hover:bg-signal-strong active:scale-[0.98]"
        >
          Create my workspace
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */

export function StudioEmpty({
  userEmail,
  userName = null,
}: {
  userEmail: string;
  userName?: string | null;
}) {
  const displayName = userName ?? userEmail;
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [heroInView, setHeroInView] = useState(true);
  const [endInView, setEndInView] = useState(false);

  // The pill shows while neither the form nor the closing panel is on screen.
  useEffect(() => {
    const hero = heroRef.current;
    const end = endRef.current;
    if (!hero || !end) return;
    const heroIo = new IntersectionObserver(([e]) => setHeroInView(e.isIntersecting), { threshold: 0.15 });
    const endIo = new IntersectionObserver(([e]) => setEndInView(e.isIntersecting), { threshold: 0.2 });
    heroIo.observe(hero);
    endIo.observe(end);
    return () => {
      heroIo.disconnect();
      endIo.disconnect();
    };
  }, []);
  const showPill = !heroInView && !endInView;

  // Lenis inertial scrolling on this page's own scroll container (off under prefers-reduced-motion).
  useEffect(() => {
    const wrapper = scrollRef.current;
    const content = contentRef.current;
    if (!wrapper || !content || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ wrapper, content, lerp: 0.1, smoothWheel: true, anchors: true, autoRaf: true });
    lenisRef.current = lenis;
    return () => {
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Every CTA in the story brings the user back to the one real form.
  const focusCreate = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (lenisRef.current) lenisRef.current.scrollTo(0, { duration: 1.2 });
    else scrollRef.current?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), reduce ? 0 : 1000);
  };

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
      <div ref={contentRef} className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div ref={heroRef} className="flex min-h-[calc(100dvh-4.5rem)] flex-col justify-center py-10">
          <Hero inputRef={inputRef} userEmail={userEmail} displayName={displayName} />
          <a
            href="#story-title"
            className="mx-auto mt-12 inline-flex items-center gap-2 rounded-full border border-line bg-paper/80 px-4 py-2 text-[12.5px] text-text-muted shadow-[0_1px_2px_rgba(0,0,0,0.04)] backdrop-blur transition-colors hover:text-text"
          >
            See what changes for a brand
            <ArrowDown className="h-3.5 w-3.5 animate-bounce motion-reduce:animate-none" />
          </a>
        </div>
        <Story onStart={focusCreate} endRef={endRef} />
      </div>
      <CreatePill visible={showPill} onStart={focusCreate} />
    </div>
  );
}

/** Floating glass pill that follows the reader through the story, back to the one real form. */
function CreatePill({ visible, onStart }: { visible: boolean; onStart: () => void }) {
  return (
    <div
      aria-hidden={!visible}
      className={`pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4 transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none sm:bottom-7 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
      }`}
    >
      <div
        className={`flex max-w-full items-center gap-3 rounded-full border border-white/40 bg-paper/60 py-1.5 pr-1.5 pl-2 shadow-[0_20px_50px_-20px_rgba(23,26,31,0.45),inset_0_1px_0_rgba(255,255,255,0.6)] ring-1 ring-text/[0.06] backdrop-blur-xl backdrop-saturate-150 dark:border-white/10 dark:shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.08)] ${
          visible ? "pointer-events-auto" : ""
        }`}
      >
        <span aria-hidden className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-signal-wash">
          <span className="absolute inset-0 animate-ping rounded-full bg-signal/20 motion-reduce:animate-none" />
          <Building2 className="relative h-4 w-4 text-signal-strong" />
        </span>
        <p className="min-w-0 truncate text-[13.5px] text-text">
          <span className="font-semibold">Start your brand&apos;s story.</span>
          <span className="hidden text-text-muted sm:inline"> Free for 7 days, no card.</span>
        </p>
        <button
          type="button"
          onClick={onStart}
          tabIndex={visible ? 0 : -1}
          className="group inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-signal px-4 text-[13px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_8px_18px_-8px_var(--color-signal)] transition-[background-color,transform] hover:bg-signal-strong active:scale-[0.97]"
        >
          Create workspace
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </div>
  );
}
