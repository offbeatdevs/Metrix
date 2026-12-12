import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open } from "@/server/security/secret-box";
import { HUBSPOT_PROPERTY_NAME, mapHubspotDeal, requestedProperties, type HubspotDeal } from "@/lib/revenue/hubspot";
import type { DealInput } from "@/lib/revenue/csv";
import { saveUpload } from "@/server/revenue/store";
import { getHashSetting } from "@/server/revenue/settings";
import { defaultCurrency } from "@/lib/revenue/currency";

/**
 * Read-only HubSpot import with a private-app access token the customer creates in their own HubSpot
 * (Settings > Integrations > Private apps, with the crm.objects.deals.read and crm.schemas.deals.read
 * scopes). Nothing is ever written to HubSpot. The token is stored encrypted and is never sent back to the
 * browser. Deals go through the same detection as a CSV upload.
 */

type Fetch = typeof fetch;
const BASE = "https://api.hubapi.com";
const TIMEOUT_MS = 20_000;
const PAGE = 100;
const MAX_PAGES = 50;
const LOOKBACK_MS = 24 * 30 * 86_400_000;
const CRON_BATCH = 20;
const CRON_MIN_GAP_MS = 20 * 3_600_000;

class HubspotError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call(token: string, path: string, init: RequestInit = {}, f: Fetch = fetch, retry = true): Promise<unknown> {
  const res = await f(`${BASE}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 429 && retry) {
    const wait = Math.min(10, Number(res.headers.get("retry-after")) || 2);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return call(token, path, init, f, false);
  }
  if (!res.ok) throw new HubspotError(`HubSpot request failed (${res.status})`, res.status);
  return res.json();
}

export type HubspotAccount = { portalId: string; currency: string | null };

/** Checks the token works and returns the portal id and the account's currency. */
export async function validateToken(token: string, f: Fetch = fetch): Promise<HubspotAccount> {
  const j = (await call(token, "/account-info/v3/details", {}, f)) as { portalId?: number | string; companyCurrency?: string };
  if (j.portalId === undefined) throw new HubspotError("HubSpot did not return an account", 0);
  const currency = typeof j.companyCurrency === "string" && /^[A-Za-z]{3}$/.test(j.companyCurrency) ? j.companyCurrency.toUpperCase() : null;
  return { portalId: String(j.portalId), currency };
}

/** A property the customer named must exist on deals, or the import would silently come back empty. */
export async function propertyExists(token: string, name: string, f: Fetch = fetch): Promise<boolean> {
  if (!HUBSPOT_PROPERTY_NAME.test(name)) return false;
  try {
    await call(token, `/crm/v3/properties/deals/${name}`, {}, f);
    return true;
  } catch (err) {
    if (err instanceof HubspotError && err.status === 404) return false;
    throw err;
  }
}

/** Deals created in the last 24 months, newest first, up to 5,000. */
export async function fetchDeals(token: string, properties: string[], now = new Date(), f: Fetch = fetch): Promise<HubspotDeal[]> {
  const out: HubspotDeal[] = [];
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const j = (await call(
      token,
      "/crm/v3/objects/deals/search",
      {
        method: "POST",
        body: JSON.stringify({
          filterGroups: [{ filters: [{ propertyName: "createdate", operator: "GTE", value: String(now.getTime() - LOOKBACK_MS) }] }],
          sorts: [{ propertyName: "createdate", direction: "DESCENDING" }],
          properties,
          limit: PAGE,
          ...(after ? { after } : {}),
        }),
      },
      f,
    )) as { results?: HubspotDeal[]; paging?: { next?: { after?: string } } };
    out.push(...(j.results ?? []));
    after = j.paging?.next?.after;
    if (!after) break;
    await new Promise((r) => setTimeout(r, 260)); // the search API allows about four calls a second
  }
  return out;
}

export type HubspotSyncResult = { ok: true; deals: number } | { ok: false; error: string };

const friendly = (err: unknown): string => {
  if (err instanceof HubspotError && (err.status === 401 || err.status === 403)) return "HubSpot refused the token. Check it is active and has the deals read scopes.";
  if (err instanceof HubspotError && err.status === 429) return "HubSpot is rate limiting requests right now. It will be tried again.";
  return "Could not read HubSpot right now. It will be tried again.";
};

/** Imports the brand's deals from HubSpot, replacing its current dataset. Service-role client; never throws. */
export async function syncHubspot(db: SupabaseClient, projectId: string, deps: { now?: Date; fetch?: Fetch } = {}): Promise<HubspotSyncResult> {
  const now = deps.now ?? new Date();
  const { data: conn } = await db.from("revenue_crm_connections").select("org_id, token_enc, self_reported_property, call_note_property").eq("project_id", projectId).maybeSingle();
  if (!conn) return { ok: false, error: "HubSpot is not connected for this brand." };
  try {
    const token = open(conn.token_enc as string);
    const self = (conn.self_reported_property as string | null) ?? null;
    const note = (conn.call_note_property as string | null) ?? null;
    const account = await validateToken(token, deps.fetch);
    const raw = await fetchDeals(token, requestedProperties(self, note), now, deps.fetch);
    const deals = raw.map((d) => mapHubspotDeal(d, { selfReported: self, callNote: note })).filter((d): d is NonNullable<typeof d> => d !== null);
    if (deals.length === 0) throw new Error("no deals");

    const currencies = new Set(deals.map((d) => d.currency).filter((c): c is string => Boolean(c)));
    if (currencies.size > 1) {
      const error = `Your HubSpot deals use more than one currency (${[...currencies].join(", ")}). Revenue is shown in one currency, so import one at a time.`;
      await db.from("revenue_crm_connections").update({ last_error: error }).eq("project_id", projectId);
      return { ok: false, error };
    }
    const { data: project } = await db.from("projects").select("country").eq("id", projectId).maybeSingle();
    const currency = [...currencies][0] ?? account.currency ?? defaultCurrency(project?.country as string | undefined);
    const inputs: DealInput[] = deals;
    await saveUpload(db, {
      projectId,
      orgId: conn.org_id as string,
      userId: null,
      filename: "HubSpot",
      currency,
      deals: inputs,
      skipped: raw.length - deals.length,
      hashNames: await getHashSetting(db, projectId),
    });
    await db.from("revenue_crm_connections").update({ last_synced_at: now.toISOString(), last_error: null, deal_count: deals.length }).eq("project_id", projectId);
    return { ok: true, deals: deals.length };
  } catch (err) {
    const message = err instanceof Error && err.message === "no deals" ? "HubSpot returned no deals from the last 24 months." : friendly(err);
    console.error(`HubSpot sync for brand ${projectId} failed:`, err instanceof Error ? err.message : err);
    await db.from("revenue_crm_connections").update({ last_error: message }).eq("project_id", projectId);
    return { ok: false, error: message };
  }
}

/** Daily cron: re-imports connected brands that were last synced more than 20 hours ago. */
export async function syncDueHubspot(db: SupabaseClient, now = new Date()): Promise<{ synced: number; failed: number }> {
  const { data: conns } = await db.from("revenue_crm_connections").select("project_id, last_synced_at").order("last_synced_at", { ascending: true, nullsFirst: true }).limit(CRON_BATCH);
  let synced = 0;
  let failed = 0;
  for (const c of conns ?? []) {
    const last = c.last_synced_at ? new Date(c.last_synced_at as string).getTime() : 0;
    if (now.getTime() - last < CRON_MIN_GAP_MS) continue;
    const r = await syncHubspot(db, c.project_id as string, { now });
    if (r.ok) synced++;
    else failed++;
  }
  return { synced, failed };
}
