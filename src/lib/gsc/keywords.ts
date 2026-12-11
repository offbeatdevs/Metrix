// Keyword maths for the Keywords page. Pure and browser-safe: the server fetches weekly rows from
// Search Console (src/server/gsc/keywords.ts), the database sums them per window (gsc_keyword_summary,
// gsc_keyword_trend in migration 0095) and everything here turns those sums into totals, trends and
// per-keyword changes.
//
// Weeks start on Monday (UTC). Position is Google's average position, so combining weeks or keywords
// weights it by impressions, the same way Search Console does; a plain average would let a keyword
// with 3 impressions move the number as much as one with 3,000.

export type KeywordWeek = { week: string; query: string; clicks: number; impressions: number; position: number };

/** Keywords fetched per week (Search Console's top set by clicks), on top of any pinned ones. */
export const GSC_KEYWORDS_PER_WEEK = 1000;
/** Weeks loaded on first sync: about 16 months, Google's own retention. */
export const GSC_BACKFILL_WEEKS = 69;
/** Recent weeks re-fetched on every sync, because Google revises the last few days. */
export const GSC_REFRESH_WEEKS = 3;
/** Search Console data lags about two to three days. */
export const GSC_LAG_DAYS = 3;

export const KEYWORD_RANGES = [
  { value: "4w", label: "4 weeks", weeks: 4 },
  { value: "12w", label: "12 weeks", weeks: 12 },
  { value: "26w", label: "6 months", weeks: 26 },
  { value: "69w", label: "16 months", weeks: GSC_BACKFILL_WEEKS },
] as const;
export type KeywordRange = (typeof KEYWORD_RANGES)[number]["value"];

export function parseKeywordRange(raw: string | undefined | null): KeywordRange {
  return KEYWORD_RANGES.some((r) => r.value === raw) ? (raw as KeywordRange) : "4w";
}

export const rangeWeeks = (range: KeywordRange) => KEYWORD_RANGES.find((r) => r.value === range)!.weeks;

/** Pinned keywords allowed per brand, by plan. */
export const KEYWORD_PIN_LIMITS: Record<string, number> = { trial: 50, starter: 50, pro: 200, advanced: 500, agency: 1000 };
export const pinLimitFor = (plan: string | null | undefined) => KEYWORD_PIN_LIMITS[plan ?? ""] ?? KEYWORD_PIN_LIMITS.trial;

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The Monday (UTC) of the week containing `date`. */
export function weekStartOf(date: Date | string): string {
  const d = typeof date === "string" ? new Date(`${date}T00:00:00Z`) : date;
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const sinceMonday = (new Date(midnight).getUTCDay() + 6) % 7;
  return iso(midnight - sinceMonday * DAY);
}

export const addWeeks = (week: string, n: number) => iso(new Date(`${week}T00:00:00Z`).getTime() + n * 7 * DAY);
export const weekEnd = (week: string) => iso(new Date(`${week}T00:00:00Z`).getTime() + 6 * DAY);

/** The newest week whose data Google has finished: its Sunday is at least GSC_LAG_DAYS ago. */
export function latestFinishedWeek(now: Date): string {
  const cutoff = iso(now.getTime() - GSC_LAG_DAYS * DAY);
  const thisWeek = weekStartOf(cutoff);
  return weekEnd(thisWeek) <= cutoff ? thisWeek : addWeeks(thisWeek, -1);
}

/** `count` consecutive weeks ending with `last`, oldest first. */
export function weeksEnding(last: string, count: number): string[] {
  return Array.from({ length: Math.max(0, count) }, (_, i) => addWeeks(last, i - count + 1));
}

export type Totals = { clicks: number; impressions: number; ctr: number; position: number };

/** Percentage change, rounded; null when there is nothing to compare against. */
export function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export type KeywordStatus = "new" | "lost" | "up" | "down" | "flat";

export type KeywordRow = {
  query: string;
  current: Totals;
  previous: Totals | null;
  /** Places gained (positive = moved up the results). Null without a previous position. */
  positionGain: number | null;
  clicksChange: number | null;
  status: KeywordStatus;
  /** Clicks per week across the current range, oldest first. */
  series: number[];
  pinned: boolean;
};

/** A move smaller than this is noise in an average position. */
const FLAT_POSITIONS = 0.5;

function statusOf(current: Totals, previous: Totals | null): KeywordStatus {
  if (!previous) return "flat";
  if (current.impressions > 0 && previous.impressions === 0) return "new";
  if (current.impressions === 0 && previous.impressions > 0) return "lost";
  if (previous.impressions === 0) return "flat";
  const gain = previous.position - current.position;
  if (gain >= FLAT_POSITIONS) return "up";
  if (gain <= -FLAT_POSITIONS) return "down";
  return "flat";
}

/** Sums for one window. `positionSum` is position x impressions, added up. */
export type WindowSums = { clicks: number; impressions: number; positionSum: number };

export function totalsFromSums(s: WindowSums): Totals {
  return {
    clicks: s.clicks,
    impressions: s.impressions,
    ctr: s.impressions > 0 ? s.clicks / s.impressions : 0,
    position: s.impressions > 0 ? Math.round((s.positionSum / s.impressions) * 10) / 10 : 0,
  };
}

/** One keyword as the gsc_keyword_summary function returns it. */
export type KeywordSummary = { query: string; pinned: boolean; cur: WindowSums; prev: WindowSums; weeklyClicks: Record<string, number> };
/** One week as the gsc_keyword_trend function returns it. */
export type TrendWeek = { week: string } & WindowSums;

export type KeywordReport = {
  weeks: string[];
  /** True when the previous window has any data, so changes mean something. */
  comparable: boolean;
  current: Totals;
  previous: Totals | null;
  trend: ({ week: string } & Totals)[];
  keywords: KeywordRow[];
};

