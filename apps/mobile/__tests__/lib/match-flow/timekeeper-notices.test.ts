/**
 * The released-timekeeper notices (P-TKS-02 frames 2b, 2c, 2d; PM-TKS-11
 * item 1): the words per kind, reason and live state, the sentence
 * derivations from the deck, and the once-per-event store.
 *
 * Source: apps/mobile/lib/match-flow/timekeeper-notices.ts
 */
let mockLive = { live: false, decided: true };
jest.mock("@/lib/arena/arena-store", () => ({
  getLiveIntent: () => mockLive,
}));

import {
  __resetTimekeeperNoticesForTests,
  awayReasonSentence,
  dismissTimekeeperNotice,
  getTimekeeperNotice,
  noticeCopy,
  nothingCountsSentence,
  noticeKey,
  noteStandbyTimekeeper,
  postTimekeeperNotice,
  requestTimekeeperStandbyRefresh,
  SEAT_ENDED_REASONS,
  splitLastSentence,
  standbyTimekeeperName,
  subscribeTimekeeperStandbyRefresh,
  swappedNotLiveBody,
  type SeatEndedReason,
} from "@/lib/match-flow/timekeeper-notices";
import { shortName } from "@/lib/match-flow/short-name";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

const DASH = String.fromCharCode(0x2014);

beforeEach(() => {
  __resetTimekeeperNoticesForTests();
  mockLive = { live: false, decided: true };
});

describe("sentence derivations (deck ids requested, SLICE-A.md)", () => {
  it("splits on the last sentence", () => {
    expect(splitLastSentence("A b. C d.")).toEqual(["A b.", "C d."]);
    expect(splitLastSentence("One sentence.")).toEqual(["", "One sentence."]);
    expect(splitLastSentence("A. B. C.")).toEqual(["A. B.", "C."]);
  });

  it("the away sentence and 'Nothing counts against you.' come out of TKS-113 word for word", () => {
    expect(awayReasonSentence()).toBe(
      "You were away from ELO RATED for more than 30 s before the start, so we asked the next person.",
    );
    expect(nothingCountsSentence()).toBe("Nothing counts against you.");
    expect(`${awayReasonSentence()} ${nothingCountsSentence()}`).toBe(C["TKS-113"]);
  });

  it("the swapped body without the live sentence is TKS-111 minus TKS-V04", () => {
    expect(swappedNotLiveBody()).toBe("The athletes went with someone else. Thanks for being up for it.");
    expect(`${swappedNotLiveBody()} ${C["TKS-V04"]}`).toBe(C["TKS-111"]);
  });
});

describe("noticeCopy: every kind, reason and live state", () => {
  const reasonLine: Record<Exclude<SeatEndedReason, "swapped">, string> = {
    away_prestart: "You were away from ELO RATED for more than 30 s before the start, so we asked the next person.",
    seat_failed: C["TKS-V06"],
    camera_denied: C["TKS-V05"],
    consent_refused: C["TKS-V07"],
  };

  it.each(Object.entries(reasonLine))("2d %s, live going in: TK-K17, the reason and TKS-V08, no Go live", (reason, line) => {
    const c = noticeCopy({ kind: "seat_ended", reason: reason as SeatEndedReason, timekeeperName: null, live: true }, shortName);
    expect(c).toEqual({ title: C["TK-K17"], body: `${line} ${C["TKS-V08"]}`, goLive: false });
    expect(c.body.endsWith("Nothing counts against you, and you're still live.")).toBe(true);
  });

  it.each(Object.entries(reasonLine))("2d %s, not live going in: TK-K17, the reason, 'Nothing counts against you.' and Go live", (reason, line) => {
    const c = noticeCopy({ kind: "seat_ended", reason: reason as SeatEndedReason, timekeeperName: null, live: false }, shortName);
    expect(c).toEqual({ title: C["TK-K17"], body: `${line} Nothing counts against you.`, goLive: true });
    expect(c.body).not.toMatch(/still live/);
  });

  it("2d away, not live: exactly TKS-113 (the drawn frame)", () => {
    expect(noticeCopy({ kind: "seat_ended", reason: "away_prestart", timekeeperName: null, live: false }, shortName).body).toBe(C["TKS-113"]);
  });

  it("2c swapped, live: TKS-110 and TKS-111, no Go live", () => {
    expect(noticeCopy({ kind: "seat_ended", reason: "swapped", timekeeperName: null, live: true }, shortName)).toEqual({
      title: "Not needed this time",
      body: C["TKS-111"],
      goLive: false,
    });
  });

  it("2c swapped, not live: no live sentence, Go live", () => {
    const c = noticeCopy({ kind: "seat_ended", reason: "swapped", timekeeperName: null, live: false }, shortName);
    expect(c).toEqual({ title: C["TKS-110"], body: swappedNotLiveBody(), goLive: true });
    expect(c.body).not.toMatch(/still live/);
  });

  it("2b standby released with no timekeeper name: TKS-N22, never an empty body (PM-TKS-88 m-7)", () => {
    const live = noticeCopy({ kind: "standby_released", reason: null, timekeeperName: null, live: true }, shortName);
    expect(live).toEqual({ title: C["TKS-V02"], body: `${C["TKS-N22"]} ${C["TKS-V04"]}`, goLive: false });
    const notLive = noticeCopy({ kind: "standby_released", reason: null, timekeeperName: null, live: false }, shortName);
    expect(notLive).toEqual({ title: C["TKS-V02"], body: C["TKS-N22"], goLive: true });
    // Negative: with a name, the named line, not TKS-N22.
    expect(noticeCopy({ kind: "standby_released", reason: null, timekeeperName: "Jorge Cruz", live: false }, shortName).body).not.toContain(C["TKS-N22"]);
  });

  it("2b standby released, live: TKS-V02, TKS-V03 with the short name, TKS-V04", () => {
    const c = noticeCopy({ kind: "standby_released", reason: null, timekeeperName: "Jorge Cruz", live: true }, shortName);
    expect(c).toEqual({ title: C["TKS-V02"], body: `${C["TKS-V03"]({ timekeeper: "J. Cruz" })} ${C["TKS-V04"]}`, goLive: false });
    expect(c.body).toBe(
      "J. Cruz is timing this one. Thanks for being up for it. You're still live, so you can be asked for the next match.",
    );
  });

  it("2b standby released, not live: no live line, Go live; without a name, TKS-N22 in place of TKS-V03", () => {
    expect(noticeCopy({ kind: "standby_released", reason: null, timekeeperName: "Jorge Cruz", live: false }, shortName)).toEqual({
      title: "Not needed this time.",
      body: C["TKS-V03"]({ timekeeper: "J. Cruz" }),
      goLive: true,
    });
    expect(noticeCopy({ kind: "standby_released", reason: null, timekeeperName: null, live: false }, shortName)).toEqual({
      title: C["TKS-V02"],
      body: C["TKS-N22"],
      goLive: true,
    });
  });

  it("no notice string carries a rating, a weight, a dash or an exclamation mark", () => {
    for (const live of [true, false]) {
      for (const reason of SEAT_ENDED_REASONS) {
        const c = noticeCopy({ kind: "seat_ended", reason, timekeeperName: null, live }, shortName);
        const text = `${c.title} ${c.body}`;
        expect(text.includes(DASH)).toBe(false);
        expect(text).not.toMatch(/!|ELO \d|\d+(\.\d)? ?LBS/i);
      }
    }
  });
});

