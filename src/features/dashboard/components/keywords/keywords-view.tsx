"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MousePointerClick, Eye, Percent, ListOrdered, Pin, PinOff, Search } from "lucide-react";
import { pinKeyword, unpinKeyword } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/keywords/actions";
import { Card, EmptyState, ErrorBanner, Segmented, StatCard, SuccessBanner } from "@/components/ui/app-kit";
import { LineChart } from "@/components/charts/line-chart";
import { Sparkline } from "@/components/charts/sparkline";
import { DeltaChip, secondaryButtonClass } from "@/features/dashboard/components/metric-bits";
import { PageHeader } from "@/features/dashboard/components/insight-bits";
import type { KeywordPageData } from "@/lib/gsc/keyword-data";
import {
  KEYWORD_FILTERS,
  KEYWORD_RANGES,
  KEYWORD_SORTS,
  pctChange,
  selectKeywords,
  type KeywordFilter,
  type KeywordRange,
  type KeywordRow,
  type KeywordSort,
} from "@/lib/gsc/keywords";

export type KeywordsState =
  | { kind: "not_connected"; configured: boolean; hasSnapshot: boolean; connected: boolean }
  | ({ kind: "connected"; siteUrl: string; lastError: string | null; loading: boolean; pinLimit: number } & KeywordPageData);

const fmt = new Intl.NumberFormat("en-IN");
const PAGE = 50;

/** Outcome of the Search Console connect flow, passed back as ?gsc=. */
const CONNECT_STATUS: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Search Console is connected. 16 months of keyword history is loading; refresh in a minute." },
  choose_site: { ok: true, text: "Connected. Choose which Search Console property belongs to this brand." },
  no_sites: { ok: false, text: "That Google account can't see any Search Console properties. Connect with an account that has access to the brand's site." },
  sync_failed: { ok: false, text: "Connected, but the first sync failed. It will be tried again." },
  denied: { ok: false, text: "Search Console access wasn't granted, so nothing was connected." },
  not_admin: { ok: false, text: "Only workspace owners and admins can connect Search Console." },
  unavailable: { ok: false, text: "Search Console connection isn't set up on this server yet." },
  error: { ok: false, text: "Something went wrong while connecting. Please try again." },
};

const STATUS_LABEL: Record<KeywordRow["status"], string | null> = { new: "New", lost: "Lost", up: null, down: null, flat: null };

function niceMax(max: number): number {
  if (max <= 0) return 10;
  const step = 10 ** Math.floor(Math.log10(max));
  return Math.ceil(max / step) * step;
}

function NotConnected({ orgId, projectId, state }: { orgId: string; projectId: string; state: Extract<KeywordsState, { kind: "not_connected" }> }) {
  const description = state.connected
    ? "Choose which Search Console property this brand uses, then keyword history loads here."
    : state.hasSnapshot
      ? "You uploaded a Search Console export, which is a single snapshot. Connect Search Console to see 16 months of keyword history and weekly changes."
      : "Connect Google Search Console to see the keywords people use to find you on Google, with 16 months of history.";
  return (
    <Card className="p-4 sm:p-6">
      <EmptyState title={state.connected ? "Pick a Search Console property" : "Connect Search Console"} description={description}>
        {state.connected ? (
          <Link href={`/orgs/${orgId}/projects/${projectId}/prompts/new?tab=gsc`} className={secondaryButtonClass}>
            Choose property
          </Link>
        ) : state.configured ? (
          <a href={`/api/gsc/connect?orgId=${orgId}&projectId=${projectId}&from=keywords`} className="inline-flex h-9 items-center rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90">
            Connect Search Console
          </a>
        ) : (
          <p className="text-xs text-text-faint">Search Console connection isn&apos;t available on this server yet.</p>
        )}
      </EmptyState>
    </Card>
  );
}

function PinButton({ orgId, projectId, row, onError }: { orgId: string; projectId: string; row: KeywordRow; onError: (e: string | null) => void }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const Icon = row.pinned ? PinOff : Pin;
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={row.pinned ? `Unpin ${row.query}` : `Pin ${row.query}`}
      title={row.pinned ? "Unpin" : "Pin: always keep this keyword's history"}
      onClick={() =>
        start(async () => {
          onError(null);
          const res = await (row.pinned ? unpinKeyword : pinKeyword)(orgId, projectId, row.query);
          if (!res.ok) onError(res.error);
          else router.refresh();
        })
      }
      className={`grid h-7 w-7 place-items-center rounded-md transition-colors hover:bg-canvas disabled:opacity-50 ${row.pinned ? "text-signal-strong" : "text-text-faint"}`}
    >
      <Icon className="h-3.5 w-3.5" />
    </button>
  );
}

