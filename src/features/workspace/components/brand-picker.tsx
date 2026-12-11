"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CreditCard,
  Globe2,
  LayoutGrid,
  LoaderCircle,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  Users,
} from "lucide-react";
import { deleteProject } from "@/app/(workspace)/orgs/[orgId]/actions";
import { ErrorBanner } from "@/components/ui/app-kit";
import { Modal, ModalRow, ModalTitle } from "@/components/ui/modal";
import { EngineLogo } from "@/components/brand/engine-logo";
import { LightHeader } from "./light-header";
import { MARKETED_ENGINES, ENGINE_META } from "@/config/engines";
import { EntityAvatar } from "@/components/ui/entity-avatar";

type Brand = {
  id: string;
  brand_name: string;
  domain: string | null;
  country: string;
  promptCount: number;
  enabledEngineIds: Set<string>;
  setupIncomplete: boolean;
};

// The brand's own site icon when it has a domain, falling back to the
// letter avatar if there's no domain or the icon fails to load.
function BrandMark({ brand, size = "lg" }: { brand: Brand; size?: "md" | "lg" }) {
  const [failed, setFailed] = useState(false);
  const box = size === "lg" ? "h-12 w-12 rounded-[14px]" : "h-10 w-10 rounded-xl";
  if (!brand.domain || failed) return <EntityAvatar name={brand.brand_name} size={size === "lg" ? "xl" : "md"} />;
  return (
    <span className={`grid shrink-0 place-items-center border border-line bg-paper shadow-[0_6px_16px_-10px_rgba(23,26,31,0.5)] ${box}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- remote favicon, not worth next/image's overhead */}
      <img
        src={`https://www.google.com/s2/favicons?sz=64&domain=${brand.domain}`}
        alt=""
        width={size === "lg" ? 24 : 20}
        height={size === "lg" ? 24 : 20}
        className="rounded object-contain"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

// Lives inside the delete <form> so useFormStatus can see the pending submit.
function DeleteBrandButton({ confirmed }: { confirmed: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={!confirmed || pending}
      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-red px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
      Delete brand
    </button>
  );
}

const menuItemClass =
  "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-text outline-none hover:bg-canvas data-[highlighted]:bg-canvas";

function BrandMenu({
  orgId,
  brand,
  canManage,
  onDelete,
}: {
  orgId: string;
  brand: Brand;
  canManage: boolean;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`Options for ${brand.brand_name}`}
          className="pointer-events-auto relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-text-faint outline-none transition-colors hover:bg-canvas hover:text-text focus-visible:bg-canvas focus-visible:text-text data-[state=open]:bg-canvas data-[state=open]:text-text"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="dropdown-content w-52 rounded-lg border border-line bg-paper p-1.5 shadow-lg">
          {brand.setupIncomplete && (
            <DropdownMenu.Item asChild className={menuItemClass}>
              <Link href={`/orgs/${orgId}/projects/new?resume=${brand.id}`}>
                <ArrowRight className="h-3.5 w-3.5 text-text-faint" />
                Continue setup
              </Link>
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item asChild className={menuItemClass}>
            <Link href={`/orgs/${orgId}/projects/${brand.id}/settings`}>
              <Pencil className="h-3.5 w-3.5 text-text-faint" />
              Edit brand
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 border-t border-line" />
          {canManage ? (
            <DropdownMenu.Item
              onSelect={onDelete}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-red outline-none hover:bg-red-wash data-[highlighted]:bg-red-wash"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete brand
            </DropdownMenu.Item>
          ) : (
            <p className="px-2.5 py-2 text-xs text-text-faint">Only an owner or admin can delete a brand.</p>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Dark sidebar card: everything the workspace's plan allows, in one place. */
function CapacityCard({
  planLabel,
  usage,
  promptsLeft,
  billingHref,
}: {
  planLabel: string;
  usage: { brandsUsed: number; brandsMax: number; promptsUsed: number; promptsMax: number; engineLimit: number };
  promptsLeft: number;
  billingHref: string;
}) {
  const bar = (value: number) => (
    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line">
      <span className="block h-full rounded-full bg-signal transition-[width] duration-1000 ease-out" style={{ width: `${Math.max(2, Math.round(Math.min(1, Math.max(0, value)) * 100))}%` }} />
    </span>
  );
  const engines = Math.min(usage.engineLimit, MARKETED_ENGINES.length);
  return (
    <div className="animate-rise-in relative isolate overflow-hidden rounded-[22px] bg-paper border border-line p-5 text-text shadow-[0_1px_2px_rgba(23,26,31,0.04),0_24px_48px_-36px_rgba(23,26,31,0.35)]">
      <span aria-hidden className="animate-ambient-drift absolute -top-20 -right-16 -z-10 h-56 w-56 rounded-full bg-signal-wash blur-[70px]" />
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-line ring-inset" />
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold tracking-[0.18em] text-text-faint uppercase">Workspace capacity</span>
        <span className="rounded-full bg-canvas px-2.5 py-1 text-[11.5px] font-medium text-text-muted ring-1 ring-line ring-inset">{planLabel}</span>
      </div>

      <div className="mt-5 space-y-4">
        <div>
          <div className="flex items-baseline justify-between text-[12.5px]">
            <span className="text-text-muted">Brands</span>
            <span className="font-mono tabular-nums">
              {usage.brandsUsed}
              <span className="text-text-faint"> / {usage.brandsMax}</span>
            </span>
          </div>
          {bar(usage.brandsMax ? usage.brandsUsed / usage.brandsMax : 0)}
        </div>
        <div>
          <div className="flex items-baseline justify-between text-[12.5px]">
            <span className="text-text-muted">Prompts left</span>
            <span className="font-mono tabular-nums">
              {promptsLeft}
              <span className="text-text-faint"> / {usage.promptsMax}</span>
            </span>
          </div>
          {bar(usage.promptsMax ? promptsLeft / usage.promptsMax : 0)}
        </div>
        <div>
          <div className="flex items-baseline justify-between text-[12.5px]">
            <span className="text-text-muted">AI assistants per brand</span>
            <span className="font-mono tabular-nums">
              {engines}
              <span className="text-text-faint"> / {MARKETED_ENGINES.length}</span>
            </span>
          </div>
          <div className="mt-2.5 flex gap-1.5">
            {MARKETED_ENGINES.map((id, i) => (
              <span
                key={id}
                title={`${ENGINE_META[id].label}${i < engines ? "" : " (upgrade)"}`}
                className={`grid h-8 flex-1 place-items-center rounded-lg ${i < engines ? "bg-paper ring-1 ring-line" : "bg-canvas/60 ring-1 ring-line ring-inset opacity-60"}`}
              >
                <EngineLogo id={id} variant="brand" className={`h-3.5 w-3.5 ${i < engines ? "text-text" : "text-text-faint opacity-50"}`} />
              </span>
            ))}
          </div>
        </div>
      </div>

      <Link
        href={billingHref}
        className="group mt-5 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-canvas text-[13px] font-semibold text-text ring-1 ring-line transition-colors ring-inset hover:bg-canvas"
      >
        <CreditCard className="h-3.5 w-3.5" />
        Manage plan & billing
        <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </Link>
    </div>
  );
}

const PIPELINE = [
  { title: "Read your website", body: "Draft the brand profile", icon: Globe2 },
  { title: "Find competitors", body: "Who AI names next to you", icon: Users },
  { title: "Ask 5 AI assistants", body: "Real buyer questions", icon: MessageSquare },
] as const;

/** What happens after "Add a brand", lighting up one step at a time. */
function BrandPipeline() {
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setActive((i) => (i + 1) % PIPELINE.length), 1800);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <ol className="relative space-y-2.5">
      <span aria-hidden className="absolute top-5 bottom-5 left-[19px] w-px bg-line" />
      {PIPELINE.map((step, i) => {
        const on = i === active;
        const Icon = step.icon;
        return (
          <li
            key={step.title}
            className={`relative flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors duration-500 ${on ? "bg-canvas ring-1 ring-line ring-inset" : ""}`}
          >
            <span className={`relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors duration-500 ${on ? "bg-signal text-white" : "bg-paper text-text-faint ring-1 ring-line"}`}>
              <Icon className="h-3 w-3" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block text-[13px] font-semibold transition-colors duration-500 ${on ? "text-text" : "text-text-muted"}`}>{step.title}</span>
              <span className="block text-[11.5px] text-text-faint">{step.body}</span>
            </span>
            {i === 2 && (
              <span className="hidden -space-x-1 sm:flex">
                {MARKETED_ENGINES.map((id) => (
                  <span key={id} className={`grid h-5 w-5 place-items-center rounded-full bg-paper ring-1 ring-line transition-opacity duration-500 ${on ? "opacity-100" : "opacity-40"}`}>
                    <EngineLogo id={id} variant="brand" className="h-2.5 w-2.5 text-text" />
                  </span>
                ))}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Empty workspace: one dark spotlight with the single next step and what it sets off. */
function FirstBrandSpotlight({ orgName, newBrandHref }: { orgName: string; newBrandHref: string }) {
  return (
    <section className="animate-rise-in relative isolate overflow-hidden rounded-[28px] bg-paper border border-line text-text shadow-[0_1px_2px_rgba(23,26,31,0.04),0_24px_48px_-36px_rgba(23,26,31,0.35)]" style={{ animationDelay: "60ms" }}>
      <span aria-hidden className="animate-ambient-drift absolute -top-32 -left-24 -z-10 h-96 w-96 rounded-full bg-signal-wash blur-[110px]" />
      <span aria-hidden className="animate-ambient-drift-reverse absolute -right-24 -bottom-40 -z-10 h-96 w-96 rounded-full bg-engine-gemini/[0.06] blur-[110px]" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-line-grid opacity-[0.06] [mask-image:radial-gradient(70%_80%_at_70%_40%,black,transparent)]" />
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-line ring-inset" />
      <div className="grid items-center gap-8 p-6 sm:p-8 md:grid-cols-[minmax(0,1fr)_280px] lg:gap-10">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 text-[10.5px] font-semibold tracking-[0.18em] text-text-faint uppercase">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-signal" />
            </span>
            Up next
          </p>
          <h2 className="font-display mt-4 max-w-[16ch] text-[30px] leading-[1.05] font-bold tracking-[-0.04em] text-balance sm:text-[40px]">
            Add the first brand to <span className="text-signal-strong">{orgName}</span>.
          </h2>
          <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-pretty text-text-muted">
            Paste a website. We draft the brand profile, find competitors and ask the AI assistants what they say about it. About three minutes.
          </p>
          <Link
            href={newBrandHref}
            className="group mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-signal px-5 text-[14.5px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_14px_30px_-14px_var(--color-signal)] transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-signal-strong active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Add a brand
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        <div>
          <p className="mb-3 text-[10.5px] font-semibold tracking-[0.18em] text-text-faint uppercase">What happens next</p>
          <BrandPipeline />
        </div>
      </div>
    </section>
  );
}

/** One brand as a scannable row. The whole row opens the brand; menu and button sit above the link. */
function BrandRow({
  brand,
  index,
  href,
  resumeHref,
  orgId,
  canManage,
  onDelete,
}: {
  brand: Brand;
  index: number;
  href: string;
  resumeHref: string;
  orgId: string;
  canManage: boolean;
  onDelete: () => void;
}) {
  return (
    <li
      className="animate-rise-in group relative grid grid-cols-1 items-center gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-canvas/60 sm:px-5 lg:grid-cols-[minmax(0,1fr)_136px_84px_auto]"
      style={{ animationDelay: `${120 + index * 50}ms` }}
    >
      <Link href={href} aria-label={`Open ${brand.brand_name}`} className="absolute inset-0" />
      <div className="pointer-events-none flex min-w-0 items-center gap-3">
        <BrandMark brand={brand} size="md" />
        <div className="min-w-0">
          <p className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-text">{brand.brand_name}</p>
          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-text-faint">
            <span className={`inline-flex shrink-0 items-center gap-1.5 font-semibold ${brand.setupIncomplete ? "text-amber" : "text-chart-positive"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${brand.setupIncomplete ? "bg-amber" : "bg-chart-positive"}`} />
              {brand.setupIncomplete ? "Needs setup" : "Tracking"}
            </span>
            <span aria-hidden>·</span>
            <span className="truncate">
              {brand.domain ?? "No website"} · {brand.country}
            </span>
          </p>
        </div>
      </div>

      <div className="pointer-events-none hidden items-center -space-x-1 lg:flex" aria-label={`${brand.enabledEngineIds.size} of 5 assistants on`}>
        {MARKETED_ENGINES.map((id) => {
          const on = brand.enabledEngineIds.has(id);
          return (
            <span
              key={id}
              title={`${ENGINE_META[id].label}${on ? "" : " (off)"}`}
              className={`grid h-7 w-7 place-items-center rounded-full border-2 border-paper bg-canvas ${on ? "" : "opacity-35"}`}
              style={on ? { boxShadow: `0 0 0 1.5px ${ENGINE_META[id].colorVar}` } : undefined}
            >
              <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-text" />
            </span>
          );
        })}
      </div>

      <div className="pointer-events-none hidden lg:block">
        <p className="text-[15px] font-bold text-text tabular-nums">{brand.promptCount}</p>
        <p className="text-[11px] text-text-faint">{brand.promptCount === 1 ? "prompt" : "prompts"}</p>
      </div>

      <div className="relative z-10 flex items-center justify-between gap-2 lg:justify-end">
        <span className="pointer-events-none inline-flex items-center gap-1.5 text-[12px] text-text-faint lg:hidden">
          <MessageSquare className="h-3.5 w-3.5" />
          {brand.promptCount} {brand.promptCount === 1 ? "prompt" : "prompts"} · {brand.enabledEngineIds.size}/5 assistants
        </span>
        <div className="flex items-center gap-1">
          {brand.setupIncomplete ? (
            <Link
              href={resumeHref}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-wash px-3 text-[12.5px] font-semibold text-amber transition-colors hover:bg-amber hover:text-white"
            >
              Continue setup
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <Link
              href={href}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold text-text transition-colors hover:bg-paper hover:shadow-[0_0_0_1px_var(--color-line)]"
            >
              Open
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
          <BrandMenu orgId={orgId} brand={brand} canManage={canManage} onDelete={onDelete} />
        </div>
      </div>
    </li>
  );
}

function WorkspaceShortcuts({ orgId, billingHref }: { orgId: string; billingHref: string }) {
  const row = "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-canvas";
  const icon = "grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-canvas text-text-muted ring-1 ring-line ring-inset transition-colors group-hover:bg-paper group-hover:text-text";
  const items = [
    { href: `/orgs/${orgId}/settings`, title: "Settings & team", body: "Invite people, roles, workspace name", Icon: Settings },
    { href: billingHref, title: "Plans & billing", body: "Invoices in INR with GST", Icon: CreditCard },
    { href: "/dashboard", title: "All workspaces", body: "Switch to another client", Icon: LayoutGrid },
  ];
  return (
    <div className="rounded-[22px] border border-line bg-paper/80 p-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] backdrop-blur">
      <p className="px-3 pt-2 pb-1 text-[10px] font-semibold tracking-[0.16em] text-text-faint uppercase">Shortcuts</p>
      {items.map(({ href, title, body, Icon }) => (
        <Link key={title} href={href} className={row}>
          <span className={icon}>
            <Icon className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium text-text">{title}</span>
            <span className="block truncate text-[11.5px] text-text-faint">{body}</span>
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-text-faint transition-transform group-hover:translate-x-0.5" />
        </Link>
      ))}
    </div>
  );
}

export function BrandPicker({
  orgId,
  orgName,
  plan,
  brands,
  canManage,
  usage,
  userEmail,
  error,
}: {
  orgId: string;
  orgName: string;
  plan: string;
  brands: Brand[];
  canManage: boolean;
  usage: { brandsUsed: number; brandsMax: number; promptsUsed: number; promptsMax: number; engineLimit: number };
  userEmail: string;
  error?: string;
}) {
  const [query, setQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null);
  const [confirmText, setConfirmText] = useState("");

  const filtered = brands
    .filter((b) => b.brand_name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.brand_name.localeCompare(b.brand_name));

  const atLimit = usage.brandsUsed >= usage.brandsMax;
  const promptsLeft = Math.max(0, usage.promptsMax - usage.promptsUsed);
  const planLabel = plan[0].toUpperCase() + plan.slice(1);
  const newBrandHref = `/orgs/${orgId}/projects/new`;
  const billingHref = `/orgs/${orgId}/billing`;
  const incomplete = brands.filter((b) => b.setupIncomplete).length;

  function closeDelete() {
    setDeleteTarget(null);
    setConfirmText("");
  }

  const resumeHref = (b: Brand) => `/orgs/${orgId}/projects/new?resume=${b.id}`;
  // Unfinished brands open back into onboarding; finished ones open their dashboard.
  const brandHref = (b: Brand) => (b.setupIncomplete ? resumeHref(b) : `/orgs/${orgId}/projects/${b.id}`);

  return (
    <div className="app-atmosphere workspace-ui relative isolate min-h-screen overflow-x-clip">
      <LightHeader
        userEmail={userEmail}
        maxWidth="max-w-6xl"
        middle={
          <>
            <span className="text-text-faint">/</span>
            <span className="max-w-[40vw] truncate text-sm font-medium text-text">{orgName}</span>
          </>
        }
      />

      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
        <span className="absolute inset-0 bg-line-grid opacity-[0.04] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
        <span className="animate-workspace-light absolute -top-40 -left-32 h-[34rem] w-[34rem] rounded-full bg-signal/[0.07] blur-[110px]" />
        <span className="animate-workspace-light-reverse absolute top-[30%] -right-44 h-[30rem] w-[30rem] rounded-full bg-engine-gemini/[0.07] blur-[120px]" />
      </div>

      <main className="mx-auto max-w-6xl px-4 pt-6 pb-20 sm:px-6 sm:pt-8">
        {error && (
          <div className="mb-6">
            <ErrorBanner message={error} />
          </div>
        )}

        <header className="animate-rise-in flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <EntityAvatar name={orgName} size="xl" />
            <div className="min-w-0">
              <Link href="/dashboard" className="inline-flex items-center gap-1 font-mono text-[11.5px] text-text-faint transition-colors hover:text-text">
                <ArrowLeft className="h-3 w-3" />
                All workspaces
              </Link>
              <h1 className="font-display mt-0.5 truncate pb-[0.1em] text-[28px] leading-tight font-bold tracking-[-0.035em] text-text sm:text-[32px]">{orgName}</h1>
              <p className="text-[13px] text-text-muted">
                {planLabel} workspace · {usage.brandsUsed} of {usage.brandsMax} {usage.brandsMax === 1 ? "brand" : "brands"}
                {incomplete > 0 && <span className="text-amber"> · {incomplete} need{incomplete === 1 ? "s" : ""} setup</span>}
              </p>
            </div>
          </div>
          {brands.length > 0 &&
            (atLimit ? (
              <Link
                href={billingHref}
                className="group inline-flex h-10 items-center gap-1.5 rounded-xl border border-dashed border-line bg-paper/70 px-4 text-[13px] font-semibold text-text-muted transition-colors hover:border-text-faint hover:text-text"
              >
                <Plus className="h-4 w-4" />
                Brand limit reached · Upgrade
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <Link
                href={newBrandHref}
                className="group inline-flex h-10 items-center gap-2 rounded-xl bg-signal px-4 text-[13.5px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_12px_26px_-12px_var(--color-signal)] transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-signal-strong"
              >
                <Plus className="h-4 w-4 transition-transform group-hover:rotate-90" />
                New brand
              </Link>
            ))}
        </header>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            {brands.length === 0 ? (
              <FirstBrandSpotlight orgName={orgName} newBrandHref={newBrandHref} />
            ) : (
              <section aria-labelledby="brands-title" className="animate-rise-in overflow-hidden rounded-[24px] border border-line bg-paper shadow-[0_30px_60px_-48px_rgba(23,26,31,0.45)]" style={{ animationDelay: "60ms" }}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
                  <h2 id="brands-title" className="text-[16px] font-bold tracking-[-0.02em] text-text">
                    Brands <span className="font-medium text-text-faint tabular-nums">{brands.length}</span>
                  </h2>
                  {brands.length > 4 && (
                    <div className="relative w-full sm:w-56">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
                      <input
                        type="text"
                        placeholder="Search brands"
                        aria-label="Search brands"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="h-8 w-full rounded-lg border border-line bg-paper pr-3 pl-8 text-[13px] text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none"
                      />
                    </div>
                  )}
                </div>
                {filtered.length > 0 ? (
                  <ul className="divide-y divide-line">
                    {filtered.map((b, i) => (
                      <BrandRow
                        key={b.id}
                        brand={b}
                        index={i}
                        href={brandHref(b)}
                        resumeHref={resumeHref(b)}
                        orgId={orgId}
                        canManage={canManage}
                        onDelete={() => setDeleteTarget(b)}
                      />
                    ))}
                  </ul>
                ) : (
                  <div className="px-6 py-10 text-center">
                    <p className="text-sm font-semibold text-text">No brands match &quot;{query.trim()}&quot;.</p>
                    <button type="button" onClick={() => setQuery("")} className="mt-2 text-[13px] font-medium text-text-muted underline decoration-line underline-offset-4 hover:text-text">
                      Clear search
                    </button>
                  </div>
                )}
                {!atLimit && !query.trim() && (
                  <Link
                    href={newBrandHref}
                    className="group flex items-center gap-3 border-t border-dashed border-line px-4 py-3.5 text-[13px] font-medium text-text-muted transition-colors hover:bg-canvas/60 hover:text-text sm:px-5"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-dashed border-line transition-colors group-hover:border-text-faint">
                      <Plus className="h-3.5 w-3.5 transition-transform group-hover:rotate-90" />
                    </span>
                    Add another brand
                    <span className="ml-auto text-[12px] text-text-faint">
                      {usage.brandsMax - usage.brandsUsed} of {usage.brandsMax} slots left
                    </span>
                  </Link>
                )}
              </section>
            )}
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
            <CapacityCard planLabel={planLabel} usage={usage} promptsLeft={promptsLeft} billingHref={billingHref} />
            <WorkspaceShortcuts orgId={orgId} billingHref={billingHref} />
          </aside>
        </div>
      </main>

      <Modal open={deleteTarget !== null} onClose={closeDelete}>
        {deleteTarget && (
          <>
            <div className="border-b border-line px-4 py-5 sm:px-6">
              <ModalTitle>
                <h2 className="text-lg font-semibold text-red">Delete &quot;{deleteTarget.brand_name.trim()}&quot;?</h2>
              </ModalTitle>
              <p className="mt-1 text-sm leading-relaxed text-text-muted">
                This permanently deletes the brand and every competitor, prompt, and check result tracked under it. This can&apos;t be undone.
              </p>
            </div>

            <form action={deleteProject.bind(null, orgId, deleteTarget.id)}>
              <ModalRow label="Confirm" helper={`Type "${deleteTarget.brand_name.trim()}" to confirm.`}>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={deleteTarget.brand_name.trim()}
                  autoFocus
                  className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-text placeholder:text-text-faint focus:border-signal focus:outline-none"
                />
              </ModalRow>

              <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-4 sm:px-6">
                <button
                  type="button"
                  onClick={closeDelete}
                  className="h-10 rounded-full border border-line px-4 text-sm font-medium text-text-muted transition-colors hover:text-text"
                >
                  Cancel
                </button>
                <DeleteBrandButton confirmed={confirmText.trim() === deleteTarget.brand_name.trim()} />
              </div>
            </form>
          </>
        )}
      </Modal>
    </div>
  );
}
