import { notFound } from "next/navigation";
import { getProjectContext } from "@/server/workspace/project-context";
import { createServiceClient } from "@/server/supabase/service";
import { revenueEnabled } from "@/server/revenue/flag";
import { loadRevenuePage } from "@/server/revenue/page-data";
import { audit } from "@/server/revenue/store";
import { loadBranding } from "@/lib/reports/branding";
import { ReportShell } from "@/features/reports/components/report-shell";
import { RevenueReportSection } from "@/features/reports/components/revenue-report-section";

function nowIso() {
  return new Date().toISOString();
}

/** One printable page for clients: the Revenue tab's headline numbers, top recovered deals and caveat. */
export default async function RevenuePrintPage(props: { params: Promise<{ orgId: string; projectId: string }> }) {
  const { orgId, projectId } = await props.params;
  if (!revenueEnabled(orgId)) notFound();
  const { supabase, project, user } = await getProjectContext(orgId, projectId);
  const data = await loadRevenuePage(supabase, projectId, (project.country as string | null) ?? null);
  if (data.deals.length === 0) notFound();
  await audit(createServiceClient(), projectId, user?.id ?? null, "export", { kind: "print" });

  return (
    <ReportShell
      branding={await loadBranding(supabase, orgId)}
      orgId={orgId}
      projectId={projectId}
      brandName={project.brand_name}
      domain={project.domain}
      reportSubtitle="Revenue from AI answers"
      reportTitle="AI-sourced revenue"
      windowDays={90}
      periodLabel={data.upload ? `CRM upload of ${new Date(data.upload.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : "Latest CRM upload"}
      generatedAt={nowIso()}
      backHref={`/orgs/${orgId}/projects/${projectId}/revenue`}
      backLabel="Back to Revenue"
    >
      {/* One A4 page (spec acceptance 4): fixed margins and a slightly smaller print scale. */}
      <style>{"@page { size: A4; margin: 12mm; } @media print { .revenue-one-page { zoom: 0.86; } }"}</style>
      <div className="revenue-one-page">
        <RevenueReportSection data={data} clientName={project.brand_name} />
      </div>
    </ReportShell>
  );
}
