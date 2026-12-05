/**
 * The timekeeper's pause, as a pure state machine (board P-TKS-06 frames 2,
 * 3, 4 and 6; plan B-16, section 4.8). The tap freezes this phone's clock at
 * once, on the tap's server-clock instant; `pause_match_at` carries that
 * instant, and the server owns the clock:
 *
 * - `syncing`: the tap is out. The clock is frozen at the tap and the band
 *   reads `PAUSED · SYNCING` (TKS-242), for at most `PAUSE_SYNC_MS`.
 * - The server accepts: back to `idle` with the server's pause applied, so
 *   the band reads the synced `PAUSED` (the timer is paused).
 * - The server refuses the tap as too late, the call fails, or no answer
 *   comes within `PAUSE_SYNC_MS`: `not_synced`, and the clock rolls back to
 *   server time (TKS-246, TKS-247). PAUSE can be tapped again.
 * - The server refuses it because time was already up (`match_not_live`):
 *   `refused_time_up` (TKS-251, TKS-252), the clock rolls back and reads
 *   TIME; the result comes next.
 * - A late acceptance after a rollback: the server has the match paused, so
 *   the server's pause is applied (no silent divergence between phones). A
 *   late refusal after a rollback changes nothing.
 *
 * The reducer returns the next state and one effect for the live step's
 * timer: `freeze` (pause the clock at the tap), `rollback` (clear this
 * phone's pause, back on server time), `apply` (the server's pause), or none.
 */

/** The longest the band may read `PAUSED · SYNCING` before the clock rolls back (B-3, P-TKS-06 frame 2). */
export const PAUSE_SYNC_MS = 5_000;

/** How long `NOT SYNCED · CHECK YOUR CONNECTION` stays up after a rollback when nothing else happens. */
export const NOT_SYNCED_SHOW_MS = 6_000;

export type PauseSync =
  | { kind: "idle" }
  | { kind: "syncing"; tapId: number; tappedAt: string }
  | { kind: "not_synced"; tapId: number }
  | { kind: "refused_time_up"; tapId: number };

/** How the server answered one tap's `pause_match_at`. */
export type PauseAnswer =
  | { outcome: "ok"; pausedAt: string }
  /** `pause_too_late`, a network error, an unknown refusal, or no reply within the send ceiling. */
  | { outcome: "not_synced" }
  /** `match_not_live`: the tap reached the server at or after full time. */
  | { outcome: "time_up" };

export type PauseEvent =
  | { type: "tap"; tapId: number; tappedAt: string }
  | { type: "answer"; tapId: number; answer: PauseAnswer }
  | { type: "timeout"; tapId: number }
  /** The NOT SYNCED line has been up long enough, or a resume went out: back to idle. */
  | { type: "clear" };

export type PauseEffect = { type: "none" } | { type: "freeze"; pausedAt: string } | { type: "rollback" } | { type: "apply"; pausedAt: string };

export interface PauseStep {
  state: PauseSync;
  effect: PauseEffect;
}

const NONE: PauseEffect = { type: "none" };

export const IDLE: PauseSync = { kind: "idle" };

export function pauseReducer(state: PauseSync, event: PauseEvent): PauseStep {
  switch (event.type) {
    case "tap":
      // One tap at a time; after time up the result is next, nothing pauses.
      if (state.kind === "syncing" || state.kind === "refused_time_up") return { state, effect: NONE };
      return { state: { kind: "syncing", tapId: event.tapId, tappedAt: event.tappedAt }, effect: { type: "freeze", pausedAt: event.tappedAt } };
    case "timeout":
      if (state.kind !== "syncing" || state.tapId !== event.tapId) return { state, effect: NONE };
      return { state: { kind: "not_synced", tapId: event.tapId }, effect: { type: "rollback" } };
    case "clear":
      return state.kind === "not_synced" ? { state: IDLE, effect: NONE } : { state, effect: NONE };
    case "answer":
      return answer(state, event.tapId, event.answer);
  }
}

function answer(state: PauseSync, tapId: number, a: PauseAnswer): PauseStep {
  // An acceptance is the server's truth whenever it lands: the match is
  // paused there, so this phone shows it paused too (after a rollback, or a
  // newer tap that is still out, which the server will refuse as already paused).
  if (a.outcome === "ok") {
    if (state.kind === "refused_time_up") return { state, effect: NONE };
    return { state: IDLE, effect: { type: "apply", pausedAt: a.pausedAt } };
  }
  // A refusal only counts for the tap still showing SYNCING; a late one changes nothing.
  if (state.kind !== "syncing" || state.tapId !== tapId) return { state, effect: NONE };
  if (a.outcome === "time_up") return { state: { kind: "refused_time_up", tapId }, effect: { type: "rollback" } };
  return { state: { kind: "not_synced", tapId }, effect: { type: "rollback" } };
}

/** What the live screen's band and strip show for the pause (board P-TKS-06). */
export type PauseView = "running" | "syncing" | "paused" | "not_synced" | "refused_time_up";

export function pauseViewOf(state: PauseSync, timerPaused: boolean): PauseView {
  switch (state.kind) {
    case "syncing":
      return "syncing";
    case "not_synced":
      return timerPaused ? "paused" : "not_synced";
    case "refused_time_up":
      return "refused_time_up";
    case "idle":
      return timerPaused ? "paused" : "running";
  }
}
