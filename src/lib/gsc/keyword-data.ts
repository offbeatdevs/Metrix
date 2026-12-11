import type { SupabaseClient } from "@supabase/supabase-js";
import { addWeeks, buildKeywordReport, latestFinishedWeek, rangeWeeks, type KeywordRange, type KeywordReport, type KeywordSummary, type TrendWeek } from "@/lib/gsc/keywords";

// Reads the Keywords page data through the summary functions in migration 0095. The caller passes the
// signed-in member's client, so row level security decides what can be read.

/** Keywords listed on the page: pinned ones first, then the top ones by clicks. */
export const KEYWORD_TABLE_LIMIT = 1000;

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;

export type KeywordPageData = { report: KeywordReport; newestWeek: string | null; pinnedCount: number };

export async function loadKeywordReport(db: SupabaseClient, projectId: string, range: KeywordRange, now = new Date()): Promise<KeywordPageData> {
  const weeks = rangeWeeks(range);
  const [{ data: newest }, { count: pinnedCount }] = await Promise.all([
    db.from("gsc_keyword_weeks").select("week_start").eq("project_id", projectId).order("week_start", { ascending: false }).limit(1).maybeSingle(),
    db.from("gsc_tracked_keywords").select("query", { count: "exact", head: true }).eq("project_id", projectId),
  ]);
  const newestWeek = (newest?.week_start as string | undefined) ?? null;
  // End on the newest stored week, so a sync that is a week behind doesn't show an empty last point.
  const finished = latestFinishedWeek(now);
  const last = newestWeek && newestWeek < finished ? newestWeek : finished;
  const curFrom = addWeeks(last, -weeks + 1);
  const prevFrom = addWeeks(last, -2 * weeks + 1);

  const [summary, trend] = await Promise.all([
    db.rpc("gsc_keyword_summary", { p_project: projectId, p_prev_from: prevFrom, p_cur_from: curFrom, p_cur_to: last, p_limit: KEYWORD_TABLE_LIMIT }).range(0, KEYWORD_TABLE_LIMIT - 1),
    db.rpc("gsc_keyword_trend", { p_project: projectId, p_from: prevFrom, p_to: last }),
  ]);
  if (summary.error) throw new Error(`Could not load keywords: ${summary.error.message}`);
  if (trend.error) throw new Error(`Could not load keyword trend: ${trend.error.message}`);

  const summaries: KeywordSummary[] = ((summary.data ?? []) as Record<string, unknown>[]).map((r) => ({
    query: String(r.query ?? ""),
    pinned: Boolean(r.pinned),
    cur: { clicks: num(r.cur_clicks), impressions: num(r.cur_impressions), positionSum: num(r.cur_position_sum) },
    prev: { clicks: num(r.prev_clicks), impressions: num(r.prev_impressions), positionSum: num(r.prev_position_sum) },
    weeklyClicks: (r.weekly_clicks as Record<string, number> | null) ?? {},
  }));
  const trendRows: TrendWeek[] = ((trend.data ?? []) as Record<string, unknown>[]).map((r) => ({
    week: String(r.week_start).slice(0, 10),
    clicks: num(r.clicks),
    impressions: num(r.impressions),
    positionSum: num(r.position_sum),
  }));

  return { report: buildKeywordReport(summaries, trendRows, last, weeks), newestWeek, pinnedCount: pinnedCount ?? 0 };
}
