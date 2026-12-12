import { after, NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { SITE_URL } from "@/config/site";
import { seal } from "@/server/security/secret-box";
import { exchangeGa4Code, GA4_STATE_COOKIE, ga4Configured, listProperties, pickProperty, propertyCurrency } from "@/server/ga4/oauth";
import { clearGa4Data, syncGa4Connection } from "@/server/ga4/sync";
import { readGscState } from "@/server/gsc/state";

/**
 * Google sends the customer back here. The signed state cookie must match the nonce, belong to the
 * signed-in user and still be valid; access to the brand is checked again. The refresh token is stored
 * encrypted, the property whose web stream matches the brand's domain is chosen, and the 16-month load
 * runs after the redirect.
 */
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const store = await cookies();
  const state = readGscState(store.get(GA4_STATE_COOKIE)?.value, params.get("state"));
  store.delete({ name: GA4_STATE_COOKIE, path: "/api/ga4" });
  if (!state) return NextResponse.redirect(`${SITE_URL}/dashboard`);
  const back = (status: string) => NextResponse.redirect(`${SITE_URL}/orgs/${state.orgId}/projects/${state.projectId}/analytics?ga4=${status}`);

  if (params.get("error")) return back("denied");
  const code = params.get("code");
  if (!code || !ga4Configured()) return back("error");

  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, state.orgId, state.projectId);
  if (!access.ok || access.userId !== state.userId) return NextResponse.redirect(`${SITE_URL}/login`);
  // Same rule as /api/ga4/connect, checked again: the role may have changed while the user was at Google.
  const { data: member } = await supabase.from("org_members").select("role").eq("org_id", state.orgId).eq("user_id", access.userId).maybeSingle();
  if (member?.role !== "owner" && member?.role !== "admin") return back("not_admin");

  try {
    const tokens = await exchangeGa4Code(code);
    const properties = await listProperties(tokens.accessToken);
    const { data: project } = await supabase.from("projects").select("domain").eq("id", state.projectId).maybeSingle();
    const propertyId = pickProperty(properties, (project?.domain as string | null) ?? null);
    const chosen = properties.find((p) => p.id === propertyId) ?? null;

    const db = createServiceClient();
    // The account or property may differ from last time, so earlier numbers are cleared and reloaded.
    await clearGa4Data(db, state.projectId);
    const { error } = await db.from("ga4_connections").upsert(
      {
        project_id: state.projectId,
        org_id: state.orgId,
        google_email: tokens.email,
        property_id: chosen?.id ?? null,
        property_name: chosen?.name ?? null,
        currency_code: chosen ? await propertyCurrency(tokens.accessToken, chosen.id) : null,
        available_properties: properties.slice(0, 300),
        refresh_token_enc: seal(tokens.refreshToken),
        connected_by: state.userId,
        connected_at: new Date().toISOString(),
        last_synced_at: null,
        last_error: null,
        backfilled_at: null,
      },
      { onConflict: "project_id" },
    );
    if (error) throw new Error(error.message);
    if (!chosen) return back(properties.length ? "choose_property" : "no_properties");
    after(() => syncGa4Connection(createServiceClient(), state.projectId));
    return back("connected");
  } catch (err) {
    console.error("GA4 callback failed:", err instanceof Error ? err.message : err);
    return back("error");
  }
}
