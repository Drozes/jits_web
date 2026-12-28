import { mayOfferInvite } from "@/lib/dashboard/invite-offer";

const cards = (over: object = {}) =>
  ({ offerPractice: false, activeMatch: null, timekeepingMatch: null, ...over }) as Parameters<typeof mayOfferInvite>[0];

it("offers an invite only with no practice offer, resume prompt or timekeeping", () => {
  expect(mayOfferInvite(cards())).toBe(true);
  expect(mayOfferInvite(cards({ offerPractice: true }))).toBe(false);
  expect(mayOfferInvite(cards({ activeMatch: { id: "m" } }))).toBe(false);
  expect(mayOfferInvite(cards({ timekeepingMatch: { matchId: "m" } }))).toBe(false);
});
