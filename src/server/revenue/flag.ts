import "server-only";

/**
 * The Revenue tab ships behind a flag (spec, rollout step 2: "behind a feature flag for a handful of
 * agencies"). REVENUE_TAB is "all", "off", or a comma-separated list of workspace (org) ids.
 * Unset means on in development and off in production.
 */
export function revenueEnabled(orgId: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const raw = env.REVENUE_TAB?.trim();
  if (!raw) return env.NODE_ENV === "development";
  if (raw === "all") return true;
  if (raw === "off" || !orgId) return false;
  return raw.split(",").map((s) => s.trim()).includes(orgId);
}
