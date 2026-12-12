import "server-only";
import { createHmac } from "node:crypto";

// "Hide company names": company names are replaced by a short code before they are stored. The code is a
// keyed hash (HMAC-SHA256 with a per-brand key derived from GSC_TOKEN_KEY), so the same company always gets
// the same code within a brand, and nobody without the key can reverse it or test a guess against it.

const PREFIX = "Company ";

export function hashCompany(name: string, projectId: string, env: Record<string, string | undefined> = process.env): string {
  const key = env.GSC_TOKEN_KEY?.trim();
  if (!key) throw new Error("GSC_TOKEN_KEY is not set");
  const digest = createHmac("sha256", `revenue-hash:${projectId}:${key}`).update(name.trim().toLowerCase()).digest("hex");
  return `${PREFIX}${digest.slice(0, 8)}`;
}

export const isHashedCompany = (name: string) => /^Company [0-9a-f]{8}$/.test(name);
