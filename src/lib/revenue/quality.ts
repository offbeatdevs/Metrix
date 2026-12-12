import type { ClassifiedDeal } from "@/lib/revenue/report";
import { UNKNOWN } from "@/lib/revenue/detect";

// How trustworthy the detection is for this brand's data: how much text there was to read, how confident
// the labels are, and how often a person had to correct them. Plain counts; nothing here is a model.

export type Quality = {
  deals: number;
  /** Share of won deals that had any source answer or note (spec: 30% or more is enough to classify). */
  textCoverage: number;
  /** Share of won deals that ended up with a source other than Unknown. */
  classifiedShare: number;
  highConfidence: number;
  mediumConfidence: number;
  /** Share of deals a person corrected (a high rate means poor detection). */
  overrideRate: number;
  corrected: number;
  enoughText: boolean;
};

export const ENOUGH_TEXT = 30;

const share = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

export function buildQuality(deals: ClassifiedDeal[]): Quality {
  const won = deals.filter((d) => d.status === "won");
  const withText = won.filter((d) => d.hasText || d.hasTranscript).length;
  const classified = won.filter((d) => d.source !== UNKNOWN).length;
  const corrected = deals.filter((d) => d.overridden).length;
  const coverage = share(withText, won.length);
  return {
    deals: deals.length,
    textCoverage: coverage,
    classifiedShare: share(classified, won.length),
    highConfidence: won.filter((d) => d.confidence === "high").length,
    mediumConfidence: won.filter((d) => d.confidence === "medium").length,
    overrideRate: share(corrected, deals.length),
    corrected,
    enoughText: coverage >= ENOUGH_TEXT,
  };
}

export type Correction = { company: string; from: string; to: string; evidence: string; text: string };

/** Deals a person corrected, with what the rules said and what they changed it to, for improving the rules. */
export function listCorrections(deals: ClassifiedDeal[]): Correction[] {
  return deals
    .filter((d) => d.overridden && d.originalSource && d.originalSource !== d.source)
    .map((d) => ({ company: d.company, from: d.originalSource!, to: d.source, evidence: d.evidence, text: d.text }));
}

/** Pairs of (rules said, person said) ordered by how often they happen. */
export function correctionPatterns(corrections: Correction[]): { from: string; to: string; count: number }[] {
  const map = new Map<string, { from: string; to: string; count: number }>();
  for (const c of corrections) {
    const key = `${c.from}→${c.to}`;
    const cur = map.get(key);
    if (cur) cur.count++;
    else map.set(key, { from: c.from, to: c.to, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}
