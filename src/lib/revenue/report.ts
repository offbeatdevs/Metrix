import { isAiChannel, isPaidSearchChannel, UNKNOWN } from "@/lib/revenue/detect";
import type { DealStatus } from "@/lib/revenue/csv";
import type { Correction, Quality } from "@/lib/revenue/quality";

// Revenue-tab maths. Pure: takes classified deals (and visibility per engine) and returns every number
// the page and the printed report show, each with the deal ids behind it so any figure can be opened.
//
// Rules (spec 6.3): AI-sourced revenue counts closed-won deals with an AI source only; "recovered" is an
// AI-sourced deal whose GA4 channel is not itself an AI referral; Unknown is never counted as AI.

export type ClassifiedDeal = {
  id: string;
  company: string;
  amount: number;
  status: DealStatus;
  ga4Channel: string | null;
  source: string;
  isAi: boolean;
  confidence: "high" | "medium" | "low";
  evidence: string;
  overridden: boolean;
  /** The deal had a source answer or call note at all (even if no rule matched). */
  hasText: boolean;
  /** What the rules said before a person corrected the deal; null when it was never corrected. */
  originalSource: string | null;
  /** The buyer's answer and the notes joined, for matching against tracked prompts. */
  text: string;
  /** An AI mention was found in an uploaded call transcript. */
  hasTranscript: boolean;
  closedAt: string | null;
  landingPage: string | null;
};

/** Below this many won deals the page warns that the numbers can mislead. */
export const SMALL_SAMPLE = 30;

export type Figure = { amount: number; dealIds: string[] };

const figure = (deals: ClassifiedDeal[]): Figure => ({ amount: round(deals.reduce((s, d) => s + d.amount, 0)), dealIds: deals.map((d) => d.id) });
const round = (n: number) => Math.round(n * 100) / 100;

export type ChannelRow = { channel: string; wonDeals: number; wonRevenue: number; aiDeals: number; aiRevenue: number; dealIds: string[] };

export type EngineRow = {
  source: string;
  /** Visibility % from the brand's own checks; null when we don't track that engine. */
  visibility: number | null;
  wonDeals: number;
  revenue: number;
  /** Revenue per visibility point; null without visibility. */
  perPoint: number | null;
  dealIds: string[];
};

export type RevenueReport = {
  won: Figure & { count: number };
  ai: Figure & { count: number; share: number };
  ga4Ai: Figure;
  recovered: Figure;
  unknown: Figure & { count: number };
  smallSample: boolean;
  /** Won deals with no usable source text at all, as a share of won deals. */
  blankRate: number;
  channels: ChannelRow[];
  engines: EngineRow[];
  /** Plain-language findings for the engine table. */
  notes: string[];
  paidSearch: { crmWon: Figure; claimed: number | null };
  /** Largest recovered deals, for the printed summary. */
  topRecovered: ClassifiedDeal[];
};

/** Our checked engines, keyed by the source names detection produces. */
export const SOURCE_TO_ENGINE: Record<string, string> = {
  ChatGPT: "chatgpt",
  Gemini: "gemini",
  Claude: "claude",
  Perplexity: "perplexity",
  Grok: "grok",
  "Google AI Overview": "google_ai_mode",
};

