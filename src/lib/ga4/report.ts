// GA4 maths for the Google Analytics page. Pure and browser-safe: the server stores daily rows per
// channel and per AI-assistant source (src/server/ga4/sync.ts); everything here turns them into totals,
// changes, a daily trend and per-assistant figures.

export type Ga4Metrics = { sessions: number; engagedSessions: number; keyEvents: number; revenue: number };
export type ChannelDay = { day: string; channel: string } & Ga4Metrics;
export type AiDay = { day: string; source: string } & Ga4Metrics;
export type LandingPage = { landingPage: string; sessions: number; keyEvents: number; revenue: number };

export const GA4_RANGES = [
  { value: "28d", label: "28 days", days: 28 },
  { value: "90d", label: "90 days", days: 90 },
  { value: "365d", label: "12 months", days: 365 },
] as const;
export type Ga4Range = (typeof GA4_RANGES)[number]["value"];

export function parseGa4Range(raw: string | undefined | null): Ga4Range {
  return GA4_RANGES.some((r) => r.value === raw) ? (raw as Ga4Range) : "28d";
}
export const ga4RangeDays = (r: Ga4Range) => GA4_RANGES.find((x) => x.value === r)!.days;

/** Days loaded on first sync: about 16 months, Google's own default retention. */
export const GA4_BACKFILL_DAYS = 480;
/** Recent days re-fetched on every sync, because GA4 keeps processing the last few days. */
export const GA4_REFRESH_DAYS = 7;

/** Which AI assistant a GA4 session source belongs to. Checked in order. */
const AI_SOURCES: { name: string; engine: string | null; pattern: RegExp }[] = [
  { name: "ChatGPT", engine: "chatgpt", pattern: /chatgpt\.com|chat\.openai\.com|openai\.com|\bchatgpt\b/i },
  { name: "Perplexity", engine: "perplexity", pattern: /perplexity/i },
  { name: "Gemini", engine: "gemini", pattern: /gemini\.google|bard\.google/i },
  { name: "Claude", engine: "claude", pattern: /claude\.ai|anthropic/i },
  { name: "Copilot", engine: null, pattern: /copilot\.microsoft|copilot\.cloud|bing\.com\/chat/i },
  { name: "Grok", engine: "grok", pattern: /grok\.com|\bx\.ai\b/i },
  { name: "Meta AI", engine: null, pattern: /meta\.ai/i },
  { name: "DeepSeek", engine: null, pattern: /deepseek/i },
  { name: "Other AI", engine: null, pattern: /you\.com|phind\.com|poe\.com|mistral\.ai|chat\.qwen/i },
];

/** RE2 pattern for GA4's PARTIAL_REGEXP filter on sessionSource: every AI source above. */
export const GA4_AI_SOURCE_REGEX =
  "chatgpt\\.com|openai\\.com|chatgpt|perplexity|gemini\\.google|bard\\.google|claude\\.ai|anthropic|copilot\\.microsoft|copilot\\.cloud|grok\\.com|x\\.ai|meta\\.ai|deepseek|you\\.com|phind\\.com|poe\\.com|mistral\\.ai|chat\\.qwen";

export function aiAssistantFor(source: string): { name: string; engine: string | null } | null {
  const hit = AI_SOURCES.find((s) => s.pattern.test(source));
  return hit ? { name: hit.name, engine: hit.engine } : null;
}

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => iso(new Date(`${day}T00:00:00Z`).getTime() + n * DAY);

