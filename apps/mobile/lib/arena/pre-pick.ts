/**
 * The pre-pick rules on the challenge-sent state (P-TKS-01 frame 1, D-15,
 * B-08): while the opponent decides, the challenger ticks up to two people;
 * the picks become the match's queue and the first is asked the moment the
 * opponent accepts. Pure: the hook (`use-pre-picks.ts`) feeds it.
 */
import type { CandidateSections, TimekeeperCandidateCard } from "@jits/shared/api/timekeeper";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

/** At most two picks while the challenge is pending (B-08, `too_many_picks`). */
export const MAX_PRE_PICKS = 2;

/** The shipped band id of "on the mat" (the candidate card's `distance_band`). */
export const ON_THE_MAT_BAND = "on_the_mat";

/**
 * The first-load ticks when the challenger has no stored picks (REVIEW-3
 * #12): RECENT timekeepers who are live now, in the server's order (most
 * recent seat first), at most two. An offline recent timekeeper is never
 * ticked; nobody from HERE NOW is ticked by default.
 */
export function defaultPrePicks(sections: Pick<CandidateSections, "recent">): string[] {
  return sections.recent.filter((c) => c.isLive).slice(0, MAX_PRE_PICKS).map((c) => c.athleteId);
}

/** A tap on a row: untick, or tick at the end while fewer than two are ticked. */
export function togglePrePick(picks: readonly string[], athleteId: string): string[] {
  if (picks.includes(athleteId)) return picks.filter((id) => id !== athleteId);
  if (picks.length >= MAX_PRE_PICKS) return [...picks];
  return [...picks, athleteId];
}

/**
 * A row's mono sublines (frame 1): where they are (`ON THE MAT` while live
 * on the mat, `OFFLINE` while not live, nothing for another live band), then
 * how often they timed for the challenger (`TIMED {n} OF YOUR MATCHES`,
 * only when n > 0). Never a rating or a distance.
 */
export function prePickSublines(card: TimekeeperCandidateCard): string[] {
  const out: string[] = [];
  if (!card.isLive) out.push(C["TKS-018"]);
  else if (card.distanceBand === ON_THE_MAT_BAND) out.push(C["TKS-013"]);
  if (card.timedForChallengerCount > 0) out.push(C["TKS-014"]({ n: String(card.timedForChallengerCount) }));
  return out;
}
