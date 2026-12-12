"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, LoaderCircle, Plus, Search, TrendingUp } from "lucide-react";
import { addSuggestedPrompts } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/actions";
import { EmptyState } from "@/components/ui/app-kit";
import { PageHeader } from "@/features/dashboard/components/insight-bits";
import { TYPE_LABEL, type Suggestion, type SuggestionType } from "@/lib/insights/fix-next";
import { formatMoney } from "@/lib/revenue/report";
import type { FixNextPageData } from "@/lib/insights/page-data";

const panel = "rounded-[22px] border border-line bg-paper shadow-[0_1px_2px_rgba(23,26,31,0.04),0_20px_40px_-36px_rgba(23,26,31,0.35)]";
const fmt = new Intl.NumberFormat("en-IN");

const PILL: Record<SuggestionType, string> = {
  quick_win: "bg-signal-wash text-signal-strong",
  low_ctr: "bg-amber-wash text-amber",
  falling: "bg-red-wash text-red",
  ai_gap: "bg-engine-gemini/10 text-engine-gemini",
  track_in_ai: "bg-canvas text-text-muted ring-1 ring-line ring-inset",
  rising: "bg-chart-positive/10 text-chart-positive",
};

type FilterKey = "all" | "search" | "ai" | "rising";
const FILTERS: { key: FilterKey; label: string; types: SuggestionType[] | null }[] = [
  { key: "all", label: "Everything", types: null },
  { key: "search", label: "Google fixes", types: ["quick_win", "low_ctr", "falling"] },
  { key: "ai", label: "AI answers", types: ["ai_gap", "track_in_ai"] },
  { key: "rising", label: "Rising", types: ["rising"] },
];

function TrackButton({ orgId, projectId, prompt, category }: { orgId: string; projectId: string; prompt: string; category: string }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  if (done) {
    return (
      <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-chart-positive/10 px-3 text-[12.5px] font-medium text-chart-positive">
        <Check className="h-3.5 w-3.5" />
        Added to your prompts
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await addSuggestedPrompts(orgId, projectId, [{ text: prompt, category }]);
            if (!res.ok) return setError(res.error);
            setDone(true);
            router.refresh();
          })
        }
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-paper px-3 text-[12.5px] font-semibold text-text ring-1 ring-line transition-colors hover:bg-canvas disabled:opacity-60"
      >
        {pending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
        Track in AI
      </button>
      {error && <span className="text-[11.5px] text-red">{error}</span>}
    </span>
  );
}

