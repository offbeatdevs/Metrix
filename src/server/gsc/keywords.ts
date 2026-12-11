import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open } from "@/server/security/secret-box";
import { accessTokenFor, gscConfigured } from "@/server/gsc/oauth";
import { cleanQueryText } from "@/lib/gsc/csv";
import {
  exactMatchPatterns,
  GSC_BACKFILL_WEEKS,
  GSC_KEYWORDS_PER_WEEK,
  GSC_REFRESH_WEEKS,
  latestFinishedWeek,
  weekEnd,
  weeksEnding,
  type KeywordWeek,
} from "@/lib/gsc/keywords";

/**
 * Weekly keyword history from Search Console, stored in gsc_keyword_weeks (migration 0095).
 *
 * First sync for a connection loads GSC_BACKFILL_WEEKS weeks (about 16 months). After that each sync
 * re-fetches the last GSC_REFRESH_WEEKS finished weeks, which also picks up Google's late revisions.
 * Each week is the top GSC_KEYWORDS_PER_WEEK keywords plus every pinned keyword (an exact-match regex
 * filter), so a pinned keyword keeps its history even when it is outside the top set.
 *
 * Uses the service-role client; callers authorise first. Never throws.
 */

type Fetch = typeof fetch;
const TIMEOUT_MS = 20_000;
/** Parallel Search Console requests per brand: well under the 1,200 per minute per-site quota. */
const CONCURRENCY = 4;
/** A backfill that started this recently is assumed to be still running. */
const BACKFILL_LOCK_MS = 15 * 60_000;
/** Brands synced per cron run, so one run stays short. */
const CRON_BATCH = 25;

type ApiRow = { keys?: string[]; clicks?: number; impressions?: number; position?: number };

