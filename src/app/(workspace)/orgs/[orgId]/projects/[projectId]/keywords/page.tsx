import { getProjectContext } from "@/server/workspace/project-context";
import { gscConfigured } from "@/server/gsc/oauth";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { KeywordsView, type KeywordsState } from "@/features/dashboard/components/keywords/keywords-view";
import { loadKeywordReport } from "@/lib/gsc/keyword-data";
import { parseKeywordRange, pinLimitFor } from "@/lib/gsc/keywords";

export default async function KeywordsPage(props: { params: Promise<{ orgId: string; projectId: string }>; searchParams: Promise<{ range?: string; gsc?: string }> }) {
  const { orgId, projectId } = await props.params;
  const sp = await props.searchParams;
  const range = parseKeywordRange(sp.range);
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [{ data: conn }, { count: snapshotCount }] = await Promise.all([
    supabase.from("gsc_connections").select("site_url, last_synced_at, last_error, keywords_backfilled_at, keywords_backfill_started_at").eq("project_id", projectId).maybeSingle(),
    supabase.from("gsc_queries").select("query", { count: "exact", head: true }).eq("project_id", projectId),
  ]);

  let state: KeywordsState;
  if (!conn?.site_url) {
    state = { kind: "not_connected", configured: gscConfigured(), hasSnapshot: (snapshotCount ?? 0) > 0, connected: Boolean(conn) };
  } else {
    const data = await loadKeywordReport(supabase, projectId, range);
    state = {
      kind: "connected",
      siteUrl: conn.site_url as string,
      lastError: (conn.last_error as string | null) ?? null,
      loading: !conn.keywords_backfilled_at,
      ...data,
      pinLimit: pinLimitFor(org?.plan),
    };
  }

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="keywords"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "Keywords" }]}
      userEmail={user?.email ?? ""}
    >
      <KeywordsView orgId={orgId} projectId={projectId} range={range} state={state} status={sp.gsc ?? null} />
    </AppShell>
  );
}
