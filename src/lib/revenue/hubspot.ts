import type { DealInput, DealStatus } from "@/lib/revenue/csv";

// Maps HubSpot deal records onto the same rows the CSV upload produces, so detection, reports and
// everything else work the same whichever way the deals arrive.

export const HUBSPOT_BASE_PROPERTIES = ["dealname", "amount", "closedate", "dealstage", "hs_is_closed", "hs_is_closed_won", "hs_analytics_source", "hs_analytics_source_data_1", "deal_currency_code", "hs_object_id"];

/** HubSpot property internal names: lowercase letters, digits and underscores. */
export const HUBSPOT_PROPERTY_NAME = /^[a-z][a-z0-9_]{0,99}$/;

/** HubSpot's original-source values, in the wording GA4 channels use so the two tables line up. */
const SOURCE_LABEL: Record<string, string> = {
  ORGANIC_SEARCH: "Organic Search",
  PAID_SEARCH: "Paid Search",
  EMAIL_MARKETING: "Email",
  SOCIAL_MEDIA: "Organic Social",
  PAID_SOCIAL: "Paid Social",
  REFERRALS: "Referral",
  OTHER_CAMPAIGNS: "Other campaigns",
  DIRECT_TRAFFIC: "Direct",
  OFFLINE: "Offline",
  AI_REFERRALS: "AI referral",
};

export type HubspotDeal = { id: string; properties: Record<string, string | null | undefined> };

const clean = (v: string | null | undefined, max: number) => {
  const t = (v ?? "").normalize("NFKC").replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  if (!t) return null;
  return /^[=+\-@]/.test(t) ? `'${t}` : t;
};

export function dealStatus(p: HubspotDeal["properties"]): DealStatus {
  if (p.hs_is_closed_won === "true") return "won";
  if (p.hs_is_closed === "true") return "lost";
  return "open";
}

export function mapHubspotDeal(deal: HubspotDeal, props: { selfReported: string | null; callNote: string | null }): (DealInput & { currency: string | null }) | null {
  const p = deal.properties;
  const company = clean(p.dealname, 200);
  const amount = Number(p.amount ?? 0);
  if (!company || !Number.isFinite(amount) || amount < 0 || amount > 1e12) return null;
  const sourceKey = (p.hs_analytics_source ?? "").toUpperCase();
  const detail = clean(p.hs_analytics_source_data_1, 120);
  const channel = SOURCE_LABEL[sourceKey] ?? (sourceKey ? clean(sourceKey.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()), 120) : null);
  const currency = clean(p.deal_currency_code, 3)?.toUpperCase() ?? null;
  const closed = (p.closedate ?? "").slice(0, 10);
  return {
    externalId: clean(deal.id, 100),
    company,
    amount: Math.round(amount * 100) / 100,
    currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
    status: dealStatus(p),
    closedAt: /^\d{4}-\d{2}-\d{2}$/.test(closed) ? closed : null,
    ga4Channel: channel ? (detail && sourceKey === "REFERRALS" ? `${channel} (${detail})` : channel) : null,
    landingPage: null,
    selfReported: props.selfReported ? clean(p[props.selfReported], 2000) : null,
    callNote: props.callNote ? clean(p[props.callNote], 2000) : null,
  };
}

/** The property names to ask HubSpot for: the fixed ones plus the two the customer chose. */
export function requestedProperties(selfReported: string | null, callNote: string | null): string[] {
  return [...new Set([...HUBSPOT_BASE_PROPERTIES, ...(selfReported ? [selfReported] : []), ...(callNote ? [callNote] : [])])];
}
