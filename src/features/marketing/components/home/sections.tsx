import Link from "next/link";
import type { ReactNode } from "react";
import { EngineLogo } from "@/components/brand/engine-logo";
import { MARKETED_ENGINES, ENGINE_META } from "@/config/engines";
import { AGENCIES, AGENCY_FAQ, MEASURES, NORTHWIND, SETUP, TRIAL } from "./content";
import { LOGO_MARK_PATH } from "@/components/brand/logo";

// The native Framer sections (framer/canvas.json), rebuilt as server components. Motion comes from
// [data-reveal] (see HomeMotion) and the copper wire is passed in by the page.

/** A small picture of each measure, drawn from the same example answer. The card text says it in words. */
const MEASURE_VISUALS: Record<string, ReactNode> = {
  rank: (
    <ol className="mx-viz-ranks">
      <li>
        <b>1</b>Pacer Athletics
      </li>
      <li data-own="">
        <b>2</b>
        {NORTHWIND.brand}
      </li>
    </ol>
  ),
  sources: (
    <ul className="mx-viz-sources">
      {["Stride Review", "Run Journal"].map((name, i) => (
        <li key={name}>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
            <path d="M5 3h7l3 3v11H5zM12 3v3h3M8 10h4M8 13h3" />
          </svg>
          {name}
          <b>{i + 1}</b>
        </li>
      ))}
    </ul>
  ),
  visibility: (
    <div className="mx-viz-share">
      <strong>64%</strong>
      <div>
        {Array.from({ length: 100 }, (_, i) => (
          <i key={i} data-hit={i < 64 ? "" : undefined} />
        ))}
      </div>
    </div>
  ),
};

