/**
 * The new signup's step resolver (specs/signup-gk 7.2) and its cross cases
 * (6.6). Pure.
 *
 * Source: apps/mobile/lib/onboarding/resolve-step.ts
 */
import {
  ONBOARDING_STEP_INDEX,
  isPendingStatus,
  isScreenAllowed,
  resolveOnboardingStep,
  type OnboardingAthlete,
  type OnboardingState,
} from "@/lib/onboarding/resolve-step";

const PENDING: OnboardingAthlete = { status: "pending" };
const ABOUT_DONE = { first_name: "Ana", last_name: "Silva", date_of_birth: "1995-04-02" };
const GAME_DONE = { gender: "female", current_weight: 140 };

function state(over: Partial<OnboardingState> = {}): OnboardingState {
  return {
    signedIn: true,
    athlete: PENDING,
    hasCurrentAcceptance: true,
    hasLegacyAck: false,
    justActivated: false,
    hasPendingInvite: false,
    ...over,
  };
}

describe("resolveOnboardingStep (7.2)", () => {
  it("1. not signed in: welcome", () => {
    expect(resolveOnboardingStep(state({ signedIn: false, athlete: null }))).toBe("welcome");
  });

  it("2. athlete row missing: agreement", () => {
    expect(resolveOnboardingStep(state({ athlete: null, hasCurrentAcceptance: true }))).toBe("agreement");
  });

  it("3. active: done only straight after activation, else home or the invite claim", () => {
    const active = { ...PENDING, ...ABOUT_DONE, ...GAME_DONE, status: "active" };
    expect(resolveOnboardingStep(state({ athlete: active, justActivated: true }))).toBe("done");
    expect(resolveOnboardingStep(state({ athlete: active }))).toBe("home");
    expect(resolveOnboardingStep(state({ athlete: active, hasPendingInvite: true }))).toBe("invite-claim");
    expect(resolveOnboardingStep(state({ athlete: active, hasCurrentAcceptance: false }))).toBe("home");
  });

  it("3. any other non-pending status (inactive, unknown) is never a signup step", () => {
    for (const status of ["inactive", "banned", "something-new"]) {
      // Even with nothing filled and no acceptance: Home, never Agreement or About.
      expect(resolveOnboardingStep(state({ athlete: { status }, hasCurrentAcceptance: false }))).toBe("home");
      expect(resolveOnboardingStep(state({ athlete: { status }, hasPendingInvite: true }))).toBe("invite-claim");
      // "You're in" belongs to an activation only.
      expect(resolveOnboardingStep(state({ athlete: { status }, justActivated: true }))).toBe("home");
    }
  });

  it("3. a null status reads as pending (as at the launch gate)", () => {
    expect(resolveOnboardingStep(state({ athlete: { status: null }, hasCurrentAcceptance: false }))).toBe("agreement");
    expect(isPendingStatus(null)).toBe(true);
    expect(isPendingStatus(undefined)).toBe(true);
    expect(isPendingStatus("pending")).toBe(true);
    expect(isPendingStatus("inactive")).toBe(false);
  });

  it("4. no current-version acceptance: agreement, even with every field filled", () => {
    const full = { ...PENDING, ...ABOUT_DONE, ...GAME_DONE };
    expect(resolveOnboardingStep(state({ athlete: full, hasCurrentAcceptance: false }))).toBe("agreement");
  });

  it("5. missing first_name, last_name or date_of_birth: about", () => {
    expect(resolveOnboardingStep(state())).toBe("about");
    for (const missing of ["first_name", "last_name", "date_of_birth"] as const) {
      const a = { ...PENDING, ...ABOUT_DONE, ...GAME_DONE, [missing]: null };
      expect(resolveOnboardingStep(state({ athlete: a }))).toBe("about");
    }
    expect(resolveOnboardingStep(state({ athlete: { ...PENDING, ...ABOUT_DONE, first_name: "  " } }))).toBe("about");
  });

  it("6. missing gender or current_weight: game", () => {
    expect(resolveOnboardingStep(state({ athlete: { ...PENDING, ...ABOUT_DONE } }))).toBe("game");
    expect(resolveOnboardingStep(state({ athlete: { ...PENDING, ...ABOUT_DONE, gender: "male" } }))).toBe("game");
    expect(resolveOnboardingStep(state({ athlete: { ...PENDING, ...ABOUT_DONE, current_weight: 180 } }))).toBe("game");
  });

  it("7. otherwise: train", () => {
    expect(resolveOnboardingStep(state({ athlete: { ...PENDING, ...ABOUT_DONE, ...GAME_DONE } }))).toBe("train");
  });
});

describe("cross cases (6.6)", () => {
  it("old flow accepted ToS (legacy ack only), then the new flow: Agreement once", () => {
    const a = { ...PENDING, ...ABOUT_DONE };
    expect(resolveOnboardingStep(state({ athlete: a, hasCurrentAcceptance: false, hasLegacyAck: true }))).toBe(
      "agreement",
    );
    // After accepting, it resumes at the first missing field.
    expect(resolveOnboardingStep(state({ athlete: a, hasCurrentAcceptance: true, hasLegacyAck: true }))).toBe("game");
  });

  it("pending athlete with every field but no gym: train", () => {
    expect(resolveOnboardingStep(state({ athlete: { ...PENDING, ...ABOUT_DONE, ...GAME_DONE } }))).toBe("train");
  });

  it("an old-flow write activated the athlete: home, no You're in", () => {
    const active = { ...ABOUT_DONE, ...GAME_DONE, status: "active" };
    expect(resolveOnboardingStep(state({ athlete: active, hasCurrentAcceptance: false }))).toBe("home");
  });

  it("a killed app resumes from server state alone (a second device too)", () => {
    expect(resolveOnboardingStep(state({ athlete: { ...PENDING, first_name: "Ana" } }))).toBe("about");
  });
});

describe("isScreenAllowed (the per-step guard)", () => {
  it("the resolved step itself is allowed", () => {
    for (const s of ["welcome", "agreement", "about", "game", "train", "done"] as const) {
      expect(isScreenAllowed(s, s)).toBe(true);
    }
  });

  it("Email is allowed only while signed out", () => {
    expect(isScreenAllowed("email", "welcome")).toBe(true);
    expect(isScreenAllowed("email", "agreement")).toBe(false);
  });

  it("an earlier counted step is allowed (back chevron), a later one never", () => {
    expect(isScreenAllowed("about", "game")).toBe(true);
    expect(isScreenAllowed("agreement", "train")).toBe(true);
    expect(isScreenAllowed("train", "about")).toBe(false);
    expect(isScreenAllowed("about", "agreement")).toBe(false);
  });

  it("nothing but done/home rules once active; Welcome never once signed in", () => {
    expect(isScreenAllowed("train", "done")).toBe(false);
    expect(isScreenAllowed("done", "home")).toBe(false);
    expect(isScreenAllowed("welcome", "agreement")).toBe(false);
    expect(isScreenAllowed("agreement", "welcome")).toBe(false);
  });

  it("step indexes match the N of 4 bar", () => {
    expect(ONBOARDING_STEP_INDEX).toEqual({ welcome: 0, email: 0, agreement: 1, about: 2, game: 3, train: 4, done: 0 });
  });
});
