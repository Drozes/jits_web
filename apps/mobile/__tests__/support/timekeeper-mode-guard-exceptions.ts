/**
 * The recorded exceptions of `timekeeper-mode-guard.test.ts` (CONTRACT.md
 * part 2 section 4, guard item 3). Owned by slice B, so B removes an entry in
 * the same commit that removes the read, without editing Foundation's guard.
 * The guard's self-pruning check still fails while an entry has no read
 * left. Kept under `__tests__/support/` because Jest runs every other file
 * under `__tests__/` as a suite.
 */

/**
 * M-R1, the mode's sub-flag (`tk_weight_check_required`): `use-merged-ready.ts`
 * reads it for display only (TK-F2, TK-F3; M3 review round 2). It leaves with
 * slice B's own-weight face-off, and the read with it.
 */
export const SUB_FLAG_EXCEPTIONS: readonly string[] = ["lib/match-flow/use-merged-ready.ts"];
