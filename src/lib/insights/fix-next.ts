import { contentWords, overlaps, queryToPrompt } from "@/lib/gsc/demand";
import type { KeywordRow } from "@/lib/gsc/keywords";

// "What to fix next": turns a brand's Search Console keywords (last 4 weeks vs the 4 before), its AI
// check results per prompt and, when connected, its GA4 conversion rates into a short ranked list of
// things to do. Pure and browser-safe; every number shown comes from stored data, and every estimate
// says what it assumes.
//
// Limits worth knowing: Search Console data here is per keyword, not per page, so a suggestion never
// names a page. Click estimates use typical click rates by position, not this site's own curve.

export type Ga4Site = { sessions: number; keyEvents: number; revenue: number };
export type PromptInput = { id: string; text: string; visibility: number | null; outOf: number };

export type SuggestionType = "quick_win" | "low_ctr" | "falling" | "ai_gap" | "track_in_ai" | "rising";

export const TYPE_LABEL: Record<SuggestionType, string> = {
  quick_win: "Quick win",
  low_ctr: "Low click rate",
  falling: "Losing ground",
  ai_gap: "AI gap",
  track_in_ai: "Not tracked in AI",
  rising: "Rising",
};

export type Suggestion = {
  id: string;
  type: SuggestionType;
  keyword: string;
  title: string;
  /** The numbers behind it, in one sentence. */
  why: string;
  /** What to do. */
  action: string;
  impressions: number;
  position: number;
  clicks: number;
  /** Estimated extra (or recoverable) clicks over four weeks; null where no click estimate makes sense. */
  extraClicks: number | null;
  /** Rough key events and revenue those clicks could bring if the site's conversion rate holds. Needs GA4. */
  extraKeyEvents: number | null;
  extraRevenue: number | null;
  /** The tracked AI prompt this keyword matches, for AI gaps. */
  matchedPrompt?: { text: string; visibility: number };
  /** A prompt to add so the keyword is also tracked in AI answers. */
  suggestedPrompt?: string;
  /** Sort key: estimated clicks (or a click-equivalent for AI suggestions). Not shown. */
  score: number;
};

/** Typical organic click rate by average position (broad industry averages, not a promise). */
export function ctrAt(position: number): number {
  const table = [0.3, 0.16, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018];
  if (position <= 1) return table[0];
  if (position <= 10) {
    const lo = Math.floor(position);
    const t = position - lo;
    return table[lo - 1] + (table[Math.min(lo, 9)] - table[lo - 1]) * t;
  }
  if (position <= 15) return 0.01;
  if (position <= 20) return 0.007;
  return 0.004;
}

/** Below this many impressions in four weeks a keyword is too small to say anything about. */
export const MIN_IMPRESSIONS = 30;
const TARGET_POSITION = 3;
const MIN_EXTRA_CLICKS = 3;
const AI_VISIBILITY_LOW = 30;
const MAX_SUGGESTIONS = 40;
const MAX_TRACK_IN_AI = 3;

const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

export type FixNextInput = {
  keywords: KeywordRow[];
  prompts: PromptInput[];
  site: Ga4Site | null;
  /** True when Search Console history for the previous four weeks exists, so "falling" and "rising" mean something. */
  comparable: boolean;
};

export type FixNextResult = {
  suggestions: Suggestion[];
  /** Top keywords that are already working. */
  winning: KeywordRow[];
  /** Estimated clicks over four weeks if the click-based suggestions pay off, one per keyword. */
  totalExtraClicks: number;
  totalExtraRevenue: number | null;
};

function bestPromptMatch(keyword: string, prompts: PromptInput[]): PromptInput | null {
  const words = contentWords(keyword);
  let best: PromptInput | null = null;
  for (const p of prompts) {
    if (p.outOf > 0 && overlaps(words, contentWords(p.text)) && (!best || p.outOf > best.outOf)) best = p;
  }
  return best;
}

