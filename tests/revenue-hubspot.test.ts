import { describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { propertyExists, syncHubspot, validateToken } from "@/server/revenue/hubspot";

vi.stubEnv("GSC_TOKEN_KEY", randomBytes(32).toString("base64"));

type Json = Record<string, unknown>;

function fakeHubspot(opts: { pages?: Json[][]; status?: number; currencies?: (string | undefined)[] } = {}) {
  const pages = opts.pages ?? [];
  const calls: { path: string; method: string; auth: string | null; body?: Json }[] = [];
  let page = 0;
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    const body = init?.body ? (JSON.parse(String(init.body)) as Json) : undefined;
    calls.push({ path: url.pathname, method: init?.method ?? "GET", auth: headers.get("authorization"), body });
    if (opts.status && opts.status !== 200) return new Response("{}", { status: opts.status });
    if (url.pathname === "/account-info/v3/details") return new Response(JSON.stringify({ portalId: 12345, companyCurrency: "inr" }));
    if (url.pathname.startsWith("/crm/v3/properties/deals/")) return new Response(url.pathname.endsWith("missing_prop") ? "{}" : JSON.stringify({ name: "x" }), { status: url.pathname.endsWith("missing_prop") ? 404 : 200 });
    if (url.pathname === "/crm/v3/objects/deals/search") {
      const results = pages[page] ?? [];
      page++;
      return new Response(JSON.stringify({ results, paging: page < pages.length ? { next: { after: String(page) } } : undefined }));
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  return { f, calls };
}

const hsDeal = (id: string, over: Record<string, string> = {}) => ({
  id,
  properties: { dealname: `Deal ${id}`, amount: "1000", closedate: "2026-10-02T00:00:00Z", hs_is_closed: "true", hs_is_closed_won: "true", hs_analytics_source: "ORGANIC_SEARCH", how_heard: "ChatGPT", ...over },
});

function fakeDb(conn: Record<string, unknown> | null) {
  const log: { table: string; op: string; payload?: unknown }[] = [];
  const from = (table: string) => {
    const st = { op: "select", payload: undefined as unknown };
    const result = () => {
      if (st.op !== "select") log.push({ table, ...st });
      if (table === "revenue_crm_connections" && st.op === "select") return { data: conn, error: null };
      if (table === "projects") return { data: { country: "IN" }, error: null };
      if (table === "revenue_settings") return { data: { hash_company_names: false }, error: null };
      if (table === "revenue_uploads" && st.op === "insert") return { data: { id: "up1" }, error: null };
      return { data: null, error: null };
    };
    const b: Record<string, unknown> = {
      select: () => b,
      eq: () => b,
      neq: () => b,
      order: () => b,
      limit: () => b,
      single: async () => result(),
      maybeSingle: async () => result(),
      insert: (p: unknown) => ((st.op = "insert"), (st.payload = p), b),
      update: (p: unknown) => ((st.op = "update"), (st.payload = p), b),
      delete: () => ((st.op = "delete"), b),
      then: (res: (v: unknown) => unknown) => Promise.resolve(result()).then(res),
    };
    return b;
  };
  return { db: { from } as never, log };
}

describe("HubSpot connector", () => {
  it("reads the portal and refuses a bad token", async () => {
    expect(await validateToken("pat-na1-test-token-00000000", fakeHubspot().f)).toEqual({ portalId: "12345", currency: "INR" });
    await expect(validateToken("pat-bad", fakeHubspot({ status: 401 }).f)).rejects.toThrow(/401/);
  });

  it("checks that a custom property exists on deals", async () => {
    const { f } = fakeHubspot();
    expect(await propertyExists("pat-x", "how_heard", f)).toBe(true);
    expect(await propertyExists("pat-x", "missing_prop", f)).toBe(false);
    expect(await propertyExists("pat-x", "Bad Name!", f)).toBe(false);
  });

  it("imports every page of deals, read-only, and stores them through the same detection as a CSV", async () => {
    const { seal } = await import("@/server/security/secret-box");
    const { f, calls } = fakeHubspot({ pages: [[hsDeal("1"), hsDeal("2", { hs_is_closed_won: "false" })], [hsDeal("3"), hsDeal("4", { dealname: "" })]] });
    const { db, log } = fakeDb({ org_id: "o1", token_enc: seal("pat-na1-secret-token-0000"), self_reported_property: "how_heard", call_note_property: null });
    const r = await syncHubspot(db, "p1", { now: new Date("2026-12-12T00:00:00Z"), fetch: f });
    expect(r).toEqual({ ok: true, deals: 3 });

    // Only reads: GET account details and POST to the search endpoint, never a write path.
    expect(calls.every((c) => c.path === "/account-info/v3/details" || c.path === "/crm/v3/objects/deals/search")).toBe(true);
    expect(calls.every((c) => c.auth === "Bearer pat-na1-secret-token-0000")).toBe(true);
    const searches = calls.filter((c) => c.path.endsWith("/search"));
    expect(searches).toHaveLength(2);
    expect((searches[0].body as { properties: string[] }).properties).toContain("how_heard");
    expect((searches[1].body as { after: string }).after).toBe("1");

    const dealsInserted = log.find((l) => l.table === "revenue_deals" && l.op === "insert")!.payload as { status: string; source: string; currency: string; ga4_channel: string }[];
    expect(dealsInserted.map((d) => d.status)).toEqual(["won", "lost", "won"]);
    expect(dealsInserted[0]).toMatchObject({ source: "ChatGPT", currency: "INR", ga4_channel: "Organic Search" });
    const conn = log.filter((l) => l.table === "revenue_crm_connections" && l.op === "update").at(-1)!.payload as Record<string, unknown>;
    expect(conn).toMatchObject({ last_error: null, deal_count: 3 });
  });

  it("refuses to mix currencies and says so", async () => {
    const { seal } = await import("@/server/security/secret-box");
    const { f } = fakeHubspot({ pages: [[hsDeal("1", { deal_currency_code: "USD" }), hsDeal("2", { deal_currency_code: "INR" })]] });
    const { db, log } = fakeDb({ org_id: "o1", token_enc: seal("pat-na1-secret-token-0000"), self_reported_property: null, call_note_property: null });
    const r = await syncHubspot(db, "p1", { fetch: f });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/more than one currency/);
    expect(log.some((l) => l.table === "revenue_deals")).toBe(false);
  });

  it("explains a refused token and keeps the existing deals", async () => {
    const { seal } = await import("@/server/security/secret-box");
    const { db, log } = fakeDb({ org_id: "o1", token_enc: seal("pat-na1-secret-token-0000"), self_reported_property: null, call_note_property: null });
    const r = await syncHubspot(db, "p1", { fetch: fakeHubspot({ status: 401 }).f });
    expect(!r.ok && r.error).toMatch(/refused the token/);
    expect(log.some((l) => l.table === "revenue_uploads" && l.op === "delete")).toBe(false);
  });

  it("reports a brand with no connection", async () => {
    const { db } = fakeDb(null);
    expect(await syncHubspot(db, "p1")).toEqual({ ok: false, error: "HubSpot is not connected for this brand." });
  });
});
