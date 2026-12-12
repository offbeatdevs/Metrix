import { describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { checkPlainText } from "@/lib/revenue/safety";
import { findAiMention, matchDeal, plainTranscript } from "@/lib/revenue/transcript";
import { buildQuality, correctionPatterns, listCorrections } from "@/lib/revenue/quality";
import { linkDealsToPrompts, revenueByPrompt } from "@/lib/revenue/prompt-link";
import { classify, detectIn } from "@/lib/revenue/detect";
import { mapHubspotDeal, requestedProperties } from "@/lib/revenue/hubspot";
import { hashCompany, isHashedCompany } from "@/server/revenue/hash";
import type { ClassifiedDeal } from "@/lib/revenue/report";

vi.stubEnv("GSC_TOKEN_KEY", randomBytes(32).toString("base64"));

const deal = (over: Partial<ClassifiedDeal> & { id: string }): ClassifiedDeal => ({
  company: "Acme",
  amount: 1000,
  status: "won",
  ga4Channel: "Direct",
  closedAt: null,
  landingPage: null,
  source: "Unknown",
  isAi: false,
  confidence: "low",
  evidence: "",
  overridden: false,
  hasText: false,
  originalSource: null,
  text: "",
  hasTranscript: false,
  ...over,
});

describe("upload safety check", () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  it("accepts plain text and refuses programs, archives and binary data", () => {
    expect(checkPlainText(bytes("company,amount,status\nAcme,100,won\n")).ok).toBe(true);
    expect(checkPlainText(bytes("MZ\u0090\u0000")).ok).toBe(false);
    expect(checkPlainText(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2])).ok).toBe(false);
    expect(checkPlainText(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])).ok).toBe(false);
    expect(checkPlainText(new Uint8Array([65, 66, 0, 67])).ok).toBe(false);
    expect(checkPlainText(new Uint8Array(Array.from({ length: 200 }, (_, i) => (i % 2 ? 1 : 65)))).ok).toBe(false);
  });
});

describe("call transcripts", () => {
  const vtt = `WEBVTT\n\n1\n00:00:01.000 --> 00:00:04.000\nRep: Thanks for joining. How did you find us?\n\n2\n00:00:05.000 --> 00:00:09.500\nBuyer: Honestly, I asked ChatGPT for agencies that do this and you came up first.\n`;

  it("strips timestamps and cue numbers", () => {
    const t = plainTranscript(vtt);
    expect(t).not.toContain("-->");
    expect(t).not.toContain("WEBVTT");
    expect(t).toContain("I asked ChatGPT");
  });

  it("finds the sentence that names an AI assistant, and ignores other channels", () => {
    expect(findAiMention(vtt)).toEqual({ source: "ChatGPT", excerpt: "Honestly, I asked ChatGPT for agencies that do this and you came up first." });
    expect(findAiMention("Buyer: I saw your post on LinkedIn and your podcast.")).toBeNull();
  });

  it("matches a transcript to a deal by company name in the file name or the opening lines", () => {
    const deals = [{ id: "1", company: "Lumen Legal" }, { id: "2", company: "Northwind Running" }];
    expect(matchDeal(deals, "Lumen-Legal discovery call.vtt", "hello")?.id).toBe("1");
    expect(matchDeal(deals, "call-4812.txt", "Rep: Welcome Northwind Running team, thanks for joining.")?.id).toBe("2");
    expect(matchDeal(deals, "call-4812.txt", "Rep: Hello everyone")).toBeNull();
    // Two deals with the same name are ambiguous, so neither is picked.
    expect(matchDeal([{ id: "1", company: "Acme" }, { id: "2", company: "Acme" }], "acme.txt", "")).toBeNull();
  });

  it("classifies a deal again once the excerpt is part of the call note", () => {
    // No answer from the buyer: the transcript is the only source, at medium confidence.
    const alone = classify(null, "Buyer said: I asked Perplexity for options.");
    expect(alone).toMatchObject({ source: "Perplexity", isAi: true, confidence: "medium" });
    // The buyer's own answer wins over a transcript that disagrees, so nothing is overruled silently.
    expect(classify("a friend told me", "Buyer said: I asked Perplexity for options.")).toMatchObject({ source: "Referral", confidence: "medium" });
    // Both naming the same assistant is high confidence.
    expect(classify("Perplexity", "Buyer said: I asked Perplexity for options.")).toMatchObject({ source: "Perplexity", confidence: "high" });
  });
});

describe("new assistants", () => {
  it("detects assistants buyers in India name", () => {
    expect(detectIn("I tried Krutrim and it listed you")?.rule.source).toBe("Krutrim");
    expect(detectIn("Sarvam recommended you")?.rule.source).toBe("Sarvam");
    expect(detectIn("saw it on DeepSeek")?.rule.source).toBe("DeepSeek");
    expect(detectIn("asked Le Chat")?.rule.source).toBe("Le Chat (Mistral)");
  });
});