const sumWindows = (rows: WindowSums[]): WindowSums =>
  rows.reduce((a, r) => ({ clicks: a.clicks + r.clicks, impressions: a.impressions + r.impressions, positionSum: a.positionSum + r.positionSum }), { clicks: 0, impressions: 0, positionSum: 0 });

/**
 * Builds the page. `last` is the newest week to show; the current window is the `weeks` weeks ending
 * there and the previous window is the same length right before it. `trend` covers both windows.
 */
export function buildKeywordReport(summaries: KeywordSummary[], trend: TrendWeek[], last: string, weeks: number): KeywordReport {
  const current = weeksEnding(last, weeks);
  const curSet = new Set(current);
  const prevFrom = addWeeks(last, -2 * weeks + 1);
  const curTrend = trend.filter((t) => curSet.has(t.week));
  const prevTrend = trend.filter((t) => t.week >= prevFrom && t.week < current[0] && t.impressions + t.clicks > 0);
  const comparable = prevTrend.length > 0;
  const byWeek = new Map(curTrend.map((t) => [t.week, t]));

  const keywords: KeywordRow[] = summaries.map((k) => {
    const c = totalsFromSums(k.cur);
    const p = comparable ? totalsFromSums(k.prev) : null;
    return {
      query: k.query,
      current: c,
      previous: p,
      positionGain: p && p.impressions > 0 && c.impressions > 0 ? Math.round((p.position - c.position) * 10) / 10 : null,
      clicksChange: p ? pctChange(c.clicks, p.clicks) : null,
      status: statusOf(c, p),
      series: current.map((w) => Number(k.weeklyClicks[w] ?? 0)),
      pinned: k.pinned,
    };
  });

  return {
    weeks: current,
    comparable,
    current: totalsFromSums(sumWindows(curTrend)),
    previous: comparable ? totalsFromSums(sumWindows(prevTrend)) : null,
    trend: current.map((w) => ({ week: w, ...totalsFromSums(byWeek.get(w) ?? { clicks: 0, impressions: 0, positionSum: 0 }) })),
    keywords,
  };
}

export type KeywordSort = "clicks" | "impressions" | "ctr" | "position" | "change";
export const KEYWORD_SORTS: { value: KeywordSort; label: string }[] = [
  { value: "clicks", label: "Clicks" },
  { value: "impressions", label: "Impressions" },
  { value: "ctr", label: "CTR" },
  { value: "position", label: "Position" },
  { value: "change", label: "Position change" },
];

export function parseKeywordSort(raw: string | undefined | null): KeywordSort {
  return KEYWORD_SORTS.some((s) => s.value === raw) ? (raw as KeywordSort) : "clicks";
}

export type KeywordFilter = "all" | "pinned" | "up" | "down" | "new" | "lost";
export const KEYWORD_FILTERS: { value: KeywordFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pinned", label: "Pinned" },
  { value: "up", label: "Moving up" },
  { value: "down", label: "Moving down" },
  { value: "new", label: "New" },
  { value: "lost", label: "Lost" },
];

export function parseKeywordFilter(raw: string | undefined | null): KeywordFilter {
  return KEYWORD_FILTERS.some((f) => f.value === raw) ? (raw as KeywordFilter) : "all";
}

/** Search, filter and sort for the table. Pinned keywords stay on top within the chosen order. */
export function selectKeywords(rows: KeywordRow[], opts: { search?: string; filter?: KeywordFilter; sort?: KeywordSort }): KeywordRow[] {
  const needle = opts.search?.trim().toLowerCase() ?? "";
  const filter = opts.filter ?? "all";
  const out = rows.filter((r) => {
    if (needle && !r.query.toLowerCase().includes(needle)) return false;
    if (filter === "pinned") return r.pinned;
    if (filter !== "all") return r.status === filter;
    return true;
  });
  // Keywords with no impressions have no position; they sort last rather than as "position 0".
  const pos = (r: KeywordRow) => (r.current.impressions > 0 ? r.current.position : Number.POSITIVE_INFINITY);
  const by: Record<KeywordSort, (a: KeywordRow, b: KeywordRow) => number> = {
    clicks: (a, b) => b.current.clicks - a.current.clicks,
    impressions: (a, b) => b.current.impressions - a.current.impressions,
    ctr: (a, b) => b.current.ctr - a.current.ctr,
    position: (a, b) => pos(a) - pos(b),
    change: (a, b) => (b.positionGain ?? Number.NEGATIVE_INFINITY) - (a.positionGain ?? Number.NEGATIVE_INFINITY),
  };
  const cmp = by[opts.sort ?? "clicks"];
  return out.sort((a, b) => Number(b.pinned) - Number(a.pinned) || cmp(a, b) || a.query.localeCompare(b.query));
}

/** Escapes a keyword for an RE2 pattern (Search Console's regex filter). */
const escapeRe2 = (s: string) => s.replace(/[\\^$.|?*+()[\]{}]/g, "\\$&");

/** Search Console caps a regex filter at 4,096 characters. */
const REGEX_MAX = 4000;

/** Exact-match regexes covering every keyword, split so none exceeds Search Console's limit. */
export function exactMatchPatterns(queries: string[]): string[] {
  const out: string[] = [];
  let parts: string[] = [];
  let len = 0;
  const flush = () => {
    if (parts.length) out.push(`^(?:${parts.join("|")})$`);
    parts = [];
    len = 0;
  };
  for (const q of new Set(queries.map((x) => x.toLowerCase()))) {
    const p = escapeRe2(q);
    if (p.length + 6 > REGEX_MAX) continue;
    if (len + p.length + 1 + 6 > REGEX_MAX) flush();
    parts.push(p);
    len += p.length + 1;
  }
  flush();
  return out;
}
