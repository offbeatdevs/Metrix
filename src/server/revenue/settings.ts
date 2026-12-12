import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function getHashSetting(db: SupabaseClient, projectId: string): Promise<boolean> {
  const { data } = await db.from("revenue_settings").select("hash_company_names").eq("project_id", projectId).maybeSingle();
  return Boolean(data?.hash_company_names);
}

export async function setHashSetting(db: SupabaseClient, projectId: string, on: boolean): Promise<boolean> {
  const { error } = await db.from("revenue_settings").upsert({ project_id: projectId, hash_company_names: on, updated_at: new Date().toISOString() }, { onConflict: "project_id" });
  return !error;
}
