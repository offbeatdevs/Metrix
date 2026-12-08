"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { AuthShowcase } from "./auth-showcase";
import "@/features/marketing/components/marketing.css";

const TABS = [
  { href: "/login", label: "Log in" },
  { href: "/signup", label: "Create account" },
];

/** Switches between the two entry forms; other auth screens do not show it. */
function Tabs() {
  const pathname = usePathname();
  const index = TABS.findIndex((tab) => tab.href === pathname);
  if (index < 0) return null;
  return (
    <nav aria-label="Account" className="relative mb-9 grid grid-cols-2 rounded-xl bg-text/[0.07] p-1">
      <motion.span
        aria-hidden
        className="absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-[9px] bg-paper shadow-[0_1px_2px_color-mix(in_srgb,black_10%,transparent),0_4px_12px_-4px_color-mix(in_srgb,black_18%,transparent)]"
        initial={{ x: index === 0 ? "100%" : "0%" }}
        animate={{ x: index === 0 ? "0%" : "100%" }}
        transition={{ type: "spring", stiffness: 380, damping: 32 }}
      />
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={pathname === tab.href ? "page" : undefined}
          className="relative py-1.5 text-center text-[13px] font-semibold text-text-muted transition-colors hover:text-text aria-[current=page]:text-text"
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen w-full bg-paper text-text lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <main className="flex min-h-screen flex-col px-6 py-6 sm:px-10">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" aria-label="Metrix home" className="flex items-center gap-2.5 text-text">
            <LogoMark className="h-5 w-auto shrink-0 text-signal" />
            <Wordmark className="text-[21px]" />
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/" className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text">
              <ArrowLeft className="h-4 w-4" />
              Home
            </Link>
            <ThemeToggle />
          </div>
        </header>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[368px]">
            <Tabs />
            <div className="[&>*]:animate-in [&>*]:fade-in [&>*]:slide-in-from-bottom-3 [&>*]:fill-mode-both [&>*]:duration-500 [&>*:nth-child(2)]:delay-75 [&>*:nth-child(n+3)]:delay-150 motion-reduce:[&>*]:animate-none [&>h1]:text-center [&>h1+p]:text-center">
              {children}
            </div>
          </div>
        </div>

        <footer className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-text-faint">
          <span>© Metrix</span>
          <Link href="/terms" className="hover:text-text">Terms</Link>
          <Link href="/privacy" className="hover:text-text">Privacy</Link>
          <Link href="/contact" className="hover:text-text">Help</Link>
        </footer>
      </main>

      <AuthShowcase />
    </div>
  );
}
