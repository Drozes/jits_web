import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { toast } from "@/components/ui/toast";
import {
  addTimekeeperToQueue,
  cancelTimekeeperSearch,
  extendTimekeeperSearch,
  swapMatchTimekeeper,
} from "@jits/shared/api/timekeeper";
import { useSendCeiling } from "@/lib/match-flow/send-timing";
import { SHIPPED_COPY } from "@/lib/match-flow/timekeeper-copy";

/** One person the athlete ticked on the finder, in tick order. */
export interface Pick {
  athleteId: string;
  displayName: string;
}

/** Which press is in flight (every press goes busy at once and is bounded by `SEND_CEILING_MS`). */
export type CrewPress = "add" | "ask_again" | "swap" | "extend" | "cancel" | null;

interface Params {
  matchId: string;
  /** Re-read the match and the state now (a press landed or was refused). */
  onChanged: () => void;
}

export interface CrewQueue {
  picks: Pick[];
  /** Tick or untick a person; ticking past `limit` does nothing. */
  toggle: (p: Pick, limit: number) => void;
  /** Add every pick to the queue, in tick order; stops at the first refusal. */
  addPicks: () => void;
  /** "Ask again" on a NO ANSWER row (B-49). */
  askAgain: (athleteId: string) => void;
  /** "Ask someone else instead" (B-11). */
  swap: () => void;
  /** "Keep looking (+5:00)" (B-12). */
  extend: () => void;
  /** "Cancel match" on the 0:00 card: cancels as `no_timekeeper`. */
  cancelSearch: () => void;
  pressing: CrewPress;
  /** The row whose "Ask again" is in flight. */
  askingAgain: string | null;
}

/** A refusal that only means the screen was behind (the state is re-read; nothing to say). */
const isRefusal = (r: { ok: boolean; error?: { code: string } }) => !r.ok && r.error?.code !== "UNKNOWN";

/**
 * The finder's writes (P-TKS-01): the picks and their Ask or Add
 * (`add_timekeeper_to_queue`, one call per pick in order), "Ask again",
 * "Ask someone else instead", and the 0:00 card's two choices. A refusal
 * (queue full, already queued, the match moved on) re-reads the state,
 * which is the truth and says what happened in its rows; a press that got
 * no reply within the ceiling says "Check your connection and try again."
 * Never a DomainError message (M-R4).
 */
export function useCrewQueue({ matchId, onChanged }: Params): CrewQueue {
  const { within } = useSendCeiling();
  const [picks, setPicks] = React.useState<Pick[]>([]);
  const [pressing, setPressing] = React.useState<CrewPress>(null);
  const [askingAgain, setAskingAgain] = React.useState<string | null>(null);
  const busy = React.useRef(false);
  const changed = React.useRef(onChanged);
  changed.current = onChanged;

  const toggle = React.useCallback((p: Pick, limit: number) => {
    setPicks((prev) => {
      if (prev.some((x) => x.athleteId === p.athleteId)) return prev.filter((x) => x.athleteId !== p.athleteId);
      return prev.length >= limit ? prev : [...prev, p];
    });
  }, []);

  /** Run one press: busy at once, one at a time, bounded; a refusal re-reads, no reply says so. */
  const run = React.useCallback(
    async (kind: Exclude<CrewPress, null>, work: () => Promise<{ ok: boolean; error?: { code: string } }>) => {
      if (busy.current) return false;
      busy.current = true;
      setPressing(kind);
      try {
        const res = await work();
        if (!res.ok && !isRefusal(res)) toast.error(SHIPPED_COPY.checkConnection);
        changed.current();
        return res.ok;
      } finally {
        busy.current = false;
        setPressing(null);
      }
    },
    [],
  );

  const addPicks = React.useCallback(() => {
    const list = picks;
    if (list.length === 0) return;
    // One ceiling for the whole press (review A r1 m-7): a second add that lands late is
    // refused or kept consistent by the server, and the state read shows it.
    void run("add", () =>
      within(
        (async () => {
          let last: { ok: boolean; error?: { code: string } } = { ok: true };
          for (const p of list) {
            last = await addTimekeeperToQueue(supabase, matchId, p.athleteId);
            if (!last.ok) break;
          }
          return last;
        })(),
      ).finally(() => {
        // Whatever landed is in the state now; the picks start over.
        setPicks([]);
      }),
    );
  }, [picks, run, within, matchId]);

  const askAgain = React.useCallback(
    (athleteId: string) => {
      setAskingAgain(athleteId);
      void run("ask_again", () => within(addTimekeeperToQueue(supabase, matchId, athleteId))).finally(() => setAskingAgain(null));
    },
    [run, within, matchId],
  );

  const swap = React.useCallback(() => void run("swap", () => within(swapMatchTimekeeper(supabase, matchId))), [run, within, matchId]);
  const extend = React.useCallback(() => void run("extend", () => within(extendTimekeeperSearch(supabase, matchId))), [run, within, matchId]);
  const cancelSearch = React.useCallback(
    () => void run("cancel", () => within(cancelTimekeeperSearch(supabase, matchId))),
    [run, within, matchId],
  );

  return { picks, toggle, addPicks, askAgain, swap, extend, cancelSearch, pressing, askingAgain };
}
