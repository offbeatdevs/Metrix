"use client";

import { useState } from "react";
import { Check, ClipboardCopy, Lightbulb } from "lucide-react";
import type { Quality } from "@/lib/revenue/quality";
import type { Correction } from "@/lib/revenue/quality";

const card = "rounded-[22px] border border-line bg-paper shadow-[0_1px_2px_rgba(23,26,31,0.04),0_20px_40px_-36px_rgba(23,26,31,0.35)]";

/** Copy-paste wording that gets buyers to say where they heard about you, in a form field and in call notes. */
const SNIPPETS = [
  {
    label: "Form question",
    text: "How did you first hear about us? (Be as specific as you can, for example “ChatGPT”, “a podcast”, “a friend”, “Google”.)",
  },
  {
    label: "Follow-up when the answer is vague",
    text: "You mentioned “AI” or “online”. Which tool or site was it, and what did you ask it?",
  },
  {
    label: "Call-note tag for your sales team",
    text: "#source: <the buyer's own words, e.g. “asked ChatGPT for CRM agencies in Pune”>",
  },
];

export function CaptureHelper({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState<string | null>(null);
  return (
    <section className={`${card} p-5`}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2 text-left text-[14px] font-semibold text-text">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-signal-wash text-signal-strong">
          <Lightbulb className="h-3.5 w-3.5" />
        </span>
        Capture the answer
        <span className="ml-auto text-[12px] font-normal text-text-faint">{open ? "Hide" : "Get more buyers to say where they found you"}</span>
      </button>
      {open && (
        <div className="mt-4 space-y-3">
          <p className="text-[13px] leading-relaxed text-text-muted">
            Many CRMs hold no source text, and detection can only read what is written. Add this one question to your contact or demo-request form and a tag to your call notes, and this tab gets far better within a month.
          </p>
          {SNIPPETS.map((s) => (
            <div key={s.label} className="rounded-xl bg-canvas/70 p-3.5">
              <p className="text-[11.5px] font-semibold tracking-[0.06em] text-text-faint uppercase">{s.label}</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-text">{s.text}</p>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(s.text).then(() => {
                    setCopied(s.label);
                    window.setTimeout(() => setCopied((c) => (c === s.label ? null : c)), 1800);
                  });
                }}
                className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-lg bg-paper px-2.5 text-[12px] font-medium text-text-muted ring-1 ring-line transition-colors hover:text-text"
              >
                {copied === s.label ? <Check className="h-3 w-3 text-chart-positive" /> : <ClipboardCopy className="h-3 w-3" />}
                {copied === s.label ? "Copied" : "Copy"}
              </button>
            </div>
          ))}
          <p className="text-[12px] text-text-faint">Make it a free-text field, not a dropdown: a dropdown can&apos;t say which AI assistant, or what they asked it.</p>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div>
      <p className="text-[12px] font-medium text-text-muted">{label}</p>
      <p className={`font-display mt-1 text-[22px] leading-none font-bold tracking-[-0.02em] tabular-nums ${warn ? "text-amber" : "text-text"}`}>{value}</p>
      {note && <p className="mt-1 text-[11.5px] text-text-faint">{note}</p>}
    </div>
  );
}

/** How much text there was to read and how often a person had to correct the labels. */
export function QualityPanel({ quality, patterns, corrections }: { quality: Quality; patterns: { from: string; to: string; count: number }[]; corrections: Correction[] }) {
  const [showCorrections, setShowCorrections] = useState(false);
  return (
    <section className={`${card} p-5`}>
      <p className="text-[14px] font-semibold text-text">How reliable is this?</p>
      <p className="mt-1 text-[12.5px] text-text-muted">Detection only reads what buyers and your team wrote. These numbers show how much it had to go on.</p>
      <div className="mt-4 grid grid-cols-2 gap-5 sm:grid-cols-4">
        <Stat label="Won deals with source text" value={`${quality.textCoverage}%`} note={quality.enoughText ? "Enough to classify" : "Below 30%: AI revenue is likely understated"} warn={!quality.enoughText} />
        <Stat label="Won deals with a source" value={`${quality.classifiedShare}%`} note={`${quality.highConfidence} high · ${quality.mediumConfidence} medium confidence`} />
        <Stat label="Corrected by hand" value={`${quality.corrected}`} note={`${quality.overrideRate}% of deals${quality.overrideRate >= 15 ? ": detection may be missing your wording" : ""}`} warn={quality.overrideRate >= 15} />
        <Stat label="Deals read" value={`${quality.deals}`} />
      </div>

      {!quality.enoughText && (
        <p className="mt-4 rounded-xl bg-amber-wash/60 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-text">
          Most deals have no source text, so many AI-sourced deals will show as Unknown. Use <strong>Capture the answer</strong> below, or upload call transcripts, to fill the gap.
        </p>
      )}

      {corrections.length > 0 && (
        <div className="mt-4 border-t border-line pt-4">
          <button type="button" onClick={() => setShowCorrections((v) => !v)} aria-expanded={showCorrections} className="text-[13px] font-medium text-text underline decoration-line underline-offset-4 hover:decoration-text">
            {showCorrections ? "Hide" : "Review"} {corrections.length} {corrections.length === 1 ? "correction" : "corrections"}
          </button>
          {patterns.length > 0 && (
            <p className="mt-2 text-[12.5px] text-text-muted">
              Most common:{" "}
              {patterns.slice(0, 3).map((p, i) => (
                <span key={`${p.from}-${p.to}`}>
                  {i > 0 ? " · " : ""}
                  {p.from} → {p.to} ({p.count})
                </span>
              ))}
            </p>
          )}
          {showCorrections && (
            <ul className="mt-3 space-y-2">
              {corrections.slice(0, 25).map((c, i) => (
                <li key={i} className="rounded-xl bg-canvas/60 px-3.5 py-2.5 text-[12.5px]">
                  <p className="text-text">
                    <span className="font-semibold">{c.company}</span>: rules said <span className="font-medium">{c.from}</span>, you changed it to <span className="font-medium">{c.to}</span>
                  </p>
                  {c.text && <p className="mt-1 text-text-muted">“{c.text.slice(0, 220)}”</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
