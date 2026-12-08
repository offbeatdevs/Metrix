// Shared auth-form styling. Kept out of auth-shell.tsx ("use client") so the
// server-rendered login/signup pages can import the class strings directly.
// Everything is built on theme tokens so light and dark both work.

export const authPrimaryButtonClass =
  "group flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-text px-5 text-[15px] font-semibold text-paper shadow-[inset_0_1px_0_color-mix(in_srgb,white_18%,transparent),0_14px_28px_-16px_color-mix(in_srgb,black_65%,transparent)] transition-[opacity,transform,box-shadow] duration-200 hover:-translate-y-px hover:opacity-95 active:translate-y-0 active:scale-[0.98]";

export const authSecondaryButtonClass =
  "flex h-12 w-full items-center justify-center gap-2.5 rounded-[14px] border border-line bg-paper px-5 text-[14.5px] font-semibold text-text shadow-[0_1px_2px_color-mix(in_srgb,black_5%,transparent)] transition-[border-color,transform] hover:border-text/25 active:scale-[0.98]";

export const authInputClass =
  "h-12 w-full rounded-[14px] border border-transparent bg-text/[0.05] pr-3 pl-10 text-[15px] text-text transition-[border-color,box-shadow,background-color] duration-200 placeholder:text-text-faint hover:bg-text/[0.07] focus:border-signal/60 focus:bg-paper focus:ring-4 focus:ring-signal/12 focus:outline-none";

export const authLabelClass = "text-[13px] font-semibold text-text";

export function EmailField() {
  return (
    <div>
      <label htmlFor="email" className={`mb-1.5 block ${authLabelClass}`}>
        Email
      </label>
      <input
        id="email"
        type="email"
        name="email"
        required
        autoComplete="email"
        placeholder="you@company.com"
        className={`${authInputClass} !pl-3.5`}
      />
    </div>
  );
}

export function AuthDivider() {
  return (
    <div className="my-6 flex items-center gap-3">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent to-line" />
      <span className="font-mono text-[11px] tracking-widest text-text-faint uppercase">or</span>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent to-line" />
    </div>
  );
}