/** GA4 reports dates as YYYYMMDD. */
export function ga4Date(raw: string): string | null {
  return /^\d{8}$/.test(raw) ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}` : null;
}

/** The newest complete day: yesterday, in UTC. Today is still being processed by Google. */
export function latestCompleteDay(now: Date): string {
  return iso(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - DAY);
}

const ZERO: Ga4Metrics = { sessions: 0, engagedSessions: 0, keyEvents: 0, revenue: 0 };
const add = (a: Ga4Metrics, b: Ga4Metrics): Ga4Metrics => ({
  sessions: a.sessions + b.sessions,
  engagedSessions: a.engagedSessions + b.engagedSessions,
  keyEvents: a.keyEvents + b.keyEvents,
  revenue: a.revenue + b.revenue,
});
const sum = (rows: Ga4Metrics[]) => rows.reduce(add, ZERO);

export function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export type Totals = Ga4Metrics & { engagementRate: number };
const totals = (m: Ga4Metrics): Totals => ({ ...m, engagementRate: m.sessions > 0 ? m.engagedSessions / m.sessions : 0 });

export type AssistantRow = { name: string; engine: string | null; sessions: number; keyEvents: number; revenue: number; sessionsChange: number | null; sources: string[] };
export type ChannelRow = { channel: string; sessions: number; keyEvents: number; revenue: number; sessionsChange: number | null };

export type AnalyticsReport = {
  from: string;
  to: string;
  comparable: boolean;
  current: Totals;
  previous: Totals | null;
  ai: Totals & { share: number };
  aiPrevious: Totals | null;
  trend: { day: string; sessions: number; aiSessions: number }[];
  assistants: AssistantRow[];
  channels: ChannelRow[];
};

/** `to` is the newest day shown; the current window is `days` days ending there, the previous one right before. */
export function buildAnalyticsReport(channelRows: ChannelDay[], aiRows: AiDay[], to: string, days: number): AnalyticsReport {
  const from = addDays(to, -days + 1);
  const prevFrom = addDays(from, -days);
  const inCur = (d: string) => d >= from && d <= to;
  const inPrev = (d: string) => d >= prevFrom && d < from;

  const cur = channelRows.filter((r) => inCur(r.day));
  const prev = channelRows.filter((r) => inPrev(r.day));
  const aiCur = aiRows.filter((r) => inCur(r.day));
  const aiPrev = aiRows.filter((r) => inPrev(r.day));
  const comparable = prev.some((r) => r.sessions > 0);

  const current = totals(sum(cur));
  const aiTotals = totals(sum(aiCur));

  const byDay = new Map<string, { sessions: number; aiSessions: number }>();
  for (let d = from; d <= to; d = addDays(d, 1)) byDay.set(d, { sessions: 0, aiSessions: 0 });
  for (const r of cur) byDay.get(r.day)!.sessions += r.sessions;
  for (const r of aiCur) byDay.get(r.day)!.aiSessions += r.sessions;

  const group = <T extends { sessions: number }>(rows: T[], key: (r: T) => string) => {
    const m = new Map<string, T[]>();
    for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
    return m;
  };
  const assistantOf = (r: AiDay) => aiAssistantFor(r.source)?.name ?? "Other AI";
  const prevByAssistant = group(aiPrev, assistantOf);
  const assistants: AssistantRow[] = [...group(aiCur, assistantOf).entries()]
    .map(([name, rows]) => {
      const m = sum(rows);
      const p = sum(prevByAssistant.get(name) ?? []);
      return {
        name,
        engine: aiAssistantFor(rows[0].source)?.engine ?? null,
        sessions: m.sessions,
        keyEvents: m.keyEvents,
        revenue: m.revenue,
        sessionsChange: comparable ? pctChange(m.sessions, p.sessions) : null,
        sources: [...new Set(rows.map((r) => r.source))].slice(0, 5),
      };
    })
    .sort((a, b) => b.sessions - a.sessions);

  const prevByChannel = group(prev, (r) => r.channel);
  const channels: ChannelRow[] = [...group(cur, (r) => r.channel).entries()]
    .map(([channel, rows]) => {
      const m = sum(rows);
      return { channel, sessions: m.sessions, keyEvents: m.keyEvents, revenue: m.revenue, sessionsChange: comparable ? pctChange(m.sessions, sum(prevByChannel.get(channel) ?? []).sessions) : null };
    })
    .sort((a, b) => b.sessions - a.sessions);

  return {
    from,
    to,
    comparable,
    current,
    previous: comparable ? totals(sum(prev)) : null,
    ai: { ...aiTotals, share: current.sessions > 0 ? Math.round((aiTotals.sessions / current.sessions) * 1000) / 10 : 0 },
    aiPrevious: comparable ? totals(sum(aiPrev)) : null,
    trend: [...byDay.entries()].map(([day, v]) => ({ day, ...v })),
    assistants,
    channels,
  };
}
