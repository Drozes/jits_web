import * as React from "react";

/**
 * The one slot slice D gives slice E on the verdict for the share block
 * (CONTRACT.md part 2 section 6.8, P-TKS-08; created as a Foundation stub,
 * owned by slice E). Slice D mounts it once, where the shipped highlight note
 * sits, and passes the shipped note and the "Share match" row as `shipped`.
 * Slice E's body: `shipped` unchanged for every outcome. The winner's payoff
 * is the reel push and the viewer's arrival bar, and the loser keeps the
 * shipped Share and Save in the viewer (C9), so the verdict adds no control of
 * its own; this file must stay free of the share module (the guard's 3b).
 */
export interface VerdictShareBlockProps {
  matchId: string;
  outcome: "win" | "loss" | "draw" | null;
  /** The athlete who won: the reel push and the arrival share bar are the winner's (P-TKS-08). */
  isWinner: boolean;
  /** The verdict's shipped highlight note and "Share match" row, which the block wraps or replaces. */
  shipped: React.ReactNode;
}

export function VerdictShareBlock({ shipped }: VerdictShareBlockProps): React.ReactElement | null {
  return <>{shipped}</>;
}
