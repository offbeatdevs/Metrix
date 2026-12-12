"use server";

import { revalidatePath } from "next/cache";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { revenueEnabled } from "@/server/revenue/flag";
import { addTranscriptMention, audit, deleteAllDeals, hashExistingCompanies, loadDeals, overrideSource, saveUpload } from "@/server/revenue/store";
import { getHashSetting, setHashSetting } from "@/server/revenue/settings";
import { propertyExists, syncHubspot, validateToken } from "@/server/revenue/hubspot";
import { seal } from "@/server/security/secret-box";
import { checkPlainText } from "@/lib/revenue/safety";
import { findAiMention, matchDeal, TRANSCRIPT_MAX_BYTES, TRANSCRIPT_MAX_FILES } from "@/lib/revenue/transcript";
import { HUBSPOT_PROPERTY_NAME } from "@/lib/revenue/hubspot";
import { isHashedCompany } from "@/server/revenue/hash";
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

  const bytes = new Uint8Array(await file.arrayBuffer());
  const safe = checkPlainText(bytes);
  if (!safe.ok) return safe;
  const parsed = parseDealsCsv(new TextDecoder().decode(bytes), file.size);
  if (!parsed.ok) return parsed;

  const { data: project } = await g.supabase.from("projects").select("country").eq("id", projectId).maybeSingle();
  const chosen = String(formData.get("currency") ?? "").toUpperCase();
  const currency = parsed.currency ?? (/^[A-Z]{3}$/.test(chosen) ? chosen : defaultCurrency(project?.country as string | undefined));

  const db = createServiceClient();
  try {
    await saveUpload(db, { projectId, orgId, userId: g.userId, filename: file.name, currency, deals: parsed.deals, skipped: parsed.skipped, hashNames: await getHashSetting(db, projectId) });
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

async function requireAdmin(orgId: string, projectId: string) {
  const g = await guard(orgId, projectId);
  if (!g.ok) return g;
  const { data: member } = await g.supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", g.userId).maybeSingle();
  if (member?.role !== "owner" && member?.role !== "admin") return { ok: false as const, error: "Only workspace owners and admins can change this." };
  return g;
}

/** Store company names as codes from the next upload or sync on. Owners and admins only. */
export async function setHideCompanyNames(orgId: string, projectId: string, on: boolean): Promise<{ ok: true } | Fail> {
  const g = await requireAdmin(orgId, projectId);
  if (!g.ok) return g;
  if (!(await setHashSetting(createServiceClient(), projectId, on))) return { ok: false, error: GENERIC };
  revalidatePath(path(orgId, projectId));
  return { ok: true };
}

/** Replaces every readable company name already stored with its code. Irreversible. */
export async function hideExistingCompanyNames(orgId: string, projectId: string): Promise<{ ok: true; changed: number } | Fail> {
  const g = await requireAdmin(orgId, projectId);
  if (!g.ok) return g;
  const db = createServiceClient();
  const changed = await hashExistingCompanies(db, projectId);
  await audit(db, projectId, g.userId, "override", { action: "hide_company_names", changed });
  revalidatePath(path(orgId, projectId));
  return { ok: true, changed };
}

export type TranscriptResult = { files: number; matched: { company: string; source: string; updated: boolean }[]; noMention: string[]; unmatched: string[] };

/** Upload call transcripts (.txt, .vtt, .srt). Each is matched to a deal by company name and read for AI mentions. */
export async function uploadTranscripts(orgId: string, projectId: string, formData: FormData): Promise<({ ok: true } & TranscriptResult) | Fail> {
  const g = await guard(orgId, projectId);
  if (!g.ok) return g;
  if (!(await withinRateLimit(`revenue-transcripts:${g.userId}`, 20, 3600))) return { ok: false, error: "Please try again in a little while." };

  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { ok: false, error: "Choose one or more transcript files first." };
  if (files.length > TRANSCRIPT_MAX_FILES) return { ok: false, error: `Upload at most ${TRANSCRIPT_MAX_FILES} transcripts at a time.` };

  const db = createServiceClient();
  if (await getHashSetting(db, projectId)) {
    return { ok: false, error: "Company names are hidden for this brand, so transcripts can't be matched to deals by name. Turn off hiding to match transcripts." };
  }
  const deals = (await loadDeals(db, projectId)).filter((d) => !isHashedCompany(d.company));
  if (deals.length === 0) return { ok: false, error: "Upload your deals first, then add transcripts to them." };

  const result: TranscriptResult = { files: files.length, matched: [], noMention: [], unmatched: [] };
  for (const file of files) {
    if (file.size > TRANSCRIPT_MAX_BYTES) {
      result.unmatched.push(`${file.name} (over 1 MB)`);
      continue;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!checkPlainText(bytes).ok) {
      result.unmatched.push(`${file.name} (not plain text)`);
      continue;
    }
    const text = new TextDecoder().decode(bytes);
    const deal = matchDeal(deals, file.name, text);
    if (!deal) {
      result.unmatched.push(file.name);
      continue;
    }
    const mention = findAiMention(text);
    if (!mention) {
      result.noMention.push(`${file.name} → ${deal.company}`);
      continue;
    }
    const outcome = await addTranscriptMention(db, projectId, deal.id, mention.excerpt);
    result.matched.push({ company: deal.company, source: mention.source, updated: outcome === "updated" });
  }
  await audit(db, projectId, g.userId, "upload", { kind: "transcripts", files: files.length, matched: result.matched.length });
  revalidatePath(path(orgId, projectId));
  return { ok: true, ...result };
}

/** Connect HubSpot with a read-only private-app token and import the brand's deals. Owners and admins only. */
export async function connectHubspot(
  orgId: string,
  projectId: string,
  input: { token: string; selfReportedProperty: string; callNoteProperty: string },
): Promise<{ ok: true; deals: number } | Fail> {
  const g = await requireAdmin(orgId, projectId);
  if (!g.ok) return g;
  if (!(await withinRateLimit(`revenue-hubspot:${g.userId}`, 10, 3600))) return { ok: false, error: "Please try again in a little while." };

  const token = String(input.token ?? "").trim();
  if (!/^pat-[a-z0-9-]{20,}$/i.test(token)) return { ok: false, error: "That doesn't look like a HubSpot private app token. It starts with \"pat-\"." };
  const self = String(input.selfReportedProperty ?? "").trim() || null;
  const note = String(input.callNoteProperty ?? "").trim() || null;
  for (const name of [self, note]) if (name && !HUBSPOT_PROPERTY_NAME.test(name)) return { ok: false, error: `"${name}" isn't a HubSpot property name. Use the internal name: lowercase letters, digits and underscores.` };

  let portalId: string;
  try {
    portalId = (await validateToken(token)).portalId;
    for (const name of [self, note]) if (name && !(await propertyExists(token, name))) return { ok: false, error: `HubSpot has no deal property called "${name}". Check the internal name in Settings > Properties.` };
  } catch {
    return { ok: false, error: "HubSpot refused the token. Check it is active and has the crm.objects.deals.read and crm.schemas.deals.read scopes." };
  }

  const db = createServiceClient();
  const { error } = await db.from("revenue_crm_connections").upsert(
    { project_id: projectId, org_id: orgId, provider: "hubspot", token_enc: seal(token), portal_id: portalId, self_reported_property: self, call_note_property: note, connected_by: g.userId, connected_at: new Date().toISOString(), last_synced_at: null, last_error: null, deal_count: 0 },
    { onConflict: "project_id" },
  );
  if (error) return { ok: false, error: GENERIC };
  const res = await syncHubspot(db, projectId);
  await audit(db, projectId, g.userId, "upload", { kind: "hubspot_connect", ok: res.ok });
  revalidatePath(path(orgId, projectId));
  return res.ok ? { ok: true, deals: res.deals } : res;
}

export async function syncHubspotNow(orgId: string, projectId: string): Promise<{ ok: true; deals: number } | Fail> {
  const g = await guard(orgId, projectId);
  if (!g.ok) return g;
  if (!(await withinRateLimit(`revenue-hubspot-sync:${projectId}`, 6, 3600))) return { ok: false, error: "Please try again in a little while." };
  const db = createServiceClient();
  const res = await syncHubspot(db, projectId);
  if (res.ok) await audit(db, projectId, g.userId, "upload", { kind: "hubspot_sync", deals: res.deals });
  revalidatePath(path(orgId, projectId));
  return res;
}

/** Removes the HubSpot token. Deals already imported stay until replaced or deleted. */
export async function disconnectHubspot(orgId: string, projectId: string): Promise<{ ok: true } | Fail> {
  const g = await requireAdmin(orgId, projectId);
  if (!g.ok) return g;
  const db = createServiceClient();
  await db.from("revenue_crm_connections").delete().eq("project_id", projectId);
  await audit(db, projectId, g.userId, "delete", { kind: "hubspot_token" });
  revalidatePath(path(orgId, projectId));
  return { ok: true };
}
