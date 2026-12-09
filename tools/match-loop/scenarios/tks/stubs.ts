/**
 * The TS set's table (plan 7.5): id, what it covers, needs, roles, the
 * three-simulator flag and the negative control. Data only, so a written
 * scenario can read its own row without importing the registry.
 */
import type { SimRole } from "../roles";
import type { BeMigration, TksSlice } from "./needs";

export interface TksStub {
  id: string;
  covers: string;
  needs: (TksSlice | BeMigration)[];
  /** Roles with UI on the simulator; empty: bots only (TS-00, TS-16). */
  simRoles: SimRole[];
  threeSims?: boolean;
  /** The plan's negative control (7.5): the scratch build or test-only setting that must turn this scenario red. */
  negativeControl?: string;
  /**
   * The control as data (REVIEW-H-r1 M4): the oracle that must be the FIRST
   * to go red, and the `env:` precondition oracle that proves the breaking
   * setting is active (read back as postgres or from the bundle). Judged by
   * `negativeControlVerdict` (lib/results.ts); a red from anything else is a
   * failed control. `mustPass` (REVIEW-H-r5 R7-m1): oracles that must PASS
   * under the control, proving a break that lives in the run (TS-27's
   * interceptor drop) took effect.
   */
  control?: { mustFail: string; settingActive: string; mustPass?: readonly string[] };
}

const ALL: SimRole[] = ["challenger", "challenged", "timekeeper"];
const ATHLETES: SimRole[] = ["challenger", "challenged"];
const BE_TK: BeMigration[] = ["BE-M1", "BE-M2", "BE-M3", "BE-M4", "BE-M5", "BE-M9"];
const BE_OW: BeMigration[] = ["BE-M1", "BE-M2", "BE-M3", "BE-M3b", "BE-M9"];

