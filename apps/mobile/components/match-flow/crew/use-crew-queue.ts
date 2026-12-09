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
import { SHIPPED_COPY, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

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
  /** Add every pick to the queue, in tick order; past a refusal about one person, on to the next. */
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

type AddReply = { ok: boolean; error?: { code: string; busyAs?: "timekeeper" | "competitor" } };

/**
 * Refusals about one person, not the match (`add_timekeeper_to_queue`,
 * CONTRACT part 1 2.3): busy, unavailable, an athlete of this match, already
 * queued or already asked. "Ask" goes on to the next pick past one of these
 * (holistic review MINOR-5). Anything else ends the press there: the match
 * moved on (`MATCH_NOT_PENDING`, `NOT_TIMEKEEPER_MODE`), the queue has no
 * room (`QUEUE_FULL`, `QUEUE_ADDER_LIMIT`), or a failure.
 */
const PER_PERSON: ReadonlySet<string> = new Set([
  "TIMEKEEPER_BUSY",
  "TIMEKEEPER_UNAVAILABLE",
  "TIMEKEEPER_IS_COMPETITOR",
  "ALREADY_QUEUED",
  "ALREADY_ASKED",
]);

/**
 * Per-person refusals the screen explains, so their tick goes: busy (the
 * deck's busy words, TK-P8 or TK-P9 by `busyAs`; the lists leave a busy
 * person out, so a kept tick could not be unticked), and already queued or
 * asked (the re-read draws that person's queue row: QUEUED, SAID NO, NO
 * ANSWER). The others (unavailable: a block, an inactive account or a bot;
 * a competitor) have no words in the deck, so their tick stays and the
 * primary still names them: a refused pick never vanishes without a trace.
 */
const EXPLAINED: ReadonlySet<string> = new Set(["TIMEKEEPER_BUSY", "ALREADY_QUEUED", "ALREADY_ASKED"]);

interface AddOutcome {
  /** What the press reports: the reply that ended it, else the first refusal, else ok. */
  last: AddReply;
  /** The picks that stay ticked. */
  keep: Pick[];
  /** The first busy refusal's `busyAs` (TK-P8 or TK-P9); null with none. */
  busy: "timekeeper" | "competitor" | null;
}

/** The picks added one at a time, in tick order (one `add_timekeeper_to_queue` each). */
async function addInOrder(matchId: string, list: readonly Pick[]): Promise<AddOutcome> {
  const keep: Pick[] = [];
  let refused: AddReply | null = null;
  let busy: AddOutcome["busy"] = null;
  for (const p of list) {
    const res: AddReply = await addTimekeeperToQueue(supabase, matchId, p.athleteId);
    if (res.ok) continue;
    const code = res.error?.code ?? "";
    if (!PER_PERSON.has(code)) return { last: res, keep, busy };
    refused ??= res;
    if (code === "TIMEKEEPER_BUSY") busy ??= res.error?.busyAs ?? "timekeeper";
    if (!EXPLAINED.has(code)) keep.push(p);
  }
  return { last: refused ?? { ok: true }, keep, busy };
}

/**
 * The finder's writes (P-TKS-01): the picks and their Ask or Add
 * (`add_timekeeper_to_queue`, one call per pick in order), "Ask again",
 * "Ask someone else instead", and the 0:00 card's two choices. A refusal
 * (queue full, already queued, the match moved on) re-reads the state,
 * which is the truth and says what happened in its rows; Ask goes on past
 * a refusal about one person to the next pick (`PER_PERSON`); a press that got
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
    void run("add", async () => {
      const out = await within(addInOrder(matchId, list));
      if (!("keep" in out)) {
        // No reply: whatever landed is in the state now; the picks start over.
        setPicks([]);
        return out;
      }
      // Whatever landed is in the state now; a refused pick the screen cannot explain stays ticked.
      setPicks(out.keep);
      if (out.busy) toast.info(C[out.busy === "competitor" ? "TK-P9" : "TK-P8"]);
      return out.last;
    });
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
