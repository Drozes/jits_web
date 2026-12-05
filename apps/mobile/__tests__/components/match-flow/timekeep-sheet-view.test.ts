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
