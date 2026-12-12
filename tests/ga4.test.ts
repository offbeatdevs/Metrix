import { describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { addDays, aiAssistantFor, buildAnalyticsReport, ga4Date, GA4_AI_SOURCE_REGEX, latestCompleteDay, parseGa4Range, type AiDay, type ChannelDay } from "@/lib/ga4/report";
import { pickProperty, type Ga4Property } from "@/server/ga4/oauth";
import { syncGa4Connection } from "@/server/ga4/sync";

vi.stubEnv("GSC_TOKEN_KEY", randomBytes(32).toString("base64"));

const m = (sessions: number, keyEvents = 0, revenue = 0, engagedSessions = 0) => ({ sessions, keyEvents, revenue, engagedSessions });

describe("ga4 report maths", () => {
  const to = "2026-12-10";
  const channels: ChannelDay[] = [
    { day: "2026-12-10", channel: "Organic Search", ...m(100, 4, 400, 60) },
    { day: "2026-12-09", channel: "Referral", ...m(50, 1, 100, 30) },
    { day: "2026-11-30", channel: "Organic Search", ...m(80, 2, 200, 40) }, // previous 7-day window
  ];
  const ai: AiDay[] = [
    { day: "2026-12-10", source: "chatgpt.com", ...m(20, 2, 250) },
    { day: "2026-12-09", source: "perplexity.ai", ...m(5) },
    { day: "2026-12-08", source: "chat.openai.com", ...m(4) },
    { day: "2026-11-29", source: "chatgpt.com", ...m(8) },
  ];

  it("totals the current window and compares with the one before", () => {
    const r = buildAnalyticsReport(channels, ai, to, 7);
    expect(r.from).toBe("2026-12-04");
    expect(r.current).toMatchObject({ sessions: 150, keyEvents: 5, revenue: 500, engagedSessions: 90 });
    expect(r.current.engagementRate).toBeCloseTo(0.6);
    expect(r.comparable).toBe(true);
    expect(r.previous?.sessions).toBe(80);
    expect(r.trend).toHaveLength(7);
    expect(r.trend.at(-1)).toEqual({ day: "2026-12-10", sessions: 100, aiSessions: 20 });
  });

  it("groups AI sources by assistant and shows their share of sessions", () => {
    const r = buildAnalyticsReport(channels, ai, to, 7);
    expect(r.ai.sessions).toBe(29);
    expect(r.ai.share).toBe(19.3);
    const chatgpt = r.assistants.find((a) => a.name === "ChatGPT")!;
    expect(chatgpt).toMatchObject({ sessions: 24, revenue: 250, engine: "chatgpt", sessionsChange: 200 });
    expect(chatgpt.sources.sort()).toEqual(["chat.openai.com", "chatgpt.com"]);
    expect(r.assistants.map((a) => a.name)).toEqual(["ChatGPT", "Perplexity"]);
  });

  it("has nothing to compare against when the earlier window is empty", () => {
    const r = buildAnalyticsReport(channels.slice(0, 2), [], to, 7);
    expect(r.comparable).toBe(false);
    expect(r.previous).toBeNull();
    expect(r.channels[0].sessionsChange).toBeNull();
  });

  it("recognises assistants and keeps the GA4 regex in step with them", () => {
    const re = new RegExp(GA4_AI_SOURCE_REGEX, "i");
    for (const src of ["chatgpt.com", "chat.openai.com", "perplexity.ai", "gemini.google.com", "claude.ai", "copilot.microsoft.com", "grok.com", "meta.ai", "chat.deepseek.com", "you.com"]) {
      expect(re.test(src), src).toBe(true);
      expect(aiAssistantFor(src), src).not.toBeNull();
    }
    expect(aiAssistantFor("google")).toBeNull();
    expect(aiAssistantFor("gemini.google.com")?.name).toBe("Gemini");
  });

  it("parses GA4 dates, ranges and the newest complete day", () => {
    expect(ga4Date("20261210")).toBe("2026-12-10");
    expect(ga4Date("bad")).toBeNull();
    expect(parseGa4Range("90d")).toBe("90d");
    expect(parseGa4Range("x")).toBe("28d");
    expect(latestCompleteDay(new Date("2026-12-11T03:00:00Z"))).toBe("2026-12-10");
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
  });
});

describe("ga4 property matching", () => {
  const props: Ga4Property[] = [
    { id: "properties/1", name: "Old site", account: "A", uri: "https://old.example.org" },
    { id: "properties/2", name: "Main", account: "A", uri: "https://www.gaurav-sharma.in/" },
    { id: "properties/3", name: "Shop", account: "B", uri: "https://shop.other.com" },
  ];
  it("picks the property whose web stream is the brand's domain", () => {
    expect(pickProperty(props, "gaurav-sharma.in")).toBe("properties/2");
    expect(pickProperty(props, "https://www.gaurav-sharma.in")).toBe("properties/2");
    expect(pickProperty(props, "nomatch.com")).toBeNull();
    expect(pickProperty([props[0]], null)).toBe("properties/1");
  });
});

describe("ga4 sync", () => {
  function fakeGoogle() {
    const bodies: Record<string, unknown>[] = [];
    const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) return new Response(JSON.stringify({ access_token: "at" }));
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      bodies.push(body);
      const dims = (body.dimensions as { name: string }[]).map((d) => d.name).join(",");
      const rows =
        dims === "date,sessionDefaultChannelGroup"
          ? [{ dimensionValues: [{ value: "20261210" }, { value: "Organic Search" }], metricValues: [{ value: "100" }, { value: "60" }, { value: "4" }, { value: "400.5" }] }]
          : dims === "date,sessionSource"
            ? [
                { dimensionValues: [{ value: "20261210" }, { value: "ChatGPT.com" }], metricValues: [{ value: "20" }, { value: "12" }, { value: "2" }, { value: "250" }] },
                { dimensionValues: [{ value: "20261210" }, { value: "chatgpt.com" }], metricValues: [{ value: "1" }, { value: "1" }, { value: "0" }, { value: "0" }] },
              ]
            : [{ dimensionValues: [{ value: "/pricing" }], metricValues: [{ value: "40" }, { value: "3" }, { value: "300" }] }];
      return new Response(JSON.stringify({ rows }));
    }) as typeof fetch;
    return { f, bodies };
  }

  function fakeDb(conn: Record<string, unknown>) {
    const writes: { table: string; op: string; payload?: unknown }[] = [];
    const builder = (table: string) => {
      const st = { op: "select", payload: undefined as unknown };
      const result = () => {
        if (st.op !== "select") writes.push({ table, ...st });
        return table === "ga4_connections" && st.op === "select" ? { data: conn, error: null } : { data: null, error: null };
      };
      const b: Record<string, unknown> = {
        select: () => b,
        eq: () => b,
        gte: () => b,
        maybeSingle: async () => result(),
        update: (p: unknown) => ((st.op = "update"), (st.payload = p), b),
        delete: () => ((st.op = "delete"), b),
        insert: async (p: unknown) => ((st.op = "insert"), (st.payload = p), result()),
        then: (res: (v: unknown) => unknown) => Promise.resolve(result()).then(res),
      };
      return b;
    };
    return { db: { from: builder } as never, writes };
  }

  it("loads 16 months on first sync, merges sources case-insensitively and marks the backfill", async () => {
    const { seal } = await import("@/server/security/secret-box");
    const { db, writes } = fakeDb({ property_id: "properties/2", refresh_token_enc: seal("rt"), backfilled_at: null });
    const { f, bodies } = fakeGoogle();
    const r = await syncGa4Connection(db, "p1", { now: new Date("2026-12-11T03:00:00Z"), fetch: f });
    expect(r).toEqual({ ok: true, days: 480 });
    const channelReq = bodies.find((b) => (b.dimensions as { name: string }[])[1]?.name === "sessionDefaultChannelGroup")!;
    expect(channelReq.dateRanges).toEqual([{ startDate: "2025-08-18", endDate: "2026-12-10" }]);
    const aiInsert = writes.find((w) => w.table === "ga4_ai_days" && w.op === "insert")!.payload as { source: string; sessions: number }[];
    expect(aiInsert).toEqual([expect.objectContaining({ source: "chatgpt.com", sessions: 21, revenue: 250 })]);
    const channelInsert = writes.find((w) => w.table === "ga4_channel_days" && w.op === "insert")!.payload as { revenue: number }[];
    expect(channelInsert[0]).toMatchObject({ day: "2026-12-10", channel: "Organic Search", sessions: 100, revenue: 400.5 });
    const done = writes.filter((w) => w.table === "ga4_connections" && w.op === "update").at(-1)!.payload as Record<string, unknown>;
    expect(done.backfilled_at).toBeTruthy();
  });

  it("asks for a property when none is chosen", async () => {
    const { db } = fakeDb({ property_id: null, refresh_token_enc: "x", backfilled_at: null });
    expect(await syncGa4Connection(db, "p1", { fetch: fakeGoogle().f })).toEqual({ ok: false, error: "Choose which GA4 property to use." });
  });
});
