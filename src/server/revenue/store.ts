import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { classify, isAiSource, RULES_VERSION, UNKNOWN } from "@/lib/revenue/detect";
import type { DealInput } from "@/lib/revenue/csv";
import type { ClassifiedDeal } from "@/lib/revenue/report";
import { hashCompany, isHashedCompany } from "@/server/revenue/hash";

// Storage for the Revenue tab. Service-role client: callers authorise the member for the brand first.

export type AuditAction = "upload" | "view" | "export" | "override" | "delete";

export async function audit(db: SupabaseClient, projectId: string, userId: string | null, action: AuditAction, detail: Record<string, unknown> = {}): Promise<void> {
  // Never let an audit write break the action it records.
  await db.from("revenue_audit").insert({ project_id: projectId, user_id: userId, action, detail }).then(
    () => undefined,
    () => undefined,
  );
}

/**
 * Replaces the brand's deals with a new upload. Each brand holds one dataset at a time; the upload
 * history (counts only) is kept so the page can say what was loaded and when.
 */
export async function saveUpload(
  db: SupabaseClient,
  input: { projectId: string; orgId: string; userId: string | null; filename: string; currency: string; deals: DealInput[]; skipped: number; hashNames?: boolean },
): Promise<{ uploadId: string }> {
  const { data: upload, error } = await db
    .from("revenue_uploads")
    .insert({
      project_id: input.projectId,
      org_id: input.orgId,
      filename: input.filename.slice(0, 200),
      deal_count: input.deals.length,
      skipped: input.skipped,
      currency: input.currency,
      rules_version: RULES_VERSION,
      uploaded_by: input.userId,
    })
    .select("id")
    .single();
  if (error || !upload) throw new Error("Could not save the upload");

  const rows = input.deals.map((d) => {
    const c = classify(d.selfReported, d.callNote);
    return {
      project_id: input.projectId,
      upload_id: upload.id,
      external_id: d.externalId,
      company: input.hashNames ? hashCompany(d.company, input.projectId) : d.company,
      amount: d.amount,
      currency: input.currency,
      status: d.status,
      closed_at: d.closedAt,
      ga4_channel: d.ga4Channel,
      landing_page: d.landingPage,
      self_reported: d.selfReported,
      call_note: d.callNote,
      source: c.source,
      is_ai: c.isAi,
      confidence: c.confidence,
      evidence: c.evidence,
      method: c.method,
      rules_version: RULES_VERSION,
    };
  });
  for (let i = 0; i < rows.length; i += 500) {
    const { error: insertError } = await db.from("revenue_deals").insert(rows.slice(i, i + 500));
    if (insertError) {
      await db.from("revenue_uploads").delete().eq("id", upload.id);
      throw new Error("Could not store the deals");
    }
  }
  // Only now remove the previous dataset, so a failed upload never leaves the tab empty.
  await db.from("revenue_uploads").delete().eq("project_id", input.projectId).neq("id", upload.id);
  return { uploadId: upload.id as string };
}

type DealRow = {
  id: string;
  company: string;
  amount: number | string;
  status: "won" | "lost" | "open";
  closed_at: string | null;
  ga4_channel: string | null;
  landing_page: string | null;
  self_reported: string | null;
  call_note: string | null;
  transcript_note: string | null;
  original_source: string | null;
  source: string;
  is_ai: boolean;
  confidence: "high" | "medium" | "low";
  evidence: string;
  overridden_at: string | null;
};

