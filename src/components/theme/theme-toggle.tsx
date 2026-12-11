"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, Monitor, Moon, Sun } from "lucide-react";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export function ThemeToggle({ variant = "light" }: { variant?: "light" | "dark" }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  // Standard next-themes hydration guard - there's no way to know we're on
  // the client until after the first client render.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  const current = OPTIONS.find((o) => o.value === theme) ?? OPTIONS[2];
  const Icon = current.icon;

  const triggerClass =
    variant === "dark"
      ? "grid h-8 w-8 place-items-center rounded-full text-ink-muted hover:bg-ink-2 hover:text-white"
      : "grid h-8 w-8 place-items-center rounded-full text-text-muted transition-colors outline-none hover:bg-canvas hover:text-text focus-visible:ring-2 focus-visible:ring-text/15 data-[state=open]:bg-canvas data-[state=open]:text-text";

  const menuClass =
    variant === "dark"
      ? "w-40 rounded-lg border border-ink-line bg-ink-2 p-1.5 shadow-xl"
      : "w-40 rounded-lg border border-line bg-paper p-1.5 shadow-lg";

  const itemClass =
    variant === "dark"
      ? "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-white/80 outline-none hover:bg-ink data-[highlighted]:bg-ink"
      : "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-text outline-none hover:bg-canvas data-[highlighted]:bg-canvas";

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button type="button" className={triggerClass} aria-label="Change theme">
          {mounted ? <Icon className="h-4 w-4" /> : <span className="h-4 w-4" />}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className={`dropdown-content ${menuClass}`}>
          {OPTIONS.map((opt) => (
            <DropdownMenu.Item key={opt.value} className={itemClass} onSelect={() => setTheme(opt.value)}>
              <opt.icon className="h-3.5 w-3.5" />
              {opt.label}
              {theme === opt.value && <Check className="ml-auto h-3.5 w-3.5" />}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/**
 * Inline Light / Dark / System switch with a sliding thumb. Used in the light header, where it sits
 * in one capsule with the account button.
 */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  // Same next-themes hydration guard as ThemeToggle.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);
  const active = mounted ? Math.max(0, OPTIONS.findIndex((o) => o.value === theme)) : -1;

  return (
    <div role="radiogroup" aria-label="Theme" className="relative grid grid-cols-3 rounded-full bg-canvas p-0.5">
      <span
        aria-hidden
        className={`absolute top-0.5 bottom-0.5 left-0.5 w-7 rounded-full bg-paper shadow-[0_1px_3px_rgba(23,26,31,0.18)] ring-1 ring-line transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${active < 0 ? "opacity-0" : "opacity-100"}`}
        style={{ transform: `translateX(${Math.max(active, 0) * 100}%)` }}
      />
      {OPTIONS.map((opt, i) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={i === active}
          aria-label={`${opt.label} theme`}
          title={opt.label}
          onClick={() => setTheme(opt.value)}
          className={`relative grid h-7 w-7 place-items-center rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-text/20 ${i === active ? "text-text" : "text-text-faint hover:text-text-muted"}`}
        >
          <opt.icon className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  );
}
