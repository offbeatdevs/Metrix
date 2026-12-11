import { getProjectContext } from "@/server/workspace/project-context";
import { ga4Configured } from "@/server/ga4/oauth";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { AnalyticsView, type AnalyticsState } from "@/features/dashboard/components/analytics/analytics-view";
import { loadAnalyticsPage } from "@/lib/ga4/page-data";
import { parseGa4Range } from "@/lib/ga4/report";

export default async function AnalyticsPage(props: { params: Promise<{ orgId: string; projectId: string }>; searchParams: Promise<{ range?: string; ga4?: string }> }) {
  const { orgId, projectId } = await props.params;
  const sp = await props.searchParams;
  const range = parseGa4Range(sp.range);
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [{ data: conn }, { data: member }] = await Promise.all([
    supabase
      .from("ga4_connections")
      .select("google_email, property_id, property_name, currency_code, available_properties, last_synced_at, last_error, backfilled_at")
      .eq("project_id", projectId)
      .maybeSingle(),
    supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user?.id ?? "").maybeSingle(),
  ]);
  const canManage = member?.role === "owner" || member?.role === "admin";

  let state: AnalyticsState;
  if (!conn) {
    state = { kind: "not_connected", configured: ga4Configured() };
  } else if (!conn.property_id) {
    state = {
      kind: "choose_property",
      email: (conn.google_email as string | null) ?? null,
      properties: ((conn.available_properties as { id: string; name: string; account: string; uri: string | null }[]) ?? []).slice(0, 300),
    };
  } else {
    state = {
      kind: "connected",
      email: (conn.google_email as string | null) ?? null,
      propertyName: (conn.property_name as string | null) ?? (conn.property_id as string),
      properties: ((conn.available_properties as { id: string; name: string; account: string; uri: string | null }[]) ?? []).slice(0, 300),
      propertyId: conn.property_id as string,
      currency: (conn.currency_code as string | null) ?? "USD",
      lastSyncedAt: (conn.last_synced_at as string | null) ?? null,
      lastError: (conn.last_error as string | null) ?? null,
      loading: !conn.backfilled_at,
      ...(await loadAnalyticsPage(supabase, projectId, range)),
    };
  }

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="analytics"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "Google Analytics" }]}
      userEmail={user?.email ?? ""}
    >
      <AnalyticsView orgId={orgId} projectId={projectId} brandName={project.brand_name} range={range} status={sp.ga4 ?? null} canManage={canManage} state={state} />
    </AppShell>
  );
}
