// Source detection for the Revenue tab: reads the buyer's own "how did you hear about us" answer and
// the sales-call note, and names the source with a confidence label and the quoted evidence.
//
// Rules are plain keyword patterns, checked in order: AI engines first, then other channels. Bump
// RULES_VERSION whenever a rule changes, so stored classifications say which rules produced them.

export const RULES_VERSION = "2026-12-12.1";

export type Confidence = "high" | "medium" | "low";
export type Method = "self_reported" | "call_note" | "both" | "manual";

type Rule = { source: string; isAi: boolean; pattern: RegExp; specific?: boolean };

/** Generic AI wording; a named engine in the other field always wins over this. */
export const AI_UNSPECIFIED = "AI (unspecified)";
export const UNKNOWN = "Unknown";

const RULES: Rule[] = [
  // AI engines (specific first)
  { source: "ChatGPT", isAi: true, specific: true, pattern: /\bchat\s?-?gpt\b|\bopen\s?ai\b|\bgpt-?\d/i },
  { source: "Gemini", isAi: true, specific: true, pattern: /\bgemini\b|\bbard\b/i },
  { source: "Claude", isAi: true, specific: true, pattern: /\bclaude\b|\banthropic\b/i },
  { source: "Perplexity", isAi: true, specific: true, pattern: /\bperplexity\b/i },
  { source: "Grok", isAi: true, specific: true, pattern: /\bgrok\b/i },
  { source: "Copilot", isAi: true, specific: true, pattern: /\bco-?pilot\b|\bbing\s+chat\b/i },
  { source: "Google AI Overview", isAi: true, specific: true, pattern: /\bai\s+overviews?\b|\bai\s+mode\b|\bsge\b/i },
  { source: "Meta AI", isAi: true, specific: true, pattern: /\bmeta\s+ai\b/i },
  // Assistants buyers in India name: Krutrim and Sarvam are Indian-built; Le Chat is Mistral's assistant.
  { source: "Krutrim", isAi: true, specific: true, pattern: /\bkrutrim\b/i },
  { source: "Sarvam", isAi: true, specific: true, pattern: /\bsarvam\b/i },
  { source: "Le Chat (Mistral)", isAi: true, specific: true, pattern: /\ble\s+chat\b|\bmistral\b/i },
  { source: "DeepSeek", isAi: true, specific: true, pattern: /\bdeepseek\b/i },
  { source: AI_UNSPECIFIED, isAi: true, pattern: /\b(a\.?i\.?|llm|chat\s?bot|ai\s+(tool|assistant|search|chat))\b/i },
  // Other channels. Paid ads come before Google search, so "Google ad" is an ad.
  { source: "Paid ad", isAi: false, pattern: /\bads?\b|\badvert|\bppc\b|\bsponsored\b|\bpaid\s+(search|social)\b|\bcpc\b/i },
  { source: "Review site", isAi: false, pattern: /\bg2\b|\bcapterra\b|\btrustpilot\b|\bclutch\b|\breview\s+sites?\b|\bgetapp\b/i },
  { source: "Event", isAi: false, pattern: /\bevents?\b|\bconference\b|\bwebinar\b|\bmeetup\b|\btrade\s?show\b|\bexpo\b|\bsummit\b/i },
  { source: "Podcast", isAi: false, pattern: /\bpodcasts?\b/i },
  { source: "LinkedIn", isAi: false, pattern: /\blinked\s?in\b/i },
  { source: "Social", isAi: false, pattern: /\btwitter\b|\bx\.com\b|\binstagram\b|\bfacebook\b|\byoutube\b|\breddit\b/i },
  { source: "Referral", isAi: false, pattern: /\breferr(al|ed)\b|\bword\s+of\s+mouth\b|\bfriend\b|\bcolleague\b|\bpartner\s+intro/i },
  { source: "Google search", isAi: false, pattern: /\bgoogle\b|\bsearch\s+engine\b|\bsearched\b|\bseo\b|\bbing\b/i },
];

/** Every source the rules can produce, AI ones first; used for the manual override menu. */
export const SOURCES = [...RULES.map((r) => ({ source: r.source, isAi: r.isAi })), { source: UNKNOWN, isAi: false }];

export function isAiSource(source: string): boolean {
  return RULES.some((r) => r.source === source && r.isAi);
}

type Hit = { rule: Rule; evidence: string };

/** The sentence around the match, trimmed, so every classification can quote its reason. */
function quote(text: string, index: number, length: number): string {
  const start = Math.max(0, text.lastIndexOf(".", index) + 1, index - 90);
  const endDot = text.indexOf(".", index + length);
  const end = Math.min(text.length, endDot === -1 ? text.length : endDot + 1, index + length + 90);
  return text.slice(start, end).trim();
}

export function detectIn(text: string | null | undefined): Hit | null {
  const t = (text ?? "").trim();
  if (!t) return null;
  for (const rule of RULES) {
    const m = rule.pattern.exec(t);
    if (m) return { rule, evidence: quote(t, m.index, m[0].length) };
  }
  return null;
}

export type Classification = {
  source: string;
  isAi: boolean;
  confidence: Confidence;
  method: Method | null;
  /** What the buyer or the note said, quoted, with where it came from. Empty for Unknown. */
  evidence: string;
};

const label = (m: "self_reported" | "call_note") => (m === "self_reported" ? "Buyer said" : "Call note");

export function classify(selfReported: string | null | undefined, callNote: string | null | undefined): Classification {
  const answer = detectIn(selfReported);
  const note = detectIn(callNote);

  if (!answer && !note) return { source: UNKNOWN, isAi: false, confidence: "low", method: null, evidence: "" };

  if (answer && note) {
    const a = answer.rule;
    const n = note.rule;
    const evidence = `${label("self_reported")}: "${answer.evidence}" · ${label("call_note")}: "${note.evidence}"`;
    if (a.source === n.source) return { source: a.source, isAi: a.isAi, confidence: "high", method: "both", evidence };
    // Both say AI, one names the engine: they agree, and the named engine wins.
    if (a.isAi && n.isAi && (!a.specific || !n.specific)) {
      const named = a.specific ? a : n;
      return { source: named.source, isAi: true, confidence: "high", method: "both", evidence };
    }
    // Real disagreement: keep the buyer's own words, at medium confidence.
    return { source: a.source, isAi: a.isAi, confidence: "medium", method: "self_reported", evidence };
  }

  const hit = (answer ?? note)!;
  const method = answer ? "self_reported" : "call_note";
  return { source: hit.rule.source, isAi: hit.rule.isAi, confidence: "medium", method, evidence: `${label(method)}: "${hit.evidence}"` };
}

/** A GA4 channel that is itself an AI referral (so the deal is not "recovered"). */
export function isAiChannel(channel: string | null | undefined): boolean {
  return /\bai\b|chat\s?gpt|openai|perplexity|gemini|copilot|claude|\bllm\b|grok/i.test(channel ?? "");
}

/** A GA4 channel for paid search, used for the claimed-vs-actual comparison. */
export function isPaidSearchChannel(channel: string | null | undefined): boolean {
  return /paid\s+search|\bcpc\b|\bppc\b|google\s+ads|sem\b/i.test(channel ?? "");
}
