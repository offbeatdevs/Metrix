import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadDeals } from "@/server/revenue/store";
import { buildRevenueReport, formatMoney, type RevenuePageData } from "@/lib/revenue/report";
import { defaultCurrency } from "@/lib/revenue/currency";

export type { RevenuePageData };

/** Visibility is read over the last 90 days, so it lines up with a quarter of closed deals. */
export const VISIBILITY_WINDOW_DAYS = 90;

/** Everything the Revenue tab and its print view need. `db` is the member's own client (RLS applies). */
export async function loadRevenuePage(db: SupabaseClient, projectId: string, country: string | null): Promise<RevenuePageData> {
  const [{ data: upload }, deals, { data: settings }, { data: engineRows }] = await Promise.all([
    db.from("revenue_uploads").select("filename, created_at, deal_count, skipped, currency").eq("project_id", projectId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    loadDeals(db, projectId),
    db.from("revenue_settings").select("paid_claimed").eq("project_id", projectId).maybeSingle(),
    db.rpc("get_project_engine_breakdown", { target_project_id: projectId, window_days: VISIBILITY_WINDOW_DAYS }),
  ]);

  const visibility: Record<string, number> = {};
  for (const r of (engineRows ?? []) as { engine_id: string; visibility_rate: number | string }[]) visibility[r.engine_id] = Number(r.visibility_rate) || 0;

  const currency = (upload?.currency as string | undefined) ?? defaultCurrency(country);
  const paidClaimed = settings?.paid_claimed != null ? Number(settings.paid_claimed) : null;
  return {
    upload: upload
      ? { filename: (upload.filename as string | null) ?? null, createdAt: upload.created_at as string, dealCount: upload.deal_count as number, skipped: upload.skipped as number }
      : null,
    currency,
    deals,
    report: buildRevenueReport(deals, visibility, { paidClaimed, formatMoney: (n) => formatMoney(n, currency) }),
  };
}
