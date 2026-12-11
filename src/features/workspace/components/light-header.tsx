import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { SignOutItem } from "@/features/workspace/components/shell/sign-out-item";
import { ThemeSwitch } from "@/components/theme/theme-toggle";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { AppIcon, Wordmark } from "@/components/brand/logo";
import { ChevronDown, CreditCard, UserRound } from "lucide-react";

const MENU_ITEM = "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-text outline-none hover:bg-canvas data-[highlighted]:bg-canvas";

function deriveInitials(email: string) {
  const local = email.split("@")[0] ?? "";
  const parts = local.replace(/[._-]+/g, " ").trim().split(" ").filter(Boolean);
  return parts.slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
}

/** "gaurav.sharma@x.com" -> "Gaurav". Long or odd local parts fall back to "Account". */
function shortName(email: string) {
  const first = (email.split("@")[0] ?? "").split(/[._\-+0-9]+/)[0] ?? "";
  return first && first.length <= 12 ? first[0].toUpperCase() + first.slice(1) : "Account";
}

export function LightHeader({
  middle,
  userEmail,
  maxWidth = "max-w-4xl",
}: {
  middle?: React.ReactNode;
  userEmail: string;
  /** Match the page's content width so the header lines up with it. */
  maxWidth?: string;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/80 px-4 backdrop-blur-xl sm:px-6">
      <div className={`mx-auto flex h-[72px] ${maxWidth} items-center justify-between gap-3`}>
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5">
            <AppIcon className="size-8" />
            <Wordmark className="hidden text-[16px] text-text sm:inline" />
          </Link>
          {middle}
        </div>

        <div className="flex shrink-0 items-center gap-1 rounded-full border border-line bg-paper/70 p-1 shadow-[0_1px_2px_rgba(23,26,31,0.05),inset_0_1px_0_rgba(255,255,255,0.6)] backdrop-blur-xl dark:shadow-[0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.05)]">
          <ThemeSwitch />
          <span aria-hidden className="mx-0.5 h-5 w-px bg-line" />

          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="Account menu"
                className="group flex items-center gap-2 rounded-full py-0.5 pr-2 pl-0.5 transition-colors outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-text/15 data-[state=open]:bg-canvas"
              >
                <EntityAvatar name={userEmail} text={deriveInitials(userEmail)} size="xs" shape="circle" className="h-7 w-7 text-[11px]" />
                <span className="hidden max-w-[10ch] truncate text-[13px] font-medium text-text sm:inline">{shortName(userEmail)}</span>
                <ChevronDown className="h-3.5 w-3.5 text-text-faint transition-transform duration-200 group-data-[state=open]:rotate-180" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={8}
                className="dropdown-content w-60 rounded-xl border border-line bg-paper p-1.5 shadow-[0_20px_50px_-20px_rgba(23,26,31,0.35)]"
              >
                <div className="flex items-center gap-2.5 px-2.5 py-2">
                  <EntityAvatar name={userEmail} text={deriveInitials(userEmail)} size="sm" shape="circle" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-text-faint">Signed in as</p>
                    <p className="truncate text-sm font-medium text-text">{userEmail}</p>
                  </div>
                </div>
                <DropdownMenu.Separator className="my-1 border-t border-line" />
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <Link href="/account"><UserRound className="h-4 w-4 text-text-muted" />Manage account</Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <Link href="/billing"><CreditCard className="h-4 w-4 text-text-muted" />Plans & billing</Link>
                </DropdownMenu.Item>
                <DropdownMenu.Separator className="my-1 border-t border-line" />
                <SignOutItem className="w-full cursor-pointer rounded-md px-2.5 py-2 text-left text-sm text-text outline-none hover:bg-canvas data-[highlighted]:bg-canvas" />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>
    </header>
  );
}
