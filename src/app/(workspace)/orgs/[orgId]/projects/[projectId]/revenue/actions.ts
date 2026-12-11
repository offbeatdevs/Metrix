"use server";

import { revalidatePath } from "next/cache";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { revenueEnabled } from "@/server/revenue/flag";
import { audit, deleteAllDeals, overrideSource, saveUpload } from "@/server/revenue/store";
import { DEALS_MAX_BYTES, parseDealsCsv } from "@/lib/revenue/csv";
import { SOURCES } from "@/lib/revenue/detect";
import { defaultCurrency } from "@/lib/revenue/currency";

type Fail = { ok: false; error: string };
const GENERIC = "Something went wrong. Please try again in a moment.";
const path = (orgId: string, projectId: string) => `/orgs/${orgId}/projects/${projectId}/revenue`;

async function guard(orgId: string, projectId: string) {
  if (!revenueEnabled(orgId)) return { ok: false as const, error: "The Revenue tab isn't switched on for this workspace yet." };
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false as const, error: access.error };
  return { ok: true as const, supabase, userId: access.userId };
}

/** Upload a closed-deals CSV. Replaces the brand's previous deal data. */
export async function uploadDeals(orgId: string, projectId: string, formData: FormData): Promise<{ ok: true; deals: number; skipped: number } | Fail> {
  const g = await guard(orgId, projectId);
  if (!g.ok) return g;
  if (!(await withinRateLimit(`revenue-upload:${g.userId}`, 20, 3600))) return { ok: false, error: "Please try again in a little while." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a CSV file first." };
  if (file.size > DEALS_MAX_BYTES) return { ok: false, error: "That file is too large. The limit is 2 MB." };
  if (!/\.csv$/i.test(file.name) && !/csv|text\/plain/.test(file.type)) return { ok: false, error: "Upload a .csv file." };

  const parsed = parseDealsCsv(await file.text(), file.size);
  if (!parsed.ok) return parsed;

  const { data: project } = await g.supabase.from("projects").select("country").eq("id", projectId).maybeSingle();
  const chosen = String(formData.get("currency") ?? "").toUpperCase();
  const currency = parsed.currency ?? (/^[A-Z]{3}$/.test(chosen) ? chosen : defaultCurrency(project?.country as string | undefined));

  const db = createServiceClient();
  try {
    await saveUpload(db, { projectId, orgId, userId: g.userId, filename: file.name, currency, deals: parsed.deals, skipped: parsed.skipped });
  } catch {
    return { ok: false, error: GENERIC };
  }
  await audit(db, projectId, g.userId, "upload", { deals: parsed.deals.length, skipped: parsed.skipped, currency });
  revalidatePath(path(orgId, projectId));
  return { ok: true, deals: parsed.deals.length, skipped: parsed.skipped };
}

/** Correct one deal's source by hand. Logged with who changed it. */
export async function overrideDealSource(orgId: string, projectId: string, dealId: string, source: string): Promise<{ ok: true } | Fail> {
  const g = await guard(orgId, projectId);
  if (!g.ok) return g;
  if (!SOURCES.some((s) => s.source === source)) return { ok: false, error: "Pick a source from the list." };
  const db = createServiceClient();
  if (!(await overrideSource(db, projectId, dealId, source, g.userId))) return { ok: false, error: GENERIC };
  await audit(db, projectId, g.userId, "override", { dealId, source });
  revalidatePath(path(orgId, projectId));
  return { ok: true };
}

/** What the ad platform claims for paid search, to compare with won CRM revenue. Null clears it. */
export async function setPaidClaimed(orgId: string, projectId: string, amount: number | null): Promise<{ ok: true } | Fail> {
  const g = await guard(orgId, projectId);
  if (!g.ok) return g;
  if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 1e12)) return { ok: false, error: "Enter an amount of zero or more." };
  const { error } = await createServiceClient()
    .from("revenue_settings")
    .upsert({ project_id: projectId, paid_claimed: amount, updated_at: new Date().toISOString() }, { onConflict: "project_id" });
  if (error) return { ok: false, error: GENERIC };
  revalidatePath(path(orgId, projectId));
  return { ok: true };
}

/** Deletes every deal, upload and setting for the brand. Owners and admins only. */
export async function deleteRevenueData(orgId: string, projectId: string): Promise<{ ok: true } | Fail> {
  const g = await guard(orgId, projectId);
  if (!g.ok) return g;
  const { data: member } = await g.supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", g.userId).maybeSingle();
  if (member?.role !== "owner" && member?.role !== "admin") return { ok: false, error: "Only workspace owners and admins can delete deal data." };
  const db = createServiceClient();
  try {
    await deleteAllDeals(db, projectId);
  } catch {
    return { ok: false, error: GENERIC };
  }
  await audit(db, projectId, g.userId, "delete");
  revalidatePath(path(orgId, projectId));
  return { ok: true };
}
