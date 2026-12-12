import { ReportSection, ReportStatGrid, ReportTable } from "@/features/reports/components/report-ui";
import { TYPE_LABEL } from "@/lib/insights/fix-next";
import { pctChange as keywordPctChange } from "@/lib/gsc/keywords";
import { pctChange as ga4PctChange } from "@/lib/ga4/report";
import { formatMoney } from "@/lib/revenue/report";
import type { ReportSearchData } from "@/lib/insights/report-data";

const fmt = new Intl.NumberFormat("en-IN");
const change = (n: number | null) => (n === null ? "" : ` (${n > 0 ? "+" : ""}${n}%)`);

/**
 * Google and analytics pages for the branded report: search performance, website traffic and the
 * "what to fix next" list. Each is shown only when the brand has that data connected.
 */
export function SearchReportSections({ data }: { data: ReportSearchData }) {
  const { search, traffic, fixNext } = data;
  return (
    <>
      {search && (
        <ReportSection title="Google search performance" subtitle={`Search Console, ${search.periodLabel}${search.comparable ? ", compared with the period before" : ""}.`} breakBefore>
          <ReportStatGrid
            stats={[
              { label: `Clicks${change(search.comparable ? keywordPctChange(search.current.clicks, search.previous!.clicks) : null)}`, value: fmt.format(search.current.clicks) },
              { label: `Impressions${change(search.comparable ? keywordPctChange(search.current.impressions, search.previous!.impressions) : null)}`, value: fmt.format(search.current.impressions) },
              { label: "Click-through rate", value: `${(search.current.ctr * 100).toFixed(1)}%` },
              { label: "Average position", value: search.current.position ? search.current.position.toFixed(1) : "-" },
            ]}
          />
          {search.winning.length > 0 && (
            <div className="mt-5 break-inside-avoid">
              <p className="text-[12px] font-semibold tracking-[0.08em] text-text-faint uppercase">Keywords doing well</p>
              <div className="mt-2">
                <ReportTable
                  columns={[
                    { key: "keyword", label: "Keyword" },
                    { key: "position", label: "Position", align: "right" },
                    { key: "clicks", label: "Clicks", align: "right" },
                  ]}
                  rows={search.winning.map((k) => ({ keyword: k.query, position: k.position.toFixed(1), clicks: fmt.format(k.clicks) }))}
                />
              </div>
            </div>
          )}
        </ReportSection>
      )}

      {traffic && (
        <ReportSection title="Website traffic" subtitle={`Google Analytics, ${traffic.periodLabel}${traffic.comparable ? ", compared with the period before" : ""}.`}>
          <ReportStatGrid
            stats={[
              { label: `Sessions${change(traffic.comparable ? ga4PctChange(traffic.sessions, traffic.previousSessions) : null)}`, value: fmt.format(traffic.sessions) },
              { label: "Engagement rate", value: `${Math.round(traffic.engagementRate * 100)}%` },
              { label: "Key events", value: fmt.format(Math.round(traffic.keyEvents)) },
              { label: "From AI assistants", value: `${fmt.format(traffic.aiSessions)} (${traffic.aiShare}%)` },
              ...(traffic.revenue > 0 ? [{ label: "Revenue", value: formatMoney(traffic.revenue, traffic.currency) }] : []),
            ]}
          />
          {traffic.assistants.length > 0 && (
            <div className="mt-5 break-inside-avoid">
              <p className="text-[12px] font-semibold tracking-[0.08em] text-text-faint uppercase">Visits from AI assistants</p>
              <div className="mt-2">
                <ReportTable
                  columns={[
                    { key: "name", label: "Assistant" },
                    { key: "sessions", label: "Sessions", align: "right" },
                    { key: "events", label: "Key events", align: "right" },
                  ]}
                  rows={traffic.assistants.map((a) => ({ name: a.name, sessions: fmt.format(a.sessions), events: fmt.format(Math.round(a.keyEvents)) }))}
                />
              </div>
            </div>
          )}
        </ReportSection>
      )}

      {fixNext && fixNext.items.length > 0 && (
        <ReportSection title="What we'd do next" subtitle="The changes most likely to bring more visitors, from Search Console, Google Analytics and AI answer checks.">
          <ol className="space-y-3">
            {fixNext.items.map((s, i) => (
              <li key={s.id} className="break-inside-avoid rounded-[14px] border border-line px-4 py-3.5">
                <p className="flex items-baseline gap-2.5">
                  <span className="font-mono text-[12px] text-text-faint">{i + 1}</span>
                  <span className="text-[14px] font-semibold text-text">{s.title}</span>
                  <span className="ml-auto shrink-0 text-[11px] font-medium text-text-faint">{TYPE_LABEL[s.type]}</span>
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-text-muted">{s.why}</p>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-text">
                  <span className="font-semibold">Next step: </span>
                  {s.action}
                </p>
                {s.extraClicks !== null && (
                  <p className="mt-1.5 text-[11.5px] text-text-faint">
                    {s.type === "falling" ? "Could win back" : "Could add"} about {fmt.format(s.extraClicks)} clicks every four weeks
                    {s.extraRevenue ? `, roughly ${formatMoney(s.extraRevenue, fixNext.currency ?? "USD")} at the current conversion rate` : ""}. Estimate based on typical click rates.
                  </p>
                )}
              </li>
            ))}
          </ol>
        </ReportSection>
      )}
    </>
  );
}
