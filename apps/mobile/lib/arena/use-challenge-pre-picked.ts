/**
 * Whether the challenger pre-picked a timekeeper for this challenge
 * (P-TKS-02 frame 5, D-15): the incoming prompt's helper line says "Accept
 * and we ask {Name}'s timekeeper pick straight away." when there is a pick,
 * else the corrected TK-AR1. Read once per challenge id
 * (`challenge_timekeeper_picks` under RLS, the opponent may read it) and
 * kept for the process, so a Later and reopen keeps the line. A failed read
 * reads as no pick. Null while the read runs, or while `enabled` is false.
 */
import * as React from "react";
import { getChallengeTimekeeperPicks } from "@jits/shared/api/timekeeper";
import { supabase } from "@/lib/supabase/client";

const known = new Map<string, boolean>();
const inflight = new Set<string>();
const listeners = new Set<() => void>();

export function useChallengePrePicked(challengeId: string | null, enabled: boolean): boolean | null {
  const [, bump] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);
  React.useEffect(() => {
    if (!enabled || !challengeId || known.has(challengeId) || inflight.has(challengeId)) return;
    inflight.add(challengeId);
    void Promise.resolve()
      .then(() => getChallengeTimekeeperPicks(supabase, challengeId))
      .then(
        (res) => known.set(challengeId, res.ok && res.data.length > 0),
        () => known.set(challengeId, false),
      )
      .finally(() => {
        inflight.delete(challengeId);
        for (const l of [...listeners]) l();
      });
  }, [challengeId, enabled]);
  if (!enabled || !challengeId) return null;
  return known.get(challengeId) ?? null;
}

/** Test-only: forget every read. */
export function __resetChallengePrePickedForTests(): void {
  known.clear();
  inflight.clear();
  listeners.clear();
}