async function queryWeek(accessToken: string, siteUrl: string, week: string, regex: string | null, f: Fetch): Promise<Omit<KeywordWeek, "week">[]> {
  const body: Record<string, unknown> = { startDate: week, endDate: weekEnd(week), dimensions: ["query"], rowLimit: GSC_KEYWORDS_PER_WEEK, type: "web" };
  if (regex) body.dimensionFilterGroups = [{ filters: [{ dimension: "query", operator: "includingRegex", expression: regex }] }];
  const res = await f(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Search Console query request failed (${res.status})`);
  const j = (await res.json()) as { rows?: ApiRow[] };
  const out: Omit<KeywordWeek, "week">[] = [];
  for (const r of j.rows ?? []) {
    // Stored lowercased so the summary function can join on exact matches.
    const query = cleanQueryText(r.keys?.[0] ?? "").toLowerCase();
    if (!query) continue;
    out.push({
      query,
      clicks: Math.max(0, Math.round(r.clicks ?? 0)),
      impressions: Math.max(0, Math.round(r.impressions ?? 0)),
      position: Math.max(0, Math.round((r.position ?? 0) * 10) / 10),
    });
  }
  return out;
}

/** One week: the top set plus pinned keywords, merged case-insensitively. */
export async function fetchKeywordWeek(accessToken: string, siteUrl: string, week: string, pinned: string[], f: Fetch = fetch): Promise<KeywordWeek[]> {
  const batches = await Promise.all([queryWeek(accessToken, siteUrl, week, null, f), ...exactMatchPatterns(pinned).map((p) => queryWeek(accessToken, siteUrl, week, p, f))]);
  const merged = new Map<string, KeywordWeek>();
  for (const rows of batches) for (const r of rows) if (!merged.has(r.query)) merged.set(r.query, { week, ...r });
  return Array.from(merged.values());
}

/** Replaces one week's rows for the brand. */
async function saveWeek(db: SupabaseClient, projectId: string, week: string, rows: KeywordWeek[]): Promise<void> {
  const del = await db.from("gsc_keyword_weeks").delete().eq("project_id", projectId).eq("week_start", week);
  if (del.error) throw new Error("Could not refresh keyword history");
  const records = rows.map((r) => ({ project_id: projectId, week_start: week, query: r.query, clicks: r.clicks, impressions: r.impressions, position: r.position }));
  for (let i = 0; i < records.length; i += 500) {
    const { error } = await db.from("gsc_keyword_weeks").insert(records.slice(i, i + 500));
    if (error) throw new Error("Could not store keyword history");
  }
}

async function inPool<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await fn(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
}

export type KeywordSyncResult = { ok: true; weeks: number; skipped?: "running" | "up_to_date" } | { ok: false; error: string };

/**
 * Brings one brand's keyword history up to date: a full backfill the first time, the recent weeks after.
 * `force` re-fetches the recent weeks even when the newest finished week is already stored.
 */
export async function syncKeywordHistory(db: SupabaseClient, projectId: string, deps: { now?: Date; fetch?: Fetch; force?: boolean } = {}): Promise<KeywordSyncResult> {
  const now = deps.now ?? new Date();
  const f = deps.fetch ?? fetch;
  const { data: conn } = await db
    .from("gsc_connections")
    .select("site_url, refresh_token_enc, keywords_backfilled_at, keywords_backfill_started_at")
    .eq("project_id", projectId)
    .maybeSingle();
  if (!conn) return { ok: false, error: "Search Console is not connected for this brand." };
  if (!conn.site_url) return { ok: false, error: "Choose which Search Console property to use." };

  const latest = latestFinishedWeek(now);
  const backfill = !conn.keywords_backfilled_at;
  if (backfill && conn.keywords_backfill_started_at && now.getTime() - new Date(conn.keywords_backfill_started_at as string).getTime() < BACKFILL_LOCK_MS) {
    return { ok: true, weeks: 0, skipped: "running" };
  }
  if (!backfill && !deps.force) {
    const { data: newest } = await db.from("gsc_keyword_weeks").select("week_start").eq("project_id", projectId).order("week_start", { ascending: false }).limit(1).maybeSingle();
    if (newest && (newest.week_start as string) >= latest) return { ok: true, weeks: 0, skipped: "up_to_date" };
  }

  const weeks = weeksEnding(latest, backfill ? GSC_BACKFILL_WEEKS : GSC_REFRESH_WEEKS);
  if (backfill) await db.from("gsc_connections").update({ keywords_backfill_started_at: now.toISOString() }).eq("project_id", projectId);

  try {
    const access = await accessTokenFor(open(conn.refresh_token_enc as string), f);
    const { data: pins } = await db.from("gsc_tracked_keywords").select("query").eq("project_id", projectId).limit(2000);
    const pinned = (pins ?? []).map((p) => p.query as string);
    const site = conn.site_url as string;
    // Newest weeks first, so the page has something useful while older weeks are still loading.
    await inPool([...weeks].reverse(), CONCURRENCY, async (week) => saveWeek(db, projectId, week, await fetchKeywordWeek(access, site, week, pinned, f)));
    if (backfill) await db.from("gsc_connections").update({ keywords_backfilled_at: new Date().toISOString(), keywords_backfill_started_at: null }).eq("project_id", projectId);
    return { ok: true, weeks: weeks.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`GSC keyword sync for brand ${projectId} failed:`, message);
    // Let the next attempt start straight away instead of waiting for the lock to expire.
    if (backfill) await db.from("gsc_connections").update({ keywords_backfill_started_at: null }).eq("project_id", projectId);
    const friendly = /invalid_grant/.test(message)
      ? "Google access was removed or expired. Connect Search Console again."
      : "Could not load keyword history right now. It will be tried again.";
    return { ok: false, error: friendly };
  }
}

/** Fetches one pinned keyword's history right away, so it doesn't wait for the next weekly sync. */
export async function backfillPinnedKeyword(db: SupabaseClient, projectId: string, query: string, deps: { now?: Date; fetch?: Fetch } = {}): Promise<void> {
  const now = deps.now ?? new Date();
  const f = deps.fetch ?? fetch;
  const { data: conn } = await db.from("gsc_connections").select("site_url, refresh_token_enc").eq("project_id", projectId).maybeSingle();
  if (!conn?.site_url) return;
  try {
    const access = await accessTokenFor(open(conn.refresh_token_enc as string), f);
    const [pattern] = exactMatchPatterns([query]);
    if (!pattern) return;
    const site = conn.site_url as string;
    await inPool(weeksEnding(latestFinishedWeek(now), GSC_BACKFILL_WEEKS), CONCURRENCY, async (week) => {
      const rows = await queryWeek(access, site, week, pattern, f);
      if (rows.length === 0) return;
      const { error } = await db
        .from("gsc_keyword_weeks")
        .upsert(rows.map((r) => ({ project_id: projectId, week_start: week, ...r })), { onConflict: "project_id,week_start,query" });
      if (error) throw new Error("Could not store keyword history");
    });
  } catch (err) {
    console.error(`GSC pinned keyword backfill for brand ${projectId} failed:`, err instanceof Error ? err.message : err);
  }
}

/** Forgets the stored history, e.g. when the brand switches to a different Search Console property. */
export async function resetKeywordHistory(db: SupabaseClient, projectId: string): Promise<void> {
  await db.from("gsc_keyword_weeks").delete().eq("project_id", projectId);
  await db.from("gsc_connections").update({ keywords_backfilled_at: null, keywords_backfill_started_at: null }).eq("project_id", projectId);
}

/** Daily cron: backfills new connections and adds the latest finished week for the rest. */
export async function syncDueKeywordHistories(db: SupabaseClient, now = new Date()): Promise<{ synced: number; failed: number; skipped: boolean }> {
  if (!gscConfigured()) return { synced: 0, failed: 0, skipped: true };
  const { data: conns } = await db.from("gsc_connections").select("project_id, site_url").not("site_url", "is", null).limit(500);
  let synced = 0;
  let failed = 0;
  for (const c of conns ?? []) {
    if (synced + failed >= CRON_BATCH) break;
    const r = await syncKeywordHistory(db, c.project_id as string, { now });
    if (!r.ok) failed++;
    else if (!r.skipped) synced++;
  }
  return { synced, failed, skipped: false };
}
