import Link from "next/link";
import type { ReactNode } from "react";
import { MARKETED_ENGINES, ENGINE_META } from "@/config/engines";
import { LOGO_MARK_PATH } from "@/components/brand/logo";
import { isPausedRoute } from "@/config/paused-routes";
import { CookieSettingsLink } from "./cookie-settings-link";
import "./home/chrome.css";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "AI visibility tracking", href: "/product/visibility-tracking" },
      { label: "AI rank tracker", href: "/product/rank-tracker" },
      { label: "Brand monitoring", href: "/product/brand-monitoring" },
      { label: "Citation tracking", href: "/product/citation-tracking" },
      { label: "Share of voice", href: "/product/share-of-voice" },
      { label: "Competitor analysis", href: "/product/competitor-analysis" },
    ],
  },
  {
    title: "AI platforms",
    links: MARKETED_ENGINES.map((id) => ({ label: ENGINE_META[id].label, href: `/platforms/${id}` })),
  },
  {
    title: "Company",
    links: [
      { label: "How it works", href: "/#how-it-works" },
      { label: "For agencies", href: "/#agencies" },
      { label: "FAQ", href: "/#faq" },
      { label: "Pricing", href: "/pricing" },
      { label: "Blog", href: "/blog" },
      { label: "Compare", href: "/compare" },
      { label: "AI visibility checker", href: "/tools/ai-visibility-checker" },
      { label: "Contact", href: "/contact" },
      { label: "About", href: "/about" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Legal", href: "/legal" },
      { label: "Terms", href: "/terms" },
      { label: "Privacy", href: "/privacy" },
      { label: "Refund policy", href: "/refunds" },
      { label: "Delivery", href: "/delivery" },
    ],
  },
  {
    title: "Trust",
    links: [
      { label: "Security", href: "/security" },
      { label: "DPA", href: "/dpa" },
      { label: "DPDP Act", href: "/dpdp" },
      { label: "AI transparency", href: "/ai-transparency" },
      { label: "SOC 2 readiness", href: "/soc2-readiness" },
    ],
  },
];

// Paused sections drop out, along with any column that is left empty.
const VISIBLE_COLUMNS = COLUMNS.map((col) => ({ ...col, links: col.links.filter((link) => !isPausedRoute(link.href)) })).filter(
  (col) => col.links.length > 0,
);

/**
 * The Ink footer: the brand beside a sitemap of every live page, then the legal line. `lead` renders
 * above them (the home page puts its trial actions there) and `decoration` is an absolutely
 * positioned layer such as the copper wire.
 */
export function LandingFooter({
  isAuthenticated = false,
  lead,
  decoration,
}: {
  isAuthenticated?: boolean;
  lead?: ReactNode;
  decoration?: ReactNode;
}) {
  return (
    <footer id="site-footer" className="mx-footer" data-flush={lead ? undefined : ""}>
      {decoration}
      <div className="mx-footer-in">
        {lead}
        <div className="mx-footer-main">
          <div className="mx-footer-brand">
            <Link href="/" className="mx-wordmark" aria-label="Metrix home">
              <svg viewBox="0 0 169 136" aria-hidden="true">
                <path fill="currentColor" d={LOGO_MARK_PATH} />
              </svg>
              metrix
            </Link>
            <p>See how AI sees your brand.</p>
            <Link href={isAuthenticated ? "/dashboard" : "/login"} className="mx-footer-account">
              {isAuthenticated ? "Dashboard" : "Log in"} <span aria-hidden="true">→</span>
            </Link>
          </div>
          <nav aria-label="Site map" className="mx-footer-map">
            {VISIBLE_COLUMNS.map((col) => (
              <div key={col.title}>
                <h2>{col.title}</h2>
                <ul>
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link href={link.href}>{link.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mx-footer-legal" data-wire="nav">
          <p>© {new Date().getFullYear()} Metrix</p>
          <p>
            This product includes GeoLite2 data created by MaxMind, available from{" "}
            <a href="https://www.maxmind.com" target="_blank" rel="noopener noreferrer">
              https://www.maxmind.com
            </a>
            . <CookieSettingsLink />
          </p>
        </div>
      </div>
    </footer>
  );
}
