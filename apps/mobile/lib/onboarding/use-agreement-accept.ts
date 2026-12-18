import * as React from "react";
import { Platform } from "react-native";
import { useRouter } from "expo-router";
import * as Application from "expo-application";
import {
  ONBOARDING_HINTS,
  athleteFallbackDisplayName,
  ensureMyAthleteRow,
  recordLegalAcceptance,
} from "@jits/shared/api/onboarding";
import type { DomainError } from "@jits/shared/api/errors";
import { supabase } from "@/lib/supabase/client";
import { track } from "@/lib/analytics";
import { useAuth } from "@/lib/auth/hooks";
import { deferPushUntilFirstMatch } from "@/lib/invites/pending-invite";
import { BUNDLE_LEGAL_VERSIONS } from "./legal-versions";
import { ONBOARDING_RESOLVER_HREF } from "./routes";

/** Shown for a failure the server did not explain (offline, timeout, an odd reply). */
export const AGREEMENT_NETWORK_ERROR = "We couldn’t save your agreement. Check your connection and try again.";

const FRIENDLY = new Set(Object.values(ONBOARDING_HINTS).map((h) => h.message));

/**
 * Friendly copy for a failed `record_legal_acceptance` or row insert (spec
 * 7.3): the server's refusals (consent_required, unknown_legal_version,
 * no_athlete, not_authenticated...) already carry their copy from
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
 * 1. When the guard found no athlete row, inserts it first as the old wizard
 *    does (`ensureMyAthleteRow`; an existing row is fine).
 * 2. Records both boxes with this bundle's EN versions (whatever language is
 *    shown), the platform, the app version and flow `signup_gk`. A `no_athlete`
 *    refusal runs the insert fallback and records once more.
 * 3. Sets the push hold, tracks `signup_consent_accepted` and goes to the
 *    resolver.
 *
 * Fails closed: an error stays on the screen, inline, and the button works
 * again (busy is always cleared, whatever happens).
 */
export function useAgreementAccept(hasAthlete: boolean) {
  const router = useRouter();
  const { user } = useAuth();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inFlight = React.useRef(false);
  const rowReady = React.useRef(hasAthlete);

  const ensureRow = React.useCallback(async (): Promise<DomainError | null> => {
    if (!user) return { ...ONBOARDING_HINTS.not_authenticated };
    const res = await ensureMyAthleteRow(supabase, {
      authUserId: user.id,
      displayName: athleteFallbackDisplayName(user),
    });
    if (!res.ok) return res.error;
    rowReady.current = true;
    return null;
  }, [user]);

  const accept = React.useCallback(
    async (errorShown: boolean) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setBusy(true);
      setError(null);
      try {
        if (!rowReady.current) {
          const insertError = await ensureRow();
          if (insertError) {
            setError(agreementErrorMessage(insertError));
            return;
          }
        }
        const record = () =>
          recordLegalAcceptance(supabase, {
            ...BUNDLE_LEGAL_VERSIONS,
            acceptedTerms: true,
            acceptedInjuryWaiver: true,
            platform: platform(),
            appVersion: Application.nativeApplicationVersion ?? null,
            flow: "signup_gk",
          });
        let res = await record();
        if (!res.ok && res.error.code === ONBOARDING_HINTS.no_athlete.code) {
          // no_athlete: the row is not there after all. Insert it and try once more.
          const insertError = await ensureRow();
          if (insertError) {
            setError(agreementErrorMessage(insertError));
            return;
          }
          res = await record();
        }
        if (!res.ok) {
          setError(agreementErrorMessage(res.error));
          return;
        }
        await deferPushUntilFirstMatch();
        track("signup_consent_accepted", { error_shown: errorShown });
        router.replace(ONBOARDING_RESOLVER_HREF);
      } catch {
        setError(AGREEMENT_NETWORK_ERROR);
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [router, ensureRow],
  );

  return { busy, error, accept };
}
