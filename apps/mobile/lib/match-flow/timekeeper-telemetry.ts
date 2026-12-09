import * as tracking from "@/lib/error-tracking/sentry";

/**
 * The three client facts of plan section 13 that only the phone knows
 * (CONTRACT.md part 2 section 11): the film card's state at Ready, the
 * timekeeper's camera and microphone answers, and a timekeeper's time away.
 * One Sentry `captureMessage` per event, tags only plus a numeric `extra`,
 * the pattern of `lib/matches/telemetry.ts`. Every tag key starts with `tk.`,
 * which `scrubTelemetryUser` treats as funnel telemetry (only the athlete id
 * is kept). Telemetry never throws into a press. Sentry is off in dev
 * builds, so emission is proven by Jest with the tracking module mocked
 * (X-12).
 */

export const FILM_CARD_AT_READY_EVENT = "tk.film_card_at_ready";
export const TIMEKEEPER_PERMISSION_EVENT = "tk.timekeeper_permission";
export const TIMEKEEPER_BACKGROUNDED_EVENT = "tk.timekeeper_backgrounded";

/** The film card at the athlete's Ready (section 13: on, off by choice, off first time, off low space, off at the cap). */
export type FilmCardTag = "on" | "off_choice" | "off_first_time" | "off_low_space" | "off_cap";

function send(event: string, tags: Record<string, string>, extra: Record<string, unknown>): void {
  try {
    tracking.captureMessage(event, { level: "info", tags, extra });
  } catch {
    /* telemetry never fails a press */
  }
}

/** Slice B, when the athlete taps Ready (both modes). */
export function logFilmCardAtReady(p: { matchId: string; mode: "timekeeper" | "two_athlete"; state: FilmCardTag }): void {
  send(FILM_CARD_AT_READY_EVENT, { "tk.mode": p.mode, "tk.card_state": p.state }, { match_id: p.matchId });
}

/** Slices A (the post-accept step) and C (the face-off camera card), when an OS answer comes back. */
export function logTimekeeperPermission(p: {
  matchId: string;
  permission: "camera" | "microphone";
  result: "granted" | "denied" | "blocked";
  surface: "post_accept" | "faceoff";
}): void {
  send(
    TIMEKEEPER_PERMISSION_EVENT,
    { "tk.permission": p.permission, "tk.result": p.result, "tk.surface": p.surface },
    { match_id: p.matchId },
  );
}

/** Slice C (`use-timekeeper-presence.ts`), on the return to the foreground after a background. */
export function logTimekeeperBackgrounded(p: { matchId: string; phase: "before_start" | "after_start"; secondsAway: number }): void {
  send(
    TIMEKEEPER_BACKGROUNDED_EVENT,
    { "tk.phase": p.phase },
    { match_id: p.matchId, seconds_away: Math.max(0, Math.round(p.secondsAway)) },
  );
}