function SuggestionCard({ s, orgId, projectId, currency, categories }: { s: Suggestion; orgId: string; projectId: string; currency: string | null; categories: Record<string, string> }) {
  const base = `/orgs/${orgId}/projects/${projectId}`;
  return (
    <li className={`${panel} p-5`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${PILL[s.type]}`}>{TYPE_LABEL[s.type]}</span>
        <span className="font-mono text-[11.5px] text-text-faint">
          position {s.position} · {fmt.format(s.impressions)} impressions · {fmt.format(s.clicks)} clicks
        </span>
      </div>
      <h3 className="mt-2.5 text-[15.5px] leading-snug font-semibold tracking-[-0.01em] text-text">{s.title}</h3>
      <p className="mt-1.5 text-[13px] leading-relaxed text-text-muted">{s.why}</p>
      <p className="mt-2.5 rounded-xl bg-canvas/70 px-3.5 py-2.5 text-[13px] leading-relaxed text-text">
        <span className="font-semibold">What to do: </span>
        {s.action}
      </p>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {s.extraClicks !== null && (
            <span className="rounded-full bg-signal-wash px-2.5 py-1 text-[12px] font-medium text-signal-strong" title="Estimated from typical click rates by position">
              {s.type === "falling" ? "Win back" : "Up to"} ~{fmt.format(s.extraClicks)} clicks / 4 weeks
            </span>
          )}
          {s.extraKeyEvents !== null && s.extraKeyEvents >= 0.5 && (
            <span className="rounded-full bg-canvas px-2.5 py-1 text-[12px] text-text-muted ring-1 ring-line ring-inset">~{s.extraKeyEvents} key events</span>
          )}
          {s.extraRevenue !== null && s.extraRevenue > 0 && (
            <span className="rounded-full bg-canvas px-2.5 py-1 text-[12px] text-text-muted ring-1 ring-line ring-inset">~{formatMoney(s.extraRevenue, currency ?? "USD")} revenue</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {s.suggestedPrompt ? (
            <TrackButton orgId={orgId} projectId={projectId} prompt={s.suggestedPrompt} category={categories[s.suggestedPrompt] ?? "informational"} />
          ) : s.type === "ai_gap" ? (
            <Link href={`${base}/prompts`} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold text-text ring-1 ring-line transition-colors hover:bg-canvas">
              Open prompts
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <Link href={`${base}/keywords`} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold text-text ring-1 ring-line transition-colors hover:bg-canvas">
              See keywords
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}

export function FixNextView({ orgId, projectId, brandName, data, categories }: { orgId: string; projectId: string; brandName: string; data: FixNextPageData; categories: Record<string, string> }) {
  const base = `/orgs/${orgId}/projects/${projectId}`;
  const [filter, setFilter] = useState<FilterKey>("all");
  const [shown, setShown] = useState(8);
  const header = <PageHeader title="What to fix next" subtitle={`The few changes most likely to bring ${brandName} more visitors, from your Google and AI data.`} />;

  const ready = data.status === "ready" ? data : null;
  const visible = useMemo(() => {
    if (!ready) return [];
    const types = FILTERS.find((f) => f.key === filter)!.types;
    return ready.result.suggestions.filter((s) => !types || types.includes(s.type));
  }, [ready, filter]);

  if (!ready) {
    const copy: Record<string, { title: string; body: string; cta?: { href: string; label: string } }> = {
      no_gsc: { title: "Connect Search Console to get your list", body: "This page reads your Google keywords. Connect Search Console and we'll show the changes most likely to bring you more visitors.", cta: { href: `${base}/keywords`, label: "Connect Search Console" } },
      no_property: { title: "Choose a Search Console property", body: "Search Console is connected, but no property is chosen for this brand yet.", cta: { href: `${base}/keywords`, label: "Choose a property" } },
      loading: { title: "Loading your keyword history", body: "Search Console history is still loading, which takes about a minute after connecting. Check back shortly." },
      empty: { title: "No keyword data yet", body: "Search Console has no clicks or impressions for this property yet. When it does, your list appears here." },
    };
    const c = copy[data.status];
    return (
      <div>
        {header}
        <section className={`${panel} mt-6 p-4 sm:p-6`}>
          <EmptyState title={c.title} description={c.body}>
            {c.cta && (
              <Link href={c.cta.href} className="inline-flex h-9 items-center rounded-lg bg-signal px-4 text-[13px] font-semibold text-white transition-colors hover:bg-signal-strong">
                {c.cta.label}
              </Link>
            )}
          </EmptyState>
        </section>
      </div>
    );
  }

  const { result } = ready;
  return (
    <div className="space-y-5">
      {header}

      <section className={`${panel} flex flex-wrap items-center justify-between gap-4 px-5 py-4`}>
        <div>
          <p className="text-[13px] text-text-muted">
            <span className="font-display text-[22px] font-bold tracking-[-0.02em] text-text">{result.suggestions.length}</span>{" "}
            {result.suggestions.length === 1 ? "thing" : "things"} worth doing
            {result.totalExtraClicks > 0 && (
              <>
                {" "}
                · up to <span className="font-semibold text-signal-strong">~{fmt.format(result.totalExtraClicks)} more clicks</span> every four weeks
                {result.totalExtraRevenue ? <> (about {formatMoney(result.totalExtraRevenue, ready.currency ?? "USD")} at your current conversion rate)</> : null}
              </>
            )}
          </p>
          <p className="mt-1 text-[11.5px] text-text-faint">
            Estimates use typical click rates by position, not a promise.
            {!ready.ga4Connected && (
              <>
                {" "}
                <Link href={`${base}/analytics`} className="underline decoration-line underline-offset-2 hover:text-text">
                  Connect Google Analytics
                </Link>{" "}
                to see what each fix could be worth.
              </>
            )}
            {!ready.comparable && " Week-over-week changes appear once there are eight weeks of history."}
          </p>
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <div className="inline-flex rounded-full bg-canvas p-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setFilter(f.key);
                  setShown(8);
                }}
                aria-pressed={filter === f.key}
                className={`h-7 rounded-full px-3 text-[12.5px] font-medium transition-colors ${filter === f.key ? "bg-paper text-text shadow-[0_1px_3px_rgba(23,26,31,0.12)] ring-1 ring-line" : "text-text-muted hover:text-text"}`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <section className={`${panel} px-6 py-10 text-center`}>
              <p className="text-[14px] font-semibold text-text">{filter === "all" ? "Nothing needs fixing right now" : "Nothing in this group"}</p>
              <p className="mx-auto mt-1 max-w-md text-[13px] text-text-muted">
                {filter === "all" ? "Your keywords are either small or already doing well. This list refreshes as new Search Console data arrives." : "Try another group above."}
              </p>
            </section>
          ) : (
            <ul className="space-y-3.5">
              {visible.slice(0, shown).map((s) => (
                <SuggestionCard key={s.id} s={s} orgId={orgId} projectId={projectId} currency={ready.currency} categories={categories} />
              ))}
            </ul>
          )}
          {visible.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + 8)} className="h-9 w-full rounded-xl bg-paper text-[13px] font-medium text-text-muted ring-1 ring-line transition-colors hover:bg-canvas hover:text-text">
              Show more ({visible.length - shown} left)
            </button>
          )}
        </div>

        <aside className={`${panel} p-5 lg:sticky lg:top-24`}>
          <p className="flex items-center gap-2 text-[14px] font-semibold text-text">
            <TrendingUp className="h-4 w-4 text-chart-positive" />
            Your winning keywords
          </p>
          <p className="mt-1 text-[12.5px] text-text-muted">Already on the first page and bringing clicks. Protect these.</p>
          {result.winning.length === 0 ? (
            <p className="mt-4 text-[13px] text-text-faint">No keyword is both on page one and bringing clicks yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {result.winning.map((k) => (
                <li key={k.query} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-text" title={k.query}>
                      {k.query}
                    </span>
                    <span className="block text-[11.5px] text-text-faint">
                      position {k.current.position.toFixed(1)}
                      {k.positionGain !== null && k.positionGain !== 0 && (
                        <span className={k.positionGain > 0 ? "text-chart-positive" : "text-red"}>
                          {" "}
                          · {k.positionGain > 0 ? "up" : "down"} {Math.abs(k.positionGain).toFixed(1)}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-mono text-[13px] font-semibold text-text tabular-nums">{fmt.format(k.current.clicks)}</span>
                    <span className="block text-[11px] text-text-faint">clicks</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href={`${base}/keywords`} className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-text-muted transition-colors hover:text-text">
            <Search className="h-3.5 w-3.5" />
            All keywords
            <ArrowRight className="h-3 w-3" />
          </Link>
        </aside>
      </div>

    </div>
  );
}
