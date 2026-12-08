import { MARKETED_ENGINES } from "@/config/engines";
import { Container, CtaGhost, CtaPrimary, Eyebrow, Section } from "../landing-ui";
import { Parallax, PointerField, RevealHeading } from "./interactions";
import { TryNowHeroPreview } from "./hero-preview";
import { TryNowHeroBackdrop } from "./hero-backdrop";
import { RoleSwitcher } from "./role-switcher";
import { EngineExplorer, type EngineFacts } from "./engine-explorer";
import { SearchShift } from "./search-shift";
import { CapabilitiesBento } from "./capabilities-bento";
import { IndustryExplorer } from "./industry-explorer";
import { TryNowFinalCtaPanel } from "./final-cta";
import { getPlatformFacts } from "@/content/marketing";
import { BRAND_ORANGE } from "@/components/brand/logo";

/**
 * Skeleton for /platform/try-now. Section order follows the inspo layout:
 * hero with two CTAs, press strip, logo marquee, role-based feature rows, platform grid,
 * dark stat quote, capability showcase, industry grid, testimonials, (pricing + FAQ from
 * the shared components), final CTA. All copy and visuals are placeholders.
 */

export function TryNowHero({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <section className="app-atmosphere relative overflow-hidden">
      <PointerField className="relative pt-28 pb-16 md:pt-36 md:pb-20">
      <TryNowHeroBackdrop />
      <Container className="relative flex flex-col items-center text-center">
        <Eyebrow accent="green">AI search visibility</Eyebrow>
        <h1 className="mt-5 max-w-3xl text-[38px] leading-[1.05] font-bold tracking-[-0.035em] text-balance text-text sm:text-[58px]">
          Be the brand{" "}
          <span className="relative isolate whitespace-nowrap">
            <span aria-hidden className="absolute inset-x-0 bottom-[0.08em] -z-10 h-[0.32em] rounded-full" style={{ backgroundColor: BRAND_ORANGE }} />
            AI recommends
          </span>
        </h1>
        <p className="mt-5 text-[18px] font-medium text-text-muted">Track it. Fix it. Get picked by every AI assistant.</p>
        <div className="mt-9 flex w-full max-w-xs flex-col items-stretch gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
          {isAuthenticated ? (
            <CtaPrimary href="/dashboard">Open your dashboard</CtaPrimary>
          ) : (
            <>
              <CtaPrimary href="/signup" className="w-full sm:w-auto">
                Try it free
              </CtaPrimary>
              <CtaGhost href="/login" className="w-full sm:w-auto">
                Log in
              </CtaGhost>
            </>
          )}
        </div>
        <Parallax tilt={[3, 4]} className="mt-14 w-full max-w-5xl">
          <TryNowHeroPreview />
        </Parallax>
      </Container>
      </PointerField>
    </section>
  );
}

export function RoleSections() {
  return (
    <Section full={false} tone="paper">
      <Container>
        <RevealHeading
          eyebrow="Built for your team"
          title="One platform for everyone who owns how AI talks about you"
          description="Same data, different jobs. Pick your role to see what you get."
        />
        <RoleSwitcher />
      </Container>
    </Section>
  );
}

const ENGINE_FACTS = Object.fromEntries(MARKETED_ENGINES.map((id) => [id, getPlatformFacts(id)])) as EngineFacts;

/** Interactive engine orbit with per-engine API, models and demo numbers. */
export function PlatformGrid() {
  return (
    <Section full={false}>
      <Container>
        <RevealHeading
          eyebrow="Platforms"
          title="Five assistants. One dashboard."
          description="Each engine is asked through its official API, and the full answer is kept for every check. Tap or hover an engine to look inside."
        />
        <EngineExplorer facts={ENGINE_FACTS} />
      </Container>
    </Section>
  );
}

/** Scroll-driven stat band. */
export function StatQuote() {
  return <SearchShift />;
}

export function CapabilityShowcase() {
  return (
    <Section full={false} tone="paper">
      <Container>
        <RevealHeading
          eyebrow="From insight to action"
          title="Know why AI picks a competitor. Then change it."
          description="Every number comes with the reason behind it and the next step. Pick one to see it work."
        />
        <CapabilitiesBento />
      </Container>
    </Section>
  );
}

export function IndustryGrid() {
  return (
    <Section full={false}>
      <Container>
        <RevealHeading
          eyebrow="Industries"
          title="Every category has its own AI shortlist"
          description="Pick your space to see what buyers ask, what the answers lean on, and what to watch."
        />
        <IndustryExplorer />
      </Container>
    </Section>
  );
}

export function TryNowFinalCta({ isAuthenticated }: { isAuthenticated: boolean }) {
  return <TryNowFinalCtaPanel isAuthenticated={isAuthenticated} />;
}
