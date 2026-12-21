import * as React from "react";
import { useRouter } from "expo-router";
import { ATHLETE_STATUS } from "@jits/shared/constants";
import { getCurrentAthleteResult } from "@jits/shared/api/queries";
import { setGymInstagramHandle } from "@jits/shared/api/mutations";
import { setMyHomeGym } from "@jits/shared/api/gyms";
import { formatInstagramHandle } from "@jits/shared/utils";
import type { WizardValues } from "@/components/profile-setup/types";
import { toast } from "@/components/ui/toast";
import { trackOnce } from "@/lib/analytics";
import { useAuth } from "@/lib/auth/hooks";
import { deferPushUntilFirstMatch } from "@/lib/invites/pending-invite";
import { planGymInstagramWrite, type GymInstagramField } from "@/lib/profile-setup/gym-instagram";
import { youJoined } from "@/lib/profile-setup/gym-copy";
import { homeGymErrorMessage, homeGymInput, type SetupSubmitOutcome } from "@/lib/profile-setup/use-setup-submit";
import { supabase } from "@/lib/supabase/client";
import { ONBOARDING_STEP_HREF } from "./routes";
import { markJustActivated } from "./session";
import { stepErrorKind, trackStepCompleted, trackStepError } from "./step-analytics";
import { settleWithin } from "./settle-within";

/** What "Where you train" holds: City and the home gym choice. */
export type TrainValues = Pick<WizardValues, "city" | "gymId" | "gymInstagram" | "gym" | "newGym">;

export const FINISH_COPY = {
  pickGym: "Pick your home gym.",
  activationFailed: "Profile saved but activation failed. Please try again.",
  saveFailed: "Couldn't save. Check your connection and try again.",
} as const;

type GymNotice = { type: "error" | "info"; text1: string; description: string };

/** The gym Instagram write after the gym is set; a failure never blocks Finish. */
async function writeGymInstagram(values: TrainValues, field: GymInstagramField): Promise<GymNotice | null> {
  const plan = planGymInstagramWrite(values, field);
  if (!plan) return null;
  const res = await setGymInstagramHandle(supabase, plan);
  if (!res.ok) return { type: "error", text1: "Profile saved, gym Instagram not saved", description: res.error.message };
  if (!res.data.applied && res.data.instagramHandle) {
    const handle = formatInstagramHandle(res.data.instagramHandle);
    return { type: "info", text1: "Gym Instagram already set", description: `Your gym is tagged as ${handle}.` };
  }
  return null;
}

/**
 * Finish on "Where you train" (specs/signup-gk 5 row 4): the old wizard's
 * final submit (lib/profile-setup/use-setup-submit.ts) minus the steps the
 * earlier screens already saved. City (and the derived display_name) on the
 * athlete row, then one atomic `set_my_home_gym` (existing, new or free
 * agent; the backend trigger activates), the optional gym Instagram, then the
 * activation check on the fresh guard row (`getCurrentAthleteResult`).
 * There is no typed wrapper for the athlete UPDATE yet; it mirrors the old
 * submit's write. Right before the activating gym write it re-arms the push
 * hold (`deferPushUntilFirstMatch`, bounded by `settleWithin`, never
 * blocking): the hold set at Agreement may be from another device or past
 * its 4-day cap, and without it the OS prompt would land over You're in and
 * "Not now" would hold nothing. `cityOptional` (the invite path's rows, S9)
 * lets a free agent finish with no city, which is then left unset. On
 * success it marks this session "just activated" BEFORE refreshing the auth
 * athlete, so You're in's guard resolves to Done, and replaces to
 * `/onboarding/done`. Tracks `onboarding_step_completed` (train) on success
 * and one `onboarding_step_error` (train, a closed kind) per failed Finish
 * (jits-643p.24); the gym Instagram write never blocks Finish and is not a
 * step error.
 */
