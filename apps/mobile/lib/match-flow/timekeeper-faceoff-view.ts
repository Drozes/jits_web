/**
 * The timekeeper's face-off as pure rules (board P-TKS-05): the two rows
 * (READY or NOT READY, no weight anywhere, B-19), the reason Start waits for
 * (naming the athlete, or nobody for a weight hold), the chip above the
 * plate, and the camera gate. Every string is a deck id; the table tests in
 * `__tests__/lib/match-flow/timekeeper-faceoff-view.test.ts` pin each rule
 * and its negative case.
 */
import type { TimekeeperMatchState, TimekeeperStartBlocker } from "@jits/shared/api/timekeeper";
import { TIMEKEEPER_COPY } from "./timekeeper-copy";

/** One athlete as the timekeeper sees them: the name and readiness, never a weight or a rating. */
export interface TimekeeperFaceoffRow {
  athleteId: string;
  /** The deck's `{athlete_a}` form ("M. Reyes"). */
  shortName: string;
  ready: boolean;
}

export function timekeeperFaceoffRows(
  athletes: readonly { athleteId: string; shortName: string }[],
  state: Pick<TimekeeperMatchState, "ready"> | null,
): TimekeeperFaceoffRow[] {
  const ready = new Set((state?.ready ?? []).map((r) => r.athleteId));
  return athletes.map((a) => ({ athleteId: a.athleteId, shortName: a.shortName, ready: ready.has(a.athleteId) }));
}

/**
 * The timekeeper's camera (D12; B-43): `ready` with camera permission and the
 * timekeeper's recording consent; `denied` once the OS will not ask again
 * (the seat is then released at once, never a trip to Settings, X-11);
 * `no_consent` when this account's consent is known to be missing (frame
 * 6); else `waiting`.
 */
export type CameraGate = "ready" | "waiting" | "denied" | "no_consent";

export function cameraGateOf(
  permission: { granted: boolean; canAskAgain?: boolean } | null,
  consent: { known: boolean; given: boolean },
): CameraGate {
  if (permission && !permission.granted && permission.canAskAgain === false) return "denied";
  if (consent.known && !consent.given) return "no_consent";
  return permission?.granted && consent.given ? "ready" : "waiting";
}

/** Why Start is disabled (P-TKS-05 frames 1, 2, 6; P-TKS-04 frame 6). */
export type StartReason =
  /** TK-K7 `WAITING FOR BOTH ATHLETES` (before the first read, or neither is ready). */
  | { kind: "waiting_both" }
  /** TKS-151 `WAITING FOR {NAME}` (frame 1). */
  | { kind: "waiting_for"; name: string }
  /** TKS-230 `{UPDATER} UPDATED WEIGHT · ASK {NAME} TO TAP READY` (frame 2, D-12, C4). */
  | { kind: "ask_ready"; updated: string; name: string }
  /** TKS-209 `ON HOLD · WEIGHT CHECK`: the hold names nobody (P-TKS-04 frame 6). */
  | { kind: "hold" }
  /** TKS-239 `ALLOW RECORDING TO START` (frame 6). */
  | { kind: "allow_recording" }
  /** TK-K10 `WAITING FOR YOUR CAMERA`. */
  | { kind: "camera" };

export interface StartGate {
  canStart: boolean;
  reason: StartReason | null;
}

export function startReasonText(r: StartReason): string {
  switch (r.kind) {
    case "waiting_both":
      return TIMEKEEPER_COPY["TK-K7"];
    case "waiting_for":
      return TIMEKEEPER_COPY["TKS-151"]({ athleteB: r.name });
    case "ask_ready":
      return TIMEKEEPER_COPY["TKS-230"]({ athleteB: r.updated, athleteA: r.name });
    case "hold":
      return TIMEKEEPER_COPY["TKS-209"];
    case "allow_recording":
      return TIMEKEEPER_COPY["TKS-239"];
    case "camera":
      return TIMEKEEPER_COPY["TK-K10"];
  }
}

