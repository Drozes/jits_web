import * as React from "react";

/**
 * The race at the start (MI-7; P-TKS-03 frame 6): Start, a flag tap and
 * "Save and ready" are ordered by the server under the match row lock. When
 * Start won, this phone's edit or flag was refused `match_started`, and the
 * live screen opens with one strip: "THE MATCH STARTED. YOUR CHANGE DIDN'T
 * SAVE." and "You're in at {w} lbs, the weight {Opp} saw." The face-off
 * notes it here (slice B); the live screen (slice C) mounts
 * `OwnWeightRaceStrip` (`components/match-flow/faceoff/own-weight-race-strip.tsx`),
 * which reads it. One entry per match, in memory for this app run.
 */
export interface RaceLost {
  /** My rated weight the match started at (the weight the opponent saw). */
  myWeight: number | null;
}

const lost = new Map<string, RaceLost>();
const listeners = new Set<() => void>();

export function noteRaceLost(matchId: string, race: RaceLost): void {
  lost.set(matchId, race);
  for (const l of listeners) l();
}

export function dismissRaceLost(matchId: string): void {
  if (!lost.delete(matchId)) return;
  for (const l of listeners) l();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useRaceLost(matchId: string): RaceLost | null {
  const get = React.useCallback(() => lost.get(matchId) ?? null, [matchId]);
  return React.useSyncExternalStore(subscribe, get, get);
}

/** Tests only. */
export function __resetRaceLostForTests(): void {
  lost.clear();
}
