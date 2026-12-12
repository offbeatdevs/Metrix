import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SearchReportSections } from "@/features/reports/components/search-report-sections";
import type { ReportSearchData } from "@/lib/insights/report-data";

const full: ReportSearchData = {
  search: { periodLabel: "last 4 weeks", comparable: true, current: { clicks: 1240, impressions: 52000, ctr: 0.0238, position: 8.4 }, previous: { clicks: 1000, impressions: 50000 }, winning: [{ query: "ai visibility tracker", position: 3.1, clicks: 60 }] },
  traffic: { periodLabel: "last 28 days", comparable: true, sessions: 19898, previousSessions: 17900, engagementRate: 0.62, keyEvents: 599, revenue: 179046, currency: "INR", aiSessions: 1502, aiShare: 7.5, assistants: [{ name: "ChatGPT", sessions: 884, keyEvents: 56 }] },
  fixNext: {
    currency: "INR",
    items: [
      { id: "q1", type: "quick_win", keyword: "crm", title: 'Push "crm" up from position 8', why: "1,000 impressions at position 8.", action: "Strengthen the page.", impressions: 1000, position: 8, clicks: 20, extraClicks: 80, extraKeyEvents: 4, extraRevenue: 1600, score: 80 },
    ],
  },
};

describe("search report sections", () => {
  it("renders each connected source with its numbers and the next steps", () => {
    const html = renderToStaticMarkup(createElement(SearchReportSections, { data: full }));
    expect(html).toContain("Google search performance");
    expect(html).toContain("1,240");
    expect(html).toContain("Clicks (+24%)");
    expect(html).toContain("ai visibility tracker");
    expect(html).toContain("Website traffic");
    expect(html).toContain("1,502 (7.5%)");
    expect(html).toContain("ChatGPT");
    expect(html).toContain("What we&#x27;d do next");
    expect(html).toContain("Could add about 80 clicks");
    expect(html).toContain("Estimate based on typical click rates");
  });

  it("leaves out anything that isn't connected", () => {
    const html = renderToStaticMarkup(createElement(SearchReportSections, { data: { search: null, traffic: null, fixNext: null } }));
    expect(html).toBe("");
  });

  it("omits the comparison when there is no earlier period", () => {
    const html = renderToStaticMarkup(createElement(SearchReportSections, { data: { ...full, search: { ...full.search!, comparable: false, previous: null }, traffic: null, fixNext: null } }));
    expect(html).toContain("Clicks");
    expect(html).not.toContain("compared with the period before");
    expect(html).not.toContain("(+");
  });
});
