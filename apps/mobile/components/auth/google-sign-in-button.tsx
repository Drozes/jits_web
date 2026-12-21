import * as React from "react";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/elo-system/button";
import { toast } from "@/components/ui";
import { useAuth } from "@/lib/auth/hooks";
import { getSignupFlowProperty, track } from "@/lib/analytics";

interface GoogleSignInButtonProps {
  testID: string;
  /** The screen it sits on, for the `signed_in` analytics event. */
  surface: "login" | "signup";
  /** Disable while another auth action on the screen is in flight. */
  disabled?: boolean;
  /** Lets the screen disable its own form while Google is open. */
  onBusyChange?: (busy: boolean) => void;
}

/**
 * "Continue with Google" for login and signup (jits-r75.5). One flow for
 * both: `signInWithGoogle` from the auth context, a cancel is silent, an
 * error toasts, and success replaces to `/`, whose redirect sends a pending
 * (brand-new) athlete to profile setup and resumes a pending invite. Google
 * sign-in signs up a new account too, so the same button serves Register.
 * Secondary variant: the screen's one red CTA is the email action, and on
 * iOS the Apple button sits above this one at the same height (guideline 4.8).
 */
export function GoogleSignInButton({ testID, surface, disabled, onBusyChange }: GoogleSignInButtonProps) {
  const router = useRouter();
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = React.useState(false);

  const setBoth = (next: boolean) => {
    setBusy(next);
    onBusyChange?.(next);
  };

  const onPress = async () => {
    if (busy || disabled) return;
    setBoth(true);
    const { error, cancelled } = await signInWithGoogle();
    setBoth(false);
    if (cancelled) return;
    if (error) {
      toast.error(error.message);
      return;
    }
    // "signup" is the old Register screen; Login serves both flows.
    track("signed_in", { method: "google", surface, flow: surface === "signup" ? "legacy" : getSignupFlowProperty() });
    router.replace("/");
  };

  return (
    <Button
      testID={testID}
      variant="secondary"
      label={busy ? "Opening Google..." : "Continue with Google"}
      onPress={onPress}
      disabled={busy || disabled}
    />
  );
}
