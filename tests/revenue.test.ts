import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classify, detectIn, isAiChannel } from "@/lib/revenue/detect";
import { parseAmount, parseDealsCsv, parseStatus } from "@/lib/revenue/csv";
import { buildRevenueReport, type ClassifiedDeal } from "@/lib/revenue/report";

function classifiedSample(): ClassifiedDeal[] {
  const parsed = parseDealsCsv(readFileSync("public/samples/revenue-deals-sample.csv", "utf8"));
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.deals.map((d, i) => {
    const c = classify(d.selfReported, d.callNote);
    return { id: String(i), company: d.company, amount: d.amount, status: d.status, ga4Channel: d.ga4Channel, closedAt: d.closedAt, landingPage: d.landingPage, overridden: false, hasText: Boolean(d.selfReported || d.callNote), originalSource: null, text: [d.selfReported, d.callNote].filter(Boolean).join(" · "), hasTranscript: false, ...c };
  });
}

describe("revenue: spec acceptance criteria on the sample file", () => {
  const deals = classifiedSample();
  const r = buildRevenueReport(deals, { chatgpt: 41, gemini: 18, claude: 12, perplexity: 27, grok: 22 });

  it("1. reproduces the headline numbers", () => {
    expect(r.won.amount).toBe(493_000);
    expect(r.ai.amount).toBe(231_000);
    expect(r.ai.share).toBe(47);
    expect(r.ga4Ai.amount).toBe(21_000);
    expect(r.recovered.amount).toBe(210_000);
    expect(r.unknown.amount).toBe(58_000);
  });

  it("2. classifies Lumen Legal as Gemini with high confidence, not AI (unspecified)", () => {
    const lumen = deals.find((d) => d.company === "Lumen Legal")!;
    expect(lumen.source).toBe("Gemini");
    expect(lumen.confidence).toBe("high");
    expect(lumen.evidence).toContain("Gemini");
  });

  it("3. keeps deals with no text Unknown, low confidence and out of the AI totals", () => {
    const trailhead = deals.find((d) => d.company === "Trailhead Foods")!;
    expect(trailhead).toMatchObject({ source: "Unknown", confidence: "low", isAi: false });
    expect(r.ai.dealIds).not.toContain(trailhead.id);
    // Brightline had text that named no source; only Trailhead was truly blank.
    expect(r.blankRate).toBe(9);
  });

  it("links every figure to the deals behind it", () => {
    const sum = (ids: string[]) => ids.reduce((s, id) => s + deals.find((d) => d.id === id)!.amount, 0);
    expect(sum(r.recovered.dealIds)).toBe(r.recovered.amount);
    expect(sum(r.unknown.dealIds)).toBe(r.unknown.amount);
  });

  it("compares visibility with revenue per engine and writes the findings", () => {
    const grok = r.engines.find((e) => e.source === "Grok")!;
    expect(grok).toMatchObject({ visibility: 22, revenue: 0, perPoint: 0 });
    expect(r.notes.join(" ")).toMatch(/High visibility but no attributed revenue yet: Grok \(22%\)/);
    expect(r.notes[0]).toMatch(/brings the most revenue per visibility point/);
    expect(r.smallSample).toBe(true);
  });

  it("puts the three largest recovered deals in the printed summary", () => {
    expect(r.topRecovered.map((d) => d.company)).toEqual(["Northwind Running", "Pacer Analytics", "Lumen Legal"]);
  });
});

describe("revenue: detection rules", () => {
  it("checks AI engines before channels", () => {
    expect(detectIn("Saw you in Google's AI overview")?.rule.source).toBe("Google AI Overview");
    expect(detectIn("Clicked a Google ad")?.rule.source).toBe("Paid ad");
    expect(detectIn("Searched on Google")?.rule.source).toBe("Google search");
  });

  it("prefers the named engine over generic AI wording, from either field", () => {
    expect(classify("ChatGPT", "some AI tool")).toMatchObject({ source: "ChatGPT", confidence: "high" });
    expect(classify("an AI assistant", "they used Perplexity")).toMatchObject({ source: "Perplexity", confidence: "high" });
  });

  it("keeps the buyer's answer at medium confidence when the two disagree", () => {
    expect(classify("LinkedIn", "ChatGPT came up")).toMatchObject({ source: "LinkedIn", confidence: "medium", isAi: false });
  });

  it("does not read 'paid' or 'said' as AI", () => {
    expect(detectIn("They said it was paid search")?.rule.source).toBe("Paid ad");
    expect(detectIn("nothing relevant here")).toBeNull();
  });

  it("spots AI referrals in GA4 channels", () => {
    expect(isAiChannel("AI referral (chatgpt.com)")).toBe(true);
    expect(isAiChannel("Organic Search")).toBe(false);
  });
});

describe("revenue: CSV parsing", () => {
  it("reads common amount and status formats", () => {
    expect(parseAmount("$48,000")).toBe(48000);
    expect(parseAmount("₹4,80,000")).toBe(480000);
    expect(parseAmount("48k")).toBe(48000);
    expect(parseAmount("abc")).toBeNaN();
    expect(parseStatus("Closed Won")).toBe("won");
    expect(parseStatus("Closed Lost")).toBe("lost");
    expect(parseStatus("Proposal")).toBe("open");
  });

  it("refuses mixed currencies and missing required columns", () => {
    expect(parseDealsCsv("company,amount,status,currency\nA,1,won,USD\nB,2,won,INR\n")).toMatchObject({ ok: false });
    expect(parseDealsCsv("name,value\nA,1\n")).toMatchObject({ ok: false });
  });

  it("neutralises formula-leading text and skips bad rows", () => {
    const r = parseDealsCsv('company,amount,status,self_reported\n"=HYPERLINK(""x"")",10,won,ChatGPT\nNo amount,,won,\n');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.deals[0].company.startsWith("'=")).toBe(true);
      expect(r.skipped).toBe(1);
    }
  });
});