export function useFinishSignup(gymInstagram: GymInstagramField, opts: { cityOptional?: boolean } = {}) {
  const { cityOptional = false } = opts;
  const router = useRouter();
  const { user, athlete, refreshAthlete } = useAuth();
  const [finishing, setFinishing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inFlight = React.useRef(false);
  // Whether the error on screen came from the gym call (the old flow's
  // gymErrorShown in lib/profile-setup/use-setup-submit.ts).
  const gymErrorShown = React.useRef(false);

  const run = async (values: TrainValues): Promise<SetupSubmitOutcome> => {
    const gymInput = homeGymInput(values as WizardValues);
    const city = values.city.trim();
    if (!user || !athlete?.id || !gymInput || (!city && !cityOptional)) {
      setError(gymInput ? FINISH_COPY.saveFailed : FINISH_COPY.pickGym);
      trackStepError("train", !gymInput || (!city && !cityOptional) ? "validation" : "server");
      return { ok: false };
    }
    const wasActive = athlete.status === ATHLETE_STATUS.ACTIVE;
    const name = `${athlete.first_name ?? ""} ${athlete.last_name ?? ""}`.trim();
    // The invite path's free agent has no city (COPY-DECK G-09): leave it unset.
    const patch = { ...(city ? { city } : {}), ...(name ? { display_name: name } : {}) };
    const { error: saveError } = Object.keys(patch).length
      ? await supabase.from("athletes").update(patch).eq("id", athlete.id)
      : { error: null };
    if (saveError) {
      setError(FINISH_COPY.saveFailed);
      trackStepError("train", stepErrorKind({ raw: saveError }));
      return { ok: false };
    }
    // The gym write activates the athlete: hold the OS push prompt for
    // You're in first. A failed or hung storage write never blocks Finish.
    await settleWithin(deferPushUntilFirstMatch());
    const gymRes = await setMyHomeGym(supabase, gymInput);
    if (!gymRes.ok) {
      setError(homeGymErrorMessage(gymRes.error));
      gymErrorShown.current = true;
      trackStepError("train", stepErrorKind(gymRes.error));
      return { ok: false, code: gymRes.error.code };
    }
    const joined = gymRes.data.outcome === "joined" ? (gymRes.data.gym?.name ?? null) : null;
    const notice = await writeGymInstagram(values, gymInstagram);
    // The full guard row, so it can stand in for the auth athlete if the
    // context refresh below fails.
    const read = await getCurrentAthleteResult(supabase, user.id);
    const updated = read.ok ? read.data : null;
    if (!updated || updated.status !== ATHLETE_STATUS.ACTIVE) {
      setError(FINISH_COPY.activationFailed);
      trackStepError("train", read.ok ? "activation" : stepErrorKind(read.error));
      return { ok: false };
    }
    if (!wasActive) {
      trackOnce(`athlete_activated:${athlete.id}`, "athlete_activated", {
        source: "onboarding",
        free_agent: gymInput.mode === "free_agent",
      });
    }
    markJustActivated();
    trackStepCompleted("train");
    await refreshAthlete(updated);
    if (notice?.type === "error") toast.error(notice);
    else if (joined) toast.success(youJoined(joined));
    else if (notice) toast.info(notice);
    router.replace(ONBOARDING_STEP_HREF.done as never);
    return { ok: true };
  };

  const finish = async (values: TrainValues): Promise<SetupSubmitOutcome> => {
    // A double tap lands before `finishing` re-renders the button busy.
    if (inFlight.current) return { ok: false };
    inFlight.current = true;
    setFinishing(true);
    setError(null);
    gymErrorShown.current = false;
    try {
      return await run(values);
    } catch {
      setError(FINISH_COPY.saveFailed);
      trackStepError("train", "network");
      return { ok: false };
    } finally {
      inFlight.current = false;
      setFinishing(false);
    }
  };

  /** Clears the error only when it came from the gym call; save and activation errors stay. */
  const clearGymError = React.useCallback(() => {
    if (!gymErrorShown.current) return;
    gymErrorShown.current = false;
    setError(null);
  }, []);
  return { finish, finishing, error, clearGymError };
}
