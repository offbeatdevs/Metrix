"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, FileText, Link2, LoaderCircle, RefreshCw, Unplug } from "lucide-react";
import {
  connectHubspot,
  disconnectHubspot,
  hideExistingCompanyNames,
  setHideCompanyNames,
  syncHubspotNow,
  uploadTranscripts,
  type TranscriptResult,
} from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/revenue/actions";
import { ErrorBanner, SuccessBanner } from "@/components/ui/app-kit";
import type { RevenuePageData } from "@/lib/revenue/report";

const card = "rounded-2xl border border-line bg-paper p-5";
const input = "h-9 w-full rounded-xl border border-line bg-paper px-3 text-[13px] text-text placeholder:text-text-faint focus:border-text/25 focus:shadow-[0_0_0_4px_var(--color-signal-wash)] focus:outline-none";
const ghost = "inline-flex h-9 items-center gap-1.5 rounded-xl bg-paper px-3.5 text-[13px] font-medium text-text ring-1 ring-line transition-colors hover:bg-canvas disabled:opacity-50";

function Section({ icon: Icon, title, children }: { icon: React.ComponentType<{ className?: string }>; title: string; children: React.ReactNode }) {
  return (
    <section className={card}>
      <p className="flex items-center gap-2 text-[14px] font-semibold text-text">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-canvas text-text-muted ring-1 ring-line ring-inset">
          <Icon className="h-3.5 w-3.5" />
        </span>
        {title}
      </p>
      {children}
    </section>
  );
}

