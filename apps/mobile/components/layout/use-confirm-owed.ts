/**
 * Whether the header chip's `▪ CONFIRM` segment is true for the athlete's
 * open match (D-8; CONTRACT.md part 2 sections 4 and 5).
 *
 * `useMatchToConfirm()` reports any `in_progress` match of the athlete
 * (`lib/match-flow/active-match-store.ts`, `isResultToConfirm`); it knows no
 * match mode. In a two-athlete match (legacy or own-weight) that is a result
 * the athlete confirms, as shipped. In a timekeeper-mode match it is not:
 * the athletes have no confirm step (D-8, `caps.canConfirm` false), the
 * timekeeper records and the result counts at once, so CONFIRM would tell
 * them to do something that does not exist. This hook reads the mode once
 * per match through `getTimekeeperMatchState` (null data: a legacy match;
 * `mode`: "timekeeper" or "two_athlete"), never the match row's mode key
 * itself (M-R1), and caches it for the process: a match's mode never
 * changes.
 *
 * - No match: false.
 * - Mode known: true for a two-athlete match, false for timekeeper mode.
 * - Unread: false, so a timekeeper-mode athlete never sees a CONFIRM flash
 *   before the read lands (a two-athlete CONFIRM appears one read later than
 *   shipped, then instantly from the cache).
 * - Failed or thrown read (offline, a backend without the RPC): true, the
 *   shipped behaviour; not cached, so the next mount reads again.
 */
import { useEffect, useState } from "react";
import { getTimekeeperMatchState, type TimekeeperStateMode } from "@jits/shared/api/timekeeper";
import { supabase } from "@/lib/supabase/client";

const modes = new Map<string, TimekeeperStateMode>();

type Read = { matchId: string; mode: TimekeeperStateMode | "failed" };

/** Whether CONFIRM is true for `mode` (null: unread). */
export function confirmAppliesTo(mode: TimekeeperStateMode | "failed" | null): boolean {
  return mode === "two_athlete" || mode === "failed";
}

export function useConfirmOwed(matchId: string | null): boolean {
  const [read, setRead] = useState<Read | null>(null);
  const cached = matchId ? modes.get(matchId) : undefined;

  useEffect(() => {
    if (!matchId || modes.has(matchId)) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => getTimekeeperMatchState(supabase, matchId))
      .then(
        (res) => {
          if (!res.ok) {
            if (!cancelled) setRead({ matchId, mode: "failed" });
            return;
          }
          const mode: TimekeeperStateMode = res.data?.mode ?? "two_athlete";
          modes.set(matchId, mode);
          if (!cancelled) setRead({ matchId, mode });
        },
        () => {
          if (!cancelled) setRead({ matchId, mode: "failed" });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  if (!matchId) return false;
  if (cached) return confirmAppliesTo(cached);
  return confirmAppliesTo(read && read.matchId === matchId ? read.mode : null);
}

/** Test-only: forget every cached mode. */
export function __resetConfirmModesForTests(): void {
  modes.clear();
}
