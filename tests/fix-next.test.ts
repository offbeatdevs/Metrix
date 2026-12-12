import { describe, expect, it } from "vitest";
import { buildFixNext, ctrAt, MIN_IMPRESSIONS, type PromptInput } from "@/lib/insights/fix-next";
import type { KeywordRow } from "@/lib/gsc/keywords";

function kw(query: string, cur: { clicks: number; impressions: number; position: number }, prev?: { clicks: number; impressions: number; position: number }, extra: Partial<KeywordRow> = {}): KeywordRow {
  const totals = (t: { clicks: number; impressions: number; position: number }) => ({ ...t, ctr: t.impressions ? t.clicks / t.impressions : 0 });
  return {
    query,
    current: totals(cur),
    previous: prev ? totals(prev) : null,
    positionGain: prev ? Math.round((prev.position - cur.position) * 10) / 10 : null,
    clicksChange: prev && prev.clicks > 0 ? Math.round(((cur.clicks - prev.clicks) / prev.clicks) * 100) : null,
    status: "flat",
    series: [],
    pinned: false,
    ...extra,
  };
}

const run = (keywords: KeywordRow[], opts: { prompts?: PromptInput[]; site?: { sessions: number; keyEvents: number; revenue: number } | null; comparable?: boolean } = {}) =>
  buildFixNext({ keywords, prompts: opts.prompts ?? [], site: opts.site ?? null, comparable: opts.comparable ?? true });

describe("click rate by position", () => {
  it("falls as the position gets worse", () => {
    let prev = 1;
    for (const p of [1, 1.5, 2, 3, 4.5, 6, 8, 10, 12, 18, 30]) {
      const v = ctrAt(p);
      expect(v).toBeLessThanOrEqual(prev);
      prev = v;
    }
    expect(ctrAt(1)).toBe(0.3);
    expect(ctrAt(3)).toBeCloseTo(0.1);
  });
});

describe("suggestions", () => {
  it("flags a quick win and estimates the extra clicks if it reached position 3", () => {
    const r = run([kw("crm software india", { clicks: 20, impressions: 1000, position: 8 })]);
    const s = r.suggestions.find((x) => x.type === "quick_win")!;
    expect(s).toBeDefined();
    // 1000 impressions x (10% at position 3 - 2% today) = 80 more clicks.
    expect(s.extraClicks).toBe(80);
    expect(s.why).toContain("1,000 impressions");
    expect(r.totalExtraClicks).toBe(80);
  });

  it("flags a low click rate near the top and does not double count the same keyword", () => {
    const r = run([kw("best crm", { clicks: 5, impressions: 1000, position: 4 })]);
    const mine = r.suggestions.filter((x) => x.keyword === "best crm" && x.extraClicks !== null);
    expect(mine).toHaveLength(1);
    expect(["quick_win", "low_ctr"]).toContain(mine[0].type);
    expect(mine[0].extraClicks).toBeGreaterThan(30);
  });

  it("ignores keywords that are too small to say anything about", () => {
    expect(run([kw("tiny", { clicks: 0, impressions: MIN_IMPRESSIONS - 1, position: 9 })]).suggestions).toHaveLength(0);
  });

  it("flags losing ground against the previous four weeks, and only when there is something to compare", () => {
    const k = kw("crm pricing", { clicks: 10, impressions: 400, position: 7 }, { clicks: 40, impressions: 420, position: 3 });
    const falling = run([k]).suggestions.find((x) => x.type === "falling")!;
    expect(falling).toMatchObject({ extraClicks: 30 });
    // It is also a quick win by the numbers, but the diagnosis wins, so there is one click fix, not two.
    expect(run([k]).suggestions.filter((x) => x.extraClicks !== null)).toHaveLength(1);
    expect(falling.why).toContain("from 40 to 10");
    expect(run([k], { comparable: false }).suggestions.some((x) => x.type === "falling")).toBe(false);
  });

  it("notes a rising keyword but ranks it below real fixes", () => {
    const r = run([kw("crm demo", { clicks: 30, impressions: 300, position: 4 }, { clicks: 10, impressions: 280, position: 9 }), kw("crm tools", { clicks: 10, impressions: 2000, position: 9 })]);
    expect(r.suggestions.find((x) => x.type === "rising")).toBeDefined();
    expect(r.suggestions[0].type).not.toBe("rising");
  });

  it("finds a keyword where Google shows you and AI does not", () => {
    const prompts: PromptInput[] = [{ id: "p1", text: "What is the best CRM software in India?", visibility: 10, outOf: 20 }];
    const r = run([kw("best crm software india", { clicks: 30, impressions: 500, position: 3 })], { prompts });
    const gap = r.suggestions.find((x) => x.type === "ai_gap")!;
    expect(gap.matchedPrompt).toEqual({ text: "What is the best CRM software in India?", visibility: 10 });
    expect(gap.why).toContain("10%");
  });

  it("does not call it a gap when AI already names the brand, and suggests tracking uncovered keywords", () => {
    const prompts: PromptInput[] = [{ id: "p1", text: "What is the best CRM software in India?", visibility: 70, outOf: 20 }];
    expect(run([kw("best crm software india", { clicks: 30, impressions: 500, position: 3 })], { prompts }).suggestions.some((x) => x.type === "ai_gap")).toBe(false);
    const t = run([kw("invoice automation", { clicks: 12, impressions: 300, position: 5 })], { prompts }).suggestions.find((x) => x.type === "track_in_ai")!;
    expect(t.suggestedPrompt).toBe("What should I know about invoice automation?");
  });

  it("turns estimated clicks into key events and revenue from GA4 conversion rates", () => {
    const site = { sessions: 1000, keyEvents: 50, revenue: 20000 };
    const s = run([kw("crm software india", { clicks: 20, impressions: 1000, position: 8 })], { site }).suggestions[0];
    expect(s.extraKeyEvents).toBe(4); // 80 clicks x 5%
    expect(s.extraRevenue).toBe(1600); // 80 clicks x 20 per session
    expect(run([kw("crm software india", { clicks: 20, impressions: 1000, position: 8 })], { site: { sessions: 50, keyEvents: 5, revenue: 100 } }).suggestions[0].extraRevenue).toBeNull();
  });

  it("lists the keywords already working, best first", () => {
    const r = run([kw("a", { clicks: 50, impressions: 400, position: 2 }), kw("b", { clicks: 90, impressions: 800, position: 5 }), kw("c", { clicks: 3, impressions: 90, position: 2 }), kw("d", { clicks: 80, impressions: 900, position: 14 })]);
    expect(r.winning.map((k) => k.query)).toEqual(["b", "a"]);
  });
});
