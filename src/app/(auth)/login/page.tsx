import { authErrorMessage } from "@/lib/auth-errors";
import Link from "next/link";
import { safeAdminNext } from "@/server/staff/admin-path";
import { signIn } from "./actions";
import { ErrorBanner } from "@/components/ui/app-kit";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { AuthSubmit } from "@/features/auth/components/auth-submit";
import {
  EmailField,
  authPrimaryButtonClass,
} from "@/features/auth/components/auth-fields";
import { GoogleSignIn } from "@/features/auth/components/google-sign-in";
import { PasswordField } from "@/features/auth/components/password-field";

export const metadata = { robots: { index: false, follow: true } };

export default async function LoginPage(props: {
  searchParams: Promise<{ error?: string; next?: string; notice?: string }>;
}) {
  const { error, next, notice } = await props.searchParams;
  const safeNext = safeAdminNext(next);

  return (
    <AuthShell>
      <h1 className="mx-title text-[32px] text-text">
        {notice === "continue_sign_in" ? "Sign in on this device" : "Welcome back"}
      </h1>
      <p className="mt-2 text-[15px] text-text-muted">
        {notice === "continue_sign_in"
          ? "Use the same sign-in method you chose when you created your Metrix account."
          : "Log in to your Metrix account."}
      </p>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={authErrorMessage(error) ?? ""} />
        </div>
      )}

      <GoogleSignIn />

      <form action={signIn} className="space-y-4">
        {safeNext && <input type="hidden" name="next" value={safeNext} />}
        <EmailField />
        <PasswordField
          hint={
            <Link href="/forgot-password" className="text-[13px] font-medium text-text-muted underline-offset-4 hover:text-text hover:underline">
              Forgot your password?
            </Link>
          }
        />
        <AuthSubmit label="Continue with email" className={`${authPrimaryButtonClass} mt-1`} />
      </form>
    </AuthShell>
  );
}
