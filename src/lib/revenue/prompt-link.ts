import { contentWords, overlaps } from "@/lib/gsc/demand";
import type { ClassifiedDeal } from "@/lib/revenue/report";

// Links an AI-sourced deal to one of the brand's tracked prompts when the buyer's own words match the
// prompt's topic. A match means "this is the kind of question that brought them", not proof that this
// exact prompt did. It uses the same word-overlap rule as the Search Console demand column.

export type TrackedPrompt = { id: string; text: string };
export type DealPromptLink = { dealId: string; prompt: TrackedPrompt };

export function linkDealsToPrompts(deals: ClassifiedDeal[], prompts: TrackedPrompt[]): Map<string, TrackedPrompt> {
  const promptWords = prompts.map((p) => ({ p, words: contentWords(p.text) }));
  const out = new Map<string, TrackedPrompt>();
  for (const d of deals) {
    if (!d.isAi || d.status !== "won" || !d.text) continue;
    const words = contentWords(d.text);
    let best: { p: TrackedPrompt; shared: number } | null = null;
    for (const { p, words: pw } of promptWords) {
      if (!overlaps(words, pw)) continue;
      let shared = 0;
      for (const w of pw) if (words.has(w)) shared++;
      if (!best || shared > best.shared) best = { p, shared };
    }
    if (best) out.set(d.id, best.p);
  }
  return out;
}

/** Revenue of won AI deals that match each prompt, so the prompt list can show money next to visibility. */
export function revenueByPrompt(deals: ClassifiedDeal[], links: Map<string, TrackedPrompt>): { prompt: TrackedPrompt; deals: number; revenue: number }[] {
  const acc = new Map<string, { prompt: TrackedPrompt; deals: number; revenue: number }>();
  for (const d of deals) {
    const p = links.get(d.id);
    if (!p) continue;
    const cur = acc.get(p.id) ?? { prompt: p, deals: 0, revenue: 0 };
    cur.deals++;
    cur.revenue += d.amount;
    acc.set(p.id, cur);
  }
  return [...acc.values()].sort((a, b) => b.revenue - a.revenue);
}
