import type { SupabaseClient } from "@supabase/supabase-js";
import { loadKeywordReport } from "@/lib/gsc/keyword-data";
import { loadAnalyticsPage } from "@/lib/ga4/page-data";
import type { Suggestion } from "@/lib/insights/fix-next";
import { loadFixNextPage } from "@/lib/insights/page-data";

// Everything the Search Console, Google Analytics and "what to fix next" pages of the branded report
// need, each null when the brand has nothing connected or no data yet.

export type ReportSearchData = {
  search: {
    periodLabel: string;
    comparable: boolean;
    current: { clicks: number; impressions: number; ctr: number; position: number };
    previous: { clicks: number; impressions: number } | null;
    winning: { query: string; position: number; clicks: number }[];
  } | null;
  traffic: {
    periodLabel: string;
    comparable: boolean;
    sessions: number;
    previousSessions: number;
    engagementRate: number;
    keyEvents: number;
    revenue: number;
    currency: string;
    aiSessions: number;
    aiShare: number;
    assistants: { name: string; sessions: number; keyEvents: number }[];
  } | null;
  fixNext: { items: Suggestion[]; currency: string | null } | null;
};

/** The longest windows we have: weekly Search Console history and daily GA4 rows. */
export async function loadReportSearchData(db: SupabaseClient, projectId: string, windowDays: number): Promise<ReportSearchData> {
  const longer = windowDays >= 90;
  const [fix, ga4Conn, gscConn] = await Promise.all([
    loadFixNextPage(db, projectId).catch(() => null),
    db.from("ga4_connections").select("property_id, currency_code").eq("project_id", projectId).maybeSingle(),
    db.from("gsc_connections").select("site_url").eq("project_id", projectId).maybeSingle(),
  ]);

  let search: ReportSearchData["search"] = null;
  if (gscConn.data?.site_url) {
    const { report } = await loadKeywordReport(db, projectId, longer ? "12w" : "4w").catch(() => ({ report: null }));
    if (report && report.current.impressions > 0) {
      search = {
        periodLabel: longer ? "last 12 weeks" : "last 4 weeks",
        comparable: report.comparable,
        current: { clicks: report.current.clicks, impressions: report.current.impressions, ctr: report.current.ctr, position: report.current.position },
        previous: report.previous ? { clicks: report.previous.clicks, impressions: report.previous.impressions } : null,
        winning: (fix?.status === "ready" ? fix.result.winning : [])
          .slice(0, 5)
          .map((k) => ({ query: k.query, position: k.current.position, clicks: k.current.clicks })),
      };
    }
  }

  let traffic: ReportSearchData["traffic"] = null;
  if (ga4Conn.data?.property_id) {
    const page = await loadAnalyticsPage(db, projectId, longer ? "90d" : "28d").catch(() => null);
    if (page && page.report.current.sessions > 0) {
      const r = page.report;
      traffic = {
        periodLabel: longer ? "last 90 days" : "last 28 days",
        comparable: r.comparable,
        sessions: r.current.sessions,
        previousSessions: r.previous?.sessions ?? 0,
        engagementRate: r.current.engagementRate,
        keyEvents: r.current.keyEvents,
        revenue: r.current.revenue,
        currency: (ga4Conn.data.currency_code as string | null) ?? "USD",
        aiSessions: r.ai.sessions,
        aiShare: r.ai.share,
        assistants: r.assistants.slice(0, 5).map((a) => ({ name: a.name, sessions: a.sessions, keyEvents: a.keyEvents })),
      };
    }
  }

  return {
    search,
    traffic,
    fixNext: fix?.status === "ready" && fix.result.suggestions.length > 0 ? { items: fix.result.suggestions.slice(0, 5), currency: fix.currency } : null,
  };
}
