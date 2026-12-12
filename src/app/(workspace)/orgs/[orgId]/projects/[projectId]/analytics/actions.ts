"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { open as openSealed } from "@/server/security/secret-box";
import { revokeToken } from "@/server/gsc/oauth";
import { accessTokenFor, propertyCurrency, type Ga4Property } from "@/server/ga4/oauth";
import { clearGa4Data, syncGa4Connection } from "@/server/ga4/sync";

type Fail = { ok: false; error: string };
const path = (orgId: string, projectId: string) => `/orgs/${orgId}/projects/${projectId}/analytics`;

async function requireAdmin(orgId: string, projectId: string) {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false as const, error: access.error };
  const { data: member } = await supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", access.userId).maybeSingle();
  if (member?.role !== "owner" && member?.role !== "admin") return { ok: false as const, error: "Only workspace owners and admins can manage the Google Analytics connection." };
  return { ok: true as const };
}

/** Switches the GA4 property the brand reads. Only properties the connected account can read. */
export async function chooseGa4Property(orgId: string, projectId: string, propertyId: string): Promise<{ ok: true } | Fail> {
  const auth = await requireAdmin(orgId, projectId);
  if (!auth.ok) return auth;
  const db = createServiceClient();
  const { data: conn } = await db.from("ga4_connections").select("available_properties, refresh_token_enc").eq("project_id", projectId).maybeSingle();
  if (!conn) return { ok: false, error: "Google Analytics is not connected for this brand." };
  const chosen = ((conn.available_properties as Ga4Property[]) ?? []).find((p) => p.id === propertyId);
  if (!chosen) return { ok: false, error: "That property isn't available to the connected Google account." };

  let currency: string | null = null;
  try {
    currency = await propertyCurrency(await accessTokenFor(openSealed(conn.refresh_token_enc as string)), chosen.id);
  } catch {
    // The sync below reports access problems.
  }
  await clearGa4Data(db, projectId);
  await db
    .from("ga4_connections")
    .update({ property_id: chosen.id, property_name: chosen.name, currency_code: currency, backfilled_at: null, last_synced_at: null, last_error: null })
    .eq("project_id", projectId);
  after(() => syncGa4Connection(createServiceClient(), projectId));
  revalidatePath(path(orgId, projectId));
  return { ok: true };
}

export async function syncGa4Now(orgId: string, projectId: string): Promise<{ ok: true } | Fail> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };
  if (!(await withinRateLimit(`ga4-sync:${projectId}`, 6, 3600))) return { ok: false, error: "Please try again in a little while." };
  const res = await syncGa4Connection(createServiceClient(), projectId);
  revalidatePath(path(orgId, projectId));
  return res.ok ? { ok: true } : res;
}

/** Revokes Google's access, removes the connection and deletes the brand's GA4 numbers. */
export async function disconnectGa4(orgId: string, projectId: string): Promise<{ ok: true } | Fail> {
  const auth = await requireAdmin(orgId, projectId);
  if (!auth.ok) return auth;
  const db = createServiceClient();
  const { data: conn } = await db.from("ga4_connections").select("refresh_token_enc").eq("project_id", projectId).maybeSingle();
  if (conn) {
    try {
      await revokeToken(openSealed(conn.refresh_token_enc as string));
    } catch {
      // The token may already be invalid; removing the row is what matters.
    }
    await db.from("ga4_connections").delete().eq("project_id", projectId);
  }
  await clearGa4Data(db, projectId);
  revalidatePath(path(orgId, projectId));
  return { ok: true };
}
