"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  Clock3,
  CreditCard,
  Globe,
  LoaderCircle,
  MessageSquare,
  MoreVertical,
  Plus,
  Radar,
  Search,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { createOrg, deleteOrg } from "@/app/(workspace)/dashboard/actions";
import { ErrorBanner } from "@/components/ui/app-kit";
import { Modal, ModalDescription, ModalRow, ModalTitle } from "@/components/ui/modal";
import { EngineLogo } from "@/components/brand/engine-logo";
import { LightHeader } from "./light-header";
import { MARKETED_ENGINES, ENGINE_META, type EngineId } from "@/config/engines";
import { TRIAL_DEF, formatCredits } from "@/lib/billing/commercials";
import { EntityAvatar } from "@/components/ui/entity-avatar";

type Workspace = {
  id: string;
  name: string;
  plan: string;
  createdAt: string;
  projectCount: number;
  promptsLeft: number;
  promptsMax: number;
  engineCount: number;
  engineIds: string[];
  lastCheckAt: string | null;
  role: string;
};

// Mirrors the real setup flow: workspace here, then the brand onboarding
// wizard (brand profile → prompts → engines + first check).
const SETUP_STEPS = [
  {
    icon: Building2,
    title: "Workspace",
    body: "Name your home base",
  },
  {
    icon: Globe,
    title: "Brand",
    body: "Paste your website",
  },
  {
    icon: MessageSquare,
    title: "Questions",
    body: "Choose what buyers ask",
  },
  {
    icon: Radar,
    title: "First report",
    body: "Reveal your AI visibility",
  },
] as const;

const PREVIEW_SCORES = [82, 74, 61, 53, 39];
const BUYER_QUESTIONS = [
  "Which brands are leading AI search visibility?",
  "What is the best platform for tracking AI mentions?",
  "Which tools improve how brands appear in ChatGPT?",
];

