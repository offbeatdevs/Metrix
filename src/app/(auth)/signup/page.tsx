import { authErrorMessage } from "@/lib/auth-errors";
import { signUp } from "../login/actions";
import { ErrorBanner, SuccessBanner } from "@/components/ui/app-kit";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { AuthSubmit } from "@/features/auth/components/auth-submit";
import {
  EmailField,
  authPrimaryButtonClass,
} from "@/features/auth/components/auth-fields";
import { GoogleSignIn } from "@/features/auth/components/google-sign-in";
import { PasswordField } from "@/features/auth/components/password-field";
import { SignupTracker } from "@/features/auth/components/signup-tracker";
import { PendingDomain } from "@/features/auth/components/pending-domain";

export const metadata = { robots: { index: false, follow: true } };

export default async function SignupPage(props: {
  searchParams: Promise<{ error?: string; check_email?: string; domain?: string }>;
}) {
  const { error, check_email, domain } = await props.searchParams;

  return (
    <AuthShell>
      {domain && <PendingDomain domain={domain} />}
      <h1 className="mx-title text-[32px] text-text">
        Create your account
      </h1>
      <p className="mt-2 text-[15px] text-text-muted">
        {domain ? (
          <>
            Sign up, then add <span className="font-medium text-text">{domain}</span> as your first tracked brand.
          </>
        ) : (
          "Start your free trial. No card required."
        )}
      </p>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={authErrorMessage(error) ?? ""} />
        </div>
      )}
      {check_email && (
        <div className="mt-5">
          <SuccessBanner message="Check your email to confirm your account." />
          <SignupTracker />
        </div>
      )}

      <GoogleSignIn />

      <form action={signUp} className="space-y-3">
        <EmailField />
        <PasswordField placeholder="Password (8+ characters)" minLength={8} autoComplete="new-password" />
        <AuthSubmit label="Create account" className={`${authPrimaryButtonClass} mt-1`} />
      </form>
    </AuthShell>
  );
}
