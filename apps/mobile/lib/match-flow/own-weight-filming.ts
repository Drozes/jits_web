/**
 * STUB by Foundation (CONTRACT.md part 2 section 6.5), owned by slice B from
 * the commit that added it: the film card's inputs on the own-weight
 * face-off. The types are frozen; the hook is slice B's. Derived per match
 * from camera and microphone permission, recording consent, free space at
 * face-off open, the upload preflight and its own per-device run counter;
 * it never reads or writes RECORDING_OPTIN_KEY (`recording-optin.ts`).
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

const STUB: OwnWeightFilming = { recording: false, state: "off_choice", lowSpace: null, setOn: () => undefined };

/** Stub: { recording: false, state: "off_choice", lowSpace: null, setOn: no-op }. */
export function useOwnWeightFilming(_p: OwnWeightFilmingParams): OwnWeightFilming {
  return STUB;
}
