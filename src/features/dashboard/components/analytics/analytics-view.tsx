"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, LoaderCircle, RefreshCw, Unplug } from "lucide-react";
import { chooseGa4Property, disconnectGa4, syncGa4Now } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/analytics/actions";
import { ErrorBanner, Segmented, SuccessBanner } from "@/components/ui/app-kit";
import { LineChart } from "@/components/charts/line-chart";
import { EngineLogo } from "@/components/brand/engine-logo";
import { DeltaChip } from "@/features/dashboard/components/metric-bits";
import { PageHeader } from "@/features/dashboard/components/insight-bits";
import { ENGINE_META, type EngineId } from "@/config/engines";
import { GA4_RANGES, pctChange, type Ga4Range } from "@/lib/ga4/report";
import type { AnalyticsPageData } from "@/lib/ga4/page-data";

type Property = { id: string; name: string; account: string; uri: string | null };

export type AnalyticsState =
  | { kind: "not_connected"; configured: boolean }
  | { kind: "choose_property"; email: string | null; properties: Property[] }
  | ({
      kind: "connected";
      email: string | null;
      propertyName: string;
      propertyId: string;
      properties: Property[];
      currency: string;
      lastSyncedAt: string | null;
      lastError: string | null;
      loading: boolean;
    } & AnalyticsPageData);

const panel = "rounded-[22px] border border-line bg-paper shadow-[0_1px_2px_rgba(23,26,31,0.04),0_20px_40px_-36px_rgba(23,26,31,0.35)]";
const fmt = new Intl.NumberFormat("en-IN");

const STATUS: Record<string, { tone: "ok" | "error"; text: string }> = {
  connected: { tone: "ok", text: "Google Analytics is connected. The last 16 months are loading; refresh in a minute." },
  choose_property: { tone: "ok", text: "Connected. Choose which GA4 property belongs to this brand." },
  no_properties: { tone: "error", text: "That Google account can't see any GA4 properties. Connect with an account that has access to the brand's property." },
  denied: { tone: "error", text: "Google Analytics access wasn't granted, so nothing was connected." },
  not_admin: { tone: "error", text: "Only workspace owners and admins can connect Google Analytics." },
  unavailable: { tone: "error", text: "Google Analytics connection isn't set up on this server yet." },
  error: { tone: "error", text: "Something went wrong while connecting. Please try again." },
};

function money(n: number, currency: string) {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
  } catch {
    return `${currency} ${Math.round(n)}`;
  }
}

