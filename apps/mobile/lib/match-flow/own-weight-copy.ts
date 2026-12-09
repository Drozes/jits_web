import { TIMEKEEPER_COPY, type TimekeeperCopyId } from "./timekeeper-copy";

/**
 * The own-weight face-off's words that have no `TKS-*` id of their own
 * (timekeeper mode, simplified; slice B). Two kinds, both written down here
 * once so no component carries a literal:
 *
 *  1. Shipped two-athlete strings the deck marks UNCHANGED_SHIPPED (no id:
 *     the deck's `source` names the shipped file). The own-weight face-off
 *     reuses them word for word; each is pinned to its shipped source by
 *     `own-weight-copy.test.ts`, so the two copies cannot drift. The shipped
 *     files keep their own literals (the golden and the harness pin them).
 *  2. Deck items Foundation's generated module does not carry yet
 *     (PM-TKS-47, deck variants 23 and 24, added to `COPY-DECK.json` after
 *     the deck commit). They are read by id from `TIMEKEEPER_COPY` once the
 *     module is regenerated (a written request in `tks-handoff/SLICE-B.md`);
 *     until then the board's own sentence for the drawn case stands in.
 */

/** Shipped strings of the two-athlete face-off (`components/match-flow/faceoff/faceoff-body.tsx`). */
export const OWN_WEIGHT_SHIPPED = {
  /** TA-S19, `faceoff-body.tsx:169`: the status before my ready. */
  bothTapReady: "Match starts when you both tap ready",
  /** TA-S24, `faceoff-body.tsx:175`. */
  bothReady: "BOTH READY",
  /** TA-S14, `faceoff-body.tsx:193`: the opponent's filming choice (`OPP` upper-cased short name; null: not heard yet). */
  recordingChoice: (OPP: string, on: boolean | null) =>
    on == null ? `${OPP} · CHOOSING` : on ? `${OPP} RECORDING` : `${OPP} NOT RECORDING`,
  /** TA-S15, `faceoff-body.tsx:225`. */
  nobodyRecording: "No one is recording this match",
  /** TA-S07, `faceoff-body.tsx:61-62`: the gap strip's parts. */
  lbsApart: (d: string) => `${d} LBS APART`,
  sameDivision: "SAME DIVISION",
  divisionsApart: (n: number) => `${n} ${n > 1 ? "DIVISIONS" : "DIVISION"} APART`,
  /** S044, the unit beside a weight field (`faceoff-top.tsx:41`). */
  lbs: "LBS",
  /** S212, `components/match-flow/steps/result-waiting.tsx:50`. */
  matchOver: "MATCH OVER",
  /** S218, `components/match-flow/fight/fight-ui.tsx:215` (RatingBlock label). */
  rating: "RATING",
} as const;

/** A deck line by id (a typed id, so a mistyped one does not compile), with the values it takes. */
export interface DeckLine {
  id: TimekeeperCopyId;
  params: Record<string, string>;
}

type LineFn = (p: Record<string, string>) => string;

/**
 * The words of a deck line, from its `TIMEKEEPER_COPY` entry. The PM-TKS-47
 * fallback for TKS-V23 and TKS-V24 is gone: the generated module carries both
 * (PM-TKS-88 m-5).
 */
export function deckText(line: DeckLine): string {
  const entry = (TIMEKEEPER_COPY as unknown as Record<string, LineFn | string | undefined>)[line.id];
  if (typeof entry === "function") return entry(line.params);
  return typeof entry === "string" ? entry : "";
}