function HubspotSection({ orgId, projectId, crm, canAdmin }: { orgId: string; projectId: string; crm: RevenuePageData["crm"]; canAdmin: boolean }) {
  const [token, setToken] = useState("");
  const [self, setSelf] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const router = useRouter();

  if (crm) {
    return (
      <Section icon={Link2} title="HubSpot">
        <p className="mt-2 text-[13px] text-text-muted">
          Connected{crm.portalId ? ` to portal ${crm.portalId}` : ""} · read-only · {crm.dealCount} deals
          {crm.lastSyncedAt ? ` · synced ${new Date(crm.lastSyncedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}. Re-imported every day.
        </p>
        {crm.selfReportedProperty && <p className="mt-1 text-[12px] text-text-faint">Buyer&apos;s answer: <code className="font-mono">{crm.selfReportedProperty}</code>{crm.callNoteProperty ? <> · notes: <code className="font-mono">{crm.callNoteProperty}</code></> : null}</p>}
        {crm.lastError && <p className="mt-2 text-[12.5px] text-red">{crm.lastError}</p>}
        {error && <div className="mt-3"><ErrorBanner message={error} /></div>}
        {notice && <div className="mt-3"><SuccessBanner message={notice} /></div>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            className={ghost}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await syncHubspotNow(orgId, projectId);
                if (!res.ok) setError(res.error);
                else setNotice(`Imported ${res.deals} deals.`);
                router.refresh();
              })
            }
          >
            <RefreshCw className={`h-3.5 w-3.5 ${pending ? "animate-spin" : ""}`} />
            Sync now
          </button>
          {canAdmin && (
            <button
              type="button"
              disabled={pending}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] text-text-faint transition-colors hover:text-red"
              onClick={() => {
                if (!window.confirm("Remove the HubSpot token? Deals already imported stay until you replace or delete them.")) return;
                start(async () => {
                  const res = await disconnectHubspot(orgId, projectId);
                  if (!res.ok) setError(res.error);
                  router.refresh();
                });
              }}
            >
              <Unplug className="h-3.5 w-3.5" />
              Disconnect
            </button>
          )}
        </div>
      </Section>
    );
  }

  return (
    <Section icon={Link2} title="Connect HubSpot">
      <p className="mt-2 text-[13px] leading-relaxed text-text-muted">
        Import closed deals straight from HubSpot, read-only. In HubSpot go to <strong>Settings → Integrations → Private apps</strong>, create an app with the <code className="font-mono">crm.objects.deals.read</code> and <code className="font-mono">crm.schemas.deals.read</code> scopes, and paste its token here. We never write to HubSpot.
      </p>
      {canAdmin ? (
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const res = await connectHubspot(orgId, projectId, { token, selfReportedProperty: self, callNoteProperty: note });
              if (!res.ok) return setError(res.error);
              setToken("");
              setNotice(`Connected. Imported ${res.deals} deals.`);
              router.refresh();
            });
          }}
        >
          <label className="sm:col-span-2">
            <span className="text-[12px] font-medium text-text-muted">Private app token</span>
            <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="pat-na1-…" className={`${input} mt-1 font-mono`} />
          </label>
          <label>
            <span className="text-[12px] font-medium text-text-muted">“How did you hear about us” property</span>
            <input value={self} onChange={(e) => setSelf(e.target.value)} placeholder="e.g. how_did_you_hear" className={`${input} mt-1 font-mono`} />
          </label>
          <label>
            <span className="text-[12px] font-medium text-text-muted">Call notes property (optional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. description" className={`${input} mt-1 font-mono`} />
          </label>
          <p className="text-[11.5px] text-text-faint sm:col-span-2">Use each property&apos;s <em>internal name</em> (Settings → Properties). Without them we still import deals and HubSpot&apos;s own source, but there is no answer to read.</p>
          {error && <div className="sm:col-span-2"><ErrorBanner message={error} /></div>}
          {notice && <div className="sm:col-span-2"><SuccessBanner message={notice} /></div>}
          <div className="sm:col-span-2">
            <button type="submit" disabled={pending || !token.trim()} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-signal px-4 text-[13px] font-semibold text-white transition-colors hover:bg-signal-strong disabled:bg-text/[0.06] disabled:text-text-faint">
              {pending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
              {pending ? "Importing…" : "Connect and import"}
            </button>
          </div>
        </form>
      ) : (
        <p className="mt-3 text-[13px] text-text-faint">Ask a workspace owner or admin to connect HubSpot.</p>
      )}
    </Section>
  );
}

function TranscriptSection({ orgId, projectId, hidden }: { orgId: string; projectId: string; hidden: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranscriptResult | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const router = useRouter();
  return (
    <Section icon={FileText} title="Call transcripts">
      <p className="mt-2 text-[13px] leading-relaxed text-text-muted">
        Upload transcripts from Gong, Fireflies, Zoom or any tool (.txt, .vtt or .srt). Each is matched to a deal by company name, in the file name or the first lines, and read for any mention of an AI assistant. We keep only the sentence that mentions it, never the transcript.
      </p>
      {hidden ? (
        <p className="mt-3 text-[13px] text-text-faint">Company names are hidden for this brand, so transcripts can&apos;t be matched by name. Turn that off below to use transcripts.</p>
      ) : (
        <div className="mt-4">
          <input ref={ref} type="file" multiple accept=".txt,.vtt,.srt,.md,text/plain" className="block w-full text-[13px] text-text-muted file:mr-3 file:h-9 file:rounded-xl file:border-0 file:bg-paper file:px-3.5 file:text-[13px] file:font-medium file:text-text file:ring-1 file:ring-line hover:file:bg-canvas" />
          <button
            type="button"
            disabled={pending}
            className={`${ghost} mt-3`}
            onClick={() => {
              const files = ref.current?.files;
              if (!files?.length) return setError("Choose one or more transcript files first.");
              const fd = new FormData();
              for (const f of Array.from(files)) fd.append("files", f);
              start(async () => {
                setError(null);
                setResult(null);
                const res = await uploadTranscripts(orgId, projectId, fd);
                if (!res.ok) return setError(res.error);
                setResult(res);
                if (ref.current) ref.current.value = "";
                router.refresh();
              });
            }}
          >
            {pending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            {pending ? "Reading…" : "Read transcripts"}
          </button>
        </div>
      )}
      {error && <div className="mt-3"><ErrorBanner message={error} /></div>}
      {result && (
        <div className="mt-3 space-y-1.5 text-[12.5px] text-text-muted">
          <p className="font-medium text-text">
            {result.matched.length} of {result.files} {result.files === 1 ? "file" : "files"} named an AI assistant.
          </p>
          {result.matched.map((m, i) => (
            <p key={i}>
              {m.company}: <span className="font-medium text-text">{m.source}</span>
              {m.updated ? "" : " (deal was corrected by hand, left as it is)"}
            </p>
          ))}
          {result.noMention.length > 0 && <p>No AI mention: {result.noMention.join(", ")}</p>}
          {result.unmatched.length > 0 && <p>Couldn&apos;t match to a deal: {result.unmatched.join(", ")}</p>}
        </div>
      )}
    </Section>
  );
}

function PrivacySection({ orgId, projectId, hidden, canAdmin }: { orgId: string; projectId: string; hidden: boolean; canAdmin: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const router = useRouter();
  return (
    <Section icon={EyeOff} title="Hide company names">
      <p className="mt-2 text-[13px] leading-relaxed text-text-muted">
        Store a short code instead of each company name, so names of your clients&apos; customers never sit in Metrix. The same company always gets the same code. The effect applies to future uploads and syncs; you can also convert what is already stored, which cannot be undone.
      </p>
      {canAdmin ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-text">
            <input
              type="checkbox"
              checked={hidden}
              disabled={pending}
              className="h-4 w-4 accent-[var(--color-signal)]"
              onChange={(e) =>
                start(async () => {
                  setError(null);
                  const res = await setHideCompanyNames(orgId, projectId, e.target.checked);
                  if (!res.ok) setError(res.error);
                  router.refresh();
                })
              }
            />
            Hide company names in new uploads
          </label>
          <button
            type="button"
            disabled={pending}
            className={ghost}
            onClick={() => {
              if (!window.confirm("Replace every company name already stored with a code? This cannot be undone.")) return;
              start(async () => {
                setError(null);
                const res = await hideExistingCompanyNames(orgId, projectId);
                if (!res.ok) setError(res.error);
                else setNotice(`Hid ${res.changed} company names.`);
                router.refresh();
              });
            }}
          >
            Hide names already stored
          </button>
        </div>
      ) : (
        <p className="mt-3 text-[13px] text-text-faint">{hidden ? "Names are hidden for this brand." : "Only workspace owners and admins can change this."}</p>
      )}
      {error && <div className="mt-3"><ErrorBanner message={error} /></div>}
      {notice && <div className="mt-3"><SuccessBanner message={notice} /></div>}
    </Section>
  );
}

/** Everything beyond the CSV: HubSpot, call transcripts and the option to hide company names. */
export function DataSources({ orgId, projectId, data, canAdmin }: { orgId: string; projectId: string; data: RevenuePageData; canAdmin: boolean }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <HubspotSection orgId={orgId} projectId={projectId} crm={data.crm} canAdmin={canAdmin} />
      <TranscriptSection orgId={orgId} projectId={projectId} hidden={data.settings.hideCompanyNames} />
      <div className="lg:col-span-2">
        <PrivacySection orgId={orgId} projectId={projectId} hidden={data.settings.hideCompanyNames} canAdmin={canAdmin} />
      </div>
    </div>
  );
}