function PositionCell({ row }: { row: KeywordRow }) {
  if (row.current.impressions === 0) return <span className="text-text-faint">-</span>;
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <span className="font-mono tabular-nums">{row.current.position.toFixed(1)}</span>
      <DeltaChip value={row.positionGain} suffix="" variant="text" />
    </span>
  );
}

function KeywordTable({ orgId, projectId, rows, comparable }: { orgId: string; projectId: string; rows: KeywordRow[]; comparable: boolean }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<KeywordFilter>("all");
  const [sort, setSort] = useState<KeywordSort>("clicks");
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);
  const visible = useMemo(() => selectKeywords(rows, { search, filter, sort }), [rows, search, filter, sort]);
  const filters = comparable ? KEYWORD_FILTERS : KEYWORD_FILTERS.filter((f) => f.value === "all" || f.value === "pinned");

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative min-w-0 flex-1 sm:max-w-xs">
          <span className="sr-only">Search keywords</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setShown(PAGE);
            }}
            placeholder="Search keywords"
            className="h-9 w-full rounded-lg border border-line bg-paper pr-3 pl-8 text-sm text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Show"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value as KeywordFilter);
              setShown(PAGE);
            }}
            className="h-9 rounded-lg border border-line bg-paper px-2.5 text-sm text-text"
          >
            {filters.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as KeywordSort)} className="h-9 rounded-lg border border-line bg-paper px-2.5 text-sm text-text">
            {KEYWORD_SORTS.filter((s) => comparable || s.value !== "change").map((s) => (
              <option key={s.value} value={s.value}>
                Sort: {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorBanner message={error} />
        </div>
      )}

      {visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-text-muted">No keywords match.</p>
      ) : (
        <div className="mt-4 -mx-4 overflow-x-auto sm:-mx-5">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] font-semibold tracking-wide text-text-muted uppercase">
                <th className="w-10 py-2 pl-4 sm:pl-5" aria-label="Pin" />
                <th className="py-2 pr-3">Keyword</th>
                <th className="py-2 pr-3 text-right">Clicks</th>
                <th className="py-2 pr-3 text-right">Impressions</th>
                <th className="py-2 pr-3 text-right">CTR</th>
                <th className="py-2 pr-3 text-right">Position</th>
                <th className="hidden py-2 pr-4 text-right sm:table-cell sm:pr-5">Clicks trend</th>
              </tr>
            </thead>
            <tbody>
              {visible.slice(0, shown).map((r) => (
                <tr key={r.query} className="border-b border-line/60 last:border-0 hover:bg-canvas/50">
                  <td className="py-2 pl-4 sm:pl-5">
                    <PinButton orgId={orgId} projectId={projectId} row={r} onError={setError} />
                  </td>
                  <td className="max-w-[320px] py-2 pr-3">
                    <span className="block truncate text-text" title={r.query}>
                      {r.query}
                    </span>
                    {STATUS_LABEL[r.status] && (
                      <span className={`mt-0.5 inline-block rounded px-1.5 text-[10px] font-semibold uppercase ${r.status === "new" ? "bg-signal-wash text-signal-strong" : "bg-chart-negative/10 text-chart-negative"}`}>
                        {STATUS_LABEL[r.status]}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right">
                    <span className="font-mono tabular-nums">{fmt.format(r.current.clicks)}</span>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmt.format(r.current.impressions)}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{r.current.impressions > 0 ? `${(r.current.ctr * 100).toFixed(1)}%` : "-"}</td>
                  <td className="py-2 pr-3 text-right">
                    <PositionCell row={r} />
                  </td>
                  <td className="hidden py-2 pr-4 sm:table-cell sm:pr-5">
                    <div className="ml-auto w-24">
                      <Sparkline values={r.series} color="var(--color-text-muted)" height={24} maxPoints={12} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-text-faint">
        <span>
          Showing {fmt.format(Math.min(shown, visible.length))} of {fmt.format(visible.length)} keywords
        </span>
        {shown < visible.length && (
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className={secondaryButtonClass}>
            Show more
          </button>
        )}
      </div>
    </Card>
  );
}

export function KeywordsView({ orgId, projectId, range, state, status = null }: { orgId: string; projectId: string; range: KeywordRange; state: KeywordsState; status?: string | null }) {
  const router = useRouter();
  const base = `/orgs/${orgId}/projects/${projectId}/keywords`;
  const notice = status ? CONNECT_STATUS[status] : undefined;
  const header = (
    <>
    <PageHeader title="Keywords" subtitle="What people search on Google to find you, from your Search Console data.">
      {state.kind === "connected" && (
        <Segmented
          options={KEYWORD_RANGES.map((r) => ({ value: r.value, label: r.label }))}
          value={range}
          onChange={(v) => router.push(v === "4w" ? base : `${base}?range=${v}`, { scroll: false })}
        />
      )}
    </PageHeader>
    {notice && (notice.ok ? <SuccessBanner message={notice.text} /> : <ErrorBanner message={notice.text} />)}
    </>
  );

  if (state.kind === "not_connected") {
    return (
      <div className="space-y-5">
        {header}
        <NotConnected orgId={orgId} projectId={projectId} state={state} />
      </div>
    );
  }

  const { report } = state;
  const prev = report.previous;
  const empty = report.keywords.length === 0 && report.current.impressions === 0;
  const caption = report.comparable ? "vs previous period" : undefined;
  const yMax = niceMax(Math.max(...report.trend.map((t) => t.clicks)));
  const pinnedNote = `${state.pinnedCount} of ${state.pinLimit} pinned`;

  return (
    <div className="space-y-5">
      {header}
      <p className="text-xs text-text-faint">
        {state.siteUrl.replace(/^sc-domain:/, "")} · weeks start Monday · {pinnedNote}
      </p>
      {state.lastError && <ErrorBanner message={state.lastError} />}
      {state.loading && (
        <Card className="p-4 text-sm text-text-muted">Loading 16 months of keyword history from Search Console. This takes about a minute; refresh to see more.</Card>
      )}

      {empty ? (
        !state.loading && (
          <Card className="p-4 sm:p-6">
            <EmptyState title="No keyword data for this period" description="Search Console has no clicks or impressions for this property in these weeks. Try a longer range." />
          </Card>
        )
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Clicks" icon={MousePointerClick} value={fmt.format(report.current.clicks)} delta={prev ? (pctChange(report.current.clicks, prev.clicks) ?? undefined) : undefined} deltaCaption={caption} />
            <StatCard label="Impressions" icon={Eye} value={fmt.format(report.current.impressions)} delta={prev ? (pctChange(report.current.impressions, prev.impressions) ?? undefined) : undefined} deltaCaption={caption} />
            <StatCard label="CTR" icon={Percent} value={`${(report.current.ctr * 100).toFixed(1)}%`} delta={prev && prev.ctr > 0 ? (pctChange(report.current.ctr, prev.ctr) ?? undefined) : undefined} deltaCaption={caption} />
            <StatCard
              label="Avg. position"
              icon={ListOrdered}
              value={report.current.position ? report.current.position.toFixed(1) : "-"}
              delta={prev && prev.position > 0 && report.current.position > 0 ? (pctChange(report.current.position, prev.position) ?? undefined) : undefined}
              invertDelta
              deltaCaption={caption}
            />
          </div>

          <Card className="p-4 sm:p-5">
            <p className="text-sm font-semibold text-text">Clicks per week</p>
            <div className="mt-3">
              <LineChart
                dates={report.trend.map((t) => t.week)}
                series={[{ id: "clicks", label: "Clicks", color: "var(--color-signal-strong)", values: report.trend.map((t) => t.clicks), emphasize: true }]}
                height={220}
                yMax={yMax}
                yTicks={[0, yMax / 4, yMax / 2, (3 * yMax) / 4, yMax]}
                valueSuffix=""
              />
            </div>
            <p className="mt-2 text-xs text-text-faint">Totals cover your top 1,000 keywords each week plus pinned ones. Google hides some rare searches, so Search Console&apos;s own total can be higher.</p>
          </Card>

          <KeywordTable orgId={orgId} projectId={projectId} rows={report.keywords} comparable={report.comparable} />
        </>
      )}
    </div>
  );
}
