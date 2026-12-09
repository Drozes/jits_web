/**
 * Whether the challenger pre-picked a timekeeper for this challenge
 * (P-TKS-02 frame 5, D-15): the incoming prompt's helper line says "Accept
 * and we ask {Name}'s timekeeper pick straight away." when there is a pick,
 * else the corrected TK-AR1. Read per challenge id
 * (`challenge_timekeeper_picks` under RLS, the opponent may read it). A
 * found pick is kept for the process; "no pick" is read again on every
 * present of the prompt (a Later and reopen), because the challenger may
 * pick after the prompt first opened (review A r1 m-4). A failed read reads
 * as no pick. Null while the read runs (the prompt then draws the reserved
 * lines empty), or while `enabled` is false.
 */
import * as React from "react";
import { getChallengeTimekeeperPicks } from "@jits/shared/api/timekeeper";
import { supabase } from "@/lib/supabase/client";

const known = new Map<string, boolean>();
const inflight = new Set<string>();
const listeners = new Set<() => void>();

export function useChallengePrePicked(challengeId: string | null, enabled: boolean): boolean | null {
  const [, bump] = React.useReducer((n: number) => n + 1, 0);
  /** Challenge ids whose "no pick" this present read itself (a cached "no pick" from an earlier present is not trusted). */
  const readHere = React.useRef(new Set<string>());
  React.useEffect(() => {
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);
  React.useEffect(() => {
    // The prompt closed (Later, an answer): its next present reads "no pick" anew.
    if (!challengeId) readHere.current.clear();
    if (!enabled || !challengeId || inflight.has(challengeId)) return;
    // A new present of this challenge's prompt: a cached "no pick" is read again.
    if (known.get(challengeId) === false && !readHere.current.has(challengeId)) known.delete(challengeId);
    if (known.has(challengeId)) return;
    inflight.add(challengeId);
    const here = readHere.current;
    void Promise.resolve()
      .then(() => getChallengeTimekeeperPicks(supabase, challengeId))
      .then(
        (res) => known.set(challengeId, res.ok && res.data.length > 0),
        () => known.set(challengeId, false),
      )
      .finally(() => {
        here.add(challengeId);
        inflight.delete(challengeId);
        for (const l of [...listeners]) l();
      });
  }, [challengeId, enabled]);
  if (!enabled || !challengeId) return null;
  const value = known.get(challengeId);
  if (value === false && !readHere.current.has(challengeId)) return null;
  return value ?? null;
}

/** Test-only: forget every read. */
export function __resetChallengePrePickedForTests(): void {
  known.clear();
  inflight.clear();
  listeners.clear();
}