export const TKS_STUBS: TksStub[] = [
  { id: "TS-00", covers: "Bot-only protocol of every RPC through the API (queue, seat, flag, swap, pause-at, tick, result windows, reads)", needs: ["BE-M1", "BE-M2", "BE-M3", "BE-M3b", "BE-M4", "BE-M5", "BE-M6", "BE-M7", "BE-M8", "BE-M9", "BE-M10", "BE-M10b"], simRoles: [] },
  { id: "TS-01", covers: "Happy path with a pre-pick, per role and on three simulators; 14 interactions counted; the film card ON with 0 taps (simulated camera, seeded consent)", needs: ["TKS-F", "TKS-A", "TKS-B", "TKS-C", "TKS-D", ...BE_TK, "BE-M7", "BE-M8"], simRoles: ALL, threeSims: true },
  { id: "TS-02", covers: "Decline then automatic advance to the next queued name; refill of a freed place", needs: ["TKS-A", ...BE_TK], simRoles: ALL, negativeControl: "queue lapse advance: a test-only setting that skips _tk_queue_advance must turn TS-02/TS-03 red", control: { mustFail: "db:decline-advances-to-the-next-name", settingActive: "env:queue-advance-disabled" } },
  { id: "TS-03", covers: "Ask lapse (1:00) then automatic advance; refill of a freed place", needs: ["TKS-A", ...BE_TK], simRoles: ALL, negativeControl: "queue lapse advance (shared with TS-02)", control: { mustFail: "db:lapse-advances-to-the-next-name", settingActive: "env:queue-advance-disabled" } },
  { id: "TS-04", covers: "Standby: the standby person's Home banner, release on READY, Not now", needs: ["TKS-A", ...BE_TK], simRoles: ALL },
  { id: "TS-05", covers: "Seat failure for each cause (left, away, camera not ready, camera denied, consent refused); both readies survive", needs: ["TKS-A", "TKS-B", "TKS-C", ...BE_TK], simRoles: ALL, negativeControl: "seat failure keeps readies: a scratch build that clears match_ready on unseat must turn TS-05 red", control: { mustFail: "db:readies-survive-the-seat-failure", settingActive: "env:unseat-clears-readies" } },
  { id: "TS-06", covers: "Own-weight edit at the finder and at the face-off; big-change tap; D-12 on the other phone; the trace tag; the timekeeper's action line", needs: ["TKS-A", "TKS-B", "TKS-C", ...BE_TK], simRoles: ALL, threeSims: true },
  { id: "TS-07", covers: "Swap once; a second swap refused; the released toast", needs: ["TKS-A", "TKS-C", ...BE_TK], simRoles: ALL },
  { id: "TS-08", covers: "Nobody here: search with NOT NEARBY, +5:00 once, the second expiry cancels", needs: ["TKS-A", ...BE_TK, "BE-M7"], simRoles: ATHLETES },
  { id: "TS-09", covers: "Seat NOT READY, READY, AWAY on the athletes' plates; the countdown; can't film after 20 s", needs: ["TKS-A", "TKS-B", "TKS-C", ...BE_TK], simRoles: ALL },
  { id: "TS-10", covers: "After Start: backgrounded 30 s is a no contest; a lost connection follows the offline rule; with every phone backgrounded the cron backstop fires", needs: ["TKS-C", ...BE_TK], simRoles: ALL, negativeControl: "away 30 s no contest: a test-only tk_away_limit_live far longer than the wait must turn TS-10 red", control: { mustFail: "db:away-30s-is-a-no-contest", settingActive: "env:away-limit-longer-than-the-wait" } },
  { id: "TS-11", covers: "Pause: synced, syncing, not synced with rollback (interceptor drop or delay of pause_match_at), refused after time up", needs: ["TKS-C", ...BE_TK, "BE-M6"], simRoles: ALL, threeSims: true, negativeControl: "pause refused after time up: a scratch server that accepts pause_match_at after time up must turn TS-11 red", control: { mustFail: "server:pause-refused-after-time-up", settingActive: "env:pause-after-time-up-accepted" } },
  { id: "TS-12", covers: "Flag: re-weigh then continue; kept weight; 2:00 timeout continues; cancel; the timekeeper's line under Start during the hold is TKS-211 (faceoff-hold-line), not TKS-228 (R-CF4)", needs: ["TKS-B", "TKS-C", ...BE_TK], simRoles: ALL, threeSims: true, negativeControl: "flag 2:00 continue: a test-only flag decision window that never lapses must turn TS-12 red", control: { mustFail: "db:flag-continues-at-2-00", settingActive: "env:flag-decision-never-lapses" } },
  { id: "TS-13", covers: "Flag: hold at the face-off timeout; the second athlete's flag", needs: ["TKS-B", "TKS-C", ...BE_TK], simRoles: ALL },
  { id: "TS-14", covers: "Result: named Record button, time up preselects Draw, verdicts for winner, loser, draw and DEFENDED, first-view payoff after a relaunch, dispute inside the window; outside the window by a backdated completed_at", needs: ["TKS-C", "TKS-D", ...BE_TK, "BE-M8"], simRoles: ALL, threeSims: true },
  { id: "TS-15", covers: "Edit inside 30 minutes accepted, completed_at unchanged, both athletes told; an edit after 30 minutes refused", needs: ["TKS-D", ...BE_TK, "BE-M8"], simRoles: ALL, negativeControl: "D-10 edit window: a test-only edit window shorter than the wait must turn TS-15 red", control: { mustFail: "db:edit-inside-30-min-accepted", settingActive: "env:edit-window-shorter-than-the-wait" } },
  { id: "TS-16", covers: "Races, each 20 times: Start against flag, edit, athlete Leave; record against the no-contest tick; accept against lapse; two adds against the cap; ready against an own-weight edit (both modes); two-athlete auto start against an edit and a flag", needs: [...BE_TK, "BE-M3b", "BE-M8"], simRoles: [] },
  { id: "TS-17", covers: "Flag off mid-match at four points (finder, face-off, live, result owed): the match finishes under timekeeper rules; the Arena copy and the next match are two-athlete", needs: ["TKS-A", "TKS-B", "TKS-C", "TKS-D", ...BE_TK, "BE-M8"], simRoles: ATHLETES },
  { id: "TS-18", covers: "Capability mix: a v1 and a v2 client get a two-athlete match under the legacy check rules with the flag on; a v1 asked person is refused update_required and the next name is asked", needs: ["TKS-F", ...BE_TK], simRoles: ATHLETES },
  { id: "TS-T1", covers: "Simulator as the asked person and the timekeeper: sheet, consent variants, standby, Home banner, face-off, live, result, done", needs: ["TKS-A", "TKS-C", "TKS-D", ...BE_TK, "BE-M8"], simRoles: ["timekeeper"] },
  { id: "TS-19", covers: "Two-athlete own-weight happy path (flag off, own_weight_v1 both sides): one Ready tap each, no check plate, zero match_weight_checks rows and check_opponent_weight calls, countdown within 2 s of the second ready row, interactions counted", needs: ["TKS-B", "TKS-C", "TKS-D", ...BE_OW], simRoles: ATHLETES },
  { id: "TS-20", covers: "Two-athlete D-12: the bot edits after both are ready while start_match is held by the interceptor; UPDATED tag, ready cleared, athletes_not_ready, start after a second ready; the stale tap refused weight_changed with no toast; own edit, big-change tap, trace tag", needs: ["TKS-B", ...BE_OW], simRoles: ATHLETES, negativeControl: "two-athlete D-12 blocker: a scratch build that keeps the ready rows on a re-weigh must turn TS-20 red", control: { mustFail: "db:the-edit-cleared-both-readies", settingActive: "env:reweigh-keeps-readies" } },
  { id: "TS-21", covers: "Two-athlete flag: re-weigh then continue; kept weight; 2:00 timeout continues; cancel is weight_dispute; no automatic start while the flag is open; second athlete's flag; Leave during an unanswered flag", needs: ["TKS-B", ...BE_OW], simRoles: ATHLETES },
  { id: "TS-22", covers: "Capability mix in two-athlete mode (negative control for TS-19): legacy bot shows the check plate; own_weight_v1 bot hides it; timekeeper_v2 without own_weight_v1 is legacy (flag off) or a timekeeper match (flag on); a pre-reset invite booking is legacy", needs: ["TKS-B", ...BE_OW], simRoles: ATHLETES },
  { id: "TS-23", covers: "Film card at the upload cap: no switch, the mode-true reason, no recording intent; a timekeeper bot past 10 angles still uploads (B-38)", needs: ["TKS-B", ...BE_TK, "BE-M10b"], simRoles: ATHLETES },
  { id: "TS-24", covers: "Own-weight edit cap after Ready: two edits accepted and clear both readies, the third refused weight_edit_limit with the reason line; edits while not ready not counted; both modes", needs: ["TKS-B", ...BE_OW, "BE-M4", "BE-M5"], simRoles: ATHLETES, negativeControl: "own-weight edit cap: removing the server check must turn TS-24 red", control: { mustFail: "server:third-edit-refused-weight-edit-limit", settingActive: "env:edit-cap-check-removed" } },
  { id: "TS-25", covers: "Two-athlete unanswered flag: no answer for 2:00, the no-answer decision card, play anyway, cancel weight_dispute with outcome no_answer, a late answer refused flag_answer_lapsed", needs: ["TKS-B", ...BE_OW], simRoles: ATHLETES, negativeControl: "two-athlete flag lapse: removing the lapse tick step must turn TS-25 red", control: { mustFail: "db:unanswered-flag-lapses", settingActive: "env:flag-lapse-step-removed" } },
  { id: "TS-26", covers: "Flag soft limit: after two flag-and-cancel matches the third flag offers continue only; the admin read lists the athlete; a neutral auto-cancel not counted", needs: ["TKS-B", "TKS-D", ...BE_OW], simRoles: ["challenger"] },
  // TS-27's athlete roles do not apply (H, 2026-12-09): what it proves is the timekeeper's own screen
  // (the reasoned exit offering Settings only after the release, PM-TKS-28; the seat-ended notices of
  // ACCEPTANCE F02.2d-a and F02.2d-b), and the athletes' side of a camera_denied release (B-43: readies
  // kept, the next name asked, the athletes' line) is TS-05's athlete roles (Green's camera_denied).
  { id: "TS-27", covers: "Settings trap and seat reasons: camera denied with no re-ask (simulated) releases the seat at once with camera_denied, readies stay, next name asked, the reasoned exit offers Settings only after the release; away and camera-not-ready reasons", needs: ["TKS-A", "TKS-C", ...BE_TK], simRoles: ["timekeeper"], negativeControl: "camera-denied release: a client that skips the release call must turn TS-27 red", control: { mustFail: "db:seat-released-camera-denied", settingActive: "env:client-skips-the-release", mustPass: ["logs:interceptor-dropped-release_timekeeper_seat"] } },
  { id: "TS-28", covers: "Countdown length: own-weight two-athlete with one phone filming counts down 10 s, both cards OFF 3 s, legacy 3 s; the clock reads 0:00 at GO", needs: ["TKS-B", "TKS-C", ...BE_OW], simRoles: ATHLETES },
  { id: "TS-29", covers: "Timekeeper-to-athlete step: not live going in, Go live after 100% upload and on the released toasts, through the shipped go-live rules; live going in, no Go live and You're still live; Profile Timed N matches, hidden at 0", needs: ["TKS-A", "TKS-D", ...BE_TK, "BE-M10b"], simRoles: ["timekeeper"] },
  { id: "TS-30", covers: "OFF memory: three matches turned OFF by choice, the fourth starts OFF with the line; ON resets the run; low-space and at-cap OFFs not counted", needs: ["TKS-B", ...BE_OW], simRoles: ATHLETES },
  { id: "TS-31", covers: "Filming setup on Who's timing?: a first-time athlete completes it on the finder; the face-off card arrives ON with no tap (a counted variant of TS-01)", needs: ["TKS-A", "TKS-B", ...BE_TK], simRoles: ATHLETES },
  { id: "TS-32", covers: "NO ANSWER re-ask: a lapsed person added again is asked once; a second re-add refused already_asked", needs: ["TKS-A", ...BE_TK], simRoles: ATHLETES },
];