export function buildRevenueReport(
  deals: ClassifiedDeal[],
  visibility: Record<string, number>,
  opts: { paidClaimed?: number | null; formatMoney?: (n: number) => string } = {},
): RevenueReport {
  const won = deals.filter((d) => d.status === "won");
  const ai = won.filter((d) => d.isAi);
  const ga4Ai = ai.filter((d) => isAiChannel(d.ga4Channel));
  const recovered = ai.filter((d) => !isAiChannel(d.ga4Channel));
  const unknown = won.filter((d) => d.source === UNKNOWN);
  const wonFig = figure(won);
  const aiFig = figure(ai);

  // GA4 channel vs what the customer said.
  const byChannel = new Map<string, ClassifiedDeal[]>();
  for (const d of won) {
    const key = d.ga4Channel?.trim() || "(not set)";
    byChannel.set(key, [...(byChannel.get(key) ?? []), d]);
  }
  const channels: ChannelRow[] = [...byChannel.entries()]
    .map(([channel, list]) => {
      const aiList = list.filter((d) => d.isAi);
      return { channel, wonDeals: list.length, wonRevenue: figure(list).amount, aiDeals: aiList.length, aiRevenue: figure(aiList).amount, dealIds: list.map((d) => d.id) };
    })
    .sort((a, b) => b.wonRevenue - a.wonRevenue);

  // Visibility vs revenue, one row per engine we track or that buyers named.
  const sources = new Set<string>([...Object.keys(SOURCE_TO_ENGINE).filter((s) => SOURCE_TO_ENGINE[s] in visibility), ...ai.map((d) => d.source)]);
  const engines: EngineRow[] = [...sources]
    .map((source) => {
      const list = ai.filter((d) => d.source === source);
      const engineId = SOURCE_TO_ENGINE[source];
      const vis = engineId && engineId in visibility ? Math.round(visibility[engineId]) : null;
      const revenue = figure(list).amount;
      return { source, visibility: vis, wonDeals: list.length, revenue, perPoint: vis && vis > 0 ? round(revenue / vis) : null, dealIds: list.map((d) => d.id) };
    })
    .sort((a, b) => b.revenue - a.revenue || (b.visibility ?? -1) - (a.visibility ?? -1));

  const money = opts.formatMoney ?? ((n: number) => String(Math.round(n)));
  const notes: string[] = [];
  const best = engines.filter((e) => e.perPoint !== null && e.revenue > 0).sort((a, b) => (b.perPoint ?? 0) - (a.perPoint ?? 0))[0];
  if (best) notes.push(`${best.source} brings the most revenue per visibility point: ${money(best.perPoint!)} per point at ${best.visibility}% visibility.`);
  const idle = engines.filter((e) => (e.visibility ?? 0) >= 20 && e.revenue === 0).map((e) => `${e.source} (${e.visibility}%)`);
  if (idle.length) notes.push(`High visibility but no attributed revenue yet: ${idle.join(", ")}. Visible is not the same as chosen.`);
  const unnamed = ai.filter((d) => !(d.source in SOURCE_TO_ENGINE)).length;
  if (unnamed) notes.push(`${unnamed} AI-sourced ${unnamed === 1 ? "deal names" : "deals name"} an assistant we don't check, or no assistant at all.`);

  const blank = won.filter((d) => !d.hasText).length;

  return {
    won: { ...wonFig, count: won.length },
    ai: { ...aiFig, count: ai.length, share: wonFig.amount > 0 ? Math.round((aiFig.amount / wonFig.amount) * 100) : 0 },
    ga4Ai: figure(ga4Ai),
    recovered: figure(recovered),
    unknown: { ...figure(unknown), count: unknown.length },
    smallSample: won.length < SMALL_SAMPLE,
    blankRate: won.length ? Math.round((blank / won.length) * 100) : 0,
    channels,
    engines,
    notes,
    paidSearch: { crmWon: figure(won.filter((d) => isPaidSearchChannel(d.ga4Channel))), claimed: opts.paidClaimed ?? null },
    topRecovered: [...recovered].sort((a, b) => b.amount - a.amount).slice(0, 3),
  };
}

/** Everything the Revenue tab and its print view render. */
export type RevenuePageData = {
  upload: { filename: string | null; createdAt: string; dealCount: number; skipped: number } | null;
  currency: string;
  deals: ClassifiedDeal[];
  report: RevenueReport;
  quality: Quality;
  corrections: Correction[];
  correctionPatterns: { from: string; to: string; count: number }[];
  /** The tracked prompt each matching AI deal is linked to, by deal id. */
  promptLinks: Record<string, { id: string; text: string }>;
  promptRevenue: { prompt: { id: string; text: string }; deals: number; revenue: number }[];
  settings: { hideCompanyNames: boolean };
  crm: { provider: "hubspot"; portalId: string | null; lastSyncedAt: string | null; lastError: string | null; dealCount: number; selfReportedProperty: string | null; callNoteProperty: string | null } | null;
};

/** Formats an amount in the brand's single currency; INR uses Indian grouping. */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString("en-US")}`;
  }
}

export const REVENUE_CAVEAT =
  "Attribution here is what buyers and sales notes said, read by keyword rules. It shows influence, not proof of cause, and sits next to GA4 rather than replacing it. Deals with no stated source stay Unknown and are never counted as AI.";