/** Amber is the reason that asks for an action or holds the match (frames 2 and 6, P-TKS-04 frame 6); a plain wait is ink. */
export function startReasonIsAttention(r: StartReason): boolean {
  return r.kind === "ask_ready" || r.kind === "hold" || r.kind === "allow_recording";
}

/**
 * The athlete Start waits for: one not ready names them; when the other one
 * edited their own weight in this match (`weight_updates` with a source other
 * than `flag_answer`: an edit clears both readies, D-12), the line names the
 * change and the action (frame 2).
 */
function waitingOn(rows: readonly TimekeeperFaceoffRow[], state: Pick<TimekeeperMatchState, "weightUpdates">): StartReason {
  const notReady = rows.filter((r) => !r.ready);
  if (notReady.length !== 1) return { kind: "waiting_both" };
  const waiting = notReady[0];
  const other = rows.find((r) => r.athleteId !== waiting.athleteId);
  // Only an own-weight edit clears the other athlete's ready (D-12); a flag answer does not (R-6), so it is never the reason.
  const updated = other != null && (state.weightUpdates ?? []).some((u) => u.athleteId === other.athleteId && u.source !== "flag_answer");
  return updated && other ? { kind: "ask_ready", updated: other.shortName, name: waiting.shortName } : { kind: "waiting_for", name: waiting.shortName };
}

/**
 * Start's gate. A weight hold wins (the line names nobody); then the
 * server's blockers in its order (`start_blockers`, what `start_match` would
 * refuse with); with none left, this phone's camera gate (the server's
 * recording-intent blocker sits there too). Before the first state read
 * Start waits.
 */
export function deriveStartGate(p: {
  state: Pick<TimekeeperMatchState, "ready" | "weightUpdates" | "startBlockers"> | null;
  rows: readonly TimekeeperFaceoffRow[];
  camera: CameraGate;
}): StartGate {
  if (p.state == null) return { canStart: false, reason: { kind: "waiting_both" } };
  const blockers: readonly TimekeeperStartBlocker[] = p.state.startBlockers ?? [];
  if (blockers.includes("weight_flagged")) return { canStart: false, reason: { kind: "hold" } };
  const cameraReason: StartReason = p.camera === "no_consent" ? { kind: "allow_recording" } : { kind: "camera" };
  const first = blockers[0];
  if (first === "athletes_not_ready") return { canStart: false, reason: waitingOn(p.rows, p.state) };
  if (first === "timekeeper_not_recording") return { canStart: false, reason: cameraReason };
  if (first) return { canStart: false, reason: { kind: "waiting_both" } };
  if (p.camera !== "ready") return { canStart: false, reason: cameraReason };
  return { canStart: true, reason: null };
}

/** The face-off chip shows the TK-D9 no-contest countdown only from 3:00 (frame 2); before that the quiet `START WITHIN 10 MIN` (C7). */
export const NO_CONTEST_CHIP_FROM_S = 180;

export function showsNoContestChip(secondsLeft: number | null): boolean {
  return secondsLeft != null && secondsLeft <= NO_CONTEST_CHIP_FROM_S;
}

/**
 * The line under Start once it is pressed (P-TKS-05 frame 3; C7): `LISTEN
 * FOR THE BEEPS` only when the phone plays the match sounds and they are not
 * muted, else the shipped `SYNCED TO SERVER CLOCK · ALL PHONES` (TK-L0).
 */
export function startedLine(sounds: { available: boolean; muted: boolean }): string {
  return sounds.available && !sounds.muted ? TIMEKEEPER_COPY["TKS-V09"] : TIMEKEEPER_COPY["TK-L0"];
}

/**
 * Whether this build plays the match sounds (beeps, buzzer). False until the
 * native audio spike passes (plan section 6, "Audible cues"); slice N turns
 * it into the real capability check. Not a feature flag: a capability of the
 * binary.
 */
export const MATCH_SOUNDS_AVAILABLE = false;
