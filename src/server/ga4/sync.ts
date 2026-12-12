import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open } from "@/server/security/secret-box";
import { accessTokenFor, ga4Configured, runReport } from "@/server/ga4/oauth";
import { addDays, ga4Date, GA4_AI_SOURCE_REGEX, GA4_BACKFILL_DAYS, GA4_REFRESH_DAYS, latestCompleteDay } from "@/lib/ga4/report";

/**
 * Pulls a brand's GA4 numbers into ga4_channel_days, ga4_ai_days and ga4_landing_pages (migration 0097).
 * First sync loads about 16 months; later syncs re-fetch the last GA4_REFRESH_DAYS days. Uses the
 * service-role client: callers authorise first. Never throws.
 */

type Fetch = typeof fetch;
const METRICS = [{ name: "sessions" }, { name: "engagedSessions" }, { name: "keyEvents" }, { name: "totalRevenue" }];
const CRON_BATCH = 50;

const clean = (s: string, max: number) => s.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, max);
const metricsOf = (m: number[]) => ({
  sessions: Math.max(0, Math.round(m[0] ?? 0)),
  engaged_sessions: Math.max(0, Math.round(m[1] ?? 0)),
  key_events: Math.max(0, Math.round((m[2] ?? 0) * 100) / 100),
  revenue: Math.round((m[3] ?? 0) * 100) / 100,
});

async function replaceRange(db: SupabaseClient, table: "ga4_channel_days" | "ga4_ai_days", projectId: string, start: string, rows: Record<string, unknown>[]) {
  const del = await db.from(table).delete().eq("project_id", projectId).gte("day", start);
  if (del.error) throw new Error(`Could not refresh ${table}`);
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from(table).insert(rows.slice(i, i + 500));
    if (error) throw new Error(`Could not store ${table}`);
  }
}

export type Ga4SyncResult = { ok: true; days: number } | { ok: false; error: string };

