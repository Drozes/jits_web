import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { canUploadMatchVideo } from "@jits/shared/api/match-video-upload";
import { consentedIn, isAiConsentKnownFor, useAiConsent } from "@/lib/moderation/ai-consent";
import { useFreeSpaceCheckAtOpen } from "@/lib/video/recording-space";
import { logFilmCardAtReady } from "./timekeeper-telemetry";
import { OFF_RUN_LIMIT, deriveFilmCard, filmCardTag, nextOffRun } from "./own-weight-rules";
import {
  countReady,
  entryOf,
  hydrateFilmCard,
  loadOffRun,
  lockFilmCard,
  offRunNow,
  patchFilmCard,
  saveOffRun,
  setFilmCardOn,
  useFilmCard,
} from "./own-weight-film-store";

/**
 * The "Film from your phone too" card's state on the own-weight face-off
 * (CONTRACT.md part 2 section 6.5; BRIEF Round 3b and Round 4; plan 3.2 row
 * P-TKS-03, 5.3, 5.4). Derived per match from the camera permission, the
 * athlete's recording consent, the free space at face-off open, the upload
 * preflight at face-off open (B-39) and the OFF memory (question 19); it
 * never reads or writes RECORDING_OPTIN_KEY (`recording-optin.ts`), so an
 * own-weight match never changes the legacy row's remembered choice, and the
 * reverse (TA-10).
 *
 * One store per match, module level: the wizard calls the hook (its
 * `recording` arms the camera, the keep-awake and the live step), the card
 * inside the recorder's provider reads the same entry and publishes the
 * camera permission the recorder reads (simulated on the dev simulator), and
 * the face-off's ready press reads `recording` for the intent it writes first
 * (R4-02).
 */
export type FilmCardState =
  | "on" // switch ON, preview mounted
  | "on_locked" // at Ready: "YOUR PHONE FILMS THIS MATCH"
  | "off_choice"
  | "off_first_time"
  | "off_low_space"
  | "off_cap"
  | "off_camera_denied"
  | "off_run"; // started OFF after 3 OFFs in a row on this device (question 19)

export interface OwnWeightFilmingParams {
  matchId: string;
  athleteId: string;
  /** True only for an own-weight athlete's face-off; false does nothing at all. */
  enabled: boolean;
  mode: "timekeeper" | "two_athlete";
  durationSeconds: number;
  myReady: boolean;
}

export interface OwnWeightFilming {
  /** This phone films this match: drives MatchRecorderCamera optedIn, the keep-awake and LiveStage recording. */
  recording: boolean;
  state: FilmCardState;
  lowSpace: { gbToFree: number } | null;
  setOn: (on: boolean) => void;
}

export function useOwnWeightFilming(p: OwnWeightFilmingParams): OwnWeightFilming {
  const { matchId, athleteId, enabled, mode } = p;
  const entry = useFilmCard(matchId);
  // The face-off's own read of my ready when it has one (fresher than the wizard's poll), else the wizard's.
  const myReady = entry.ready ?? p.myReady;
  const consentState = useAiConsent();
  const consent = consentedIn(consentState, athleteId, "athlete");
  const consentKnown = consentState.athleteId === athleteId && consentState.known;
  const space = useFreeSpaceCheckAtOpen(enabled, p.durationSeconds);
  const lowSpace = space.lowSpace;
  const [, bumpRun] = React.useReducer((n: number) => n + 1, 0);

  // The OFF memory, once per app run.
  React.useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void loadOffRun().then(() => alive && bumpRun());
    return () => {
      alive = false;
    };
  }, [enabled]);

  // This phone's record of the match (its choice, its card frozen at Ready): a cold reopen or re-entry keeps them (PM-TKS-69).
  React.useEffect(() => {
    if (!enabled || !matchId) return;
    void hydrateFilmCard(matchId);
  }, [enabled, matchId]);

  // The upload cap at face-off open (B-39): the shipped preflight, once per match.
  React.useEffect(() => {
    if (!enabled || !matchId) return;
    let alive = true;
    void Promise.resolve()
      .then(() => canUploadMatchVideo(supabase, matchId))
      .then((res) => {
        if (alive && res.ok && !res.data.allowed && res.data.reason === "rate_limited") patchFilmCard(matchId, { atCap: true });
      })
      .catch(() => undefined)
      // Answered or failed, the card may now freeze at Ready (a failed read is no cap: the upload path re-checks).
      .finally(() => patchFilmCard(matchId, { capChecked: true }));
    return () => {
      alive = false;
    };
  }, [enabled, matchId]);

  // Settled: every input of the default rule is in, so the card neither flashes a wrong state nor mounts and
  // unmounts the preview above Ready (REVIEW-B-r1 m-6). A card frozen at Ready (restored on a cold re-entry) needs none.
  const settled =
    enabled &&
    entry.hydrated &&
    (entry.locked != null || (entry.camera != null && entry.capChecked && space.checked && consentKnown && isAiConsentKnownFor(athleteId)));
  const state = enabled
    ? deriveFilmCard({
        choice: entry.choice,
        camera: entry.camera,
        consent,
        lowSpace: lowSpace != null,
        atCap: entry.atCap,
        offRun: offRunNow() >= OFF_RUN_LIMIT,
        locked: entry.locked,
      })
    : "off_choice";

  // The derived state and the space reading, for the card and the ready press.
  React.useEffect(() => {
    if (!enabled) return;
    patchFilmCard(matchId, { state, lowSpace, settled });
  }, [enabled, matchId, state, lowSpace, settled]);

  // Ready freezes the card (the state line, or OFF); a cleared ready opens it again (D-12).
  React.useEffect(() => {
    if (!enabled) return;
    const cur = entryOf(matchId);
    // Never freeze on inputs not in yet: a reopen into a ready athlete waits for them.
    if (myReady && !cur.locked && settled) {
      const frozen = { on: state === "on", state };
      lockFilmCard(matchId, frozen);
      if (countReady(matchId)) {
        logFilmCardAtReady({ matchId, mode, state: filmCardTag(state) });
        const run = offRunNow();
        const n = nextOffRun(run, { state, choice: cur.choice });
        if (n !== run) saveOffRun(n, matchId);
      }
    } else if (cur.locked && entry.ready === false) {
      // Only the face-off's own read opens a frozen card again (D-12); the wizard's alone never does, so a
      // cold re-entry on live, where the face-off is not mounted, keeps this phone's intent (PM-TKS-69).
      lockFilmCard(matchId, null);
    }
  }, [enabled, matchId, myReady, state, mode, settled, entry.ready]);

  const setOn = React.useCallback((on: boolean) => setFilmCardOn(matchId, on), [matchId]);

  return React.useMemo(
    () =>
      enabled
        ? { recording: settled && (state === "on" || state === "on_locked"), state, lowSpace, setOn }
        : { recording: false, state: "off_choice" as const, lowSpace: null, setOn: () => undefined },
    [enabled, settled, state, lowSpace, setOn],
  );
}
