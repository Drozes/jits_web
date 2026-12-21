import * as React from "react";
import { useRouter } from "expo-router";
import { ATHLETE_STATUS } from "@jits/shared/constants";
import { ATHLETE_GUARD_SELECT, type AthleteGuardRow } from "@jits/shared/api/queries";
import { setGymInstagramHandle } from "@jits/shared/api/mutations";
import { formatInstagramHandle, normalizeInstagramHandle } from "@jits/shared/utils";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth/hooks";
import { toast } from "@/components/ui/toast";
import { trackOnce } from "@/lib/analytics";
import { setMyHomeGym, type GymDomainError, type SetMyHomeGymInput } from "@jits/shared/api/gyms";
import {
  FREE_AGENT_OPTION,
  NEW_GYM_OPTION,
  type WizardValues,
} from "../../components/profile-setup/types";
import { planGymInstagramWrite, type GymInstagramField } from "./gym-instagram";
import { GYM_COPY, youJoined } from "./gym-copy";

/** What `submit` resolved with: `code` is the gym error's code on a refusal. */
export type SetupSubmitOutcome = { ok: true } | { ok: false; code?: string };

/** The `set_my_home_gym` call for the step's gym choice, or null when nothing is picked. */
export function homeGymInput(values: WizardValues): SetMyHomeGymInput | null {
  if (values.gymId === FREE_AGENT_OPTION) return { mode: "free_agent" };
  if (values.gymId === NEW_GYM_OPTION) {
    const d = values.newGym;
    if (!d) return null;
    return {
      mode: "new",
      name: d.name,
      cityLabel: d.cityLabel,
      instagram: normalizeInstagramHandle(d.instagram),
      staffClaim: d.staffClaim,
    };
  }
  return values.gymId ? { mode: "existing", gymId: values.gymId } : null;
}

/**
 * Inline copy for a `set_my_home_gym` refusal (spec 9.4): the mapped copy for
 * the gym codes, a plain fallback for anything unexpected (network, missing
 * function, unknown server error). The profile is already saved by then.
 */
export function homeGymErrorMessage(error: GymDomainError, hasGymField = true): string {
  // Invite setup saves a free agent with no gym on screen: a missing backend
  // or a sign-in problem must not talk about a gym (review minor 4).
  if (!hasGymField && (error.code === "RPC_MISSING" || error.code === "NOT_AUTHORIZED" || !error.hint)) {
    return GYM_COPY.saveFailedNeutral;
  }
  if (error.hint || error.code === "GYM_CHANGED_RETRY") return error.message;
  return GYM_COPY.gymSaveFailed;
}

/**
 * The client validates the handle first, so a CHECK violation (23514) on
 * `chk_athletes_instagram_handle` means the rules drifted; say so plainly.
 */
function athleteSaveMessage(error: { code?: string; message: string }): string {
  if (error.code === "23514" && error.message.includes("instagram_handle")) {
    return "That Instagram handle isn't valid.";
  }
  return error.message;
}

interface UseSetupSubmitArgs {
  athleteId: string | null;
  authUserId: string | null;
  waiverId: string | null;
  isEditing: boolean;
  onAfterTos: () => void;
  /** Gym Instagram field state for the gym picked at submit time. */
  gymInstagramFor: (gymId: string) => GymInstagramField;
  /** False on a screen with no gym field (invite setup): neutral save errors. Default true. */
  hasGymField?: boolean;
  /** Which setup screen activates the athlete (analytics only). */
  analyticsSource?: "profile_setup" | "invite_setup";
}

/**
 * The setup step's submit (spec 5.1 step 6, jits-6mk1.3):
 *   1. TOS acceptance INSERTs into `waiver_acknowledgements` (`acceptTos`).
 *   2. Submit UPDATEs the athlete's profile fields, or INSERTs the row when
 *      there is none yet (`auth_user_id` is required then), WITHOUT
 *      `primary_gym_id` or `free_agent`.
 *   3. Sets the gym with ONE atomic `set_my_home_gym` (free agent, an existing
 *      gym, or a New gym draft that the server creates or joins); a pending
 *      athlete with complete fields activates inside that call. A refusal
 *      keeps the athlete on the step with inline copy; the profile is saved,
 *      and a retry is safe (the call is idempotent, and a row inserted by a
 *      failed attempt is updated, not inserted again).
 *   4. For a picked gym whose manager (or a platform admin) is submitting,
 *      sets its Instagram handle via `set_gym_instagram_handle` AFTER step 3;
 *      a member never writes it (`planGymInstagramWrite`, jits-643p.9). A
 *      failure or `applied: false` is non-blocking and reported with the
 *      final toast. A new gym's handle went in step 3.
 *   5. Records the waiver acknowledgement, verifies the trigger flipped status
 *      to `active`, then calls `refreshAthlete()` before routing.
 * A second tap while a submit runs is ignored.
 */
