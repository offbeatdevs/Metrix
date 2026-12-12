"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { AlertTriangle, ArrowRight, Download, FileUp, LoaderCircle, MoreHorizontal, Printer, Quote, Trash2, Upload } from "lucide-react";
import { deleteRevenueData, overrideDealSource, setPaidClaimed, uploadDeals } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/revenue/actions";
import { ErrorBanner, SuccessBanner } from "@/components/ui/app-kit";
import { EngineLogo } from "@/components/brand/engine-logo";
import { PageHeader } from "@/features/dashboard/components/insight-bits";
import { ENGINE_META, type EngineId } from "@/config/engines";
import { SAMPLE_COLUMNS } from "@/lib/revenue/csv";
import { SOURCES } from "@/lib/revenue/detect";
import { DataSources } from "@/features/revenue/components/data-sources";
import { CaptureHelper, QualityPanel } from "@/features/revenue/components/quality-panel";
import { formatMoney, REVENUE_CAVEAT, SMALL_SAMPLE, SOURCE_TO_ENGINE, type ClassifiedDeal, type Figure, type RevenuePageData } from "@/lib/revenue/report";

const SAMPLE_HREF = "/samples/revenue-deals-sample.csv";
const panel = "rounded-[22px] border border-line bg-paper shadow-[0_1px_2px_rgba(23,26,31,0.04),0_20px_40px_-36px_rgba(23,26,31,0.35)]";

type Filter = { key: "all" | "recovered" | "unknown" | "ai" | "custom"; label: string; ids?: string[] };

const CONFIDENCE: Record<ClassifiedDeal["confidence"], { label: string; className: string }> = {
  high: { label: "High", className: "bg-chart-positive/10 text-chart-positive" },
  medium: { label: "Medium", className: "bg-amber-wash text-amber" },
  low: { label: "Low", className: "bg-canvas text-text-faint ring-1 ring-line ring-inset" },
};

function SourceMark({ source }: { source: string }) {
  const engine = SOURCE_TO_ENGINE[source] as EngineId | undefined;
  if (engine && engine in ENGINE_META) return <EngineLogo id={engine} variant="brand" className="h-3.5 w-3.5 shrink-0 text-text" />;
  return null;
}

/* ------------------------------------------------------------------ */
/* Upload                                                              */
/* ------------------------------------------------------------------ */

function UploadForm({ orgId, projectId, compact = false, onDone }: { orgId: string; projectId: string; compact?: boolean; onDone?: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const send = (file: File) => {
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      setError(null);
      const res = await uploadDeals(orgId, projectId, fd);
      if (!res.ok) return setError(res.error);
      setNotice(`Loaded ${res.deals} ${res.deals === 1 ? "deal" : "deals"}${res.skipped ? `, skipped ${res.skipped} unreadable ${res.skipped === 1 ? "row" : "rows"}` : ""}.`);
      onDone?.();
      router.refresh();
    });
  };

  return (
    <div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) send(f);
        }}
        className={`group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed text-center transition-colors ${
          compact ? "px-5 py-6" : "px-6 py-10"
        } ${dragging ? "border-signal bg-signal-wash/60" : "border-line bg-canvas/50 hover:border-text-faint/60 hover:bg-canvas"}`}
      >
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-paper text-signal-strong ring-1 ring-line">
          {pending ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <FileUp className="h-5 w-5" />}
        </span>
        <span>
          <span className="block text-[14px] font-semibold text-text">{pending ? "Reading your deals…" : "Drop your closed-deals CSV here"}</span>
          <span className="mt-0.5 block text-[12.5px] text-text-muted">or click to choose a file · up to 2 MB, 5,000 deals</span>
        </span>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          disabled={pending}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) send(f);
            e.target.value = "";
          }}
        />
      </label>
      {error && (
        <div className="mt-3">
          <ErrorBanner message={error} />
        </div>
      )}
      {notice && !error && (
        <div className="mt-3">
          <SuccessBanner message={notice} />
        </div>
      )}
    </div>
  );
}

