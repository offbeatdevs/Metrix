import { notFound } from "next/navigation";
import { getProjectContext } from "@/server/workspace/project-context";
import { createServiceClient } from "@/server/supabase/service";
import { revenueEnabled } from "@/server/revenue/flag";
import { loadRevenuePage } from "@/server/revenue/page-data";
import { audit } from "@/server/revenue/store";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { RevenueView } from "@/features/revenue/components/revenue-view";

export default async function RevenuePage(props: { params: Promise<{ orgId: string; projectId: string }> }) {
  const { orgId, projectId } = await props.params;
  if (!revenueEnabled(orgId)) notFound();
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);
  const [data, { data: member }] = await Promise.all([
    loadRevenuePage(supabase, projectId, (project.country as string | null) ?? null),
    supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user?.id ?? "").maybeSingle(),
  ]);
  if (data.deals.length > 0) await audit(createServiceClient(), projectId, user?.id ?? null, "view");

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="revenue"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "Revenue" }]}
      userEmail={user?.email ?? ""}
    >
      <RevenueView orgId={orgId} projectId={projectId} brandName={project.brand_name} data={data} canDelete={member?.role === "owner" || member?.role === "admin"} />
    </AppShell>
  );
}
