import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadDeals } from "@/server/revenue/store";
import { buildRevenueReport, formatMoney, type RevenuePageData } from "@/lib/revenue/report";
import { defaultCurrency } from "@/lib/revenue/currency";
import { buildQuality, correctionPatterns, listCorrections } from "@/lib/revenue/quality";
import { linkDealsToPrompts, revenueByPrompt } from "@/lib/revenue/prompt-link";

export type { RevenuePageData };

/** Visibility is read over the last 90 days, so it lines up with a quarter of closed deals. */
export const VISIBILITY_WINDOW_DAYS = 90;

/** Everything the Revenue tab and its print view need. `db` is the member's own client (RLS applies). */
export async function loadRevenuePage(db: SupabaseClient, projectId: string, country: string | null): Promise<RevenuePageData> {
  const [{ data: upload }, deals, { data: settings }, { data: engineRows }, { data: promptRows }, { data: crmRow }] = await Promise.all([
    db.from("revenue_uploads").select("filename, created_at, deal_count, skipped, currency").eq("project_id", projectId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    loadDeals(db, projectId),
    db.from("revenue_settings").select("paid_claimed, hash_company_names").eq("project_id", projectId).maybeSingle(),
    db.rpc("get_project_engine_breakdown", { target_project_id: projectId, window_days: VISIBILITY_WINDOW_DAYS }),
    db.from("prompts").select("id, text").eq("project_id", projectId).limit(500),
    db.from("revenue_crm_connections").select("provider, portal_id, last_synced_at, last_error, deal_count, self_reported_property, call_note_property").eq("project_id", projectId).maybeSingle(),
  ]);

  const visibility: Record<string, number> = {};
  for (const r of (engineRows ?? []) as { engine_id: string; visibility_rate: number | string }[]) visibility[r.engine_id] = Number(r.visibility_rate) || 0;

  const currency = (upload?.currency as string | undefined) ?? defaultCurrency(country);
  const paidClaimed = settings?.paid_claimed != null ? Number(settings.paid_claimed) : null;
  const links = linkDealsToPrompts(deals, ((promptRows ?? []) as { id: string; text: string }[]).map((p) => ({ id: p.id, text: p.text })));
  const corrections = listCorrections(deals);
  return {
    quality: buildQuality(deals),
    corrections,
    correctionPatterns: correctionPatterns(corrections),
    promptLinks: Object.fromEntries([...links.entries()].map(([dealId, p]) => [dealId, { id: p.id, text: p.text }])),
    promptRevenue: revenueByPrompt(deals, links).slice(0, 5),
    settings: { hideCompanyNames: Boolean(settings?.hash_company_names) },
    crm: crmRow
      ? {
          provider: "hubspot" as const,
          portalId: (crmRow.portal_id as string | null) ?? null,
          lastSyncedAt: (crmRow.last_synced_at as string | null) ?? null,
          lastError: (crmRow.last_error as string | null) ?? null,
          dealCount: Number(crmRow.deal_count ?? 0),
          selfReportedProperty: (crmRow.self_reported_property as string | null) ?? null,
          callNoteProperty: (crmRow.call_note_property as string | null) ?? null,
        }
      : null,
    upload: upload
      ? { filename: (upload.filename as string | null) ?? null, createdAt: upload.created_at as string, dealCount: upload.deal_count as number, skipped: upload.skipped as number }
      : null,
    currency,
    deals,
    report: buildRevenueReport(deals, visibility, { paidClaimed, formatMoney: (n) => formatMoney(n, currency) }),
  };
}
