import { readCsv } from "@/lib/gsc/csv";

// Parser for the closed-deals CSV. The file is untrusted: size and row limits, formula-leading text
// neutralised, malformed rows skipped and counted. Nothing from the file is ever executed or rendered
// as HTML.
//
// Columns: company, amount, status (required); ga4_channel, landing_page, self_reported, call_note,
// currency, closed_at, external_id (optional). Header names are matched loosely.

export const DEALS_MAX_BYTES = 2 * 1024 * 1024;
export const DEALS_MAX_ROWS = 5000;
const TEXT_MAX = 2000;

export type DealStatus = "won" | "lost" | "open";

export type DealInput = {
  externalId: string | null;
  company: string;
  amount: number;
  currency: string | null;
  status: DealStatus;
  closedAt: string | null;
  ga4Channel: string | null;
  landingPage: string | null;
  selfReported: string | null;
  callNote: string | null;
};

export type DealsParseResult = { ok: true; deals: DealInput[]; skipped: number; currency: string | null } | { ok: false; error: string };

export const SAMPLE_COLUMNS = ["company", "amount", "status", "ga4_channel", "landing_page", "self_reported", "call_note"] as const;

/** Cleans free text: single line, bounded, no control characters, no leading formula characters. */
function cleanText(raw: string | undefined, max = TEXT_MAX): string | null {
  const t = (raw ?? "").normalize("NFKC").replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  if (!t) return null;
  return /^[=+\-@]/.test(t) ? `'${t}` : t;
}

/** "$48,000", "48000.00", "₹4,80,000", "48k" -> number. NaN when unreadable. */
export function parseAmount(raw: string | undefined): number {
  let s = (raw ?? "").trim().toLowerCase().replace(/[\s$€£₹¥]|usd|inr|eur|gbp|rs\.?/g, "");
  let mult = 1;
  if (/k$/.test(s)) {
    mult = 1_000;
    s = s.slice(0, -1);
  } else if (/m$/.test(s)) {
    mult = 1_000_000;
    s = s.slice(0, -1);
  }
  s = s.replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return Number.NaN;
  return Math.round(Number(s) * mult * 100) / 100;
}

export function parseStatus(raw: string | undefined): DealStatus | null {
  const s = (raw ?? "").trim().toLowerCase();
  // A bare "closed" is ambiguous (won or lost), so it is skipped rather than guessed.
  if (/\bwon\b|closed\s*won|^win$|\bsigned\b/.test(s) && !/lost/.test(s)) return "won";
  if (/lost|closed\s*lost|churn|dead|disqualified/.test(s)) return "lost";
  if (/open|pipeline|negotiat|proposal|pending|in\s*progress|qualified/.test(s)) return "open";
  return null;
}

function parseDate(raw: string | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  // ISO first; then DD/MM/YYYY (India) before falling back to Date parsing.
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
}

const HEADERS: Record<keyof DealInput, RegExp> = {
  externalId: /^(external_?id|deal_?id|id)$/,
  company: /^(company|account|account_?name|client|customer|deal_?name)$/,
  amount: /^(amount|value|deal_?value|revenue|arr|acv)$/,
  currency: /^(currency|ccy)$/,
  status: /^(status|stage|deal_?stage)$/,
  closedAt: /^(closed_?at|close_?date|closed_?date|date)$/,
  ga4Channel: /^(ga4_?channel|channel|ga_?channel|source_?medium|default_?channel_?group)$/,
  landingPage: /^(landing_?page|landing|first_?page)$/,
  selfReported: /^(self_?reported|how_?did_?you_?hear.*|hdyhau|source_?answer|attribution_?answer)$/,
  callNote: /^(call_?notes?|notes?|sales_?notes?)$/,
};

export function parseDealsCsv(text: string, byteLength = text.length): DealsParseResult {
  if (byteLength > DEALS_MAX_BYTES) return { ok: false, error: "That file is too large. The limit is 2 MB." };
  const rows = readCsv(text);
  if (rows.length < 2) return { ok: false, error: "We could not find any deals in that file." };
  if (rows.length - 1 > DEALS_MAX_ROWS) return { ok: false, error: `That file has more than ${DEALS_MAX_ROWS} deals. Upload a smaller export.` };

  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, ""));
  const col = Object.fromEntries(Object.entries(HEADERS).map(([k, re]) => [k, header.findIndex((h) => re.test(h))])) as Record<keyof DealInput, number>;
  if (col.company < 0 || col.amount < 0 || col.status < 0) {
    return { ok: false, error: "The file needs at least these columns: company, amount and status." };
  }

  const deals: DealInput[] = [];
  const currencies = new Set<string>();
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const get = (k: keyof DealInput) => (col[k] >= 0 ? r[col[k]] : undefined);
    const company = cleanText(get("company"), 200);
    const amount = parseAmount(get("amount"));
    const status = parseStatus(get("status"));
    if (!company || !Number.isFinite(amount) || amount < 0 || amount > 1e12 || !status) {
      skipped++;
      continue;
    }
    const currency = cleanText(get("currency"), 3)?.toUpperCase() ?? null;
    if (currency) {
      if (!/^[A-Z]{3}$/.test(currency)) {
        skipped++;
        continue;
      }
      currencies.add(currency);
    }
    deals.push({
      externalId: cleanText(get("externalId"), 100),
      company,
      amount,
      currency,
      status,
      closedAt: parseDate(get("closedAt")),
      ga4Channel: cleanText(get("ga4Channel"), 120),
      landingPage: cleanText(get("landingPage"), 500),
      selfReported: cleanText(get("selfReported")),
      callNote: cleanText(get("callNote")),
    });
  }
  if (currencies.size > 1) return { ok: false, error: `This file mixes currencies (${[...currencies].join(", ")}). Upload one currency at a time.` };
  if (deals.length === 0) return { ok: false, error: "No usable deals were found. Each row needs a company, an amount and a status." };
  return { ok: true, deals, skipped, currency: [...currencies][0] ?? null };
}
