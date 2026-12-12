// Content check for uploaded files (deal CSVs and call transcripts). There is no antivirus engine here: the
// files are only ever read as text and never stored or executed. This refuses anything that is clearly not
// plain text (executables, archives, documents, images, binary data) before it is parsed.

const SIGNATURES: { bytes: number[]; name: string }[] = [
  { bytes: [0x4d, 0x5a], name: "a Windows program" },
  { bytes: [0x7f, 0x45, 0x4c, 0x46], name: "a program" },
  { bytes: [0x50, 0x4b, 0x03, 0x04], name: "a zip or Office file" },
  { bytes: [0x25, 0x50, 0x44, 0x46], name: "a PDF" },
  { bytes: [0xd0, 0xcf, 0x11, 0xe0], name: "an old Office file" },
  { bytes: [0x1f, 0x8b], name: "a compressed file" },
  { bytes: [0x52, 0x61, 0x72, 0x21], name: "a RAR archive" },
  { bytes: [0x89, 0x50, 0x4e, 0x47], name: "an image" },
  { bytes: [0xff, 0xd8, 0xff], name: "an image" },
  { bytes: [0x47, 0x49, 0x46, 0x38], name: "an image" },
];

export type SafetyResult = { ok: true } | { ok: false; error: string };

export function checkPlainText(bytes: Uint8Array): SafetyResult {
  for (const sig of SIGNATURES) {
    if (sig.bytes.every((b, i) => bytes[i] === b)) return { ok: false, error: `That looks like ${sig.name}, not a plain text file. Export a .csv or .txt and try again.` };
  }
  // Binary data shows up as NUL bytes or a high share of control characters in the first 8 KB.
  const head = bytes.subarray(0, 8192);
  let control = 0;
  for (const b of head) {
    if (b === 0) return { ok: false, error: "That file contains binary data. Upload a plain text file." };
    if (b < 9 || (b > 13 && b < 32)) control++;
  }
  if (head.length > 0 && control / head.length > 0.05) return { ok: false, error: "That file doesn't look like plain text. Upload a .csv or .txt file." };
  return { ok: true };
}
