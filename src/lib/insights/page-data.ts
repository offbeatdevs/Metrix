import type { SupabaseClient } from "@supabase/supabase-js";
import { loadKeywordReport } from "@/lib/gsc/keyword-data";
import { buildFixNext, type FixNextResult, type Ga4Site, type PromptInput } from "@/lib/insights/fix-next";

// Reads everything the "What to fix next" page needs through the member's own client, so row level
// security decides what can be read.

export type FixNextPageData =
  | { status: "no_gsc" }
  | { status: "no_property" }
  | { status: "loading" }
  | { status: "empty" }
  | { status: "ready"; result: FixNextResult; comparable: boolean; ga4Connected: boolean; currency: string | null; keywordCount: number };

const num = (v: unknown) => Number(v ?? 0) || 0;

export async function loadFixNextPage(db: SupabaseClient, projectId: string, now = new Date()): Promise<FixNextPageData> {
  const { data: conn } = await db.from("gsc_connections").select("site_url, keywords_backfilled_at").eq("project_id", projectId).maybeSingle();
  if (!conn) return { status: "no_gsc" };
  if (!conn.site_url) return { status: "no_property" };

  const since = new Date(now.getTime() - 28 * 86_400_000).toISOString().slice(0, 10);
  const [{ report }, { data: promptRows }, { data: ga4Conn }, { data: ga4Rows }] = await Promise.all([
    loadKeywordReport(db, projectId, "4w", now),
    db.rpc("get_project_prompt_metrics", { target_project_id: projectId, window_days: 90 }),
    db.from("ga4_connections").select("property_id, currency_code").eq("project_id", projectId).maybeSingle(),
    db.from("ga4_channel_days").select("sessions, key_events, revenue").eq("project_id", projectId).gte("day", since).limit(1000),
  ]);

  if (report.keywords.length === 0) return { status: conn.keywords_backfilled_at ? "empty" : "loading" };

  const prompts: PromptInput[] = ((promptRows ?? []) as { prompt_id: string; prompt_text: string; mentions: number; sample_size: number }[]).map((r) => {
    const outOf = num(r.sample_size);
    return { id: r.prompt_id, text: r.prompt_text, outOf, visibility: outOf ? Math.round((num(r.mentions) / outOf) * 100) : null };
  });

  const ga4Connected = Boolean(ga4Conn?.property_id);
  const site: Ga4Site | null = ga4Connected
    ? ((ga4Rows ?? []) as { sessions: number; key_events: number; revenue: number }[]).reduce(
        (a, r) => ({ sessions: a.sessions + num(r.sessions), keyEvents: a.keyEvents + num(r.key_events), revenue: a.revenue + num(r.revenue) }),
        { sessions: 0, keyEvents: 0, revenue: 0 },
      )
    : null;

  return {
    status: "ready",
    result: buildFixNext({ keywords: report.keywords, prompts, site, comparable: report.comparable }),
    comparable: report.comparable,
    ga4Connected,
    currency: (ga4Conn?.currency_code as string | null) ?? null,
    keywordCount: report.keywords.length,
  };
}