export async function syncGa4Connection(db: SupabaseClient, projectId: string, deps: { now?: Date; fetch?: Fetch } = {}): Promise<Ga4SyncResult> {
  const now = deps.now ?? new Date();
  const f = deps.fetch ?? fetch;
  const { data: conn } = await db.from("ga4_connections").select("property_id, refresh_token_enc, backfilled_at").eq("project_id", projectId).maybeSingle();
  if (!conn) return { ok: false, error: "Google Analytics is not connected for this brand." };
  if (!conn.property_id) return { ok: false, error: "Choose which GA4 property to use." };

  const end = latestCompleteDay(now);
  const days = conn.backfilled_at ? GA4_REFRESH_DAYS : GA4_BACKFILL_DAYS;
  const start = addDays(end, -days + 1);
  const property = conn.property_id as string;

  try {
    const access = await accessTokenFor(open(conn.refresh_token_enc as string), f);
    const range = [{ startDate: start, endDate: end }];
    const [channels, ai, pages] = await Promise.all([
      runReport(access, property, { dateRanges: range, dimensions: [{ name: "date" }, { name: "sessionDefaultChannelGroup" }], metrics: METRICS, limit: 100000 }, f),
      runReport(
        access,
        property,
        {
          dateRanges: range,
          dimensions: [{ name: "date" }, { name: "sessionSource" }],
          metrics: METRICS,
          dimensionFilter: { filter: { fieldName: "sessionSource", stringFilter: { matchType: "PARTIAL_REGEXP", value: GA4_AI_SOURCE_REGEX, caseSensitive: false } } },
          limit: 100000,
        },
        f,
      ),
      runReport(
        access,
        property,
        {
          dateRanges: [{ startDate: addDays(end, -27), endDate: end }],
          dimensions: [{ name: "landingPage" }],
          metrics: [{ name: "sessions" }, { name: "keyEvents" }, { name: "totalRevenue" }],
          orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
          limit: 200,
        },
        f,
      ),
    ]);

    const merge = (rows: { day: string; key: string; m: ReturnType<typeof metricsOf> }[], keyName: "channel" | "source") => {
      const map = new Map<string, Record<string, unknown>>();
      for (const r of rows) {
        const id = `${r.day}|${r.key}`;
        const prev = map.get(id) as (ReturnType<typeof metricsOf> & Record<string, unknown>) | undefined;
        if (prev) {
          prev.sessions += r.m.sessions;
          prev.engaged_sessions += r.m.engaged_sessions;
          prev.key_events += r.m.key_events;
          prev.revenue += r.m.revenue;
        } else map.set(id, { project_id: projectId, day: r.day, [keyName]: r.key, ...r.m });
      }
      return [...map.values()];
    };

    const channelRows = merge(
      channels.flatMap((r) => {
        const day = ga4Date(r.dims[0] ?? "");
        return day ? [{ day, key: clean(r.dims[1] || "(not set)", 120), m: metricsOf(r.metrics) }] : [];
      }),
      "channel",
    );
    const aiRows = merge(
      ai.flatMap((r) => {
        const day = ga4Date(r.dims[0] ?? "");
        return day ? [{ day, key: clean(r.dims[1] || "(not set)", 200).toLowerCase(), m: metricsOf(r.metrics) }] : [];
      }),
      "source",
    );

    await replaceRange(db, "ga4_channel_days", projectId, start, channelRows);
    await replaceRange(db, "ga4_ai_days", projectId, start, aiRows);

    const pageRows = pages
      .map((r) => ({
        project_id: projectId,
        landing_page: clean(r.dims[0] || "(not set)", 500),
        sessions: Math.max(0, Math.round(r.metrics[0] ?? 0)),
        key_events: Math.max(0, Math.round((r.metrics[1] ?? 0) * 100) / 100),
        revenue: Math.round((r.metrics[2] ?? 0) * 100) / 100,
        period_start: addDays(end, -27),
        period_end: end,
      }))
      .filter((r, i, all) => all.findIndex((x) => x.landing_page === r.landing_page) === i);
    await db.from("ga4_landing_pages").delete().eq("project_id", projectId);
    if (pageRows.length) await db.from("ga4_landing_pages").insert(pageRows);

    await db
      .from("ga4_connections")
      .update({ last_synced_at: now.toISOString(), last_error: null, ...(conn.backfilled_at ? {} : { backfilled_at: now.toISOString() }) })
      .eq("project_id", projectId);
    return { ok: true, days };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`GA4 sync for brand ${projectId} failed:`, message);
    const friendly = /invalid_grant/.test(message)
      ? "Google access was removed or expired. Connect Google Analytics again."
      : /\(403/.test(message)
        ? "The connected Google account can no longer read this GA4 property."
        : "Could not read Google Analytics right now. It will be tried again.";
    await db.from("ga4_connections").update({ last_error: friendly }).eq("project_id", projectId);
    return { ok: false, error: friendly };
  }
}

/** Removes a brand's GA4 numbers, e.g. when it switches property or disconnects. */
export async function clearGa4Data(db: SupabaseClient, projectId: string): Promise<void> {
  await Promise.all([
    db.from("ga4_channel_days").delete().eq("project_id", projectId),
    db.from("ga4_ai_days").delete().eq("project_id", projectId),
    db.from("ga4_landing_pages").delete().eq("project_id", projectId),
  ]);
}

/** Daily cron: refreshes every connected brand (the last week, or the full backfill if it never ran). */
export async function syncDueGa4Connections(db: SupabaseClient, now = new Date()): Promise<{ synced: number; failed: number; skipped: boolean }> {
  if (!ga4Configured()) return { synced: 0, failed: 0, skipped: true };
  const { data: conns } = await db.from("ga4_connections").select("project_id, last_synced_at").not("property_id", "is", null).order("last_synced_at", { ascending: true, nullsFirst: true }).limit(CRON_BATCH);
  let synced = 0;
  let failed = 0;
  const today = now.toISOString().slice(0, 10);
  for (const c of conns ?? []) {
    if ((c.last_synced_at as string | null)?.slice(0, 10) === today) continue;
    const r = await syncGa4Connection(db, c.project_id as string, { now });
    if (r.ok) synced++;
    else failed++;
  }
  return { synced, failed, skipped: false };
}
