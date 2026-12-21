import * as React from "react";
import { Platform } from "react-native";
import { useRouter } from "expo-router";
import * as Application from "expo-application";
import { ONBOARDING_HINTS, recordLegalAcceptance } from "@jits/shared/api/onboarding";
import type { DomainError } from "@jits/shared/api/errors";
import { supabase } from "@/lib/supabase/client";
import { track } from "@/lib/analytics";
import { useAuth } from "@/lib/auth/hooks";
import { deferPushUntilFirstMatch } from "@/lib/invites/pending-invite";
import { BUNDLE_LEGAL_VERSIONS } from "./legal-versions";
import { settleWithin } from "./settle-within";
import { ONBOARDING_RESOLVER_HREF } from "./routes";

/** Shown for a failure the server did not explain (offline, timeout, an odd reply). */
export const AGREEMENT_NETWORK_ERROR = "We couldn’t save your agreement. Check your connection and try again.";

const FRIENDLY = new Set(Object.values(ONBOARDING_HINTS).map((h) => h.message));

/**
 * Friendly copy for a failed `record_legal_acceptance` (spec 7.3): the
 * server's refusals (consent_required, unknown_legal_version, no_athlete,
 * not_authenticated...) already carry their copy from
 * `ONBOARDING_HINTS`; anything else, a backend without the RPC
 * (`RPC_MISSING`, whose message is developer copy) included, reads as a
 * network problem. The raw code stays in the error for logging only.
 */
export function agreementErrorMessage(error: DomainError): string {
  if (error.code !== "RPC_MISSING" && FRIENDLY.has(error.message)) return error.message;
  return AGREEMENT_NETWORK_ERROR;
}

function platform(): "ios" | "android" | "web" {
  return Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
}

/**
 * Agreement's accept (specs/signup-gk 5 row 1, 7.2 rule 2, 7.3, PM10):
 *
 * 1. Records both boxes with this bundle's EN versions (whatever language is
 *    shown), the platform, the app version and flow `signup_gk`. Always, even
 *    when the guard found no athlete row: `record_legal_acceptance` creates a
 *    missing row server-side (the client never inserts one; athletes has no
 *    client INSERT policy). A `no_athlete` refusal means that creation failed
 *    (a deleted or dead session) and is terminal: its copy tells the athlete
 *    to sign out and sign in again, through the StepBar's Sign out link.
 * 2. Tracks `signup_consent_accepted` as soon as the record succeeded, so
 *    nothing after it can lose the event (jits-643p.24).
 * 3. When the guard had no row, refreshes the auth context's athlete so the
 *    resolver sees the row the server just made (a failed refresh is not
 *    fatal: the resolver's guard reads the row again).
 * 4. Sets the push hold, best effort and bounded (`settleWithin`): consent is
 *    already saved, and Train re-arms the hold before activation anyway, so
 *    a failed or hung storage write must not show an error or trap the
 *    athlete here. Then goes to the resolver.
 *
 * With `alreadyAccepted` (Back from About you, an acceptance for the current
 * versions on file), Agree only goes to the resolver: no second record (the
 * RPC is idempotent anyway), no push hold write and no second
 * `signup_consent_accepted`.
 *
 * Fails closed: an error stays on the screen, inline, and the button works
 * again (busy is always cleared, whatever happens).
 */
export function useAgreementAccept(hasAthlete: boolean, alreadyAccepted = false) {
  const router = useRouter();
  const { refreshAthlete } = useAuth();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inFlight = React.useRef(false);

  const accept = React.useCallback(
    async (errorShown: boolean) => {
      if (inFlight.current) return;
      if (alreadyAccepted) {
        router.replace(ONBOARDING_RESOLVER_HREF);
        return;
      }
      inFlight.current = true;
      setBusy(true);
      setError(null);
      try {
        const res = await recordLegalAcceptance(supabase, {
          ...BUNDLE_LEGAL_VERSIONS,
          acceptedTerms: true,
          acceptedInjuryWaiver: true,
          platform: platform(),
          appVersion: Application.nativeApplicationVersion ?? null,
          flow: "signup_gk",
        });
        if (!res.ok) {
          setError(agreementErrorMessage(res.error));
          return;
        }
        track("signup_consent_accepted", { error_shown: errorShown });
        if (!hasAthlete) {
          // The row may be brand new (made by the RPC): load it before routing.
          await refreshAthlete().catch(() => false);
        }
        await settleWithin(Promise.resolve().then(() => deferPushUntilFirstMatch()));
        router.replace(ONBOARDING_RESOLVER_HREF);
      } catch {
        setError(AGREEMENT_NETWORK_ERROR);
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [router, hasAthlete, alreadyAccepted, refreshAthlete],
  );

  return { busy, error, accept };
}
