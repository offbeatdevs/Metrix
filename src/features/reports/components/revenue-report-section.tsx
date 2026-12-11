import { ReportSection, ReportStatGrid } from "@/features/reports/components/report-ui";
import { formatMoney, REVENUE_CAVEAT, type RevenuePageData } from "@/lib/revenue/report";
import { RULES_VERSION } from "@/lib/revenue/detect";

/**
 * The Revenue tab as a printed page: three headline numbers, the three largest recovered deals, the
 * method and the caveat. Used on its own (one page) and appended to the branded dashboard report.
 */
export function RevenueReportSection({ data, clientName, breakBefore = false }: { data: RevenuePageData; clientName: string; breakBefore?: boolean }) {
  const { report: r, currency } = data;
  const money = (n: number) => formatMoney(n, currency);
  return (
    <ReportSection
      title="Revenue from AI answers"
      subtitle={`${clientName}: closed-won deals whose buyers named an AI assistant, from ${r.won.count} won deals in the latest CRM upload.`}
      breakBefore={breakBefore}
    >
      <ReportStatGrid
        stats={[
          { label: "AI-sourced revenue", value: `${money(r.ai.amount)} (${r.ai.share}%)` },
          { label: "Recovered (GA4 filed elsewhere)", value: money(r.recovered.amount) },
          { label: "Closed-won revenue", value: money(r.won.amount) },
        ]}
      />

      {r.topRecovered.length > 0 && (
        <div className="mt-5 break-inside-avoid">
          <p className="text-[12px] font-semibold tracking-[0.08em] text-text-faint uppercase">Largest recovered deals</p>
          <table className="mt-2 w-full text-[13px]">
            <tbody>
              {r.topRecovered.map((d) => (
                <tr key={d.id} className="border-b border-line align-top last:border-0">
                  <td className="py-2 pr-3 font-semibold text-text">{d.company}</td>
                  <td className="py-2 pr-3 text-text tabular-nums">{money(d.amount)}</td>
                  <td className="py-2 pr-3 text-text">
                    {d.source} <span className="text-text-faint">· GA4: {d.ga4Channel ?? "(not set)"}</span>
                  </td>
                  <td className="py-2 text-[12px] text-text-muted">{d.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-5 grid gap-4 break-inside-avoid text-[12px] leading-relaxed text-text-muted sm:grid-cols-2">
        <p>
          <span className="font-semibold text-text">Method.</span> We read each deal&apos;s &ldquo;how did you hear about us&rdquo; answer and sales-call note and match them against
          keyword rules for each AI assistant and channel (rules {RULES_VERSION}). Confidence is high when both agree, medium when only one names a source. &ldquo;Recovered&rdquo; means
          an AI-sourced deal that GA4 recorded under another channel.
          {r.smallSample ? ` Based on ${r.won.count} won deals, which is a small sample.` : ""}
        </p>
        <p>
          <span className="font-semibold text-text">Caveat.</span> {REVENUE_CAVEAT}
        </p>
      </div>
    </ReportSection>
  );
}
