import * as React from "react";

/**
 * STUB by Foundation (CONTRACT.md part 2 section 6.8), owned by slice E from
 * the commit that added it: the one slot slice D gives slice E on the
 * verdict for the share block (P-TKS-08). Slice D mounts it once, where the
 * shipped highlight note sits, and passes the shipped note and the "Share
 * match" row as `shipped`. Stub: renders `shipped` unchanged.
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
