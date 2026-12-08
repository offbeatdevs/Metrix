"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { authInputClass, authLabelClass } from "./auth-fields";

export function PasswordField({
  label = "Password",
  placeholder = "Password",
  minLength,
  autoComplete = "current-password",
  hint,
}: {
  label?: string;
  placeholder?: string;
  minLength?: number;
  autoComplete?: string;
  /** Sits opposite the label, e.g. a "Forgot password?" link. */
  hint?: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor="password" className={authLabelClass}>
          {label}
        </label>
        {hint}
      </div>
      <div className="relative">
      <input
        id="password"
        type={visible ? "text" : "password"}
        name="password"
        required
        minLength={minLength}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={`${authInputClass} !pl-3.5 pr-10`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-3 -translate-y-1/2 text-text-faint transition-colors hover:text-text"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
      </div>
    </div>
  );
}
