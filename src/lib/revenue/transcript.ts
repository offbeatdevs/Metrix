import { detectIn } from "@/lib/revenue/detect";

// Reads a call transcript (plain text, WebVTT, SRT or a Gong/Fireflies/Zoom text export) and finds where the
// buyer or the rep mentions an AI assistant. Only a short excerpt is kept, never the transcript itself.

export const TRANSCRIPT_MAX_BYTES = 1024 * 1024;
export const TRANSCRIPT_MAX_FILES = 50;
const EXCERPT_MAX = 400;

/** Strips subtitle headers, timestamps and cue numbers so only the spoken words remain. */
export function plainTranscript(text: string): string {
  return text
    .replace(/^﻿/, "")
    .replace(/^WEBVTT[^\n]*\n/i, "")
    .split(/\r?\n/)
    .filter((line) => {
      const t = line.trim();
      if (!t) return false;
      if (/^\d+$/.test(t)) return false; // SRT cue number
      if (/^\d{1,2}:\d{2}(:\d{2})?([.,]\d{1,3})?\s*-->/.test(t)) return false; // cue timing
      if (/^(NOTE|STYLE|REGION)\b/.test(t)) return false;
      return true;
    })
    .map((line) => line.replace(/<[^>]+>/g, "").replace(/^\[?\d{1,2}:\d{2}(:\d{2})?\]?\s*/, "").trim())
    .filter(Boolean)
    .join("\n");
}

/** Splits spoken text into sentences, keeping speaker labels out of the way. */
function sentences(text: string): string[] {
  return text
    .split(/\n+/)
    .map((l) => l.replace(/^[A-Z][\w .'-]{0,40}:\s+/, ""))
    .flatMap((l) => l.split(/(?<=[.!?])\s+/))
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);
}

export type TranscriptMention = { source: string; excerpt: string };

/** The first sentence that names an AI assistant, or null. Other channels are ignored here on purpose. */
export function findAiMention(transcript: string): TranscriptMention | null {
  for (const sentence of sentences(plainTranscript(transcript))) {
    const hit = detectIn(sentence);
    if (hit?.rule.isAi) return { source: hit.rule.source, excerpt: sentence.slice(0, EXCERPT_MAX) };
  }
  return null;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The deal a transcript belongs to: the company whose name appears in the file name, else in the first
 * 600 characters. A name shared by two deals is ambiguous, so it matches nothing.
 */
export function matchDeal<T extends { id: string; company: string }>(deals: T[], filename: string, transcript: string): T | null {
  const where = (hay: string) => {
    const h = ` ${norm(hay)} `;
    const found = deals.filter((d) => {
      const n = norm(d.company);
      return n.length >= 3 && h.includes(` ${n} `);
    });
    return found.length === 1 ? found[0] : null;
  };
  return where(filename.replace(/\.[a-z0-9]+$/i, "")) ?? where(plainTranscript(transcript).slice(0, 600));
}