export function useSetupSubmit({
  athleteId,
  authUserId,
  waiverId,
  isEditing,
  onAfterTos,
  gymInstagramFor,
  hasGymField = true,
  analyticsSource = "profile_setup",
}: UseSetupSubmitArgs) {
  const router = useRouter();
  const { athlete: authAthlete, refreshAthlete } = useAuth();
  const authStatus = authAthlete?.status ?? null;
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inFlight = React.useRef(false);
  // The shown error came from set_my_home_gym (e.g. GYM_EXISTS): it goes
  // stale once the athlete changes their gym choice.
  const gymErrorShown = React.useRef(false);
  // The row a previous attempt inserted: a retry updates it.
  const insertedId = React.useRef<string | null>(null);

  const acceptTos = React.useCallback(async () => {
    // Only the edit/re-setup path reaches here with an existing athlete row;
    // brand-new signups have no row yet, so the ack is written in `submit()`
    // once the athlete is created. Idempotent check-then-insert (the app-level
    // waiver's null `session_id` is distinct under the unique constraint, so a
    // duplicate insert would not be rejected).
    if (athleteId && waiverId) {
      const { data: existingAck } = await supabase
        .from("waiver_acknowledgements")
        .select("id")
        .eq("athlete_id", athleteId)
        .eq("waiver_id", waiverId)
        .is("session_id", null)
        .maybeSingle();
      if (!existingAck) {
        const { error: tosError } = await supabase
          .from("waiver_acknowledgements")
          .insert({ athlete_id: athleteId, waiver_id: waiverId });
        if (tosError) {
          setError(
            "Failed to save Terms of Service acceptance. Please try again.",
          );
          return;
        }
      }
    }
    onAfterTos();
  }, [athleteId, waiverId, onAfterTos]);

  const run = React.useCallback(
    async (values: WizardValues): Promise<SetupSubmitOutcome> => {
      // Read at submit start: an athlete already active before this submit is not activated by it.
      const wasActive = authStatus === ATHLETE_STATUS.ACTIVE;
      const gymInput = homeGymInput(values);
      if (!gymInput) {
        setError("Pick your home gym.");
        return { ok: false };
      }

      const firstName = values.firstName.trim();
      const lastName = values.lastName.trim();
      // No gym fields here: set_my_home_gym owns primary_gym_id / free_agent.
      const basePayload = {
        first_name: firstName,
        last_name: lastName,
        // display_name is a derived label kept in sync for the many screens
        // that render it; the backend also derives it from first/last on signup.
        display_name: `${firstName} ${lastName}`.trim(),
        current_weight: parseFloat(values.weight),
        gender: values.gender,
        date_of_birth: values.dateOfBirth || null,
        city: values.city.trim(),
        // The server trigger normalizes too; blank clears (NULL).
        instagram_handle: normalizeInstagramHandle(values.instagram),
      };

      let resolvedAthleteId = athleteId ?? insertedId.current;
      if (resolvedAthleteId) {
        const { error: saveError } = await supabase
          .from("athletes")
          .update(basePayload)
          .eq("id", resolvedAthleteId);
        if (saveError) {
          setError(athleteSaveMessage(saveError));
          return { ok: false };
        }
      } else {
        if (!authUserId) {
          setError("Missing auth user. Please sign in again.");
          return { ok: false };
        }
        const { data: inserted, error: saveError } = await supabase
          .from("athletes")
          .insert({ ...basePayload, auth_user_id: authUserId })
          .select("id")
          .single();
        if (saveError || !inserted) {
          setError(
            saveError ? athleteSaveMessage(saveError) : "Failed to create athlete profile.",
          );
          return { ok: false };
        }
        resolvedAthleteId = inserted.id;
        insertedId.current = inserted.id;
      }

      // Record the TOS/waiver acknowledgement right after the profile row
      // exists and BEFORE the gym write, so a gym refusal (GYM_EXISTS, rate
      // limit) never leaves a saved profile without its legal agreement. On the primary signup path the
      // athlete row does not exist until the insert above, so `acceptTos` (which
      // only fires when an athlete row already exists) skips it and the legal
      // agreement would be saved for nobody. Mirror web `eua-form.tsx`: the
      // app-level waiver has a null `session_id`, and Postgres treats NULLs as
      // distinct in the `uq_waiver_ack` unique constraint, so a repeat insert
      // would NOT be caught. Check before inserting to stay idempotent.
      if (waiverId && resolvedAthleteId) {
        const { data: existingAck } = await supabase
          .from("waiver_acknowledgements")
          .select("id")
          .eq("athlete_id", resolvedAthleteId)
          .eq("waiver_id", waiverId)
          .is("session_id", null)
          .maybeSingle();
        if (!existingAck) {
          const { error: ackError } = await supabase
            .from("waiver_acknowledgements")
            .insert({ athlete_id: resolvedAthleteId, waiver_id: waiverId });
          if (ackError) {
            setError(
              "Failed to save Terms of Service acceptance. Please try again.",
            );
            return { ok: false };
          }
        }
      }

      const gymRes = await setMyHomeGym(supabase, gymInput);
      if (!gymRes.ok) {
        setError(homeGymErrorMessage(gymRes.error, hasGymField));
        gymErrorShown.current = true;
        return { ok: false, code: gymRes.error.code };
      }
      const joinedName = gymRes.data.outcome === "joined" ? (gymRes.data.gym?.name ?? null) : null;

      // Only after the gym is set (see step 4). Surfaced with the final
      // toast: back-to-back toasts replace each other.
      let gymNotice: { type: "error" | "info"; text1: string; description: string } | null = null;
      const gymWrite = planGymInstagramWrite(values, gymInstagramFor(values.gymId));
      if (gymWrite) {
        const res = await setGymInstagramHandle(supabase, gymWrite);
        if (!res.ok) {
          gymNotice = {
            type: "error",
            text1: "Profile saved, gym Instagram not saved",
            description: res.error.message,
          };
        } else if (!res.data.applied && res.data.instagramHandle) {
          gymNotice = {
            type: "info",
            text1: "Gym Instagram already set",
            description: `Your gym is tagged as ${formatInstagramHandle(res.data.instagramHandle)}.`,
          };
        }
      }

      // Read the full guard row, so it can stand in for the auth athlete if
      // the context refresh below fails.
      const { data: updated } = await supabase
        .from("athletes")
        .select(ATHLETE_GUARD_SELECT)
        .eq("id", resolvedAthleteId!)
        .single();
      if (updated?.status !== ATHLETE_STATUS.ACTIVE) {
        setError("Profile saved but activation failed. Please try again.");
        return { ok: false };
      }

      if (!isEditing && !wasActive) {
        trackOnce(`athlete_activated:${resolvedAthleteId}`, "athlete_activated", {
          source: analyticsSource,
          free_agent: gymInput.mode === "free_agent",
        });
      }

      // Never navigate with a stale "pending" athlete in the context: that
      // routes a just-activated athlete back into setup (as Edit Profile).
      await refreshAthlete(updated as unknown as AthleteGuardRow);

      if (gymNotice?.type === "error") {
        toast.error(gymNotice);
      } else if (joinedName) {
        // GS-23 wins over the generic notices (one toast shows at a time).
        toast.success(youJoined(joinedName));
      } else if (isEditing) {
        toast.success(
          gymNotice
            ? { text1: "Profile updated successfully", description: gymNotice.description }
            : "Profile updated successfully",
        );
      } else if (gymNotice) {
        toast.info(gymNotice);
      }

      if (isEditing) {
        router.replace("/(app)/profile");
      } else {
        router.replace("/");
      }
      return { ok: true };
    },
    [athleteId, authUserId, waiverId, isEditing, refreshAthlete, router, gymInstagramFor, hasGymField, analyticsSource, authStatus],
  );

  const submit = React.useCallback(
    async (values: WizardValues): Promise<SetupSubmitOutcome> => {
      // A double tap lands before `loading` re-renders the button disabled.
      if (inFlight.current) return { ok: false };
      inFlight.current = true;
      setLoading(true);
      setError(null);
      gymErrorShown.current = false;
      try {
        return await run(values);
      } finally {
        inFlight.current = false;
        setLoading(false);
      }
    },
    [run],
  );

  /** Clears the error only when it came from the gym call (review minor 5). */
  const clearGymError = React.useCallback(() => {
    if (!gymErrorShown.current) return;
    gymErrorShown.current = false;
    setError(null);
  }, []);

  return { loading, error, acceptTos, submit, clearGymError };
}
