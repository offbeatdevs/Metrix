import { signInWithGoogle } from "@/app/(auth)/login/actions";
import { GOOGLE_SIGN_IN_ENABLED } from "@/config/auth";
import { AuthDivider, authSecondaryButtonClass } from "./auth-fields";
import { GoogleIcon } from "./google-icon";

/**
 * "Continue with Google" above the email form. While Google sign-in is paused the button is shown
 * disabled; set NEXT_PUBLIC_GOOGLE_SIGN_IN_ENABLED=true to switch it on.
 */
export function GoogleSignIn() {
  return (
    <>
      <form action={GOOGLE_SIGN_IN_ENABLED ? signInWithGoogle : undefined} className="mt-8">
        <button
          type="submit"
          disabled={!GOOGLE_SIGN_IN_ENABLED}
          className={`${authSecondaryButtonClass} disabled:pointer-events-none disabled:text-text-muted`}
        >
          <span className={GOOGLE_SIGN_IN_ENABLED ? "contents" : "contents [&>svg]:opacity-50 [&>svg]:grayscale"}>
            <GoogleIcon />
          </span>
          Continue with Google
          {!GOOGLE_SIGN_IN_ENABLED && (
            <span className="rounded-full bg-text/[0.07] px-2 py-0.5 text-[11px] font-semibold">Soon</span>
          )}
        </button>
      </form>
      <AuthDivider />
    </>
  );
}