function EmptyState({ orgId, projectId }: { orgId: string; projectId: string }) {
  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className={`${panel} p-6 sm:p-8`}>
        <p className="inline-flex items-center gap-2 text-[12px] font-medium text-text-faint">
          <span className="h-1.5 w-1.5 rounded-full bg-signal" />
          Step 1 · Upload closed deals
        </p>
        <h2 className="font-display mt-3 max-w-[22ch] text-[26px] leading-[1.1] font-bold tracking-[-0.03em] text-text">See which AI answers made you money.</h2>
        <p className="mt-2 max-w-lg text-[14.5px] leading-relaxed text-text-muted">
          Export closed deals from your CRM. We read the buyer&apos;s own &ldquo;how did you hear about us&rdquo; answer and the sales-call note, spot which AI assistant they named, and put that revenue next to GA4 and your visibility.
        </p>
        <div className="mt-6">
          <UploadForm orgId={orgId} projectId={projectId} />
        </div>
      </section>

      <aside className={`${panel} p-6`}>
        <p className="text-[13px] font-semibold text-text">Columns we read</p>
        <ul className="mt-3 space-y-2">
          {SAMPLE_COLUMNS.map((c, i) => (
            <li key={c} className="flex items-center justify-between gap-3 text-[13px]">
              <code className="rounded-md bg-canvas px-1.5 py-0.5 font-mono text-[12px] text-text ring-1 ring-line">{c}</code>
              <span className="text-[11.5px] text-text-faint">{i < 3 ? "required" : "optional"}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12px] leading-relaxed text-text-faint">Also read when present: currency, closed_at, external_id. One currency per file.</p>
        <a
          href={SAMPLE_HREF}
          download
          className="mt-5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-canvas text-[13px] font-medium text-text ring-1 ring-line transition-colors hover:bg-paper"
        >
          <Download className="h-3.5 w-3.5" />
          Download a sample file
        </a>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Figures and tables                                                  */
/* ------------------------------------------------------------------ */

function Kpi({
  label,
  value,
  sub,
  tone,
  onOpen,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "accent" | "muted";
  onOpen?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!onOpen}
      className={`group flex flex-col items-start rounded-2xl border p-4 text-left transition-[border-color,box-shadow,transform] enabled:hover:-translate-y-0.5 enabled:hover:shadow-[0_16px_30px_-22px_rgba(23,26,31,0.45)] ${
        tone === "accent" ? "border-signal/25 bg-signal-wash/50" : "border-line bg-paper"
      }`}
    >
      <span className="text-[12px] font-medium text-text-muted">{label}</span>
      <span className={`font-display mt-1.5 text-[24px] leading-none font-bold tracking-[-0.03em] tabular-nums ${tone === "accent" ? "text-signal-strong" : tone === "muted" ? "text-text-muted" : "text-text"}`}>{value}</span>
      {sub && <span className="mt-1.5 text-[11.5px] text-text-faint">{sub}</span>}
      {onOpen && (
        <span className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-medium text-text-faint transition-colors group-hover:text-text">
          See deals <ArrowRight className="h-3 w-3" />
        </span>
      )}
    </button>
  );
}

function PaidSearch({ orgId, projectId, crmWon, claimed, money, onOpen }: { orgId: string; projectId: string; crmWon: Figure; claimed: number | null; money: (n: number) => string; onOpen: () => void }) {
  const [value, setValue] = useState(claimed != null ? String(claimed) : "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const gap = claimed != null ? claimed - crmWon.amount : null;
  return (
    <section className={`${panel} p-5`}>
      <p className="text-[14px] font-semibold text-text">Claimed vs actual · paid search</p>
      <p className="mt-1 text-[12.5px] text-text-muted">Enter what your ad platform reports as revenue. We compare it with won CRM deals whose GA4 channel is paid search.</p>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = value.trim() ? Number(value.replace(/,/g, "")) : null;
          start(async () => {
            setError(null);
            const res = await setPaidClaimed(orgId, projectId, n);
            if (!res.ok) setError(res.error);
            else router.refresh();
          });
        }}
      >
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Ad platform claims…"
          aria-label="Revenue the ad platform claims"
          className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 text-[13px] text-text placeholder:text-text-faint focus:border-text/25 focus:shadow-[0_0_0_4px_var(--color-signal-wash)] focus:outline-none"
        />
        <button type="submit" disabled={pending} className="h-9 rounded-xl bg-canvas px-3.5 text-[13px] font-medium text-text ring-1 ring-line transition-colors hover:bg-paper disabled:opacity-50">
          {pending ? "Saving…" : "Compare"}
        </button>
      </form>
      {error && <p className="mt-2 text-[12px] text-red">{error}</p>}
      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4">
        <div>
          <dt className="text-[11.5px] text-text-faint">Platform claims</dt>
          <dd className="mt-0.5 text-[15px] font-semibold text-text tabular-nums">{claimed != null ? money(claimed) : "-"}</dd>
        </div>
        <div>
          <dt className="text-[11.5px] text-text-faint">CRM won</dt>
          <dd className="mt-0.5 text-[15px] font-semibold text-text tabular-nums">
            {crmWon.dealIds.length > 0 ? (
              <button type="button" onClick={onOpen} className="underline decoration-line underline-offset-4 hover:decoration-text">
                {money(crmWon.amount)}
              </button>
            ) : (
              money(crmWon.amount)
            )}
          </dd>
        </div>
        <div>
          <dt className="text-[11.5px] text-text-faint">Difference</dt>
          <dd className={`mt-0.5 text-[15px] font-semibold tabular-nums ${gap == null ? "text-text-faint" : gap > 0 ? "text-amber" : "text-chart-positive"}`}>
            {gap == null ? "-" : `${gap > 0 ? "+" : ""}${money(gap)}`}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function OverrideMenu({ orgId, projectId, deal }: { orgId: string; projectId: string; deal: ClassifiedDeal }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button type="button" aria-label={`Change source for ${deal.company}`} className="grid h-7 w-7 place-items-center rounded-lg text-text-faint transition-colors hover:bg-canvas hover:text-text">
          {pending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="dropdown-content max-h-80 w-56 overflow-y-auto rounded-xl border border-line bg-paper p-1.5 shadow-lg">
          <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-text-faint">Correct the source</p>
          {SOURCES.map((s) => (
            <DropdownMenu.Item
              key={s.source}
              onSelect={() =>
                start(async () => {
                  const res = await overrideDealSource(orgId, projectId, deal.id, s.source);
                  if (res.ok) router.refresh();
                })
              }
              className={`flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] outline-none data-[highlighted]:bg-canvas ${s.source === deal.source ? "font-semibold text-text" : "text-text-muted"}`}
            >
              <SourceMark source={s.source} />
              {s.source}
              {s.isAi && <span className="ml-auto text-[10px] font-semibold text-signal-strong">AI</span>}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/* ------------------------------------------------------------------ */

export function RevenueView({ orgId, projectId, brandName, data, canDelete }: { orgId: string; projectId: string; brandName: string; data: RevenuePageData; canDelete: boolean }) {
  const { report: r, currency, deals, upload } = data;
  const money = (n: number) => formatMoney(n, currency);
  const base = `/orgs/${orgId}/projects/${projectId}/revenue`;
  const tableRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<Filter>({ key: "all", label: "All deals" });
  const [showUpload, setShowUpload] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const router = useRouter();

  const open = (f: Filter) => {
    setFilter(f);
    tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const visible = useMemo(() => {
    if (filter.key === "all") return deals;
    if (filter.key === "recovered") return deals.filter((d) => r.recovered.dealIds.includes(d.id));
    if (filter.key === "unknown") return deals.filter((d) => d.status === "won" && d.source === "Unknown");
    return deals.filter((d) => filter.ids?.includes(d.id));
  }, [deals, filter, r.recovered.dealIds]);

  const header = (
    <PageHeader title="Revenue" subtitle={`Closed revenue that ${brandName}'s buyers say came from AI answers.`}>
      {deals.length > 0 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowUpload((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-paper px-3.5 text-[13px] font-medium text-text ring-1 ring-line transition-colors hover:bg-canvas"
          >
            <Upload className="h-3.5 w-3.5" />
            New upload
          </button>
          <Link href={`${base}/print`} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-signal px-3.5 text-[13px] font-semibold text-white shadow-[0_8px_18px_-10px_var(--color-signal)] transition-colors hover:bg-signal-strong">
            <Printer className="h-3.5 w-3.5" />
            One-page summary
          </Link>
        </div>
      )}
    </PageHeader>
  );

  if (deals.length === 0) {
    return (
      <div>
        {header}
        <EmptyState orgId={orgId} projectId={projectId} />
        <div className="mt-5 space-y-4">
          <p className="text-[13px] font-medium text-text">Or bring deals in another way</p>
          <DataSources orgId={orgId} projectId={projectId} data={data} canAdmin={canDelete} />
          <CaptureHelper />
        </div>
        <p className="mt-6 max-w-3xl text-[12px] leading-relaxed text-text-faint">{REVENUE_CAVEAT}</p>
      </div>
    );
  }

  const engineRows = r.engines;

  return (
    <div className="space-y-5">
      {header}

      <p className="text-[12.5px] text-text-faint">
        {upload?.filename ?? "Upload"} · {upload ? new Date(upload.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""} · {deals.length} deals in {currency}
        {upload?.skipped ? ` · ${upload.skipped} rows skipped` : ""}
      </p>

      {showUpload && (
        <div className={`${panel} p-4`}>
          <UploadForm orgId={orgId} projectId={projectId} compact onDone={() => setShowUpload(false)} />
          <p className="mt-2 text-[12px] text-text-faint">A new upload replaces the current deals for this brand.</p>
        </div>
      )}
      {showUpload && <DataSources orgId={orgId} projectId={projectId} data={data} canAdmin={canDelete} />}

      {r.smallSample && (
        <p className="flex items-start gap-2.5 rounded-2xl border border-amber/25 bg-amber-wash/60 px-4 py-3 text-[13px] text-text">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
          <span>
            Only {r.won.count} won {r.won.count === 1 ? "deal" : "deals"} so far. Below about {SMALL_SAMPLE}, a single deal can swing these numbers a lot, so read them as early signals.
          </span>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Kpi label="Closed-won revenue" value={money(r.won.amount)} sub={`${r.won.count} won deals`} onOpen={() => open({ key: "custom", label: "Won deals", ids: r.won.dealIds })} />
        <Kpi label="AI-sourced" value={money(r.ai.amount)} sub={`${r.ai.share}% of won revenue`} tone="accent" onOpen={() => open({ key: "ai", label: "AI-sourced deals", ids: r.ai.dealIds })} />
        <Kpi label="GA4 saw as AI referral" value={money(r.ga4Ai.amount)} sub="AI deals analytics caught" onOpen={() => open({ key: "custom", label: "AI deals GA4 saw", ids: r.ga4Ai.dealIds })} />
        <Kpi label="Recovered" value={money(r.recovered.amount)} sub="AI deals GA4 filed elsewhere" tone="accent" onOpen={() => open({ key: "recovered", label: "Recovered AI deals" })} />
        <Kpi label="Unknown source" value={money(r.unknown.amount)} sub={`${r.unknown.count} won deals · ${r.blankRate}% had no text`} tone="muted" onOpen={() => open({ key: "unknown", label: "Unknown source" })} />
      </div>

      <QualityPanel quality={data.quality} patterns={data.correctionPatterns} corrections={data.corrections} />

      <div className="grid gap-5 xl:grid-cols-2">
        <section className={`${panel} overflow-hidden`}>
          <div className="px-5 pt-5">
            <p className="text-[14px] font-semibold text-text">Visibility vs revenue, by AI assistant</p>
            <p className="mt-1 text-[12.5px] text-text-muted">Visibility from your checks over the last 90 days, next to won revenue buyers credited to each assistant.</p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[460px] text-[13px]">
              <thead>
                <tr className="border-y border-line bg-canvas/50 text-left text-[11.5px] text-text-faint">
                  <th className="py-2 pl-5 font-medium">Assistant</th>
                  <th className="py-2 text-right font-medium">Visibility</th>
                  <th className="py-2 text-right font-medium">Won</th>
                  <th className="py-2 text-right font-medium">Revenue</th>
                  <th className="py-2 pr-5 text-right font-medium">Per point</th>
                </tr>
              </thead>
              <tbody>
                {engineRows.map((e) => (
                  <tr key={e.source} className="border-b border-line/70 last:border-0">
                    <td className="py-2.5 pl-5">
                      <span className="inline-flex items-center gap-2 text-text">
                        <SourceMark source={e.source} />
                        {e.source}
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-text-muted tabular-nums">{e.visibility != null ? `${e.visibility}%` : "not checked"}</td>
                    <td className="py-2.5 text-right tabular-nums">{e.wonDeals}</td>
                    <td className="py-2.5 text-right tabular-nums">
                      {e.revenue > 0 ? (
                        <button type="button" onClick={() => open({ key: "custom", label: `${e.source} deals`, ids: e.dealIds })} className="font-semibold text-text underline decoration-line underline-offset-4 hover:decoration-text">
                          {money(e.revenue)}
                        </button>
                      ) : (
                        <span className="text-text-faint">{money(0)}</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-5 text-right text-text-muted tabular-nums">{e.perPoint != null ? money(e.perPoint) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.notes.length > 0 && (
            <ul className="space-y-1.5 border-t border-line bg-canvas/40 px-5 py-4 text-[12.5px] text-text-muted">
              {r.notes.map((n) => (
                <li key={n} className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-signal" />
                  {n}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${panel} overflow-hidden`}>
          <div className="px-5 pt-5">
            <p className="text-[14px] font-semibold text-text">What GA4 recorded vs what buyers said</p>
            <p className="mt-1 text-[12.5px] text-text-muted">Won deals per GA4 channel, and how many of them the buyer credited to AI.</p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-[13px]">
              <thead>
                <tr className="border-y border-line bg-canvas/50 text-left text-[11.5px] text-text-faint">
                  <th className="py-2 pl-5 font-medium">GA4 channel</th>
                  <th className="py-2 text-right font-medium">Won</th>
                  <th className="py-2 text-right font-medium">Revenue</th>
                  <th className="py-2 pr-5 text-right font-medium">Buyer said AI</th>
                </tr>
              </thead>
              <tbody>
                {r.channels.map((c) => (
                  <tr key={c.channel} className="border-b border-line/70 last:border-0">
                    <td className="py-2.5 pl-5">
                      <button type="button" onClick={() => open({ key: "custom", label: `GA4: ${c.channel}`, ids: c.dealIds })} className="text-text underline decoration-line underline-offset-4 hover:decoration-text">
                        {c.channel}
                      </button>
                    </td>
                    <td className="py-2.5 text-right tabular-nums">{c.wonDeals}</td>
                    <td className="py-2.5 text-right tabular-nums">{money(c.wonRevenue)}</td>
                    <td className="py-2.5 pr-5 text-right tabular-nums">
                      {c.aiDeals > 0 ? (
                        <span className="font-semibold text-signal-strong">
                          {c.aiDeals} · {money(c.aiRevenue)}
                        </span>
                      ) : (
                        <span className="text-text-faint">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <PaidSearch orgId={orgId} projectId={projectId} crmWon={r.paidSearch.crmWon} claimed={r.paidSearch.claimed} money={money} onOpen={() => open({ key: "custom", label: "Paid search deals", ids: r.paidSearch.crmWon.dealIds })} />

      {/* Deals */}
      <section ref={tableRef} className={`${panel} scroll-mt-24 overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <p className="text-[14px] font-semibold text-text">
            Deals <span className="font-normal text-text-faint">· {filter.label} · {visible.length}</span>
          </p>
          <div className="inline-flex rounded-full bg-canvas p-0.5">
            {(
              [
                { key: "all", label: "All deals" },
                { key: "recovered", label: "Recovered AI" },
                { key: "unknown", label: "Unknown" },
              ] as Filter[]
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={filter.key === f.key}
                className={`h-7 rounded-full px-3 text-[12.5px] font-medium transition-colors ${filter.key === f.key ? "bg-paper text-text shadow-[0_1px_3px_rgba(23,26,31,0.12)] ring-1 ring-line" : "text-text-muted hover:text-text"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <ul className="divide-y divide-line">
          {visible.map((d) => (
            <li key={d.id} className="grid gap-x-4 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
              <div className="min-w-0">
                <p className="flex items-center gap-2">
                  <span className="truncate text-[14px] font-semibold text-text">{d.company}</span>
                  <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold capitalize ${d.status === "won" ? "bg-chart-positive/10 text-chart-positive" : "bg-canvas text-text-faint ring-1 ring-line ring-inset"}`}>{d.status}</span>
                </p>
                <p className="mt-0.5 text-[13px] text-text tabular-nums">
                  {money(d.amount)} <span className="text-text-faint">· GA4: {d.ga4Channel ?? "(not set)"}</span>
                </p>
              </div>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 text-[13px]">
                  <SourceMark source={d.source} />
                  <span className={`font-semibold ${d.isAi ? "text-signal-strong" : d.source === "Unknown" ? "text-text-faint" : "text-text"}`}>{d.source}</span>
                  <span className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold ${CONFIDENCE[d.confidence].className}`}>{CONFIDENCE[d.confidence].label}</span>
                  {d.overridden && <span className="text-[11px] text-text-faint">· corrected by hand</span>}
                  {d.hasTranscript && <span className="text-[11px] text-text-faint">· found in a call transcript</span>}
                </p>
                {data.promptLinks[d.id] && (
                  <p className="mt-1.5 text-[11.5px] text-text-faint" title="The buyer's words match the topic of this tracked prompt">
                    Matches your tracked prompt: <span className="font-medium text-text-muted">“{data.promptLinks[d.id].text}”</span>
                  </p>
                )}
                {d.evidence ? (
                  <p className="mt-1 flex gap-1.5 text-[12.5px] leading-snug text-text-muted">
                    <Quote className="mt-0.5 h-3 w-3 shrink-0 text-text-faint" />
                    <span className="min-w-0 break-words">{d.evidence}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-[12.5px] text-text-faint">{d.hasText ? "The answer and note didn't name a source." : "No source text on this deal."}</p>
                )}
              </div>
              <div className="flex items-start justify-end">
                <OverrideMenu orgId={orgId} projectId={projectId} deal={d} />
              </div>
            </li>
          ))}
          {visible.length === 0 && <li className="px-5 py-10 text-center text-[13px] text-text-muted">No deals in this view.</li>}
        </ul>
      </section>

      {data.promptRevenue.length > 0 && (
        <section className={`${panel} p-5`}>
          <p className="text-[14px] font-semibold text-text">Revenue by tracked prompt</p>
          <p className="mt-1 text-[12.5px] text-text-muted">AI deals whose buyer&apos;s words match the topic of one of your prompts. A match shows the kind of question that brought them, not proof it was that exact prompt.</p>
          <ul className="mt-3 divide-y divide-line">
            {data.promptRevenue.map((p) => (
              <li key={p.prompt.id} className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
                <span className="min-w-0 truncate text-text">“{p.prompt.text}”</span>
                <span className="shrink-0 tabular-nums text-text-muted">
                  {p.deals} {p.deals === 1 ? "deal" : "deals"} · <span className="font-semibold text-text">{money(p.revenue)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <CaptureHelper defaultOpen={!data.quality.enoughText} />

      <div className="flex flex-wrap items-start justify-between gap-4 pt-2">
        <p className="max-w-3xl text-[12px] leading-relaxed text-text-faint">{REVENUE_CAVEAT}</p>
        {canDelete &&
          (confirmDelete ? (
            <span className="inline-flex items-center gap-2 text-[12.5px]">
              <span className="text-text-muted">Delete all deal data for {brandName}? This can&apos;t be undone.</span>
              <button
                type="button"
                disabled={deleting}
                onClick={() =>
                  startDelete(async () => {
                    setDeleteError(null);
                    const res = await deleteRevenueData(orgId, projectId);
                    if (!res.ok) setDeleteError(res.error);
                    else {
                      setConfirmDelete(false);
                      router.refresh();
                    }
                  })
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-red px-3 font-semibold text-white disabled:opacity-50"
              >
                {deleting ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Delete
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="h-8 rounded-lg px-2 text-text-muted hover:text-text">
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex items-center gap-1.5 text-[12.5px] text-text-faint transition-colors hover:text-red">
              <Trash2 className="h-3.5 w-3.5" />
              Delete deal data
            </button>
          ))}
        {deleteError && <p className="w-full text-[12px] text-red">{deleteError}</p>}
      </div>
    </div>
  );
}
