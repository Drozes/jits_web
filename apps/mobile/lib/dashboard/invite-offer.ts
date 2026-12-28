/**
 * When Home may offer an invite, shared by the classic Home's card and the new
 * Home's strip button (specs/home-feed 5.1, 5.2). The `invites_enabled` flag
 * is checked where each one is drawn (`useInvitesEnabled`).
 */
import type { HomeCards } from "@/lib/dashboard/use-home-cards";

/** `from=home` is the invite screen's analytics source. */
export const HOME_INVITE_HREF = "/invite?from=home";

/** Never beside a practice offer or a resume prompt. */
export function mayOfferInvite(
  cards: Pick<HomeCards, "offerPractice" | "activeMatch" | "timekeepingMatch">,
): boolean {
  return !cards.offerPractice && !cards.activeMatch && !cards.timekeepingMatch;
}
