/**
 * The closed error kinds and payloads of the signup step events
 * (jits-643p.24, specs/signup-gk section 10): only the step, its index and a
 * kind are ever sent.
 *
 * Source: apps/mobile/lib/onboarding/step-analytics.ts
 */
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a) }));

import { stepErrorKind, trackStepCompleted, trackStepError } from "@/lib/onboarding/step-analytics";

beforeEach(() => mockTrack.mockReset());

describe("stepErrorKind", () => {
  it("nothing to look at is a network failure", () => {
    expect(stepErrorKind(null)).toBe("network");
    expect(stepErrorKind(undefined)).toBe("network");
  });

  it.each(["GYM_NAME_INVALID", "GYM_NAME_BLOCKED", "CITY_REQUIRED", "GYM_EXISTS", "TOO_MANY_UNLISTED_GYMS", "INVALID_INSTAGRAM_HANDLE"])(
    "the refusal code %s is validation",
    (code) => expect(stepErrorKind({ code })).toBe("validation"),
  );

  it("a data or integrity SQLSTATE is validation", () => {
    expect(stepErrorKind({ code: "UNKNOWN", raw: { code: "23514" } })).toBe("validation");
    expect(stepErrorKind({ code: "UNKNOWN", raw: { code: "22P02" } })).toBe("validation");
  });

  it("a PostgREST error without a SQLSTATE is network (a failed fetch)", () => {
    expect(stepErrorKind({ code: "UNKNOWN", raw: { code: "" } })).toBe("network");
    expect(stepErrorKind({ raw: { code: null } })).toBe("network");
  });

  it("anything else is server", () => {
    expect(stepErrorKind({ code: "UNKNOWN" })).toBe("server");
    expect(stepErrorKind({ code: "RLS_VIOLATION", raw: { code: "42501" } })).toBe("server");
    expect(stepErrorKind({ code: "UNKNOWN", raw: { code: "P0001" } })).toBe("server");
  });
});

it("trackStepCompleted sends the step and its progress index", () => {
  trackStepCompleted("about");
  trackStepCompleted("game");
  trackStepCompleted("train");
  expect(mockTrack.mock.calls).toEqual([
    ["onboarding_step_completed", { step: "about", step_index: 2 }],
    ["onboarding_step_completed", { step: "game", step_index: 3 }],
    ["onboarding_step_completed", { step: "train", step_index: 4 }],
  ]);
});

it("trackStepError sends the step and the kind only", () => {
  trackStepError("train", "activation");
  expect(mockTrack.mock.calls).toEqual([["onboarding_step_error", { step: "train", kind: "activation" }]]);
});