function ConnectCard({ orgId, projectId, configured, canManage }: { orgId: string; projectId: string; configured: boolean; canManage: boolean }) {
  return (
    <section className={`${panel} mt-6 grid gap-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_300px]`}>
      <div>
        <p className="inline-flex items-center gap-2 text-[12px] font-medium text-text-faint">
          <span className="h-1.5 w-1.5 rounded-full bg-signal" />
          Connect Google Analytics 4
        </p>
        <h2 className="font-display mt-3 max-w-[24ch] text-[26px] leading-[1.12] font-bold tracking-[-0.03em] text-text">See the visits and revenue AI assistants send you.</h2>
        <p className="mt-2 max-w-lg text-[14.5px] leading-relaxed text-text-muted">
          Sign in with the Google account that can see this brand&apos;s GA4 property. Metrix gets read-only access and shows sessions, key events and revenue, with the traffic that came from ChatGPT, Perplexity, Gemini and other assistants pulled out.
        </p>
        <div className="mt-6">
          {!configured ? (
            <p className="text-[13px] text-text-faint">Google Analytics connection isn&apos;t set up on this server yet.</p>
          ) : canManage ? (
            <a
              href={`/api/ga4/connect?orgId=${orgId}&projectId=${projectId}`}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-signal px-5 text-[14px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_10px_22px_-12px_var(--color-signal)] transition-colors hover:bg-signal-strong"
            >
              <BarChart3 className="h-4 w-4" />
              Connect Google Analytics
            </a>
          ) : (
            <p className="text-[13px] text-text-faint">Ask a workspace owner or admin to connect Google Analytics.</p>
          )}
        </div>
      </div>
      <ul className="space-y-3 self-center text-[13px] text-text-muted">
        {["Read-only: Metrix can't change anything in your GA4", "Only the property you choose, per brand", "Disconnect any time; the numbers are deleted"].map((t) => (
          <li key={t} className="flex gap-2.5">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-chart-positive" />
            {t}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PropertyPicker({ orgId, projectId, properties, current, canManage }: { orgId: string; projectId: string; properties: Property[]; current?: string; canManage: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  if (!canManage) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="GA4 property"
        defaultValue={current ?? ""}
        disabled={pending}
        onChange={(e) =>
          e.target.value &&
          start(async () => {
            setError(null);
            const res = await chooseGa4Property(orgId, projectId, e.target.value);
            if (!res.ok) setError(res.error);
            else router.refresh();
          })
        }
        className="h-9 max-w-xs rounded-xl border border-line bg-paper px-3 text-[13px] text-text"
      >
        {!current && <option value="">Choose a property…</option>}
        {properties.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {p.uri ? ` · ${p.uri.replace(/^https?:\/\//, "")}` : ""}
            {p.account ? ` (${p.account})` : ""}
          </option>
        ))}
      </select>
      {pending && <LoaderCircle className="h-4 w-4 animate-spin text-text-faint" />}
      {error && <p className="w-full text-[12px] text-red">{error}</p>}
    </div>
  );
}

function Tile({ label, value, change, accent, sub }: { label: string; value: string; change?: number | null; accent?: boolean; sub?: string }) {
  return (
    <div className={`rounded-2xl border p-4 ${accent ? "border-signal/25 bg-signal-wash/50" : "border-line bg-paper"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-text-muted">{label}</span>
        {change !== undefined && <DeltaChip value={change ?? null} suffix="%" variant="text" />}
      </div>
      <p className={`font-display mt-1.5 text-[24px] leading-none font-bold tracking-[-0.03em] tabular-nums ${accent ? "text-signal-strong" : "text-text"}`}>{value}</p>
      {sub && <p className="mt-1.5 text-[11.5px] text-text-faint">{sub}</p>}
    </div>
  );
}

export function AnalyticsView({
  orgId,
  projectId,
  brandName,
  range,
  status,
  canManage,
  state,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  range: Ga4Range;
  status: string | null;
  canManage: boolean;
  state: AnalyticsState;
}) {
  const router = useRouter();
  const base = `/orgs/${orgId}/projects/${projectId}/analytics`;
  const [syncing, startSync] = useTransition();
  const [busy, startBusy] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const notice = status ? STATUS[status] : null;

  const header = (
    <PageHeader title="Google Analytics" subtitle={`Visits, key events and revenue for ${brandName}, with traffic from AI assistants pulled out.`}>
      {state.kind === "connected" && (
        <Segmented options={GA4_RANGES.map((r) => ({ value: r.value, label: r.label }))} value={range} onChange={(v) => router.push(v === "28d" ? base : `${base}?range=${v}`, { scroll: false })} />
      )}
    </PageHeader>
  );

  const banner = notice && (
    <div className="mt-4">{notice.tone === "ok" ? <SuccessBanner message={notice.text} /> : <ErrorBanner message={notice.text} />}</div>
  );

  if (state.kind === "not_connected") {
    return (
      <div>
        {header}
        {banner}
        <ConnectCard orgId={orgId} projectId={projectId} configured={state.configured} canManage={canManage} />
      </div>
    );
  }

  if (state.kind === "choose_property") {
    return (
      <div>
        {header}
        {banner}
        <section className={`${panel} mt-6 p-6 sm:p-8`}>
          <h2 className="text-[17px] font-semibold text-text">Which GA4 property is {brandName}?</h2>
          <p className="mt-1 text-[13.5px] text-text-muted">
            {state.email ? `${state.email} can see ${state.properties.length} ${state.properties.length === 1 ? "property" : "properties"}.` : ""} We couldn&apos;t match one to the brand&apos;s website automatically.
          </p>
          <div className="mt-5">
            <PropertyPicker orgId={orgId} projectId={projectId} properties={state.properties} canManage={canManage} />
            {!canManage && <p className="text-[13px] text-text-faint">Ask a workspace owner or admin to choose the property.</p>}
          </div>
        </section>
      </div>
    );
  }

  const { report: r, landingPages, currency } = state;
  const prev = r.previous;
  const hasData = r.current.sessions > 0 || r.trend.some((t) => t.sessions > 0);
  const yMax = Math.max(10, ...r.trend.map((t) => t.sessions));
  const niceMax = (() => {
    const step = 10 ** Math.floor(Math.log10(yMax));
    return Math.ceil(yMax / step) * step;
  })();

  return (
    <div className="space-y-5">
      {header}
      {banner}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper/70 px-4 py-3">
        <p className="min-w-0 text-[12.5px] text-text-muted">
          <span className="font-semibold text-text">{state.propertyName}</span>
          {state.email ? ` · ${state.email}` : ""}
          {state.lastSyncedAt ? ` · synced ${new Date(state.lastSyncedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {state.properties.length > 1 && <PropertyPicker orgId={orgId} projectId={projectId} properties={state.properties} current={state.propertyId} canManage={canManage} />}
          <button
            type="button"
            disabled={syncing}
            onClick={() =>
              startSync(async () => {
                setActionError(null);
                const res = await syncGa4Now(orgId, projectId);
                if (!res.ok) setActionError(res.error);
                router.refresh();
              })
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-paper px-3 text-[12.5px] font-medium text-text ring-1 ring-line transition-colors hover:bg-canvas disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync now
          </button>
          {canManage && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!window.confirm("Disconnect Google Analytics and delete this brand's GA4 numbers from Metrix?")) return;
                startBusy(async () => {
                  const res = await disconnectGa4(orgId, projectId);
                  if (!res.ok) setActionError(res.error);
                  router.refresh();
                });
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-medium text-text-faint transition-colors hover:text-red"
            >
              <Unplug className="h-3.5 w-3.5" />
              Disconnect
            </button>
          )}
        </div>
      </div>

      {(state.lastError || actionError) && <ErrorBanner message={actionError ?? state.lastError!} />}
      {state.loading && <p className="rounded-2xl border border-line bg-canvas/60 px-4 py-3 text-[13px] text-text-muted">Loading the last 16 months from Google Analytics. This takes about a minute; refresh to see it.</p>}

      {!hasData && !state.loading ? (
        <section className={`${panel} px-6 py-12 text-center`}>
          <p className="text-[15px] font-semibold text-text">No visits recorded in this period</p>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-text-muted">GA4 reports no sessions for {state.propertyName} in these dates. Try a longer range, or check the property is collecting data.</p>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Tile label="Sessions" value={fmt.format(r.current.sessions)} change={prev ? pctChange(r.current.sessions, prev.sessions) : undefined} />
            <Tile label="Engagement rate" value={`${Math.round(r.current.engagementRate * 100)}%`} sub={`${fmt.format(r.current.engagedSessions)} engaged sessions`} />
            <Tile label="Key events" value={fmt.format(Math.round(r.current.keyEvents))} change={prev ? pctChange(r.current.keyEvents, prev.keyEvents) : undefined} />
            <Tile label="Revenue" value={money(r.current.revenue, currency)} change={prev ? pctChange(r.current.revenue, prev.revenue) : undefined} />
            <Tile
              label="From AI assistants"
              value={fmt.format(r.ai.sessions)}
              change={r.aiPrevious ? pctChange(r.ai.sessions, r.aiPrevious.sessions) : undefined}
              sub={`${r.ai.share}% of sessions · ${fmt.format(Math.round(r.ai.keyEvents))} key events`}
              accent
            />
          </div>

          <section className={`${panel} p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] font-semibold text-text">Sessions per day</p>
              <p className="flex items-center gap-4 text-[12px] text-text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full bg-text-muted" />
                  All sessions
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full bg-signal" />
                  From AI assistants
                </span>
              </p>
            </div>
            <div className="mt-4">
              <LineChart
                dates={r.trend.map((t) => t.day)}
                series={[
                  { id: "all", label: "All sessions", color: "var(--color-text-muted)", values: r.trend.map((t) => t.sessions) },
                  { id: "ai", label: "From AI assistants", color: "var(--color-signal-strong)", values: r.trend.map((t) => t.aiSessions), emphasize: true },
                ]}
                height={220}
                yMax={niceMax}
                yTicks={[0, niceMax / 4, niceMax / 2, (3 * niceMax) / 4, niceMax]}
                valueSuffix=""
              />
            </div>
          </section>

          <div className="grid gap-5 xl:grid-cols-2">
            <section className={`${panel} overflow-hidden`}>
              <div className="px-5 pt-5">
                <p className="text-[14px] font-semibold text-text">Visits from AI assistants</p>
                <p className="mt-1 text-[12.5px] text-text-muted">Sessions whose source is an AI assistant, grouped by assistant.</p>
              </div>
              {r.assistants.length === 0 ? (
                <p className="px-5 py-8 text-[13px] text-text-faint">No visits from AI assistants in this period yet.</p>
              ) : (
                <table className="mt-4 w-full text-[13px]">
                  <thead>
                    <tr className="border-y border-line bg-canvas/50 text-left text-[11.5px] text-text-faint">
                      <th className="py-2 pl-5 font-medium">Assistant</th>
                      <th className="py-2 text-right font-medium">Sessions</th>
                      <th className="py-2 text-right font-medium">Key events</th>
                      <th className="py-2 pr-5 text-right font-medium">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.assistants.map((a) => (
                      <tr key={a.name} className="border-b border-line/70 last:border-0">
                        <td className="py-2.5 pl-5">
                          <span className="inline-flex items-center gap-2 text-text" title={a.sources.join(", ")}>
                            {a.engine && a.engine in ENGINE_META ? <EngineLogo id={a.engine as EngineId} variant="brand" className="h-3.5 w-3.5 text-text" /> : <span className="h-1.5 w-1.5 rounded-full bg-text-faint" />}
                            {a.name}
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          {fmt.format(a.sessions)} <DeltaChip value={a.sessionsChange} suffix="%" variant="text" />
                        </td>
                        <td className="py-2.5 text-right tabular-nums">{fmt.format(Math.round(a.keyEvents))}</td>
                        <td className="py-2.5 pr-5 text-right tabular-nums">{money(a.revenue, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className={`${panel} overflow-hidden`}>
              <div className="px-5 pt-5">
                <p className="text-[14px] font-semibold text-text">By channel</p>
                <p className="mt-1 text-[12.5px] text-text-muted">GA4&apos;s default channel groups.</p>
              </div>
              <table className="mt-4 w-full text-[13px]">
                <thead>
                  <tr className="border-y border-line bg-canvas/50 text-left text-[11.5px] text-text-faint">
                    <th className="py-2 pl-5 font-medium">Channel</th>
                    <th className="py-2 text-right font-medium">Sessions</th>
                    <th className="py-2 text-right font-medium">Key events</th>
                    <th className="py-2 pr-5 text-right font-medium">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {r.channels.slice(0, 12).map((c) => (
                    <tr key={c.channel} className="border-b border-line/70 last:border-0">
                      <td className="py-2.5 pl-5 text-text">{c.channel}</td>
                      <td className="py-2.5 text-right tabular-nums">
                        {fmt.format(c.sessions)} <DeltaChip value={c.sessionsChange} suffix="%" variant="text" />
                      </td>
                      <td className="py-2.5 text-right tabular-nums">{fmt.format(Math.round(c.keyEvents))}</td>
                      <td className="py-2.5 pr-5 text-right tabular-nums">{money(c.revenue, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          {landingPages.length > 0 && (
            <section className={`${panel} overflow-hidden`}>
              <div className="px-5 pt-5">
                <p className="text-[14px] font-semibold text-text">Top landing pages</p>
                <p className="mt-1 text-[12.5px] text-text-muted">The last 28 days, by sessions.</p>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[520px] text-[13px]">
                  <thead>
                    <tr className="border-y border-line bg-canvas/50 text-left text-[11.5px] text-text-faint">
                      <th className="py-2 pl-5 font-medium">Page</th>
                      <th className="py-2 text-right font-medium">Sessions</th>
                      <th className="py-2 text-right font-medium">Key events</th>
                      <th className="py-2 pr-5 text-right font-medium">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {landingPages.slice(0, 20).map((p) => (
                      <tr key={p.landingPage} className="border-b border-line/70 last:border-0">
                        <td className="max-w-[420px] truncate py-2.5 pl-5 font-mono text-[12px] text-text" title={p.landingPage}>
                          {p.landingPage}
                        </td>
                        <td className="py-2.5 text-right tabular-nums">{fmt.format(p.sessions)}</td>
                        <td className="py-2.5 text-right tabular-nums">{fmt.format(Math.round(p.keyEvents))}</td>
                        <td className="py-2.5 pr-5 text-right tabular-nums">{money(p.revenue, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
