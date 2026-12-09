/**
 * The asked person's sheet, pure rules (P-TKS-02 frames 1 and 2): which
 * frame (consent block or plain Accept), when Decline asks first, and the
 * match length tag. Exhaustive tables, each with the case where the rule
 * must NOT apply.
 */
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));

import {
  DECLINE_CONFIRM_WINDOW_MS,
  declineNeedsConfirm,
  matchMinutesLabel,
  sheetConsentShown,
  sheetNeedsConsent,
} from "@/components/match-flow/crew/use-timekeep-sheet";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

describe("sheetNeedsConsent: frame 1 or frame 2", () => {
  it.each([
    [true, false, false, "consent current, no refusal: frame 2 (plain Accept)"],
    [false, false, true, "consent not current: frame 1"],
    [true, true, true, "current per the read, but the accept came back consent_required: frame 1"],
    [false, true, true, "not current and refused: frame 1"],
  ])("current %s, refused %s -> %s (%s)", (consentCurrent, refused, expected) => {
    expect(sheetNeedsConsent({ consentCurrent }, refused)).toBe(expected);
  });
});

describe("sheetConsentShown: decided when the request shows, held while the sheet is open (PM-TKS-91 m-11)", () => {
  it.each<[boolean | null, boolean, boolean, boolean, string]>([
    [null, true, false, false, "first read, consent current: frame 2"],
    [null, false, false, true, "first read, consent not current: frame 1"],
    [true, true, false, true, "opened on frame 1, a later read says current (consent given elsewhere): the block stays"],
    [false, false, false, false, "opened on frame 2, a later read says not current (withdrawn, a new version): no block mounts"],
    [false, true, true, true, "opened on frame 2, an Accept came back consent_required: the block comes as the tap's answer"],
    [true, true, true, true, "opened on frame 1 and refused: frame 1"],
  ])("at open %p, current now %s, refused %s -> %s (%s)", (atOpen, consentCurrent, refused, expected) => {
    expect(sheetConsentShown(atOpen, { consentCurrent }, refused)).toBe(expected);
  });

  it("negative: the read-by-read rule would flip on those later reads, which is what mounted or unmounted the block", () => {
    expect(sheetNeedsConsent({ consentCurrent: true }, false)).not.toBe(sheetConsentShown(true, { consentCurrent: true }, false));
    expect(sheetNeedsConsent({ consentCurrent: false }, false)).not.toBe(sheetConsentShown(false, { consentCurrent: false }, false));
  });
});

describe("declineNeedsConfirm: the 2 s anti mis-tap window", () => {
  const shown = 1_000_000;
  it.each([
    [shown, shown, true],
    [shown, shown + 1, true],
    [shown, shown + DECLINE_CONFIRM_WINDOW_MS - 1, true],
    [shown, shown + DECLINE_CONFIRM_WINDOW_MS, false],
    [shown, shown + 60_000, false],
  ])("shown at %i, tapped at %i -> %s", (shownAt, now, expected) => {
    expect(declineNeedsConfirm(shownAt, now)).toBe(expected);
  });

  it("never before the request has shown", () => {
    expect(declineNeedsConfirm(null, shown)).toBe(false);
  });

  it("the window is 2 s", () => {
    expect(DECLINE_CONFIRM_WINDOW_MS).toBe(2_000);
  });
});

describe("matchMinutesLabel: TKS-100", () => {
  it.each([
    [360, "6"],
    [300, "5"],
    [330, "6"],
    [60, "1"],
    [20, "1"],
    [600, "10"],
  ])("%i s -> %s MIN MATCH", (seconds, n) => {
    expect(matchMinutesLabel(seconds)).toBe(C["TKS-100"]({ n }));
  });

  it.each([null, 0, -60, Number.NaN])("no length tag for %p", (seconds) => {
    expect(matchMinutesLabel(seconds as number | null)).toBeNull();
  });
});
