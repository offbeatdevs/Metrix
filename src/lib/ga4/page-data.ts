import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, buildAnalyticsReport, ga4RangeDays, type AiDay, type AnalyticsReport, type ChannelDay, type Ga4Range, type LandingPage } from "@/lib/ga4/report";

// Reads the Google Analytics page's rows. The caller passes the member's own client, so row level
// security decides what can be read.

const num = (v: unknown) => Number(v ?? 0) || 0;

async function pageAll<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await fetchPage(from, from + 999);
    if (error) throw new Error("Could not load Google Analytics data");
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export type AnalyticsPageData = { report: AnalyticsReport; landingPages: LandingPage[]; newestDay: string | null };

export async function loadAnalyticsPage(db: SupabaseClient, projectId: string, range: Ga4Range): Promise<AnalyticsPageData> {
  const { data: newest } = await db.from("ga4_channel_days").select("day").eq("project_id", projectId).order("day", { ascending: false }).limit(1).maybeSingle();
  const newestDay = (newest?.day as string | undefined) ?? null;
  const days = ga4RangeDays(range);
  const to = newestDay ?? new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const since = addDays(to, -2 * days + 1);

  type Row = Record<string, unknown>;
  const [channelRaw, aiRaw, { data: pageRaw }] = await Promise.all([
    pageAll<Row>((a, b) => db.from("ga4_channel_days").select("day, channel, sessions, engaged_sessions, key_events, revenue").eq("project_id", projectId).gte("day", since).order("day").range(a, b)),
    pageAll<Row>((a, b) => db.from("ga4_ai_days").select("day, source, sessions, engaged_sessions, key_events, revenue").eq("project_id", projectId).gte("day", since).order("day").range(a, b)),
    db.from("ga4_landing_pages").select("landing_page, sessions, key_events, revenue").eq("project_id", projectId).order("sessions", { ascending: false }).limit(50),
  ]);

  const metrics = (r: Row) => ({ sessions: num(r.sessions), engagedSessions: num(r.engaged_sessions), keyEvents: num(r.key_events), revenue: num(r.revenue) });
  const channels: ChannelDay[] = channelRaw.map((r) => ({ day: String(r.day).slice(0, 10), channel: String(r.channel), ...metrics(r) }));
  const ai: AiDay[] = aiRaw.map((r) => ({ day: String(r.day).slice(0, 10), source: String(r.source), ...metrics(r) }));
  const landingPages: LandingPage[] = ((pageRaw ?? []) as Row[]).map((r) => ({ landingPage: String(r.landing_page), sessions: num(r.sessions), keyEvents: num(r.key_events), revenue: num(r.revenue) }));

  return { report: buildAnalyticsReport(channels, ai, to, days), landingPages, newestDay };
}