function BuyerQuestionStream({ className = "mt-6 max-w-lg" }: { className?: string }) {
  const [question, setQuestion] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setQuestion((current) => (current + 1) % BUYER_QUESTIONS.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className={`relative overflow-hidden rounded-xl border border-line bg-canvas/65 px-4 pt-3.5 pb-3 backdrop-blur-sm ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-engine-gemini opacity-40" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-engine-gemini" />
          </span>
          Live buyer question
        </span>
      </div>
      <p key={question} className="mt-2.5 min-h-10 animate-in text-sm leading-snug font-medium tracking-[-0.01em] text-text duration-500 fade-in slide-in-from-bottom-1">
        “{BUYER_QUESTIONS[question]}”
      </p>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex -space-x-1">
          {MARKETED_ENGINES.map((id) => (
            <span key={id} className="grid h-5 w-5 place-items-center rounded-full border border-canvas bg-paper">
              <EngineLogo id={id} variant="brand" className="h-2.5 w-2.5 text-text" />
            </span>
          ))}
        </div>
        <span className="h-px flex-1 overflow-hidden bg-line">
          <span className="animate-query-progress block h-full origin-left bg-gradient-to-r from-engine-chatgpt via-engine-gemini to-engine-claude" />
        </span>
        <span className="text-[11px] text-text-faint">Scanning answers</span>
      </div>
    </div>
  );
}

function ReportPreview() {
  const [frame, setFrame] = useState(5);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const timer = window.setInterval(() => {
      setFrame((current) => (current >= 7 ? 0 : current + 1));
    }, 900);
    return () => window.clearInterval(timer);
  }, []);

  const scoreByFrame = [12, 24, 37, 49, 59, 68, 68, 68];
  const score = scoreByFrame[frame] ?? 68;
  const reportReady = frame >= MARKETED_ENGINES.length;
  const activeEngine = reportReady ? null : MARKETED_ENGINES[frame];

  return (
    <div className="relative hidden min-h-[294px] w-[290px] shrink-0 overflow-hidden rounded-[22px] border border-white/10 bg-ink p-5 text-white shadow-[0_28px_60px_-32px_rgba(0,0,0,0.8)] sm:block">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_0%,rgba(59,114,246,0.18),transparent_42%),radial-gradient(circle_at_5%_100%,rgba(18,163,127,0.12),transparent_38%)]"
      />
      <div className="relative flex items-center justify-between">
        <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-white/45 uppercase">
          First-report preview
        </span>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-[0.1em] uppercase transition-colors duration-300 ${reportReady ? "border-chart-positive/30 bg-chart-positive/10 text-chart-positive" : "border-engine-gemini/30 bg-engine-gemini/10 text-engine-gemini"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${reportReady ? "bg-chart-positive" : "animate-pulse bg-engine-gemini"}`} />
          {reportReady ? "Report ready" : "Scanning"}
        </span>
      </div>

      <div className="relative mt-5 flex items-center gap-4 border-b border-white/10 pb-5">
        <div
          className="grid h-[82px] w-[82px] shrink-0 place-items-center rounded-full p-[5px] transition-[background] duration-700"
          style={{ background: `conic-gradient(var(--color-chart-positive) 0 ${score}%, rgba(255,255,255,0.08) ${score}% 100%)` }}
        >
          <div className="grid h-full w-full place-items-center rounded-full bg-ink">
            <div className="text-center">
              <p className="font-display text-[26px] leading-none font-bold tracking-[-0.04em] text-white tabular-nums">{score}</p>
              <p className="mt-1 text-[10px] tracking-[0.08em] text-white/40 uppercase">of 100</p>
            </div>
          </div>
        </div>
        <div>
          <p className="text-[10px] font-medium text-white/45">AI visibility score</p>
          <p className="mt-1 text-sm font-semibold tracking-[-0.01em] text-white">
            {reportReady ? "You’re being found" : `Checking ${activeEngine ? ENGINE_META[activeEngine].label : "AI"}`}
          </p>
          <p className="mt-1.5 text-[10px] leading-relaxed text-white/45">
            {reportReady ? "See what’s working—and where competitors still win." : "Reading answers, mentions and citations…"}
          </p>
        </div>
      </div>

      <div className="relative mt-4 space-y-2.5">
        {MARKETED_ENGINES.map((id, i) => {
          const revealed = frame > i || reportReady;
          const active = frame === i;
          return (
          <div key={id} className={`-mx-1 grid grid-cols-[18px_70px_1fr_20px] items-center gap-2 rounded-md px-1 py-0.5 transition-[background-color,opacity] duration-300 ${active ? "bg-white/5 opacity-100" : revealed ? "opacity-80" : "opacity-30"}`}>
            <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-white" />
            <span className="truncate text-[11px] text-white/55">{ENGINE_META[id].label}</span>
            <span className="h-1 overflow-hidden rounded-full bg-white/8">
              <span
                className="block h-full rounded-full transition-[width] duration-700 ease-out"
                style={{ width: revealed || active ? `${PREVIEW_SCORES[i]}%` : "0%", backgroundColor: ENGINE_META[id].colorVar }}
              />
            </span>
            <span className="text-right font-mono text-[10px] text-white/35">{revealed ? PREVIEW_SCORES[i] : active ? "…" : "—"}</span>
          </div>
          );
        })}
      </div>

      <div className="relative mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-white/40">
        <span>Mentions</span>
        <span className="h-0.5 w-0.5 rounded-full bg-white/25" />
        <span>Citations</span>
        <span className="h-0.5 w-0.5 rounded-full bg-white/25" />
        <span>Sentiment</span>
      </div>
    </div>
  );
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function formatRelative(iso: string | null, now: number | null) {
  if (!iso) return "Never";
  if (now === null) return formatDate(iso);
  const hours = Math.round((now - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

// Client clock: null during SSR so server and client markup match, then
// refreshes every minute so relative times stay current.
let clockNow = 0;
function subscribeClock(onChange: () => void) {
  clockNow = Date.now();
  const timer = window.setInterval(() => { clockNow = Date.now(); onChange(); }, 60_000);
  return () => window.clearInterval(timer);
}
function getClock() {
  if (clockNow === 0) clockNow = Date.now();
  return clockNow;
}
function useNow(): number | null {
  return useSyncExternalStore(subscribeClock, getClock, () => null);
}

type Status = "live" | "recent" | "stale" | "idle";

const STATUS: Record<Status, { label: string; color: string }> = {
  live: { label: "Live", color: "var(--color-chart-positive)" },
  recent: { label: "This week", color: "var(--color-engine-gemini)" },
  stale: { label: "Stale", color: "var(--color-chart-neutral)" },
  idle: { label: "Not checked", color: "var(--color-text-faint)" },
};

function statusOf(lastCheckAt: string | null, now: number | null): Status {
  if (!lastCheckAt) return "idle";
  if (now === null) return "recent";
  const hours = (now - new Date(lastCheckAt).getTime()) / 3_600_000;
  if (hours < 24) return "live";
  if (hours < 24 * 7) return "recent";
  return "stale";
}

function firstName(email: string) {
  const part = (email.split("@")[0] ?? "").split(/[._-]+/)[0] ?? "";
  return part ? part[0].toUpperCase() + part.slice(1) : "there";
}

function greetingFor(now: number | null) {
  if (now === null) return "Welcome back";
  const hour = new Date(now).getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function isEngineId(id: string): id is EngineId {
  return (MARKETED_ENGINES as readonly string[]).includes(id);
}

/** The signed-in person's own plan and shared credit pool (their billing account). */
export type AccountSummary = {
  plan: string;
  status: "none" | "active" | "due_soon" | "grace" | "expired";
  cycle: "monthly" | "annual" | null;
  paidThrough: string | null;
  graceEndsOn: string | null;
  daysToDue: number | null;
  trialEndsAt: string | null;
  creditsLeft: number | null;
  creditsMonthly: number;
  creditsResetOn: string | null;
  termActive: boolean | null;
  promptsUsed: number;
  promptsMax: number | null;
};

type Tone = "positive" | "warn" | "danger";

function planName(plan: string) {
  return plan === "trial" ? "Free trial" : plan.charAt(0).toUpperCase() + plan.slice(1);
}

/** Where the plan stands: active, renewing soon, overdue, or a trial running out. */
function planStanding(account: AccountSummary, now: number | null): { badge: string; tone: Tone; detail: string } {
  if (account.plan === "trial") {
    if (!account.trialEndsAt) return { badge: "Trial", tone: "warn", detail: "Upgrade to keep tracking" };
    const left = Math.ceil((new Date(account.trialEndsAt).getTime() - (now ?? Date.now())) / 86_400_000);
    if (left <= 0) return { badge: "Ended", tone: "danger", detail: `Trial ended ${formatDate(account.trialEndsAt)}` };
    return { badge: `${left} ${left === 1 ? "day" : "days"} left`, tone: left <= 2 ? "danger" : "warn", detail: `Trial ends ${formatDate(account.trialEndsAt)}` };
  }
  const cycle = account.cycle === "annual" ? " · Billed yearly" : account.cycle === "monthly" ? " · Billed monthly" : "";
  switch (account.status) {
    case "due_soon":
      return { badge: "Renews soon", tone: "warn", detail: `Renews ${formatDate(account.paidThrough!)}${cycle}` };
    case "grace":
      return { badge: "Payment due", tone: "danger", detail: `Overdue. Plan ends ${formatDate(account.graceEndsOn!)} unless renewed` };
    case "expired":
      return { badge: "Expired", tone: "danger", detail: `Ended ${formatDate(account.paidThrough!)}` };
    case "active":
      return { badge: "Active", tone: "positive", detail: `Renews ${formatDate(account.paidThrough!)}${cycle}` };
    default:
      return { badge: "Active", tone: "positive", detail: "No renewal date" };
  }
}

/** "Your plan" card: plan name, standing, credits and prompts left, and the way to billing. */
/** Dark plan card: trial countdown or renewal, a credits ring and prompt usage. */
function PlanPanel({ account, now }: { account: AccountSummary; now: number | null }) {
  const standing = planStanding(account, now);
  const isTrial = account.plan === "trial";
  const needsAction = isTrial || standing.tone === "danger";

  const credits = account.creditsLeft != null ? Math.max(0, account.creditsLeft) : null;
  const creditsOf = isTrial ? TRIAL_DEF.credits : account.creditsMonthly;
  const creditPct = credits != null && creditsOf > 0 ? Math.min(100, Math.round((credits / creditsOf) * 100)) : null;
  const creditHint = isTrial
    ? "Included with your trial"
    : account.termActive === false
      ? "Renew to get new credits"
      : account.creditsResetOn
        ? `Refills ${formatDate(account.creditsResetOn)}`
        : "Shared by all your workspaces";
  const promptPct = account.promptsMax ? Math.min(100, Math.round((account.promptsUsed / account.promptsMax) * 100)) : null;
  const toneDot = standing.tone === "danger" ? "bg-red" : standing.tone === "warn" ? "bg-amber" : "bg-chart-positive";

  // Ring geometry
  const R = 30;
  const C = 2 * Math.PI * R;

  return (
    <div className="animate-rise-in relative isolate w-full overflow-hidden rounded-[22px] bg-paper border border-line p-5 text-text shadow-[0_1px_2px_rgba(23,26,31,0.04),0_24px_48px_-36px_rgba(23,26,31,0.35)]">
      <span aria-hidden className="animate-ambient-drift absolute -top-20 -right-16 -z-10 h-56 w-56 rounded-full bg-signal-wash blur-[70px]" />
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-line ring-inset" />

      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] font-semibold tracking-[0.18em] text-text-faint uppercase">Your plan</span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 text-[11.5px] font-medium text-text-muted ring-1 ring-line ring-inset">
          <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${toneDot}`} />
          {standing.badge}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-4">
        {credits != null && creditPct != null ? (
          <div className="relative h-[76px] w-[76px] shrink-0">
            <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden>
              <circle cx="38" cy="38" r={R} fill="none" stroke="var(--color-line)" strokeWidth="6" />
              <circle
                cx="38"
                cy="38"
                r={R}
                fill="none"
                stroke="var(--color-signal)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - creditPct / 100)}
                className="transition-[stroke-dashoffset] duration-1000 ease-out"
              />
            </svg>
            <span className="absolute inset-0 grid place-items-center text-center">
              <span>
                <span className="font-display block text-[20px] leading-none font-bold tabular-nums">{formatCredits(credits)}</span>
                <span className="block text-[9.5px] tracking-[0.08em] text-text-faint uppercase">credits</span>
              </span>
            </span>
          </div>
        ) : null}
        <div className="min-w-0">
          <p className="font-display text-[24px] leading-none font-bold tracking-[-0.03em]">{planName(account.plan)}</p>
          <p className={`mt-1.5 text-[12.5px] ${standing.tone === "danger" ? "text-red" : "text-text-muted"}`}>{standing.detail}</p>
          {credits != null && <p className="mt-1 text-[11.5px] text-text-faint">{creditHint}</p>}
        </div>
      </div>

      {account.promptsMax != null && (
        <div className="mt-5 border-t border-line pt-4">
          <div className="flex items-baseline justify-between text-[12.5px]">
            <span className="text-text-muted">Prompts used</span>
            <span className="font-mono tabular-nums">
              <span className="text-text">{account.promptsUsed.toLocaleString("en-US")}</span>
              <span className="text-text-faint"> / {account.promptsMax.toLocaleString("en-US")}</span>
            </span>
          </div>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full bg-signal transition-[width] duration-1000 ease-out" style={{ width: `${Math.max(promptPct ?? 0, 2)}%` }} />
          </span>
        </div>
      )}

      <Link
        href={needsAction ? "/billing#plans" : "/billing"}
        className={`group mt-5 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold transition-colors ${
          needsAction ? "bg-signal text-white shadow-[0_8px_18px_-10px_var(--color-signal)] hover:bg-signal-strong" : "bg-canvas text-text ring-1 ring-line ring-inset hover:bg-paper"
        }`}
      >
        {isTrial ? "See plans" : standing.tone === "danger" ? "Renew plan" : "Manage plan & billing"}
        <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </Link>
    </div>
  );
}

/** "gaurav.sharma@x.com" -> "Gaurav"; long or odd names fall back to null so the greeting stays generic. */
function shortFirstName(nameOrEmail: string): string | null {
  const name = firstName(nameOrEmail);
  return name !== "there" && name.length <= 12 && !/\d/.test(name) ? name : null;
}

function todayLabel(now: number | null) {
  if (now === null) return "";
  return new Date(now).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

/** Slim top bar: greeting, date and which assistants are tracked. */
function GreetingBar({ name, now, tracked }: { name: string | null; now: number | null; tracked: Set<EngineId> }) {
  return (
    <div className="animate-rise-in flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="font-mono text-[11.5px] text-text-faint">{todayLabel(now) || " "}</p>
        <h1 className="font-display mt-1 text-[28px] leading-tight font-bold tracking-[-0.035em] text-text sm:text-[32px]">
          {greetingFor(now)}
          {name ? `, ${name}` : ""}.
        </h1>
      </div>
      <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-paper/80 py-1 pr-3.5 pl-1 shadow-[0_1px_2px_rgba(0,0,0,0.04)] backdrop-blur">
        <span className="flex -space-x-1.5">
          {MARKETED_ENGINES.map((id) => (
            <span
              key={id}
              title={ENGINE_META[id].label}
              className={`grid h-6 w-6 place-items-center rounded-full border border-line bg-paper ${tracked.has(id) || tracked.size === 0 ? "" : "opacity-40"}`}
            >
              <EngineLogo id={id} variant="brand" className="h-3 w-3 text-text" />
            </span>
          ))}
        </span>
        <span className="text-[12.5px] font-medium text-text-muted">{tracked.size > 0 ? `Tracking ${tracked.size} of 5 assistants` : "5 AI assistants ready"}</span>
      </div>
    </div>
  );
}

/** The five assistants circling the workspace: what Metrix is about to look at. */
function EngineOrbit({ name, checked }: { name: string; checked: boolean }) {
  const radius = 96;
  return (
    <div className="relative mx-auto grid aspect-square w-full max-w-[260px] place-items-center">
      <span aria-hidden className="absolute inset-[8%] rounded-full border border-line" />
      <span aria-hidden className="absolute inset-[24%] rounded-full border border-dashed border-line" />
      <span aria-hidden className="absolute inset-[30%] animate-ping rounded-full bg-signal/10 [animation-duration:3s] motion-reduce:animate-none" />
      <div className="absolute inset-0 animate-[spin_40s_linear_infinite] motion-reduce:animate-none">
        {MARKETED_ENGINES.map((id, i) => {
          const angle = (i / MARKETED_ENGINES.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <span
              key={id}
              className="absolute top-1/2 left-1/2"
              style={{ transform: `translate(calc(-50% + ${Math.cos(angle) * radius}px), calc(-50% + ${Math.sin(angle) * radius}px))` }}
            >
              <span className="grid h-10 w-10 animate-[spin_40s_linear_infinite_reverse] place-items-center rounded-full bg-paper ring-1 ring-line shadow-[0_6px_14px_-8px_rgba(23,26,31,0.25)] motion-reduce:animate-none">
                <EngineLogo id={id} variant="brand" className="h-[18px] w-[18px] text-text" />
              </span>
            </span>
          );
        })}
      </div>
      <div className="relative flex flex-col items-center gap-2 text-center">
        <EntityAvatar name={name} size="xl" />
        <span className="max-w-[12ch] truncate text-[12.5px] font-semibold text-text">{name}</span>
        <span className="rounded-full bg-canvas px-2 py-0.5 text-[10.5px] text-text-muted ring-1 ring-line ring-inset">
          {checked ? "Being tracked" : "Visibility: unknown"}
        </span>
      </div>
    </div>
  );
}

/** The spotlight: one workspace, one next step, the setup journey and a live orbit. */
function NextUpCard({ workspaces, now }: { workspaces: Workspace[]; now: number | null }) {
  // One workspace in the spotlight, the most actionable first: brands but never checked, then no brand
  // yet, then the most recently checked. Everything on the card is about that workspace.
  const byRecent = [...workspaces].sort((a, b) => (b.lastCheckAt ?? "").localeCompare(a.lastCheckAt ?? ""));
  const focus =
    workspaces.find((ws) => ws.projectCount > 0 && !ws.lastCheckAt) ?? workspaces.find((ws) => ws.projectCount === 0) ?? byRecent[0];
  const liveCount = workspaces.filter((ws) => statusOf(ws.lastCheckAt, now) === "live").length;

  const steps = [
    { title: "Workspace", body: "Created", done: true },
    { title: "Brand", body: "Add the website", done: focus.projectCount > 0 },
    { title: "Questions", body: "What buyers ask", done: focus.promptsLeft < focus.promptsMax },
    { title: "First report", body: "Run a check", done: Boolean(focus.lastCheckAt) },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const currentIndex = steps.findIndex((s) => !s.done);

  const stage: "brand" | "check" | "live" = focus.projectCount === 0 ? "brand" : !focus.lastCheckAt ? "check" : "live";
  const copy = {
    brand: {
      eyebrow: "Up next",
      title: (
        <>
          Find out what AI says about <span className="text-signal-strong">{focus.name.trim()}</span>.
        </>
      ),
      body: "Add your brand's website. We'll suggest the questions your buyers ask, then check five AI assistants for you.",
      cta: { href: `/orgs/${focus.id}/projects/new`, label: "Add your first brand", icon: Plus },
    },
    check: {
      eyebrow: "Up next",
      title: (
        <>
          Your first report is <span className="text-signal-strong">one click away</span>.
        </>
      ),
      body: "Brand and questions are set. Run a check to see where you appear, who beats you and why.",
      cta: { href: `/orgs/${focus.id}`, label: "Run your first check", icon: Radar },
    },
    live: {
      eyebrow: liveCount > 1 ? `${liveCount} workspaces live` : statusOf(focus.lastCheckAt, now) === "live" ? "Live" : "Worth a look",
      title:
        statusOf(focus.lastCheckAt, now) === "live" ? (
          <>
            <span className="text-signal-strong">{focus.name.trim()}</span> was checked {formatRelative(focus.lastCheckAt, now).toLowerCase()}.
          </>
        ) : (
          <>
            Time for a <span className="text-signal-strong">fresh check</span>.
          </>
        ),
      body: "See what changed since the last check, which competitors moved and what to fix next.",
      cta: { href: `/orgs/${focus.id}`, label: `Open ${focus.name.trim()}`, icon: ArrowUpRight },
    },
  }[stage];
  const CtaIcon = copy.cta.icon;

  return (
    <section className="animate-rise-in relative isolate overflow-hidden rounded-[28px] bg-paper border border-line text-text shadow-[0_1px_2px_rgba(23,26,31,0.04),0_24px_48px_-36px_rgba(23,26,31,0.35)]" style={{ animationDelay: "60ms" }}>
      <span aria-hidden className="animate-ambient-drift absolute -top-32 -left-24 -z-10 h-96 w-96 rounded-full bg-signal-wash blur-[110px]" />
      <span aria-hidden className="animate-ambient-drift-reverse absolute -right-24 -bottom-40 -z-10 h-96 w-96 rounded-full bg-engine-gemini/[0.06] blur-[110px]" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-line-grid opacity-[0.06] [mask-image:radial-gradient(70%_80%_at_70%_40%,black,transparent)]" />
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-line ring-inset" />

      <div className="grid items-center gap-6 p-6 sm:p-8 md:grid-cols-[minmax(0,1fr)_240px] lg:gap-10">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 text-[10.5px] font-semibold tracking-[0.18em] text-text-faint uppercase">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-signal" />
            </span>
            {copy.eyebrow}
          </p>
          <h2 className="font-display mt-4 max-w-[18ch] text-[30px] leading-[1.05] font-bold tracking-[-0.04em] text-balance sm:text-[40px]">{copy.title}</h2>
          <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-pretty text-text-muted">{copy.body}</p>
          <Link
            href={copy.cta.href}
            className="group mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-signal px-5 text-[14.5px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_14px_30px_-14px_var(--color-signal)] transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-signal-strong active:scale-[0.98]"
          >
            <CtaIcon className="h-4 w-4" />
            {copy.cta.label}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        <div className="hidden md:block">
          <EngineOrbit name={focus.name.trim()} checked={Boolean(focus.lastCheckAt)} />
        </div>
      </div>

      {doneCount < steps.length && (
        <div className="border-t border-line bg-canvas/60 px-6 py-5 sm:px-8">
          <div className="flex items-baseline justify-between">
            <p className="text-[10.5px] font-semibold tracking-[0.18em] text-text-faint uppercase">Your setup</p>
            <p className="font-mono text-[11px] text-text-faint tabular-nums">
              {doneCount}/{steps.length}
            </p>
          </div>
          <ol className="relative mt-4 grid grid-cols-4 gap-2">
            <span aria-hidden className="absolute top-3 right-[12.5%] left-[12.5%] h-px bg-line" />
            <span
              aria-hidden
              className="absolute top-3 left-[12.5%] h-px origin-left bg-signal transition-[width] duration-1000 ease-out"
              style={{ width: `${(Math.max(0, doneCount - 1) / (steps.length - 1)) * 75}%` }}
            />
            {steps.map((step, i) => {
              const current = i === currentIndex;
              return (
                <li key={step.title} className="relative flex flex-col items-center text-center">
                  <span
                    className={`relative z-10 grid h-6 w-6 place-items-center rounded-full text-[10.5px] font-semibold ${
                      step.done ? "bg-signal text-white" : current ? "bg-paper text-text ring-2 ring-signal/50" : "bg-paper text-text-faint ring-1 ring-line"
                    }`}
                  >
                    {step.done ? <Check className="h-3 w-3" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={`mt-2 text-[12px] ${step.done ? "text-text-muted" : current ? "font-semibold text-text" : "text-text-faint"}`}>{step.title}</span>
                  <span className="mt-0.5 hidden text-[10.5px] text-text-faint sm:block">{step.body}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}

/** One workspace as a scannable row: status, assistants, brands, prompts, last check. */
function WorkspaceRow({
  ws,
  now,
  index,
  onDelete,
  accountPlan,
}: {
  ws: Workspace;
  now: number | null;
  index: number;
  onDelete: () => void;
  /** The viewer's own plan; the badge only shows on workspaces billed to a different plan. */
  accountPlan: string | null;
}) {
  // Only the owner can delete a workspace (database policy, migration 0063).
  const canManage = ws.role === "owner";
  const statusKey = statusOf(ws.lastCheckAt, now);
  const status = STATUS[statusKey];
  const engines = new Set(ws.engineIds);
  const fuel = ws.promptsMax > 0 ? ws.promptsLeft / ws.promptsMax : 0;
  const fuelColor = fuel > 0.5 ? "var(--color-chart-positive)" : fuel > 0.2 ? "var(--color-chart-neutral)" : "var(--color-chart-negative)";

  return (
    <li
      className="animate-rise-in group relative grid grid-cols-1 items-center gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-canvas/60 sm:px-5 lg:grid-cols-[minmax(0,1fr)_136px_56px_96px_auto]"
      style={{ animationDelay: `${120 + index * 50}ms` }}
    >
      <div className="flex min-w-0 items-center gap-3">
        <EntityAvatar name={ws.name} size="md" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link href={`/orgs/${ws.id}`} className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-text after:absolute after:inset-0 hover:underline">
              {ws.name.trim()}
            </Link>
            {ws.plan !== accountPlan && (
              <span title="Billed to the workspace owner's plan" className="shrink-0 rounded-md bg-canvas px-1.5 py-0.5 text-[10.5px] font-medium text-text-muted ring-1 ring-line ring-inset">
                {planName(ws.plan)}
              </span>
            )}
          </div>
          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-text-faint">
            <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold" style={{ color: status.color }}>
              <span className="relative flex h-1.5 w-1.5">
                {statusKey === "live" && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-50" style={{ backgroundColor: status.color }} />}
                <span className="relative h-1.5 w-1.5 rounded-full" style={{ backgroundColor: status.color }} />
              </span>
              {status.label}
            </span>
            <span aria-hidden>·</span>
            <span className="truncate capitalize" title={`Created ${formatDate(ws.createdAt)}`}>
              {ws.role}
            </span>
          </p>
        </div>
      </div>

      <div className="hidden items-center -space-x-1 lg:flex" aria-label={`${engines.size} of 5 assistants on`}>
        {MARKETED_ENGINES.map((id) => {
          const on = engines.has(id);
          return (
            <span
              key={id}
              title={`${ENGINE_META[id].label}${on ? "" : " (off)"}`}
              className={`grid h-7 w-7 place-items-center rounded-full border-2 border-paper bg-canvas ${on ? "" : "opacity-35"}`}
              style={on ? { boxShadow: `0 0 0 1.5px ${ENGINE_META[id].colorVar}` } : undefined}
            >
              <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-text" />
            </span>
          );
        })}
      </div>

      <div className="hidden lg:block">
        <p className="text-[15px] font-bold text-text tabular-nums">{ws.projectCount}</p>
        <p className="text-[11px] text-text-faint">{ws.projectCount === 1 ? "brand" : "brands"}</p>
      </div>

      <div className="hidden lg:block">
        <p className="text-[13px] font-semibold text-text tabular-nums">
          {ws.promptsLeft}
          <span className="font-medium text-text-faint">/{ws.promptsMax}</span>
          <span className="ml-1 text-[11px] font-normal text-text-faint">prompts</span>
        </p>
        <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-canvas ring-1 ring-line ring-inset">
          <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.round(fuel * 100)}%`, backgroundColor: fuelColor }} />
        </span>
      </div>

      <div className="relative z-10 flex items-center justify-between gap-2 lg:justify-end">
        <span className="inline-flex items-center gap-1.5 text-[12px] text-text-faint lg:hidden">
          <Clock3 className="h-3.5 w-3.5" />
          {ws.lastCheckAt ? `Checked ${formatRelative(ws.lastCheckAt, now).toLowerCase()}` : "No checks yet"} · {ws.projectCount} {ws.projectCount === 1 ? "brand" : "brands"}
        </span>
        <div className="flex items-center gap-1">
          {ws.projectCount === 0 ? (
            <Link
              href={`/orgs/${ws.id}/projects/new`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-signal-wash px-3 text-[12.5px] font-semibold text-signal-strong transition-colors hover:bg-signal hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add brand
            </Link>
          ) : (
            <Link
              href={`/orgs/${ws.id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold text-text transition-colors hover:bg-paper hover:shadow-[0_0_0_1px_var(--color-line)]"
            >
              Open
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-text-faint transition-colors hover:bg-paper hover:text-text"
                aria-label={`More options for ${ws.name.trim()}`}
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={6} className="dropdown-content w-48 rounded-lg border border-line bg-paper p-1.5 shadow-lg">
                {canManage ? (
                  <DropdownMenu.Item
                    onSelect={onDelete}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-red outline-none hover:bg-red-wash data-[highlighted]:bg-red-wash"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete workspace
                  </DropdownMenu.Item>
                ) : (
                  <p className="px-2.5 py-2 text-xs text-text-faint">Only the workspace owner can delete it.</p>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>
    </li>
  );
}

/** Small sidebar card with shortcuts that used to be scattered across the page. */
function Shortcuts({ onHowItWorks }: { onHowItWorks: () => void }) {
  const row = "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-canvas";
  const icon = "grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-canvas text-text-muted ring-1 ring-line ring-inset transition-colors group-hover:bg-paper group-hover:text-text";
  return (
    <div className="rounded-[22px] border border-line bg-paper/80 p-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] backdrop-blur">
      <p className="px-3 pt-2 pb-1 text-[10px] font-semibold tracking-[0.16em] text-text-faint uppercase">Shortcuts</p>
      <button type="button" onClick={onHowItWorks} className={row}>
        <span className={icon}>
          <Radar className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium text-text">How setup works</span>
          <span className="block text-[11.5px] text-text-faint">Four steps, about three minutes</span>
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-text-faint transition-transform group-hover:translate-x-0.5" />
      </button>
      <Link href="/account" className={row}>
        <span className={icon}>
          <UserRound className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium text-text">Account</span>
          <span className="block text-[11.5px] text-text-faint">Profile, password, sessions</span>
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-text-faint transition-transform group-hover:translate-x-0.5" />
      </Link>
      <Link href="/billing" className={row}>
        <span className={icon}>
          <CreditCard className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium text-text">Plans & billing</span>
          <span className="block text-[11.5px] text-text-faint">Invoices in INR with GST</span>
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-text-faint transition-transform group-hover:translate-x-0.5" />
      </Link>
    </div>
  );
}

// Inside the delete <form> for the same reason: the delete cascades through every brand and
// check result, so it can take a few seconds and must show it is working, not look frozen.
function DeleteWorkspaceActions({ disabled, onCancel }: { disabled: boolean; onCancel: () => void }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-2 items-center justify-between px-4 sm:px-6 py-4">
      <button
        type="button"
        onClick={onCancel}
        disabled={pending}
        className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={disabled || pending}
        aria-busy={pending}
        className="inline-flex items-center gap-2 rounded-lg bg-red px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 aria-busy:opacity-80"
      >
        {pending ? (
          <>
            <LoaderCircle className="h-4 w-4 animate-spin" />
            Deleting&hellip;
          </>
        ) : (
          "Delete workspace"
        )}
      </button>
    </div>
  );
}

// Lives inside the <form> so useFormStatus can report the pending server
// action and show progress while the workspace is created.
function CreateWorkspaceSubmit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className={`group inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-[background-color,color,box-shadow,transform] disabled:cursor-not-allowed ${
        disabled && !pending
          ? "bg-text/[0.06] text-text-faint"
          : "bg-signal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_8px_20px_-10px_rgba(0,0,0,0.45)] hover:-translate-y-0.5 hover:bg-signal-strong"
      }`}
    >
      {pending ? (
        <>
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Creating&hellip;
        </>
      ) : (
        <>
          Create workspace
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </>
      )}
    </button>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Close"
      className="absolute top-4 right-4 z-10 grid h-8 w-8 place-items-center rounded-lg text-text-faint transition-colors hover:bg-canvas hover:text-text"
    >
      <X className="h-4 w-4" />
    </button>
  );
}

function ModalGlow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(ellipse_70%_100%_at_50%_0%,var(--color-signal-wash),transparent)]"
    />
  );
}

/**
 * First-run intro ("Know what AI says before your customers do"): what the
 * product does, a sample first report and the four setup steps. Shared by the
 * classic picker and the onboarding deck.
 */
export function WorkspaceIntro({
  onClose,
  onContinue,
  hasWorkspace = false,
}: {
  onClose: () => void;
  onContinue: () => void;
  /** Already has a workspace: step 1 shows as done and the CTA just closes. */
  hasWorkspace?: boolean;
}) {
  const current = hasWorkspace ? 1 : 0;
  return (
    <div className="relative overflow-hidden animate-in duration-300 fade-in">
      <ModalGlow />
      <CloseButton onClick={onClose} />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[390px] overflow-hidden">
        <span className="animate-ambient-drift absolute -top-28 left-[18%] h-64 w-64 rounded-full bg-engine-gemini/10 blur-[80px]" />
        <span className="animate-ambient-drift-reverse absolute top-16 right-[4%] h-56 w-56 rounded-full bg-chart-positive/10 blur-[75px]" />
        <span className="absolute inset-0 bg-line-grid opacity-[0.08] [mask-image:linear-gradient(to_bottom,black,transparent_88%)]" />
      </div>

      <div className="relative grid gap-7 px-5 pt-6 pb-7 sm:grid-cols-[minmax(0,1fr)_290px] sm:px-8 sm:pt-8 sm:pb-8">
        <div className="min-w-0 self-center sm:pr-3">
          <span className="inline-flex items-center gap-2 text-[10px] font-semibold tracking-[0.16em] text-text-faint uppercase">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-chart-positive opacity-40" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-chart-positive" />
            </span>
            Your AI visibility, decoded
          </span>
          <ModalTitle>
            <h2 className="font-display mt-4 max-w-[17ch] text-[32px] leading-[1.02] font-bold tracking-[-0.045em] text-balance text-text sm:text-[42px]">
              Know what AI says before your customers do.
            </h2>
          </ModalTitle>
          <ModalDescription>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-text-muted sm:text-[15px]">
              Metrix tracks how your brand is mentioned, cited and recommended across the AI engines shaping buying decisions.
            </p>
          </ModalDescription>
          <BuyerQuestionStream />
        </div>

        <ReportPreview />
      </div>

      <div className="flex items-center gap-3 border-t border-line bg-canvas/55 px-5 pt-5 sm:px-8 sm:pt-6">
        <p className="shrink-0 text-[10px] font-semibold tracking-[0.14em] text-text-faint uppercase">
          Four small steps. One clear answer.
        </p>
        <span className="h-px flex-1 bg-line" />
        <p className="font-mono text-[11px] text-text-faint">01 - 04</p>
      </div>

      <ol className="relative grid gap-4 border-b border-line bg-canvas/55 px-5 pt-5 pb-6 sm:grid-cols-4 sm:gap-0 sm:px-8">
        <span aria-hidden className="absolute top-10 right-[12.5%] left-[12.5%] hidden h-px bg-line sm:block" />
        <span aria-hidden className="animate-journey-progress absolute top-10 right-[12.5%] left-[12.5%] hidden h-px origin-left bg-gradient-to-r from-engine-chatgpt via-engine-gemini via-60% to-engine-claude sm:block" />
        {SETUP_STEPS.map((step, i) => {
          const Icon = step.icon;
          const done = i < current;
          return (
            <li key={step.title} className="relative flex items-center gap-3 sm:block sm:px-3 sm:text-center">
              <div
                className={`animate-step-node relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full border sm:mx-auto ${
                  done
                    ? "border-chart-positive bg-chart-positive text-white shadow-[0_0_0_5px_var(--color-canvas)]"
                    : i === current
                      ? "border-text bg-text text-paper shadow-[0_0_0_5px_var(--color-canvas)]"
                      : "border-line bg-paper text-text-muted shadow-[0_0_0_5px_var(--color-canvas)]"
                }`}
                style={{ animationDelay: `${i * 1.8}s` }}
              >
                {done ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icon className="h-4 w-4" />}
              </div>
              <div className="min-w-0 sm:mt-3">
                <p className="flex items-center gap-2 text-sm font-semibold tracking-[-0.01em] text-text sm:block">
                  <span className="font-mono text-[11px] font-medium text-text-faint sm:mr-1.5">0{i + 1}</span>
                  {step.title}
                </p>
                <p className="mt-0.5 text-xs text-text-muted">{step.body}</p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <div className="hidden items-center -space-x-1.5 sm:flex" aria-label="Tracks five AI engines">
          {MARKETED_ENGINES.map((id) => (
            <span key={id} className="grid h-7 w-7 place-items-center rounded-full border border-paper bg-canvas" title={ENGINE_META[id].label}>
              <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-text" />
            </span>
          ))}
          <span className="ml-3 text-[11px] text-text-muted">
            {hasWorkspace ? "Your workspace is set up. Next, add a brand's website." : "Your first report starts with a website."}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {!hasWorkspace && (
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg px-4 text-sm font-medium text-text-muted transition-colors hover:bg-paper hover:text-text"
            >
              Not now
            </button>
          )}
          <button
            type="button"
            onClick={hasWorkspace ? onClose : onContinue}
            autoFocus
            className="group inline-flex h-10 items-center gap-2 rounded-lg bg-signal px-4 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_8px_20px_-10px_rgba(0,0,0,0.45)] transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-signal-strong focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-text/20"
          >
            {hasWorkspace ? "Got it" : "Create my workspace"}
            {hasWorkspace ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The "Create your workspace" step (name + plan). Shared by the classic
 * dashboard and the Studio dashboards so the dialog is identical everywhere.
 */
export function CreateWorkspaceDetails({
  action,
  name,
  setName,
  onClose,
  onBack,
  hiddenFields,
}: {
  action: (formData: FormData) => void | Promise<void>;
  name: string;
  setName: (value: string) => void;
  onClose: () => void;
  /** Shows a Back button when there's a previous step to return to. */
  onBack?: () => void;
  /** Extra hidden inputs for the action (e.g. which dashboard to return to). */
  hiddenFields?: React.ReactNode;
}) {
  const trimmed = name.trim();
  return (
    <div className="animate-in duration-300 fade-in slide-in-from-right-2">
      <div className="relative overflow-hidden px-5 pt-7 pb-6 sm:px-7">
        <ModalGlow />
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-line-grid opacity-[0.06] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <CloseButton onClick={onClose} />
        <div className="relative pr-10">
          <p className="inline-flex items-center gap-2 text-[10px] font-semibold tracking-[0.16em] text-text-faint uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-signal" />
            New workspace
          </p>
          <ModalTitle>
            <h2 className="font-display mt-3 text-[26px] leading-[1.1] font-bold tracking-[-0.035em] text-text sm:text-[28px]">
              Create your workspace
            </h2>
          </ModalTitle>
          <ModalDescription>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-text-muted">
              One home for an agency or client: its brands, billing and team.
            </p>
          </ModalDescription>
        </div>
      </div>

      <form action={action}>
        {hiddenFields}
        <div className="space-y-6 px-5 pb-7 sm:px-7">
          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor="workspace-name" className="text-[13px] font-semibold text-text">
                Workspace name
              </label>
              <span className="font-mono text-[11px] text-text-faint tabular-nums">{name.length}/60</span>
            </div>
            <div className="group/field relative mt-2">
              <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2">
                {trimmed ? (
                  <EntityAvatar name={trimmed} size="sm" className="animate-in duration-200 zoom-in-90 fade-in" />
                ) : (
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-canvas text-text-faint">
                    <Building2 className="h-4 w-4" />
                  </span>
                )}
              </span>
              <input
                id="workspace-name"
                type="text"
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Acme Marketing"
                required
                autoFocus
                autoComplete="off"
                maxLength={60}
                className="h-12 w-full rounded-xl border border-line bg-paper pr-4 pl-12 text-[15px] font-medium text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[border-color,box-shadow] placeholder:font-normal placeholder:text-text-faint hover:border-text-faint/50 focus:border-text/30 focus:shadow-[0_0_0_4px_var(--color-signal-wash)] focus:outline-none"
              />
            </div>
            <p className="mt-2 text-xs text-text-faint">Usually your agency or team name. You can rename it anytime.</p>
          </div>

          <div>
            <p className="text-[13px] font-semibold text-text">Your plan</p>
            <div className="relative mt-2 overflow-hidden rounded-2xl bg-ink p-5 text-white shadow-[0_18px_40px_-22px_rgba(23,26,31,0.6)]">
              <span aria-hidden className="pointer-events-none absolute -top-16 -right-10 h-40 w-40 rounded-full bg-signal/35 blur-[60px]" />
              <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-white/10 ring-inset" />
              <div className="relative flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-white/55 uppercase">Free trial</p>
                  <p className="font-display mt-1.5 text-[28px] leading-none font-bold tracking-[-0.04em]">
                    &#8377;0
                    <span className="ml-1.5 text-sm font-medium tracking-normal text-white/60">for {TRIAL_DEF.days} days</span>
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/85 ring-1 ring-white/10 ring-inset">
                  <Check className="h-3 w-3 text-signal" strokeWidth={3} />
                  No card required
                </span>
              </div>
              <dl className="relative mt-5 grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-4">
                {[
                  { label: "Credits", value: formatCredits(TRIAL_DEF.credits) },
                  { label: "Prompts", value: String(TRIAL_DEF.prompts) },
                  { label: "Engine", value: TRIAL_DEF.engineName },
                ].map((s, i) => (
                  <div key={s.label} className={i === 0 ? "pr-3" : "px-3"}>
                    <dt className="text-[10px] font-medium tracking-[0.12em] text-white/50 uppercase">{s.label}</dt>
                    <dd className="mt-1 truncate text-sm font-semibold">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <p className="mt-2 text-xs text-text-faint">Upgrade anytime from Billing. Nothing changes until you do.</p>
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-line bg-canvas/60 px-5 py-4 sm:px-7">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-text-muted transition-colors hover:bg-paper hover:text-text"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
          ) : (
            <p className="hidden text-[11px] text-text-faint sm:block">
              Press <kbd className="rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[10px] text-text-muted">Enter</kbd> to create
            </p>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg px-4 text-sm font-medium text-text-muted transition-colors hover:bg-paper hover:text-text"
            >
              Cancel
            </button>
            <CreateWorkspaceSubmit disabled={!trimmed} />
          </div>
        </div>
      </form>
    </div>
  );
}

export function WorkspacePicker({
  workspaces,
  userEmail,
  userName = null,
  error,
  atFreePlanLimit,
  account = null,
}: {
  workspaces: Workspace[];
  userEmail: string;
  /** Username chosen on the terms screen; falls back to the email. */
  userName?: string | null;
  error?: string;
  atFreePlanLimit: boolean;
  account?: AccountSummary | null;
}) {
  const isNewUser = workspaces.length === 0;

  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(isNewUser);
  // First-time users see how setup works before the form.
  const [createStep, setCreateStep] = useState<"intro" | "details">(isNewUser ? "intro" : "details");
  const [introSeen, setIntroSeen] = useState(isNewUser);
  const [newName, setNewName] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Workspace | null>(null);
  const [confirmText, setConfirmText] = useState("");

  const now = useNow();
  const [filter, setFilter] = useState<"all" | "live" | "attention">("all");

  const needsAttention = (w: Workspace) => {
    const status = statusOf(w.lastCheckAt, now);
    return status === "stale" || status === "idle" || w.projectCount === 0 || w.promptsLeft === 0;
  };
  const isLive = (w: Workspace) => statusOf(w.lastCheckAt, now) === "live";

  const filters = [
    { key: "all" as const, label: "All", count: workspaces.length },
    { key: "live" as const, label: "Live", count: workspaces.filter(isLive).length },
    { key: "attention" as const, label: "Needs attention", count: workspaces.filter(needsAttention).length },
  ];

  const filtered = workspaces
    .filter((w) => w.name.toLowerCase().includes(query.trim().toLowerCase()))
    .filter((w) => filter === "all" || (filter === "live" ? isLive(w) : needsAttention(w)))
    .sort((a, b) => a.name.localeCompare(b.name));

  const newWorkspaceDisabled = atFreePlanLimit;
  const tracked = new Set<EngineId>();
  for (const ws of workspaces) for (const id of ws.engineIds) if (isEngineId(id)) tracked.add(id);

  function openCreate() {
    if (newWorkspaceDisabled) return;
    setCreateStep("details");
    setCreating(true);
  }

  function openHowItWorks() {
    setCreateStep("intro");
    setIntroSeen(true);
    setCreating(true);
  }

  function closeCreate() {
    setCreating(false);
    setNewName("");
  }

  function closeDelete() {
    setDeleteTarget(null);
    setConfirmText("");
  }

  return (
    <div id="top" className="app-atmosphere workspace-ui relative min-h-screen overflow-x-clip">
      <div aria-hidden className="pointer-events-none fixed inset-0">
        <span className="absolute inset-0 bg-line-grid opacity-[0.04] [mask-image:linear-gradient(to_bottom,black,transparent_78%)]" />
        <span className="animate-workspace-light absolute -top-40 -left-32 h-[34rem] w-[34rem] rounded-full bg-engine-gemini/8 blur-[110px]" />
        <span className="animate-workspace-light-reverse absolute top-[28%] -right-44 h-[30rem] w-[30rem] rounded-full bg-chart-positive/8 blur-[120px]" />
        <span className="absolute top-24 left-1/2 h-px w-[65vw] -translate-x-1/2 bg-gradient-to-r from-transparent via-line to-transparent" />
      </div>
      <LightHeader userEmail={userEmail} maxWidth="max-w-6xl" />

      <main className="relative z-10 mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6 sm:pt-10">
        {error && (
          <div className="mb-6">
            <ErrorBanner message={error} />
          </div>
        )}

        {workspaces.length > 0 && (
          <>
            <GreetingBar name={shortFirstName(userName ?? userEmail)} now={now} tracked={tracked} />

            <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="min-w-0 space-y-6">
                <NextUpCard workspaces={workspaces} now={now} />

                <section aria-labelledby="workspaces-title" className="animate-rise-in overflow-hidden rounded-[24px] border border-line bg-paper shadow-[0_30px_60px_-48px_rgba(23,26,31,0.45)]" style={{ animationDelay: "120ms" }}>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 id="workspaces-title" className="mr-1 text-[16px] font-bold tracking-[-0.02em] text-text">
                        Workspaces
                      </h2>
                      <div className="inline-flex rounded-full bg-canvas p-0.5">
                        {filters.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setFilter(item.key)}
                            aria-pressed={filter === item.key}
                            className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                              filter === item.key ? "bg-paper text-text shadow-[0_1px_3px_rgba(23,26,31,0.12)] ring-1 ring-line" : "text-text-muted hover:text-text"
                            }`}
                          >
                            {item.label}
                            <span className="tabular-nums opacity-60">{item.count}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                      {workspaces.length > 3 && (
                        <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
                          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
                          <input
                            type="text"
                            placeholder="Search"
                            aria-label="Search workspaces"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            className="h-8 w-full rounded-lg border border-line bg-paper pr-3 pl-8 text-[13px] text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none"
                          />
                        </div>
                      )}
                      {newWorkspaceDisabled ? (
                        <Link href="/billing#plans" title="Your plan's workspaces are all in use" className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-line px-3 text-[12.5px] font-medium text-text-muted transition-colors hover:border-text-faint hover:text-text">
                          <Plus className="h-3.5 w-3.5" />
                          Upgrade for more
                        </Link>
                      ) : (
                        <button type="button" onClick={openCreate} className="group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-text px-3 text-[12.5px] font-semibold text-paper transition-opacity hover:opacity-90">
                          <Plus className="h-3.5 w-3.5 transition-transform group-hover:rotate-90" />
                          New workspace
                        </button>
                      )}
                    </div>
                  </div>

                  {filtered.length > 0 ? (
                    <ul className="divide-y divide-line">
                      {filtered.map((ws, i) => (
                        <WorkspaceRow key={ws.id} ws={ws} now={now} index={i} onDelete={() => setDeleteTarget(ws)} accountPlan={account?.plan ?? null} />
                      ))}
                    </ul>
                  ) : (
                    <div className="px-6 py-10 text-center">
                      <p className="text-sm font-medium text-text">
                        {query.trim() ? <>No workspaces match &quot;{query}&quot;.</> : filter === "attention" ? "All clear. Nothing needs attention." : "No live workspaces right now."}
                      </p>
                      <button
                        type="button"
                        onClick={() => { setQuery(""); setFilter("all"); }}
                        className="mt-2 text-sm font-medium text-text-muted underline decoration-line underline-offset-4 hover:text-text"
                      >
                        Show all workspaces
                      </button>
                    </div>
                  )}
                </section>
              </div>

              <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
                {account && <PlanPanel account={account} now={now} />}
                <BuyerQuestionStream className="bg-paper/80" />
                <Shortcuts onHowItWorks={openHowItWorks} />
              </aside>
            </div>
          </>
        )}
      </main>

      <Modal
        open={creating}
        onClose={closeCreate}
        maxWidth={createStep === "intro" ? "max-w-4xl" : "max-w-lg"}
        overlayClassName="modal-signal-overlay backdrop-blur-[8px]"
      >
        {createStep === "intro" ? (
          <WorkspaceIntro
            key="intro"
            hasWorkspace={workspaces.length > 0}
            onClose={closeCreate}
            onContinue={() => (atFreePlanLimit ? closeCreate() : setCreateStep("details"))}
          />
        ) : (
          <CreateWorkspaceDetails
            key="details"
            action={createOrg}
            name={newName}
            setName={setNewName}
            onClose={closeCreate}
            onBack={introSeen ? () => setCreateStep("intro") : undefined}
          />
        )}
      </Modal>

      <Modal open={deleteTarget !== null} onClose={closeDelete}>
        {deleteTarget && (
          <>
            <div className="border-b border-line px-4 sm:px-6 py-5">
              <h2 className="text-lg font-semibold text-red">Delete &quot;{deleteTarget.name.trim()}&quot;?</h2>
              <p className="mt-1 text-sm leading-relaxed text-text-muted">
                This permanently deletes the workspace and every brand, competitor, prompt, and check
                result under it - {deleteTarget.projectCount} brand
                {deleteTarget.projectCount === 1 ? "" : "s"} in total. This can&apos;t be undone.
              </p>
            </div>

            <form action={deleteOrg.bind(null, deleteTarget.id)}>
              {deleteTarget.plan !== "trial" && (
                <p className="mx-4 mt-4 rounded-xl border border-line bg-canvas p-4 text-sm leading-relaxed text-text-muted sm:mx-6">
                  Your <span className="font-medium capitalize text-text">{deleteTarget.plan}</span> plan and credits belong to your account, not this workspace, so they stay with you.
                </p>
              )}
              <ModalRow label="Confirm" helper={`Type "${deleteTarget.name.trim()}" to confirm.`}>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={deleteTarget.name.trim()}
                  autoFocus
                  className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-text placeholder:text-text-faint focus:border-signal focus:outline-none"
                />
              </ModalRow>

              <DeleteWorkspaceActions
                disabled={confirmText.trim() !== deleteTarget.name.trim()}
                onCancel={closeDelete}
              />
            </form>
          </>
        )}
      </Modal>
    </div>
  );
}
