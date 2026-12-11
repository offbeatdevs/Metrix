import "server-only";
import { SITE_URL } from "@/config/site";
import { accessTokenFor, emailFromIdToken, gscConfigured } from "@/server/gsc/oauth";

/**
 * Google Analytics 4 over OAuth (read-only), with the same Google OAuth client as Search Console. The
 * customer signs in with their own Google account; we keep an encrypted refresh token for the brand.
 *
 * Google endpoints:
 *   consent      https://accounts.google.com/o/oauth2/v2/auth
 *   token        https://oauth2.googleapis.com/token
 *   properties   GET  https://analyticsadmin.googleapis.com/v1beta/accountSummaries
 *   streams      GET  https://analyticsadmin.googleapis.com/v1beta/{property}/dataStreams
 *   property     GET  https://analyticsadmin.googleapis.com/v1beta/{property}
 *   reports      POST https://analyticsdata.googleapis.com/v1beta/{property}:runReport
 *
 * Configuration: the Search Console variables (GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET,
 * GSC_TOKEN_KEY), the Analytics Data and Admin APIs enabled, the analytics.readonly scope on the consent
 * screen, and {SITE_URL}/api/ga4/callback as an authorised redirect URI.
 */

export const GA4_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
/** OAuth state cookie for the GA4 connect flow (signed the same way as Search Console's). */
export const GA4_STATE_COOKIE = "vos_ga4_oauth";
const TIMEOUT_MS = 25_000;
type Fetch = typeof fetch;

export const ga4Configured = (env: Record<string, string | undefined> = process.env) => gscConfigured(env);
export const ga4RedirectUri = () => `${SITE_URL}/api/ga4/callback`;
export { accessTokenFor };

export function ga4AuthUrl(state: string): string {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
    redirect_uri: ga4RedirectUri(),
    response_type: "code",
    scope: `openid email ${GA4_SCOPE}`,
    access_type: "offline",
    // Always ask, so Google returns a refresh token even when the account connected before.
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

export async function exchangeGa4Code(code: string, f: Fetch = fetch): Promise<{ refreshToken: string; accessToken: string; email: string | null }> {
  const res = await f("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
      redirect_uri: ga4RedirectUri(),
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`Google token request failed (${res.status}): ${String(j.error ?? "")}`);
  if (typeof j.refresh_token !== "string" || typeof j.access_token !== "string") throw new Error("Google did not return a refresh token");
  if (typeof j.scope === "string" && !j.scope.split(" ").includes(GA4_SCOPE)) throw new Error("Google Analytics access was not granted");
  return { refreshToken: j.refresh_token, accessToken: j.access_token, email: emailFromIdToken(j.id_token) };
}

async function getJson<T>(url: string, accessToken: string, f: Fetch): Promise<T> {
  const res = await f(url, { headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Google Analytics request failed (${res.status})`);
  return (await res.json()) as T;
}

export type Ga4Property = { id: string; name: string; account: string; uri: string | null };

/** Every GA4 property the account can read, with its website address where the web stream has one. */
export async function listProperties(accessToken: string, f: Fetch = fetch): Promise<Ga4Property[]> {
  const out: Ga4Property[] = [];
  let pageToken = "";
  for (let page = 0; page < 5; page++) {
    const j = await getJson<{
      accountSummaries?: { displayName?: string; propertySummaries?: { property?: string; displayName?: string }[] }[];
      nextPageToken?: string;
    }>(`https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`, accessToken, f);
    for (const a of j.accountSummaries ?? []) {
      for (const p of a.propertySummaries ?? []) {
        if (p.property && /^properties\/\d+$/.test(p.property)) out.push({ id: p.property, name: p.displayName ?? p.property, account: a.displayName ?? "", uri: null });
      }
    }
    if (!j.nextPageToken) break;
    pageToken = j.nextPageToken;
  }
  // Web stream addresses, so the property matching the brand's domain can be picked. Capped: an agency
  // login can see hundreds of properties, and the customer can still choose by hand.
  await Promise.all(
    out.slice(0, 40).map(async (p) => {
      try {
        const s = await getJson<{ dataStreams?: { webStreamData?: { defaultUri?: string } }[] }>(`https://analyticsadmin.googleapis.com/v1beta/${p.id}/dataStreams`, accessToken, f);
        p.uri = s.dataStreams?.find((d) => d.webStreamData?.defaultUri)?.webStreamData?.defaultUri ?? null;
      } catch {
        // A property without stream access is still listed.
      }
    }),
  );
  return out;
}

const bareHost = (d: string) => d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[/:].*$/, "");

/** Pure: the property whose web stream is the brand's domain (or a subdomain of it). */
export function pickProperty(properties: Ga4Property[], domain: string | null): string | null {
  if (!domain) return properties.length === 1 ? properties[0].id : null;
  const host = bareHost(domain);
  const hit = properties.find((p) => p.uri && (bareHost(p.uri) === host || bareHost(p.uri).endsWith(`.${host}`)));
  return hit?.id ?? null;
}

export async function propertyCurrency(accessToken: string, propertyId: string, f: Fetch = fetch): Promise<string | null> {
  try {
    const j = await getJson<{ currencyCode?: string }>(`https://analyticsadmin.googleapis.com/v1beta/${propertyId}`, accessToken, f);
    return j.currencyCode && /^[A-Z]{3}$/.test(j.currencyCode) ? j.currencyCode : null;
  } catch {
    return null;
  }
}

export type ReportRow = { dims: string[]; metrics: number[] };

/** One Data API report. Metrics come back as strings; they are returned as numbers. */
export async function runReport(accessToken: string, propertyId: string, body: Record<string, unknown>, f: Fetch = fetch): Promise<ReportRow[]> {
  const res = await f(`https://analyticsdata.googleapis.com/v1beta/${propertyId}:runReport`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const j = (await res.json().catch(() => ({}))) as { rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[]; error?: { status?: string } };
  if (!res.ok) throw new Error(`Google Analytics report failed (${res.status}${j.error?.status ? ` ${j.error.status}` : ""})`);
  return (j.rows ?? []).map((r) => ({
    dims: (r.dimensionValues ?? []).map((d) => d.value ?? ""),
    metrics: (r.metricValues ?? []).map((m) => Number(m.value ?? 0) || 0),
  }));
}