export function buildFixNext({ keywords, prompts, site, comparable }: FixNextInput): FixNextResult {
  const convert = site && site.sessions >= 100 ? { events: site.keyEvents / site.sessions, revenue: site.revenue / site.sessions } : null;
  const withEstimates = (clicks: number) => ({
    extraKeyEvents: convert ? Math.round(clicks * convert.events * 10) / 10 : null,
    extraRevenue: convert && convert.revenue > 0 ? Math.round(clicks * convert.revenue) : null,
  });

  const clickBased = new Map<string, Suggestion>();
  const others: Suggestion[] = [];
  let trackInAi = 0;

  const consider = (s: Suggestion) => {
    const prev = clickBased.get(s.keyword);
    // One click-based fix per keyword. "Losing ground" is the diagnosis, so it always wins; otherwise the biggest estimate.
    const better = prev && prev.type !== "falling" && (s.type === "falling" || (s.extraClicks ?? 0) > (prev.extraClicks ?? 0));
    if (!prev || better) clickBased.set(s.keyword, s);
  };

  for (const k of keywords) {
    const c = k.current;
    if (c.impressions < MIN_IMPRESSIONS || c.position <= 0) continue;
    const base = { keyword: k.query, impressions: c.impressions, position: c.position, clicks: c.clicks };

    // Quick win: on page one or two but below the top results; moving to position 3 is realistic.
    if (c.position >= 4 && c.position <= 15 && c.impressions >= 40) {
      const extra = Math.round(c.impressions * (ctrAt(TARGET_POSITION) - c.ctr));
      if (extra >= MIN_EXTRA_CLICKS) {
        consider({
          ...base,
          id: `quick:${k.query}`,
          type: "quick_win",
          title: `Push "${k.query}" up from position ${r1(c.position)}`,
          why: `${c.impressions.toLocaleString("en-IN")} impressions in four weeks at an average position of ${r1(c.position)}, so only ${pct(c.ctr)} of searchers click.`,
          action: "Strengthen the page that ranks for it: answer the question more fully, add the exact phrase to the title and first paragraph, and link to it from related pages.",
          extraClicks: extra,
          ...withEstimates(extra),
          score: extra,
        });
      }
    }

    // Low click rate: already high up, but far fewer clicks than that position usually gets.
    if (c.position <= 10 && c.impressions >= 100) {
      const expected = ctrAt(c.position);
      if (c.ctr < expected * 0.6) {
        const extra = Math.round(c.impressions * (expected * 0.85 - c.ctr));
        if (extra >= MIN_EXTRA_CLICKS) {
          consider({
            ...base,
            id: `ctr:${k.query}`,
            type: "low_ctr",
            title: `People see "${k.query}" but don't click`,
            why: `Position ${r1(c.position)} usually gets about ${pct(expected)} of clicks; this keyword gets ${pct(c.ctr)} from ${c.impressions.toLocaleString("en-IN")} impressions.`,
            action: "Rewrite the page title and description to match what searchers want: lead with the answer or the benefit, and make it different from the results around it.",
            extraClicks: extra,
            ...withEstimates(extra),
            score: extra,
          });
        }
      }
    }

    // Losing ground: clicks fell by 30% or more, or the position dropped by three places or more.
    const p = k.previous;
    if (comparable && p) {
      const lost = p.clicks - c.clicks;
      const droppedFar = k.positionGain !== null && k.positionGain <= -3 && p.impressions >= 50;
      if ((p.clicks >= 8 && c.clicks <= p.clicks * 0.7) || droppedFar) {
        const recoverable = Math.max(0, lost);
        consider({
          ...base,
          id: `fall:${k.query}`,
          type: "falling",
          title: `"${k.query}" is losing ground`,
          why: `Clicks went from ${p.clicks} to ${c.clicks} and the average position from ${r1(p.position)} to ${r1(c.position)} compared with the four weeks before.`,
          action: "Check what changed: a rewritten or removed page, a new competitor result, or a technical issue. Refresh the page with current facts and re-check it renders and is indexed.",
          extraClicks: recoverable > 0 ? recoverable : null,
          ...(recoverable > 0 ? withEstimates(recoverable) : { extraKeyEvents: null, extraRevenue: null }),
          score: Math.max(recoverable, 1),
        });
      }
      // Rising: worth knowing about and protecting; ranked low.
      if (k.positionGain !== null && k.positionGain >= 3 && c.clicks >= 5 && (k.clicksChange ?? 0) >= 30) {
        others.push({
          ...base,
          id: `rise:${k.query}`,
          type: "rising",
          title: `"${k.query}" is climbing`,
          why: `Up ${r1(k.positionGain)} places to position ${r1(c.position)}, with clicks up ${k.clicksChange}% to ${c.clicks}.`,
          action: "Build on it: add a related section, link to it from your strongest pages, and keep the content current while it has momentum.",
          extraClicks: null,
          extraKeyEvents: null,
          extraRevenue: null,
          score: Math.max(1, (c.clicks - p.clicks) * 0.2),
        });
      }
    }

    // AI gap and "not tracked in AI": a keyword that does well on Google, compared with AI answers.
    if (c.position <= 10) {
      const match = bestPromptMatch(k.query, prompts);
      if (match && match.visibility !== null && match.visibility < AI_VISIBILITY_LOW) {
        others.push({
          ...base,
          id: `gap:${k.query}`,
          type: "ai_gap",
          title: `Google shows you for "${k.query}", AI doesn't`,
          why: `You're at position ${r1(c.position)} on Google, but AI assistants name you in only ${match.visibility}% of answers to "${match.text}".`,
          action: "Open that prompt's answers to see who AI names instead and which sources it cites. Then get your brand onto those sources and make the page state the answer plainly.",
          extraClicks: null,
          extraKeyEvents: null,
          extraRevenue: null,
          matchedPrompt: { text: match.text, visibility: match.visibility },
          score: c.impressions * 0.04 * (1 - match.visibility / 100),
        });
      } else if (!match && c.clicks >= 3 && trackInAi < MAX_TRACK_IN_AI) {
        trackInAi++;
        others.push({
          ...base,
          id: `track:${k.query}`,
          type: "track_in_ai",
          title: `Track "${k.query}" in AI answers`,
          why: `It brings ${c.clicks} clicks from Google at position ${r1(c.position)}, but none of your tracked prompts cover it, so you can't see whether AI recommends you for it.`,
          action: "Add it as a prompt and run a check. If AI leaves you out, it becomes an AI gap with sources to go after.",
          extraClicks: null,
          extraKeyEvents: null,
          extraRevenue: null,
          suggestedPrompt: queryToPrompt(k.query),
          score: c.impressions * 0.01,
        });
      }
    }
  }

  const suggestions = [...clickBased.values(), ...others].sort((a, b) => b.score - a.score || a.keyword.localeCompare(b.keyword)).slice(0, MAX_SUGGESTIONS);

  const unique = [...clickBased.values()].filter((s) => s.extraClicks !== null);
  const totalExtraClicks = unique.reduce((sum, s) => sum + (s.extraClicks ?? 0), 0);
  const revenues = unique.map((s) => s.extraRevenue).filter((v): v is number => v !== null);

  const winning = keywords
    .filter((k) => k.current.clicks >= 5 && k.current.position > 0 && k.current.position <= 10)
    .sort((a, b) => b.current.clicks - a.current.clicks)
    .slice(0, 8);

  return { suggestions, winning, totalExtraClicks, totalExtraRevenue: revenues.length ? revenues.reduce((a, b) => a + b, 0) : null };
}
