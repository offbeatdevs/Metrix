import { getProjectContext } from "@/server/workspace/project-context";
import { getDashboardReportData } from "@/server/reports/dashboard-report";
import { ReportShell } from "@/features/reports/components/report-shell";
import { loadBranding } from "@/lib/reports/branding";
import { DashboardReportView } from "@/features/reports/components/dashboard-report-view";
import { ReportsUpgrade } from "@/features/reports/components/reports-upgrade";
import { reportsAllowed } from "@/lib/reports/plan-gate";
import { llmCallAllowed } from "@/server/auth/action-guards";
import { revenueEnabled } from "@/server/revenue/flag";
import { loadRevenuePage } from "@/server/revenue/page-data";
import { RevenueReportSection } from "@/features/reports/components/revenue-report-section";
import { SearchReportSections } from "@/features/reports/components/search-report-sections";
import { loadReportSearchData } from "@/lib/insights/report-data";

// Server Components render once per request, so this is just a plain
// timestamp read, not a re-render concern the way it would be in a client
// component - but it's still pulled out of the JSX body per this project's
// convention of keeping Date.now()/new Date() out of component bodies.
function nowIso() {
  return new Date().toISOString();
}

export default async function DashboardReportPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ window?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { window: windowParam } = await props.searchParams;
  const { supabase, project, org, user } = await getProjectContext(orgId, projectId);
  if (!reportsAllowed(org?.plan)) return <ReportsUpgrade orgId={orgId} />;

  const windowDays = [7, 30, 90].includes(Number(windowParam)) ? Number(windowParam) : 30;

  // Fresh AI analysis only when this member is inside the hourly limit and the monthly spend cap.
  const generate = user ? (await llmCallAllowed(user.id, "report", 6)).ok : false;

  const [data, { data: brandRow }, { data: competitorRows }, revenue, searchData] = await Promise.all([
    getDashboardReportData(supabase, orgId, projectId, project.domain, windowDays, { generate }),
    supabase.from("projects").select("brand_aliases").eq("id", projectId).single(),
    supabase.from("competitors").select("name").eq("project_id", projectId),
    // Agencies get the Revenue page inside the same branded report when the brand has deal data.
    revenueEnabled(orgId) ? loadRevenuePage(supabase, projectId, (project.country as string | null) ?? null).catch(() => null) : Promise.resolve(null),
    // Search Console, Google Analytics and "what to fix next", for whatever the brand has connected.
    loadReportSearchData(supabase, projectId, windowDays).catch(() => null),
  ]);

  const brandNames = [project.brand_name, ...((brandRow?.brand_aliases as string[] | null) ?? [])].filter(
    (n): n is string => Boolean(n && n.trim()),
  );
  const competitorNames = (competitorRows ?? []).map((c) => c.name);

  return (
    <ReportShell
      branding={await loadBranding(supabase, orgId)}
      orgId={orgId}
      projectId={projectId}
      brandName={project.brand_name}
      domain={project.domain}
      reportSubtitle="AI visibility report"
      reportTitle="Whole-brand overview"
      windowDays={windowDays}
      generatedAt={nowIso()}
    >
      <DashboardReportView data={data} brandNames={brandNames} competitorNames={competitorNames} />
      {searchData && (searchData.search || searchData.traffic || searchData.fixNext) && (
        <div className="mt-10 space-y-10">
          <SearchReportSections data={searchData} />
        </div>
      )}
      {revenue && revenue.deals.length > 0 && (
        <div className="mt-10">
          <RevenueReportSection data={revenue} clientName={project.brand_name} breakBefore />
        </div>
      )}
    </ReportShell>
  );
}