export function MeasuresSection({ wire }: { wire?: ReactNode }) {
  return (
    <section id="product" className="mx-section mx-measures" aria-labelledby="measures-title">
      {wire}
      <div className="mx-wrap mx-measures-in">
        <div className="mx-measures-copy" data-reveal="">
          <p className="mx-caps">{MEASURES.eyebrow}</p>
          <h2 id="measures-title" className="mx-h2">
            {MEASURES.title}
          </h2>
          <p className="mx-body">{MEASURES.body}</p>
        </div>
        <div className="mx-metrics" data-wire="metrics">
          {MEASURES.items.map((item, i) => (
            <article key={item.key} className="mx-metric" data-reveal="" style={{ "--mx-reveal-delay": `${i * 70}ms` } as React.CSSProperties}>
              <div className="mx-metric-viz" aria-hidden="true">
                {MEASURE_VISUALS[item.key]}
              </div>
              <h3>{item.title}</h3>
              <p className="mx-body">{item.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function SetupSection({ isAuthenticated, wire }: { isAuthenticated: boolean; wire?: ReactNode }) {
  return (
    <section id="brand-setup" className="mx-section mx-setup" aria-labelledby="setup-title">
      {wire}
      <div className="mx-wrap mx-setup-in">
        <div className="mx-setup-copy" data-reveal="">
          <p className="mx-kicker">{SETUP.nextLabel}</p>
          <h2 id="setup-title" className="mx-h2">
            {SETUP.title}
          </h2>
          <p className="mx-body">{SETUP.nextBody}</p>
          <div className="mx-setup-actions">
            <Link href={isAuthenticated ? "/dashboard" : "/signup"} className="mx-btn mx-btn-ink">
              {isAuthenticated ? "Open your dashboard" : SETUP.primary}
            </Link>
            <Link href="/#agencies" className="mx-text-link" data-jump="">
              {SETUP.secondary} <span aria-hidden="true">↓</span>
            </Link>
          </div>
        </div>
        <div className="mx-check" data-wire="card" data-reveal="">
          <div className="mx-check-missed">
            <p className="mx-kicker">{SETUP.missedLabel}</p>
            <p className="mx-check-quote">“{NORTHWIND.missedQuestion}”</p>
          </div>
          <ol className="mx-check-steps">
            {SETUP.steps.map((step, i) => (
              <li key={step.key}>
                <span className="mx-check-num" aria-hidden="true">
                  {i + 1}
                </span>
                <h3>{step.title}</h3>
                <p className="mx-body">{step.body}</p>
                <span className="mx-check-tag">{step.tag}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="mx-engines-strip">
        <div className="mx-wrap mx-engines-in">
          <p>{SETUP.enginesLabel}</p>
          <ul className="mx-engines-list" data-reveal="">
            {MARKETED_ENGINES.map((id) => (
              <li key={id}>
                <EngineLogo id={id} variant="mono" className="h-[17px] w-[17px]" />
                {ENGINE_META[id].label}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function AgenciesSection({ wire }: { wire?: ReactNode }) {
  return (
    <section id="agencies" className="mx-section mx-agencies" aria-labelledby="agencies-title">
      {wire}
      <div className="mx-wrap mx-agencies-grid">
        <div className="mx-agencies-copy" data-reveal="">
          <p className="mx-kicker">{AGENCIES.kicker}</p>
          <h2 id="agencies-title" className="mx-h2">
            {AGENCIES.title}
          </h2>
          <p className="mx-body">{AGENCIES.body}</p>
          <Link href="/contact?plan=agency" className="mx-btn mx-btn-paper">
            {AGENCIES.cta}
          </Link>
        </div>
        <div className="mx-clients" data-wire="report" data-reveal="">
          <p className="mx-clients-title">
            {AGENCIES.cardTitle}
            <small>Illustrative example</small>
          </p>
          {AGENCIES.clients.map((client, i) => (
            <div key={client.name} className="mx-client" data-reveal="" style={{ "--mx-reveal-delay": `${120 + i * 90}ms` } as React.CSSProperties}>
              <span className="mx-client-dot" aria-hidden="true" />
              <div>
                <p className="mx-client-name">{client.name}</p>
                <p className="mx-client-question">{client.quoted ? `“${client.question}”` : client.question}</p>
              </div>
            </div>
          ))}
          <p className="mx-clients-note">
            <span className="mx-client-dot" aria-hidden="true" />
            {AGENCIES.note}
          </p>
          <Link href="/#faq" className="mx-text-link" data-jump="">
            {AGENCIES.link} <span aria-hidden="true">↓</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

export function AgencyFaqSection({ heading = AGENCY_FAQ.title, wire }: { heading?: string; wire?: ReactNode }) {
  return (
    <section id="faq" className="mx-section mx-faq" aria-labelledby="faq-title">
      {wire}
      <div className="mx-wrap mx-faq-grid">
        <div className="mx-faq-intro" data-reveal="">
          <p className="mx-kicker">{AGENCY_FAQ.kicker}</p>
          <h2 id="faq-title" className="mx-h2">
            {heading}
          </h2>
        </div>
        <div className="mx-faq-answers">
          <div className="mtx-faq-list" data-wire="questions">
            {AGENCY_FAQ.items.map((item, index) => (
              <details key={item.q} open={index === 0}>
                <summary>
                  {item.q}
                  <i aria-hidden="true" />
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
          <Link href="/#start-tracking" className="mx-text-link" data-jump="">
            {AGENCY_FAQ.link} <span aria-hidden="true">↓</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

export function TrialSection({
  heading = TRIAL.title,
  lead = TRIAL.lead,
  wire,
}: {
  heading?: string;
  lead?: string;
  wire?: ReactNode;
}) {
  return (
    <section id="start-tracking" className="mx-section mx-trial" aria-labelledby="trial-title">
      {wire}
      <div className="mx-wrap mx-trial-grid">
        <div className="mx-trial-copy">
          <h2 id="trial-title" data-reveal="">
            {heading}
          </h2>
          <p>{lead}</p>
          <figure className="mx-trial-quote" data-wire="trial-prompt" data-reveal="">
            <blockquote>“{NORTHWIND.missedQuestion}”</blockquote>
          </figure>
          <p>{TRIAL.after}</p>
        </div>
        <div className="mx-trial-mark" aria-hidden="true" data-reveal="">
          <svg viewBox="0 0 169 136">
            <path fill="currentColor" d={LOGO_MARK_PATH} />
          </svg>
        </div>
      </div>
    </section>
  );
}

/** Trial and agency actions that open the footer on the home page. */
export function TrialActions({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <div className="mx-footer-lead">
      <div className="mx-offer" data-primary="" data-reveal="">
        <p>{TRIAL.primaryNote}</p>
        <Link href={isAuthenticated ? "/dashboard" : "/signup"} className="mx-btn mx-btn-orange">
          {isAuthenticated ? "Open your dashboard" : TRIAL.primary}
        </Link>
      </div>
      <div className="mx-offer" data-reveal="" style={{ "--mx-reveal-delay": "90ms" } as React.CSSProperties}>
        <p>{TRIAL.secondaryNote}</p>
        <Link href="/contact?plan=agency" className="mx-btn mx-btn-ghost-dark">
          {TRIAL.secondary}
        </Link>
      </div>
    </div>
  );
}