describe("the store: once per event", () => {
  it("posts a notice with the live intent at that moment", () => {
    mockLive = { live: true, decided: true };
    expect(postTimekeeperNotice({ kind: "seat_ended", matchId: "m-1", reason: "swapped" })).toBe(true);
    expect(getTimekeeperNotice()).toMatchObject({ kind: "seat_ended", matchId: "m-1", reason: "swapped", live: true });
    // The live intent read later does not change a notice already built.
    mockLive = { live: false, decided: true };
    expect(getTimekeeperNotice()?.live).toBe(true);
  });

  it("ignores a repeat of the same event (the push and Home's read), even after a dismissal", () => {
    postTimekeeperNotice({ kind: "seat_ended", matchId: "m-1", reason: "away_prestart" });
    const key = noticeKey({ kind: "seat_ended", matchId: "m-1", reason: "away_prestart" });
    expect(postTimekeeperNotice({ kind: "seat_ended", matchId: "m-1", reason: "away_prestart" })).toBe(false);
    dismissTimekeeperNotice(key);
    expect(getTimekeeperNotice()).toBeNull();
    expect(postTimekeeperNotice({ kind: "seat_ended", matchId: "m-1", reason: "away_prestart" })).toBe(false);
    expect(getTimekeeperNotice()).toBeNull();
  });

  it("refuses a seat end without a known reason, and an empty match id", () => {
    expect(postTimekeeperNotice({ kind: "seat_ended", matchId: "m-1", reason: null })).toBe(false);
    expect(postTimekeeperNotice({ kind: "seat_ended", matchId: "m-1", reason: "left_prestart" as SeatEndedReason })).toBe(false);
    expect(postTimekeeperNotice({ kind: "standby_released", matchId: "" })).toBe(false);
    expect(getTimekeeperNotice()).toBeNull();
  });

  it("a newer event replaces the shown one; dismissing an old key changes nothing", () => {
    postTimekeeperNotice({ kind: "standby_released", matchId: "m-1", timekeeperName: "Jorge Cruz" });
    postTimekeeperNotice({ kind: "seat_ended", matchId: "m-2", reason: "seat_failed" });
    dismissTimekeeperNotice(noticeKey({ kind: "standby_released", matchId: "m-1" }));
    expect(getTimekeeperNotice()?.matchId).toBe("m-2");
  });

  it("remembers the standby timekeeper's name per match, and relays standby refresh requests", () => {
    noteStandbyTimekeeper("m-1", " Jorge Cruz ");
    expect(standbyTimekeeperName("m-1")).toBe("Jorge Cruz");
    expect(standbyTimekeeperName("m-2")).toBeNull();
    const cb = jest.fn();
    const off = subscribeTimekeeperStandbyRefresh(cb);
    requestTimekeeperStandbyRefresh();
    off();
    requestTimekeeperStandbyRefresh();
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
