/**
 * The challenger's pre-picks while a challenge is pending (P-TKS-01 frame
 * 1, D-15, B-08): who can be picked (`get_challenge_timekeeper_candidates`,
 * re-read every `PRE_PICK_POLL_MS` while shown and on the return to the
 * foreground, "UPDATES LIVE"), and the picks themselves
 * (`challenge_timekeeper_picks`, written with `set_challenge_timekeeper_picks`).
 *
 * On the first load, a challenger with no stored picks gets the default
 * ticks (`defaultPrePicks`: recent timekeepers here now), saved at once, so
 * the pre-tick is the ask (PM-TKS-12: 0 taps on this path). Every tap
 * after that saves the whole set; the tick shows at once, the next tap
 * waits for the save (bounded by `SEND_CEILING_MS`). A refused save puts
 * the previous ticks back; a save with no reply or a failure re-reads the
 * stored picks at once, and every poll shows what the server holds, so a
 * save that lands after the ceiling shows (review A r1 m-1). Once the challenge is no longer
 * pending (accepted, declined, cancelled), nothing shows.
 */
import * as React from "react";
import { AppState } from "react-native";
import {
  getChallengeTimekeeperCandidates,
  getChallengeTimekeeperPicks,
  setChallengeTimekeeperPicks,
  type CandidateSections,
} from "@jits/shared/api/timekeeper";
import { supabase } from "@/lib/supabase/client";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import { defaultPrePicks, togglePrePick } from "./pre-pick";

export const PRE_PICK_POLL_MS = 10_000;

export interface PrePicks {
  /** Null until the first read lands. */
  sections: CandidateSections | null;
  /** Ticked athlete ids, in pick order (1, then 2). */
  picks: string[];
  /** Full names of every athlete the hook has seen, for the footer. */
  nameOf: (athleteId: string) => string;
  /** A save is in flight: the next tap waits. */
  saving: boolean;
  /** The challenge is no longer pending: draw nothing. */
  gone: boolean;
  toggle: (athleteId: string) => void;
}

function bounded<T>(call: () => PromiseLike<T>): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), SEND_CEILING_MS);
    Promise.resolve()
      .then(call)
      .then(
        (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        () => {
          clearTimeout(timer);
          resolve(null);
        },
      );
  });
}

export function usePrePicks(challengeId: string, active: boolean): PrePicks {
  const [sections, setSections] = React.useState<CandidateSections | null>(null);
  const [picks, setPicks] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [gone, setGone] = React.useState(false);
  const names = React.useRef(new Map<string, string>());
  const alive = React.useRef(true);
  const picksLoaded = React.useRef(false);
  const savingRef = React.useRef(false);
  /** Bumped by every save, so a stored read that started before it never overwrites it. */
  const saveSeq = React.useRef(0);
  const picksRef = React.useRef<string[]>([]);
  picksRef.current = picks;
  const readStoredRef = React.useRef<() => Promise<string[] | null>>(async () => null);

  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const save = React.useCallback(
    async (next: string[], previous: string[]) => {
      saveSeq.current += 1;
      savingRef.current = true;
      setSaving(true);
      const res = await bounded(() => setChallengeTimekeeperPicks(supabase, challengeId, next));
      savingRef.current = false;
      if (!alive.current) return;
      setSaving(false);
      if (res?.ok) {
        for (const p of res.data) if (p.displayName) names.current.set(p.athleteId, p.displayName);
        setPicks([...res.data].sort((a, b) => a.position - b.position).map((p) => p.athleteId));
      } else {
        if (res && !res.ok && res.error.code === "CHALLENGE_NOT_PENDING") {
          setGone(true);
          return;
        }
        setPicks(previous);
        // A refusal wrote nothing: the previous ticks are the truth.
        if (res && res.error.code !== "UNKNOWN") return;
        // No reply, or a failure: the server may hold the save anyway (a late
        // landing). Show what it holds now, and again on every poll.
        const seq = saveSeq.current;
        const stored = await readStoredRef.current();
        if (alive.current && stored !== null && !savingRef.current && seq === saveSeq.current) setPicks(stored);
      }
    },
    [challengeId],
  );

  /**
   * The stored picks, the server's truth (`challenge_timekeeper_picks`):
   * ids in pick order, or null when the read failed or timed out.
   */
  const readStored = React.useCallback(async (): Promise<string[] | null> => {
    const stored = await bounded(() => getChallengeTimekeeperPicks(supabase, challengeId));
    if (!stored?.ok) return null;
    return [...stored.data]
      .sort((a, b) => a.position - b.position)
      .map((p) => {
        if (p.displayName) names.current.set(p.athleteId, p.displayName);
        return p.athleteId;
      });
  }, [challengeId]);

  readStoredRef.current = readStored;

  const load = React.useCallback(async () => {
    const res = await bounded(() => getChallengeTimekeeperCandidates(supabase, challengeId));
    if (!alive.current || !res) return;
    if (!res.ok) {
      if (res.error.code === "CHALLENGE_NOT_PENDING") setGone(true);
      return;
    }
    for (const c of [...res.data.recent, ...res.data.hereNow, ...res.data.friends]) names.current.set(c.athleteId, c.displayName);
    setSections(res.data);
    // Every read shows what the server holds (a save that landed after the
    // ceiling, or a first read that failed), never while a save is in flight.
    if (savingRef.current) return;
    const seq = saveSeq.current;
    const storedIds = await readStored();
    // A save that started meanwhile wins over this older read.
    if (!alive.current || storedIds === null || savingRef.current || seq !== saveSeq.current) return;
    const first = !picksLoaded.current;
    picksLoaded.current = true;
    if (storedIds.length > 0 || !first) {
      setPicks(storedIds);
      return;
    }
    // First successful read, nothing stored: the default ticks are the ask (PM-TKS-12).
    const defaults = defaultPrePicks(res.data);
    if (defaults.length === 0 || picksRef.current.length > 0) return;
    setPicks(defaults);
    void save(defaults, []);
  }, [challengeId, save, readStored]);

  React.useEffect(() => {
    if (!active || gone) return;
    void load();
    const t = setInterval(() => void load(), PRE_PICK_POLL_MS);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void load();
    });
    return () => {
      clearInterval(t);
      sub?.remove();
    };
  }, [active, gone, load]);

  const toggle = React.useCallback(
    (athleteId: string) => {
      if (savingRef.current) return;
      const previous = picksRef.current;
      const next = togglePrePick(previous, athleteId);
      if (next.length === previous.length && next.every((id, i) => id === previous[i])) return;
      setPicks(next);
      void save(next, previous);
    },
    [save],
  );

  const nameOf = React.useCallback((athleteId: string) => names.current.get(athleteId) ?? "", []);
  return { sections, picks, nameOf, saving, gone, toggle };
}
