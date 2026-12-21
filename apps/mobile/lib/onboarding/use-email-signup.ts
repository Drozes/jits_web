import * as React from "react";
import { useRouter } from "expo-router";
import { useAuth } from "@/lib/auth/hooks";
import { track } from "@/lib/analytics";
import { startSignupAttempt } from "./latch";
import { LOGIN_HREF, ONBOARDING_RESOLVER_HREF } from "./routes";

export const EMAIL_SIGNUP_COPY = {
  emailInvalid: "Enter a valid email.",
  passwordHint: "At least 8 characters.",
  alreadyRegistered: "There’s already an account with this email.",
  signInInstead: "Sign in instead",
  /** A sign-up call that threw instead of answering (never expected). */
  unexpected: "Something went wrong. Try again.",
} as const;

/** Supabase's "User already registered" (and the `user_already_exists` wording). */
export function isAlreadyRegistered(message: string): boolean {
  return /already (been )?registered|already exists/i.test(message);
}

export type EmailSignupError = { kind: "registered" } | { kind: "other"; message: string } | null;

/**
 * The Email screen's submit (specs/signup-gk 5, row E): the same `signUp`
 * the old Signup screen calls (its message is the error shown, as there).
 * A returned session goes straight to the onboarding resolver (no "Account
 * created"); no session (confirmation on) flips `confirmSent` for the
 * confirm-email fallback; "already registered" offers Sign in instead with
 * the email prefilled on Login. Tracks `signup_submitted` on success only.
 */
export function useEmailSignup(hasInvite: boolean) {
  const router = useRouter();
  const { signUp } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [tried, setTried] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<EmailSignupError>(null);
  const [confirmSent, setConfirmSent] = React.useState(false);
  const inFlight = React.useRef(false);

  const emailOk = email.trim().length > 2 && email.includes("@");
  const passwordOk = password.length >= 8;

  const submit = async (): Promise<"email" | "password" | null> => {
    setTried(true);
    if (!emailOk) return "email";
    if (!passwordOk) return "password";
    if (inFlight.current) return null;
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await startSignupAttempt("gk");
      const res = await signUp(email.trim(), password);
      if (res.error) {
        setError(isAlreadyRegistered(res.error.message) ? { kind: "registered" } : { kind: "other", message: res.error.message });
        return null;
      }
      track("signup_submitted", {
        method: "email",
        needs_email_confirmation: res.needsEmailConfirmation,
        has_invite: hasInvite,
        flow: "gk",
      });
      if (res.needsEmailConfirmation) setConfirmSent(true);
      else router.replace(ONBOARDING_RESOLVER_HREF);
    } catch {
      setError({ kind: "other", message: EMAIL_SIGNUP_COPY.unexpected });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
    return null;
  };

  const signInInstead = () => router.replace({ pathname: LOGIN_HREF, params: { email: email.trim() } });

  const editEmail = (v: string) => {
    setEmail(v);
    if (error) setError(null);
  };

  const editPassword = (v: string) => {
    setPassword(v);
    if (error) setError(null);
  };

  return {
    email,
    setEmail: editEmail,
    password,
    setPassword: editPassword,
    submitting,
    error,
    confirmSent,
    ready: emailOk && passwordOk,
    emailError: tried && !emailOk ? EMAIL_SIGNUP_COPY.emailInvalid : null,
    passwordInvalid: tried && !passwordOk,
    submit,
    signInInstead,
  };
}
