/**
 * Match sounds (plan section 6 "Audible cues", 5.4 "Cleared-ready alert",
 * C7): the beeps a propped phone plays while it records, so athletes and the
 * timekeeper hear the countdown, GO and time-up without looking at a screen.
 *
 * This module is the capability and the cue plan only. It plays nothing and
 * imports no audio library, so it is safe in every bundle. The player that
 * passes the physical-device spike (candidate A `expo-av`, or candidate B an
 * `expo-video` audio player; `tks-handoff/NATIVE-SPIKES.md`) is wired in after
 * the spike, by the slices that own the call sites:
 *  - slice C: `MATCH_SOUNDS_AVAILABLE` in `lib/match-flow/timekeeper-faceoff-view.ts`
 *    becomes `matchSoundsAvailable()`, and the speaker toggle (TKS-V16, V17)
 *    is drawn behind it;
 *  - slice B: `own-weight-faceoff.tsx` passes `audio: matchSoundsAvailable()`
 *    and `useOwnWeightFaceoff` gets `playClearedSound` (R-B6).
 *
 * Not a feature flag: a capability of the installed binary plus the spike's
 * verdict, which only a code change (an OTA) can flip.
 */
import { Platform } from "react-native";

/**
 * The spike's verdict. `false` until the owner's device run passes on the
 * 1.0 binary's native modules. Flip it (one line, an OTA) only together with
 * the player module and the call-site wiring above, never on its own.
 */
export const MATCH_SOUNDS_SPIKE_PASSED: boolean = false;

/** Whether this build plays the match sounds. iOS only: the spike covers iOS; Android needs its own run. */
export function matchSoundsAvailable(os: string = Platform.OS): boolean {
  return MATCH_SOUNDS_SPIKE_PASSED && os === "ios";
}

/** One sound. `ready_cleared` is the short cue of the cleared-ready alert (5.4, C4). */
export type MatchCue = "countdown_tick" | "countdown_go" | "time_up" | "ready_cleared";

/** Ticks before GO: one per second for the last three seconds, whatever the countdown length. */
export const COUNTDOWN_TICKS = 3;

export interface PlannedCue {
  cue: MatchCue;
  /** Epoch ms at which the sound should start. */
  atMs: number;
}

/**
 * The cues of one match, in time order: a tick at GO minus 3, 2 and 1 s (only
 * those not before the countdown began), GO at the clock start, and the
 * time-up at the match end when the end is known. Pure.
 */
export function matchCuePlan(p: { goAtMs: number; countdownMs: number; endAtMs?: number | null }): PlannedCue[] {
  const plan: PlannedCue[] = [];
  const countdownStart = p.goAtMs - p.countdownMs;
  for (let s = COUNTDOWN_TICKS; s >= 1; s--) {
    const at = p.goAtMs - s * 1000;
    if (at >= countdownStart) plan.push({ cue: "countdown_tick", atMs: at });
  }
  plan.push({ cue: "countdown_go", atMs: p.goAtMs });
  if (typeof p.endAtMs === "number" && p.endAtMs > p.goAtMs) plan.push({ cue: "time_up", atMs: p.endAtMs });
  return plan;
}
