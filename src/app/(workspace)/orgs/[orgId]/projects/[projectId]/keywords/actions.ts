"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { backfillPinnedKeyword } from "@/server/gsc/keywords";
import { cleanQueryText } from "@/lib/gsc/csv";
import { pinLimitFor } from "@/lib/gsc/keywords";

type Result = { ok: true } | { ok: false; error: string };
const GENERIC = "Something went wrong. Please try again in a moment.";

const keywordsPath = (orgId: string, projectId: string) => `/orgs/${orgId}/projects/${projectId}/keywords`;

/** Pins a keyword so its history is always kept, even outside the top keywords. Limited per plan. */
export async function pinKeyword(orgId: string, projectId: string, rawQuery: string): Promise<Result> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };
  if (!(await withinRateLimit(`gsc-pin:${access.userId}`, 120, 3600))) return { ok: false, error: "Please try again in a little while." };

  const query = cleanQueryText(String(rawQuery ?? "")).toLowerCase();
  if (!query) return { ok: false, error: "Enter a keyword to pin." };

  const db = createServiceClient();
  const [{ data: org }, { count }] = await Promise.all([
    db.from("orgs").select("plan").eq("id", orgId).maybeSingle(),
    db.from("gsc_tracked_keywords").select("query", { count: "exact", head: true }).eq("project_id", projectId),
  ]);
  const limit = pinLimitFor(org?.plan as string | undefined);
  if ((count ?? 0) >= limit) return { ok: false, error: `Your plan can pin up to ${limit} keywords per brand. Unpin one first, or upgrade.` };

  const { error } = await db.from("gsc_tracked_keywords").upsert({ project_id: projectId, query, added_by: access.userId }, { onConflict: "project_id,query", ignoreDuplicates: true });
  if (error) return { ok: false, error: GENERIC };
  // History for a keyword outside the top set loads in the background.
  after(() => backfillPinnedKeyword(createServiceClient(), projectId, query));
  revalidatePath(keywordsPath(orgId, projectId));
  return { ok: true };
}

export async function unpinKeyword(orgId: string, projectId: string, rawQuery: string): Promise<Result> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };
  const query = cleanQueryText(String(rawQuery ?? "")).toLowerCase();
  const { error } = await createServiceClient().from("gsc_tracked_keywords").delete().eq("project_id", projectId).eq("query", query);
  if (error) return { ok: false, error: GENERIC };
  revalidatePath(keywordsPath(orgId, projectId));
  return { ok: true };
}
