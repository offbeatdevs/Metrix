import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { FixNextView } from "@/features/dashboard/components/fix-next/fix-next-view";
import { loadFixNextPage } from "@/lib/insights/page-data";
import { INTENT_CATEGORY } from "@/lib/prompts/labels";
import { categoryForText } from "@/lib/prompts/templates";

export default async function FixNextPage(props: { params: Promise<{ orgId: string; projectId: string }> }) {
  const { orgId, projectId } = await props.params;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);
  const data = await loadFixNextPage(supabase, projectId);

  // The category a "track this in AI" prompt is saved under, worked out here so the view stays simple.
  const categories: Record<string, string> = {};
  if (data.status === "ready") {
    for (const s of data.result.suggestions) {
      if (s.suggestedPrompt) categories[s.suggestedPrompt] = categoryForText(s.suggestedPrompt) ?? INTENT_CATEGORY.informational;
    }
  }

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="fix-next"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "What to fix next" }]}
      userEmail={user?.email ?? ""}
    >
      <FixNextView orgId={orgId} projectId={projectId} brandName={project.brand_name} data={data} categories={categories} />
    </AppShell>
  );
}
