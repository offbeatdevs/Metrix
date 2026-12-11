import { describe, expect, it } from "vitest";
import {
  addWeeks,
  buildKeywordReport,
  exactMatchPatterns,
  latestFinishedWeek,
  parseKeywordRange,
  pinLimitFor,
  selectKeywords,
  totalsFromSums,
  weekStartOf,
  weeksEnding,
  type KeywordSummary,
  type TrendWeek,
} from "@/lib/gsc/keywords";
import { fetchKeywordWeek, syncKeywordHistory } from "@/server/gsc/keywords";

describe("keyword weeks", () => {
  it("starts weeks on Monday (UTC)", () => {
    expect(weekStartOf("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(weekStartOf("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(weekStartOf("2026-12-14")).toBe("2026-12-14");
    expect(weekStartOf(new Date("2027-01-01T23:30:00Z"))).toBe("2026-12-28");
  });

  it("only counts a week as finished once Google's lag has passed its Sunday", () => {
    // Thursday 10 Dec: three days back is Monday 7 Dec, so the week of 30 Nov is the newest finished one.
    expect(latestFinishedWeek(new Date("2026-12-10T12:00:00Z"))).toBe("2026-11-30");
    // Wednesday 16 Dec: three days back is Sunday 13 Dec, so the week of 7 Dec is finished.
    expect(latestFinishedWeek(new Date("2026-12-16T12:00:00Z"))).toBe("2026-12-07");
  });

  it("lists weeks oldest first", () => {
    expect(weeksEnding("2026-12-07", 3)).toEqual(["2026-11-23", "2026-11-30", "2026-12-07"]);
    expect(addWeeks("2026-12-07", -1)).toBe("2026-11-30");
  });

  it("falls back to safe defaults for unknown input", () => {
    expect(parseKeywordRange("12w")).toBe("12w");
    expect(parseKeywordRange("999w")).toBe("4w");
    expect(pinLimitFor("pro")).toBe(200);
    expect(pinLimitFor("unknown")).toBe(50);
    expect(pinLimitFor(null)).toBe(50);
  });
});

describe("keyword report", () => {
  it("weights average position by impressions", () => {
    // 1,000 impressions at position 2 and 10 impressions at position 50: about 2.5, not 26.
    const t = totalsFromSums({ clicks: 100, impressions: 1010, positionSum: 2 * 1000 + 50 * 10 });
    expect(t.position).toBe(2.5);
    expect(t.ctr).toBeCloseTo(100 / 1010);
    expect(totalsFromSums({ clicks: 0, impressions: 0, positionSum: 0 })).toEqual({ clicks: 0, impressions: 0, ctr: 0, position: 0 });
  });

  const last = "2026-12-07";
  const sums = (clicks: number, impressions: number, position: number) => ({ clicks, impressions, positionSum: position * impressions });
  const kw = (query: string, cur: ReturnType<typeof sums>, prev: ReturnType<typeof sums>, weeklyClicks: Record<string, number> = {}, pinned = false): KeywordSummary => ({ query, pinned, cur, prev, weeklyClicks });
  const trend: TrendWeek[] = [
    { week: "2026-11-02", ...sums(10, 100, 5) }, // previous window
    { week: "2026-11-16", ...sums(20, 200, 5) }, // current window
    { week: "2026-12-07", ...sums(40, 400, 4) },
  ];

  it("labels keywords as up, down, new and lost against the previous window", () => {
    const r = buildKeywordReport(
      [
        kw("crm india", sums(30, 300, 3), sums(10, 100, 6), { "2026-11-16": 10, "2026-12-07": 20 }),
        kw("crm pricing", sums(5, 100, 9), sums(5, 100, 4)),
        kw("free crm", sums(4, 50, 7), sums(0, 0, 0)),
        kw("old term", sums(0, 0, 0), sums(3, 40, 8)),
        kw("steady", sums(2, 50, 5), sums(2, 50, 5.2)),
      ],
      trend,
      last,
      4,
    );
    const by = Object.fromEntries(r.keywords.map((k) => [k.query, k]));
    expect(by["crm india"].status).toBe("up");
    expect(by["crm india"].positionGain).toBe(3);
    expect(by["crm india"].clicksChange).toBe(200);
    expect(by["crm india"].series).toEqual([10, 0, 0, 20]);
    expect(by["crm pricing"].status).toBe("down");
    expect(by["free crm"].status).toBe("new");
    expect(by["free crm"].positionGain).toBeNull();
    expect(by["old term"].status).toBe("lost");
    expect(by["steady"].status).toBe("flat");
  });

  it("splits trend totals into the current and previous windows", () => {
    const r = buildKeywordReport([], trend, last, 4);
    expect(r.weeks).toEqual(["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"]);
    expect(r.comparable).toBe(true);
    expect(r.current.clicks).toBe(60);
    expect(r.previous?.clicks).toBe(10);
    expect(r.trend.map((t) => t.clicks)).toEqual([20, 0, 0, 40]);
  });

  it("has nothing to compare when the previous window is empty", () => {
    const r = buildKeywordReport([kw("crm", sums(5, 50, 3), sums(0, 0, 0))], trend.slice(1), last, 4);
    expect(r.comparable).toBe(false);
    expect(r.previous).toBeNull();
    expect(r.keywords[0].status).toBe("flat");
    expect(r.keywords[0].clicksChange).toBeNull();
  });

  it("keeps pinned keywords on top and sorts missing positions last", () => {
    const r = buildKeywordReport(
      [kw("a", sums(50, 500, 8), sums(0, 0, 0)), kw("b", sums(1, 10, 2), sums(0, 0, 0)), kw("pinned none", sums(0, 0, 0), sums(0, 0, 0), {}, true)],
      trend,
      last,
      4,
    );
    expect(selectKeywords(r.keywords, { sort: "clicks" }).map((k) => k.query)).toEqual(["pinned none", "a", "b"]);
    expect(selectKeywords(r.keywords.filter((k) => !k.pinned), { sort: "position" }).map((k) => k.query)).toEqual(["b", "a"]);
    expect(selectKeywords(r.keywords, { search: "A" }).map((k) => k.query)).toEqual(["a"]);
    expect(selectKeywords(r.keywords, { filter: "pinned" })).toHaveLength(1);
  });
});

describe("pinned keyword regex", () => {
  it("escapes RE2 metacharacters and matches whole keywords", () => {
    const [p] = exactMatchPatterns(["C++ course", "what is a.i?"]);
    expect(p).toBe("^(?:c\\+\\+ course|what is a\\.i\\?)$");
    const re = new RegExp(p);
    expect(re.test("c++ course")).toBe(true);
    expect(re.test("c++ course online")).toBe(false);
  });

  it("splits long lists to stay under Search Console's 4,096 character limit", () => {
    const many = Array.from({ length: 400 }, (_, i) => `keyword number ${i} for testing`);
    const patterns = exactMatchPatterns(many);
    expect(patterns.length).toBeGreaterThan(1);
    for (const p of patterns) expect(p.length).toBeLessThanOrEqual(4096);
    expect(patterns.join("|").match(/keyword number/g)).toHaveLength(400);
  });
});

describe("keyword sync", () => {
  type Call = { url: string; body: Record<string, unknown> | null };

  function fakeGoogle(rowsFor: (body: Record<string, unknown>) => unknown[]) {
    const calls: Call[] = [];
    const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : null;
      calls.push({ url, body });
      if (url.includes("oauth2.googleapis.com/token")) return new Response(JSON.stringify({ access_token: "at" }), { status: 200 });
      return new Response(JSON.stringify({ rows: rowsFor(body ?? {}) }), { status: 200 });
    }) as typeof fetch;
    return { f, calls };
  }

  it("merges the top set with pinned keywords and lowercases them", async () => {
    const { f, calls } = fakeGoogle((body) =>
      body.dimensionFilterGroups ? [{ keys: ["Rare Term"], clicks: 0, impressions: 3, position: 41.26 }] : [{ keys: ["Best CRM"], clicks: 9.4, impressions: 120, position: 3.04 }, { keys: ["rare term"], clicks: 0, impressions: 3, position: 41 }],
    );
    const rows = await fetchKeywordWeek("at", "sc-domain:example.in", "2026-11-30", ["rare term"], f);
    expect(rows).toEqual([
      { week: "2026-11-30", query: "best crm", clicks: 9, impressions: 120, position: 3 },
      { week: "2026-11-30", query: "rare term", clicks: 0, impressions: 3, position: 41 },
    ]);
    const top = calls.find((c) => c.body && !c.body.dimensionFilterGroups)!;
    expect(top.body).toMatchObject({ startDate: "2026-11-30", endDate: "2026-12-06", dimensions: ["query"], rowLimit: 1000, type: "web" });
    expect(calls.some((c) => c.body?.dimensionFilterGroups)).toBe(true);
  });

  /** Just enough of the Supabase query builder for syncKeywordHistory. */
  function fakeDb(conn: Record<string, unknown>) {
    const writes: { table: string; op: string; payload?: unknown; filters: Record<string, unknown> }[] = [];
    const builder = (table: string) => {
      const state = { op: "select", payload: undefined as unknown, filters: {} as Record<string, unknown> };
      const result = () => {
        if (state.op !== "select") writes.push({ table, ...state });
        if (table === "gsc_connections" && state.op === "select") return { data: conn, error: null };
        if (table === "gsc_tracked_keywords") return { data: [], error: null };
        return { data: null, error: null };
      };
      const b: Record<string, unknown> = {
        select: () => b,
        eq: (k: string, v: unknown) => ((state.filters[k] = v), b),
        order: () => b,
        limit: () => b,
        maybeSingle: async () => result(),
        update: (p: unknown) => ((state.op = "update"), (state.payload = p), b),
        delete: () => ((state.op = "delete"), b),
        insert: async (p: unknown) => ((state.op = "insert"), (state.payload = p), result()),
        then: (res: (v: unknown) => unknown) => Promise.resolve(result()).then(res),
      };
      return b;
    };
    return { db: { from: builder } as never, writes };
  }

  it("backfills 69 weeks on first sync and marks the backfill done", async () => {
    process.env.GSC_TOKEN_KEY = Buffer.alloc(32, 7).toString("base64");
    const { seal } = await import("@/server/security/secret-box");
    const { db, writes } = fakeDb({ site_url: "sc-domain:example.in", refresh_token_enc: seal("rt"), keywords_backfilled_at: null, keywords_backfill_started_at: null });
    const { f, calls } = fakeGoogle(() => [{ keys: ["crm"], clicks: 1, impressions: 10, position: 2 }]);
    const r = await syncKeywordHistory(db, "p1", { now: new Date("2026-12-10T12:00:00Z"), fetch: f });
    expect(r).toEqual({ ok: true, weeks: 69 });
    expect(calls.filter((c) => c.url.includes("searchAnalytics"))).toHaveLength(69);
    const inserts = writes.filter((w) => w.table === "gsc_keyword_weeks" && w.op === "insert");
    expect(inserts).toHaveLength(69);
    const done = writes.filter((w) => w.table === "gsc_connections" && w.op === "update").at(-1)!;
    expect(done.payload).toMatchObject({ keywords_backfill_started_at: null });
    expect((done.payload as Record<string, unknown>).keywords_backfilled_at).toBeTruthy();
  });

  it("skips while another backfill is running", async () => {
    const { db } = fakeDb({ site_url: "sc-domain:example.in", refresh_token_enc: "x", keywords_backfilled_at: null, keywords_backfill_started_at: "2026-12-10T11:55:00Z" });
    const r = await syncKeywordHistory(db, "p1", { now: new Date("2026-12-10T12:00:00Z"), fetch: (async () => new Response("{}")) as typeof fetch });
    expect(r).toEqual({ ok: true, weeks: 0, skipped: "running" });
  });
});
