import * as React from "react";
import { updateMyAthleteProfile, type AthleteProfileFields } from "@jits/shared/api/athlete-profile";
import type { DomainError } from "@jits/shared/api/errors";
import type { OnboardingSaveStep } from "@jits/shared/analytics";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth/hooks";
import { markJustActivated } from "@/lib/onboarding/session";
import { isPendingStatus } from "@/lib/onboarding/resolve-step";
import { stepErrorKind, trackStepCompleted, trackStepError } from "@/lib/onboarding/step-analytics";

export const STEP_SAVE_COPY = {
  generic: "Couldn't save. Check your connection and try again.",
  instagram: "That Instagram handle isn't valid.",
} as const;

/** Inline copy for a failed step save. A CHECK on the handle means the client rules drifted. */
export function stepSaveErrorMessage(error: DomainError | null): string {
  const raw = error?.raw;
  if (raw?.code === "23514" && raw.message.includes("instagram_handle")) return STEP_SAVE_COPY.instagram;
  return STEP_SAVE_COPY.generic;
}

export interface StepSave {
  /** A save is in flight: show the CTA busy. */
  saving: boolean;
  /** Inline error copy from the last failed save, cleared by the next attempt or `clearError`. */
  error: string | null;
  /**
   * Writes `fields` to the signed-in athlete's row, then hands the fresh row
   * to the auth context (`refreshAthlete`) so the next step's guard sees it.
   * Resolves true only when both are done, so the caller navigates on true.
   * If the write activated a pending athlete (the server trigger saw every
   * activation column), it marks the session just-activated first, so the
   * guard routes to Done (You're in) instead of skipping straight to Home.
   * A second call while one is in flight resolves false and writes nothing.
   */
  save: (fields: AthleteProfileFields) => Promise<boolean>;
  clearError: () => void;
}

/**
 * Generic save for a signup profile step (About you, Your game; S6 of
 * jits-643p). It writes only profile columns through `updateMyAthleteProfile`
 * (never `status`: activation is the server trigger's job) and keeps no
 * step-specific logic, so any step that saves athlete columns can use it.
 * Steps that call an RPC instead (Train's home gym) keep their own hook.
 * With `step`, it also tracks `onboarding_step_completed` when a save
 * resolves true and `onboarding_step_error` (a closed kind only) when it
 * fails (jits-643p.24). A double tap that writes nothing tracks nothing.
 */
export function useStepSave(step?: OnboardingSaveStep): StepSave {
  const { athlete, refreshAthlete } = useAuth();
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inFlight = React.useRef(false);
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const athleteId = athlete?.id ?? null;
  // Same rule as the resolver: a null or missing status counts as pending.
  const wasPending = isPendingStatus(athlete?.status);

  const save = React.useCallback(
    async (fields: AthleteProfileFields) => {
      if (inFlight.current) return false;
      inFlight.current = true;
      setSaving(true);
      setError(null);
      try {
        if (!athleteId) {
          setError(STEP_SAVE_COPY.generic);
          if (step) trackStepError(step, "server");
          return false;
        }
        const res = await updateMyAthleteProfile(supabase, athleteId, fields);
        if (!res.ok) {
          if (mounted.current) setError(stepSaveErrorMessage(res.error));
          if (step) trackStepError(step, stepErrorKind(res.error));
          return false;
        }
        // Fallback only: no column here can activate on its own, but an athlete
        // who already had a gym (invite path) completes activation with this
        // write. Mark before the refresh so the guard sees it on re-render.
        if (wasPending && res.data.status === "active") markJustActivated();
        await refreshAthlete(res.data);
        if (step) trackStepCompleted(step);
        return true;
      } catch {
        if (mounted.current) setError(STEP_SAVE_COPY.generic);
        if (step) trackStepError(step, "network");
        return false;
      } finally {
        inFlight.current = false;
        if (mounted.current) setSaving(false);
      }
    },
    [athleteId, wasPending, refreshAthlete, step],
  );

  const clearError = React.useCallback(() => setError(null), []);
  return { saving, error, save, clearError };
}