/** The brand's deals with their classification, for the page and the print view. Any client works. */
export async function loadDeals(db: SupabaseClient, projectId: string): Promise<ClassifiedDeal[]> {
  const out: ClassifiedDeal[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("revenue_deals")
      .select("id, company, amount, status, closed_at, ga4_channel, landing_page, self_reported, call_note, transcript_note, original_source, source, is_ai, confidence, evidence, overridden_at")
      .eq("project_id", projectId)
      .order("amount", { ascending: false })
      .range(from, from + 999);
    if (error) throw new Error("Could not load deals");
    for (const r of (data ?? []) as DealRow[]) {
      out.push({
        id: r.id,
        company: r.company,
        amount: Number(r.amount),
        status: r.status,
        closedAt: r.closed_at,
        ga4Channel: r.ga4_channel,
        landingPage: r.landing_page,
        source: r.source,
        isAi: r.is_ai,
        confidence: r.confidence,
        evidence: r.evidence,
        overridden: Boolean(r.overridden_at),
        hasText: Boolean(r.self_reported?.trim() || r.call_note?.trim()),
        originalSource: r.original_source,
        text: [r.self_reported, r.call_note, r.transcript_note].filter((t) => t?.trim()).join(" · "),
        hasTranscript: Boolean(r.transcript_note?.trim()),
      });
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** A person's correction to one deal's source. Stored as manual, high confidence, with who did it and what the rules said first. */
export async function overrideSource(db: SupabaseClient, projectId: string, dealId: string, source: string, userId: string): Promise<boolean> {
  const { data: before } = await db.from("revenue_deals").select("source, original_source").eq("id", dealId).eq("project_id", projectId).maybeSingle();
  if (!before) return false;
  const { data, error } = await db
    .from("revenue_deals")
    .update({
      source,
      is_ai: isAiSource(source),
      confidence: source === UNKNOWN ? "low" : "high",
      method: "manual",
      overridden_by: userId,
      overridden_at: new Date().toISOString(),
      // Keep the first answer the rules gave, even if the deal is corrected again.
      original_source: (before.original_source as string | null) ?? (before.source as string),
    })
    .eq("id", dealId)
    .eq("project_id", projectId)
    .select("id");
  return !error && (data?.length ?? 0) > 0;
}

/**
 * Adds an AI mention found in a call transcript to a deal and classifies it again with the excerpt as part of
 * the call note. A deal a person corrected by hand is left alone.
 */
export async function addTranscriptMention(db: SupabaseClient, projectId: string, dealId: string, excerpt: string): Promise<"updated" | "skipped"> {
  const { data: d } = await db.from("revenue_deals").select("self_reported, call_note, overridden_at").eq("id", dealId).eq("project_id", projectId).maybeSingle();
  if (!d || d.overridden_at) return "skipped";
  const c = classify(d.self_reported as string | null, [d.call_note, excerpt].filter(Boolean).join(" "));
  const { error } = await db
    .from("revenue_deals")
    .update({ transcript_note: excerpt.slice(0, 1000), source: c.source, is_ai: c.isAi, confidence: c.confidence, evidence: c.evidence, method: c.method, rules_version: RULES_VERSION })
    .eq("id", dealId)
    .eq("project_id", projectId);
  return error ? "skipped" : "updated";
}

/** Replaces every readable company name already stored with its code. Irreversible, by design. */
export async function hashExistingCompanies(db: SupabaseClient, projectId: string): Promise<number> {
  const { data } = await db.from("revenue_deals").select("id, company").eq("project_id", projectId).limit(5000);
  let changed = 0;
  for (const row of (data ?? []) as { id: string; company: string }[]) {
    if (isHashedCompany(row.company)) continue;
    const { error } = await db.from("revenue_deals").update({ company: hashCompany(row.company, projectId) }).eq("id", row.id);
    if (!error) changed++;
  }
  return changed;
}

export async function deleteAllDeals(db: SupabaseClient, projectId: string): Promise<void> {
  const { error } = await db.from("revenue_uploads").delete().eq("project_id", projectId);
  if (error) throw new Error("Could not delete deal data");
  await db.from("revenue_settings").delete().eq("project_id", projectId);
  // Without the token the daily HubSpot sync would bring the deals straight back.
  await db.from("revenue_crm_connections").delete().eq("project_id", projectId);
}
