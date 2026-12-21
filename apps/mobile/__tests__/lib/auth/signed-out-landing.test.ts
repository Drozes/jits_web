/**
 * One sign-out lands on Welcome once (jits-643p.17 review N1): the tab guard
 * beneath a pushed screen and the screen itself both replace to the
 * signed-out landing; the second Welcome replace for the same sign-out is
 * skipped. Login always replaces (flag off is exactly as before, PM4).
 *
 * Source: apps/mobile/lib/auth/signed-out-landing.ts
 */
import {
  __resetSignedOutLandingForTests,
  replaceToSignedOutLanding,
  signedOutLandingMark,
} from "@/lib/auth/signed-out-landing";

beforeEach(() => __resetSignedOutLandingForTests());

const WELCOME = "/onboarding/welcome" as const;

it("two callers marked before the same sign-out: only the first Welcome replace runs", () => {
  const guard = { replace: jest.fn() };
  const screen = { replace: jest.fn() };
  const guardMark = signedOutLandingMark();
  const screenMark = signedOutLandingMark();
  expect(replaceToSignedOutLanding(guard, WELCOME, guardMark)).toBe(true);
  expect(replaceToSignedOutLanding(screen, WELCOME, screenMark)).toBe(false);
  expect(guard.replace).toHaveBeenCalledWith(WELCOME);
  expect(screen.replace).not.toHaveBeenCalled();
});

it("Login is never skipped", () => {
  const a = { replace: jest.fn() };
  const b = { replace: jest.fn() };
  const mark = signedOutLandingMark();
  expect(replaceToSignedOutLanding(a, "/login", mark)).toBe(true);
  expect(replaceToSignedOutLanding(b, "/login", mark)).toBe(true);
  expect(b.replace).toHaveBeenCalledWith("/login");
});

it("a caller marked after the last Welcome replace (a later sign-out) always navigates", () => {
  const first = { replace: jest.fn() };
  replaceToSignedOutLanding(first, WELCOME, signedOutLandingMark());
  const later = { replace: jest.fn() };
  expect(replaceToSignedOutLanding(later, WELCOME, signedOutLandingMark())).toBe(true);
  expect(later.replace).toHaveBeenCalledWith(WELCOME);
});