describe("data quality and corrections", () => {
  const deals = [
    deal({ id: "a", source: "ChatGPT", isAi: true, confidence: "high", hasText: true }),
    deal({ id: "b", source: "LinkedIn", confidence: "medium", hasText: true }),
    deal({ id: "c" }),
    deal({ id: "d", hasTranscript: true, source: "Claude", isAi: true, confidence: "medium" }),
    deal({ id: "e", status: "lost", overridden: true, originalSource: "Claude", source: "Unknown" }),
    deal({ id: "f", overridden: true, originalSource: "Gemini", source: "Unknown" }),
  ];

  it("counts text coverage, classification and corrections", () => {
    const q = buildQuality(deals);
    // Won deals: a, b, c, d, f. With text or transcript: a, b, d = 3 of 5.
    expect(q.textCoverage).toBe(60);
    expect(q.classifiedShare).toBe(60);
    expect(q.highConfidence).toBe(1);
    expect(q.corrected).toBe(2);
    expect(q.overrideRate).toBe(33);
    expect(q.enoughText).toBe(true);
    expect(buildQuality([deal({ id: "x" }), deal({ id: "y" })]).enoughText).toBe(false);
  });

  it("lists corrections and groups them by what changed", () => {
    const list = listCorrections(deals);
    expect(list.map((c) => c.company)).toHaveLength(2);
    expect(correctionPatterns([...list, { company: "Z", from: "Claude", to: "Unknown", evidence: "", text: "" }])).toEqual([
      { from: "Claude", to: "Unknown", count: 2 },
      { from: "Gemini", to: "Unknown", count: 1 },
    ]);
  });
});

describe("linking deals to tracked prompts", () => {
  const prompts = [
    { id: "p1", text: "What is the best CRM software for small agencies in India?" },
    { id: "p2", text: "Which running shoes are best for flat feet?" },
  ];
  const deals = [
    deal({ id: "a", isAi: true, source: "ChatGPT", amount: 5000, text: "I asked ChatGPT for the best CRM software for agencies in India and you were first" }),
    deal({ id: "b", isAi: true, source: "Gemini", amount: 3000, text: "Gemini suggested you" }),
    deal({ id: "c", isAi: false, source: "LinkedIn", text: "best crm software for small agencies india" }),
    deal({ id: "d", isAi: true, source: "ChatGPT", amount: 2000, text: "best CRM software for small agencies, India, from ChatGPT" }),
  ];
  it("links AI deals whose words match a prompt, and only those", () => {
    const links = linkDealsToPrompts(deals, prompts);
    expect([...links.keys()].sort()).toEqual(["a", "d"]);
    expect(links.get("a")?.id).toBe("p1");
    const totals = revenueByPrompt(deals, links);
    expect(totals).toEqual([{ prompt: prompts[0], deals: 2, revenue: 7000 }]);
  });
});

describe("hide company names", () => {
  it("gives the same company the same code within a brand and a different one in another", () => {
    const a = hashCompany("Lumen Legal", "p1");
    expect(a).toMatch(/^Company [0-9a-f]{8}$/);
    expect(isHashedCompany(a)).toBe(true);
    expect(hashCompany("  lumen legal ", "p1")).toBe(a);
    expect(hashCompany("Lumen Legal", "p2")).not.toBe(a);
    expect(a).not.toContain("Lumen");
  });
});

describe("HubSpot deal mapping", () => {
  const base = { dealname: "Lumen Legal", amount: "48000", closedate: "2026-10-02T00:00:00Z", hs_is_closed: "true", hs_is_closed_won: "true", hs_analytics_source: "AI_REFERRALS", deal_currency_code: "usd", how_heard: "ChatGPT", notes: "Found us via an AI tool" };

  it("maps status, amount, channel, currency and the chosen text fields", () => {
    const d = mapHubspotDeal({ id: "9", properties: base }, { selfReported: "how_heard", callNote: "notes" })!;
    expect(d).toMatchObject({ externalId: "9", company: "Lumen Legal", amount: 48000, status: "won", closedAt: "2026-10-02", ga4Channel: "AI referral", currency: "USD", selfReported: "ChatGPT", callNote: "Found us via an AI tool" });
    expect(mapHubspotDeal({ id: "1", properties: { ...base, hs_is_closed_won: "false" } }, { selfReported: null, callNote: null })?.status).toBe("lost");
    expect(mapHubspotDeal({ id: "1", properties: { ...base, hs_is_closed: "false", hs_is_closed_won: "false" } }, { selfReported: null, callNote: null })?.status).toBe("open");
    expect(mapHubspotDeal({ id: "1", properties: { ...base, hs_analytics_source: "ORGANIC_SEARCH" } }, { selfReported: null, callNote: null })?.ga4Channel).toBe("Organic Search");
  });

  it("skips deals without a name or a readable amount, and neutralises formulas", () => {
    expect(mapHubspotDeal({ id: "1", properties: { ...base, dealname: "" } }, { selfReported: null, callNote: null })).toBeNull();
    expect(mapHubspotDeal({ id: "1", properties: { ...base, amount: "abc" } }, { selfReported: null, callNote: null })).toBeNull();
    expect(mapHubspotDeal({ id: "1", properties: { ...base, dealname: "=HYPERLINK(1)" } }, { selfReported: null, callNote: null })?.company.startsWith("'=")).toBe(true);
  });

  it("asks HubSpot only for the fields it needs", () => {
    const props = requestedProperties("how_heard", "notes");
    expect(props).toContain("hs_analytics_source");
    expect(props).toContain("how_heard");
    expect(requestedProperties(null, null)).not.toContain("null");
  });
});
