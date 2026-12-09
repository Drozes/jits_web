import type { TimekeeperMatchState } from "@jits/shared/api/timekeeper";

/**
 * The own-weight edit sheet's frozen props (CONTRACT.md part 2 section 6.3).
 * Foundation owns this file; slice B owns the sheet
 * (`own-weight-edit-sheet.tsx`) and slice A opens it from the finder.
 */

/** A change of this many lbs or more asks "that's {d} lbs more. Save?" first (PM-TKS-10 item 1). */
export const BIG_CHANGE_LBS = 5.0;

export interface OwnWeightEditSheetProps {
  visible: boolean;
  matchId: string;
  /** "finder": Save only (P-TKS-01 frame 2b). "faceoff": Save and ready (P-TKS-03 frame 1 note). */
  origin: "finder" | "faceoff";
  /** My rated weight for this match from the state, lbs; the field's start value and the big-change baseline. */
  currentLbs: number | null;
  /** The opponent's raw rated weight (two decimals) the ready after "Save and ready" must send (PM-TKS-38). */
  opponentWeightSeen: number | null;
  /** The opponent's short name, for the sheet's second line. */
  opponentName: string;
  /** `myReadyEditsLeft`; 0 shows the WEIGHT LOCKED panel (P-TKS-03 frame 2c) instead of the field. */
  editsLeft: number | null;
  /** The state after a successful save (and ready, from the face-off). */
  onSaved: (state: TimekeeperMatchState) => void;
  onClose: () => void;
}
