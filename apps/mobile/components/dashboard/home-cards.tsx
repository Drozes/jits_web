/**
 * Home's cards in two groups, so today's Home can keep its carousel between
 * them. Each group returns a fragment: the parent's gap spaces them.
 */
import { HomeResumeCards } from "@/components/dashboard/home-resume-cards";
import { PhotoNudgeCard } from "@/components/dashboard/photo-nudge-card";
import { PracticeOfferCard } from "@/components/dashboard/practice-offer-card";
import { TimekeeperBanners } from "@/components/dashboard/timekeeper-banners";
import { InviteHomeCard } from "@/components/invite/invite-home-card";
import { mayOfferInvite } from "@/lib/dashboard/invite-offer";
import type { HomeCards } from "@/lib/dashboard/use-home-cards";

/** What needs the athlete now: timekeeping, a match to resume, the photo nudge. */
export function HomeAlerts({ cards }: { cards: HomeCards }) {
  return (
    <>
      {/* A match the app lost comes first and takes Home's one red CTA
          (spec matches-tab PM7); one this athlete timekeeps sits below. */}
      {/* Timekeeper mode, the asked person (P-TKS-02 frames 2b to 4):
          standby, a request to reopen, a released or ended seat. */}
      <TimekeeperBanners athleteId={cards.athlete.id} refreshKey={cards.matchExits} />
      <HomeResumeCards activeMatch={cards.activeMatch} timekeepingMatch={cards.timekeepingMatch} />

      {/* One-time photo nudge after a first ranked match (PFA M-2). It
          holds Home's red CTA, so never beside the practice offer, Resume
          or a timekeeping card. Above the Highlights rail (SHIP AV-4-4). */}
      {cards.photoNudge.visible && !cards.offerPractice ? (
        <PhotoNudgeCard athlete={cards.athlete} matchCount={cards.nudgeMatches} onDismiss={cards.photoNudge.dismiss} />
      ) : null}
    </>
  );
}

/**
 * The one-time practice offer, else the invite card. The new Home passes
 * `inviteCard={false}`: its invite sits in the "On the mat now" strip.
 */
export function HomeOffers({ cards, inviteCard = true }: { cards: HomeCards; inviteCard?: boolean }) {
  return (
    <>
      {/* One-time practice offer for a brand-new athlete. While it shows
          it holds Home's red CTA. */}
      {cards.offerPractice ? <PracticeOfferCard onDismiss={cards.dismissPractice} /> : null}
      {/* Invite fallback (jr_be spec 016): never beside a practice offer or a resume prompt. */}
      {inviteCard && mayOfferInvite(cards) ? <InviteHomeCard /> : null}
    </>
  );
}
