import * as React from "react";
import { useRouter } from "expo-router";
import { toast } from "@/components/ui";
import { useAuth } from "@/lib/auth/hooks";
import { signInWithApple } from "@/lib/auth/apple";
import { track } from "@/lib/analytics";
import { startSignupAttempt } from "./latch";
import { ONBOARDING_RESOLVER_HREF } from "./routes";

export type WelcomeSsoMethod = "apple" | "google";

/** Toasted when a Welcome action throws instead of answering (never raw error text). */
export const WELCOME_GENERIC_ERROR = "Something went wrong. Try again.";

type SsoOutcome = { kind: "signed_in" } | { kind: "cancelled" } | { kind: "error"; message: string };

/**
 * Welcome's Apple and Google sign-in (specs/signup-gk 5, row W). The auth
 * calls are the same ones Login and the old Signup use (`signInWithApple`
 * from `lib/auth/apple`, `signInWithGoogle` from the auth context); only the
 * landing differs: the tap starts a G·K signup attempt (latch, PM9), success
 * tracks `signed_in` with surface `welcome` and goes straight to the
 * onboarding resolver (no "Account created" stop). A cancel is silent, an
 * error toasts (a throw anywhere toasts the generic copy). One sign-in at a
 * time: a second tap while one runs is ignored.
 */
export function useWelcomeSso() {
  const router = useRouter();
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = React.useState<WelcomeSsoMethod | null>(null);
  const inFlight = React.useRef(false);

  const run = React.useCallback(
    async (method: WelcomeSsoMethod) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setBusy(method);
      try {
        let outcome: SsoOutcome;
        try {
          await startSignupAttempt("gk");
          outcome = method === "apple" ? await apple() : await google(signInWithGoogle);
        } finally {
          inFlight.current = false;
          setBusy(null);
        }
        if (outcome.kind === "cancelled") return;
        if (outcome.kind === "error") {
          toast.error(outcome.message);
          return;
        }
        track("signed_in", { method, surface: "welcome", flow: "gk" });
        router.replace(ONBOARDING_RESOLVER_HREF);
      } catch {
        // Anything that throws (the latch write, an SSO call, routing): a
        // generic toast, never an unhandled rejection or raw error text.
        toast.error(WELCOME_GENERIC_ERROR);
      }
    },
    [router, signInWithGoogle],
  );

  return { busy, signIn: run };
}

async function apple(): Promise<SsoOutcome> {
  const result = await signInWithApple();
  if (result.status === "error") return { kind: "error", message: result.message };
  return { kind: result.status };
}

async function google(signInWithGoogle: ReturnType<typeof useAuth>["signInWithGoogle"]): Promise<SsoOutcome> {
  const { error, cancelled } = await signInWithGoogle();
  if (cancelled) return { kind: "cancelled" };
  if (error) return { kind: "error", message: error.message };
  return { kind: "signed_in" };
}
