/**
 * The rules of the timekeeper's result form (board P-TKS-07 frames 1 to 3),
 * pure so each is table-tested on its own (`result-tk-rules.test.ts`). The
 * form itself is `c:steps/result-form-tk.tsx`; the two-athlete (claim) form
 * does not read this module.
 */
import type { SubmissionType } from "@jits/shared/types/submission-type";
import { OTHER_SUBMISSION_CODE } from "./filter-submissions";
import type { ResultOutcome } from "./use-result-form";
import { SHIPPED_COPY, TIMEKEEPER_COPY as C } from "./timekeeper-copy";

/**
 * The eight one-tap finishes of frame 1, in the board's order (two columns,
 * left to right, top to bottom). Codes are the catalogue's
 * (`submission_types.code`, jr_be `20260214015713_match_resolution.sql`); the
 * names on screen are always the catalogue's `display_name` (DATA).
 */
export const TK_COMMON_FINISH_CODES = [
  "rear_naked_choke",
  "armbar",
  "triangle_choke",
  "guillotine",
  "kimura",
  "heel_hook",
  "americana",
  "ezekiel_choke",
] as const;

/**
 * The chips: the board's eight in its order, skipping a code the catalogue
 * lacks and filling up from the catalogue (never the catch-all Other, which
 * lives behind Other finish).
 */
export function tkCommonFinishes(types: readonly SubmissionType[], count = 8): SubmissionType[] {
  const byCode = new Map(types.map((t) => [t.code, t]));
  const picked = TK_COMMON_FINISH_CODES.flatMap((c) => (byCode.has(c) ? [byCode.get(c)!] : []));
  for (const t of types) {
    if (picked.length >= count) break;
    if (t.code !== OTHER_SUBMISSION_CODE && !picked.includes(t)) picked.push(t);
  }
  return picked.slice(0, count);
}

/**
 * Time ran out: the clock the match ended on reached the match length. The
 * server clamps the final clock to the duration (`end_match_clock`, and its
 * own end at full time; `l:timekeeper-actions.ts` `endClockAsTimekeeper`), and
 * this phone's own reading is clamped the same way (`clampFinishSeconds`), so
 * full time reads as exactly the duration. No clock, or no length, is not time up.
 */
export function isTimeUp(endedAtSeconds: number | null | undefined, durationSeconds: number): boolean {
  if (endedAtSeconds == null || !Number.isFinite(endedAtSeconds)) return false;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return false;
  return endedAtSeconds >= durationSeconds;
}

/** Which tile: an athlete's, or Draw. */
export type OutcomeTileKind = "athlete" | "draw";

/**
 * The line under a tile's name (frames 1 and 2, C7): the chosen tile reads
 * WINNER (Draw included, as frame 2 draws it); an athlete's other tile reads
 * SELECT IF WON, and Draw, unchosen, NO WINNER.
 */
export function outcomeTileTag(kind: OutcomeTileKind, selected: boolean): string {
  if (selected) return SHIPPED_COPY.winner;
  return kind === "athlete" ? C["TKS-256"] : C["TKS-258"];
}

export interface RecordLabelInput {
  outcome: ResultOutcome | null;
  /** The chosen winner's short name, when one is chosen. */
  winnerName: string | null;
  /** The chosen finish's catalogue name, when one is chosen. */
  finishName: string | null;
}

/**
 * The one primary names the outcome (M-9): "Record {name} win by {finish}"
 * once a winner and a finish are chosen, "Record draw" for a draw, and
 * otherwise `pending` (the shipped "Record result"; the button is off then).
 */
export function recordButtonLabel({ outcome, winnerName, finishName }: RecordLabelInput, pending: string): string {
  if (outcome === "draw") return C["TKS-278"];
  if (outcome === "submission" && winnerName && finishName) return C["TKS-272"]({ name: winnerName, finish: finishName });
  return pending;
}

/** The finish groups of frame 3, in order: the catalogue's `submission_types.category` values. */
export const FINISH_GROUPS = [
  { category: "choke", title: C["TKS-281"] },
  { category: "joint_lock", title: C["TKS-286"] },
  { category: "leg_lock", title: C["TKS-291"] },
  { category: "other", title: C["TKS-296"] },
] as const;

export interface FinishGroup {
  category: (typeof FINISH_GROUPS)[number]["category"];
  title: string;
  types: SubmissionType[];
}

/**
 * The catalogue as frame 3 groups it: CHOKES, JOINT LOCKS, LEG LOCKS, OTHER,
 * each in `sort_order` (the catch-all Other is seeded last, 900). A category
 * the four do not name joins OTHER; an empty group (after a search) is left out.
 */
export function groupFinishes(types: readonly SubmissionType[]): FinishGroup[] {
  const known = new Set<string>(FINISH_GROUPS.map((g) => g.category));
  return FINISH_GROUPS.map((g) => ({
    category: g.category,
    title: g.title,
    types: types
      .filter((t) => (known.has(t.category) ? t.category === g.category : g.category === "other"))
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order),
  })).filter((g) => g.types.length > 0);
}
