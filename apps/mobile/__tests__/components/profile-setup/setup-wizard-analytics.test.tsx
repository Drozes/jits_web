/**
 * PostHog setup_step_viewed (spec posthog-analytics, section 7 row 4): one
 * event per step shown, with the 0-based index and step count, never for
 * Edit Profile.
 *
 * Source: apps/mobile/components/profile-setup/setup-wizard.tsx
 */
import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: jest.fn(),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }) }));
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ signOut: jest.fn(), user: null }) }));
jest.mock("@/lib/profile-setup/use-setup-submit", () => ({
  useSetupSubmit: ({ onAfterTos }: { onAfterTos: () => void }) => ({
    loading: false,
    error: null,
    acceptTos: onAfterTos,
    submit: jest.fn(),
  }),
}));
jest.mock("@/components/profile-setup/tos-step", () => {
  const { Pressable } = jest.requireActual("react-native");
  return { TosStep: ({ onAccept }: { onAccept: () => void }) => <Pressable testID="tos-accept" onPress={onAccept} /> };
});
jest.mock("@/components/profile-setup/identity-step", () => {
  const { Pressable } = jest.requireActual("react-native");
  return { IdentityStep: ({ onNext }: { onNext: () => void }) => <Pressable testID="identity-next" onPress={onNext} /> };
});
jest.mock("@/components/profile-setup/training-step", () => ({ TrainingStep: () => null }));

import { SetupWizard } from "@/components/profile-setup/setup-wizard";

const PROPS = {
  authUserId: "u1",
  athlete: null,
  gyms: [],
  cities: [],
  waiverId: "w1",
  gymAccess: { kind: "none" } as never,
};
const steps = () => mockTrack.mock.calls.filter((c) => c[0] === "setup_step_viewed").map((c) => c[1]);

beforeEach(() => jest.clearAllMocks());

describe("setup_step_viewed", () => {
  it("fires once per step as the athlete moves through the wizard", async () => {
    const r = render(<SetupWizard {...PROPS} hasAcceptedTos={false} isEditing={false} />);
    r.rerender(<SetupWizard {...PROPS} hasAcceptedTos={false} isEditing={false} />);
    await act(async () => fireEvent.press(screen.getByTestId("tos-accept")));
    await act(async () => fireEvent.press(screen.getByTestId("identity-next")));
    expect(steps()).toEqual([
      { step: "tos", step_index: 0, step_count: 3, source: "profile_setup" },
      { step: "identity", step_index: 1, step_count: 3, source: "profile_setup" },
      { step: "training", step_index: 2, step_count: 3, source: "profile_setup" },
    ]);
  });

  it("counts a step revisited with Back again", async () => {
    render(<SetupWizard {...PROPS} hasAcceptedTos isEditing={false} />);
    await act(async () => fireEvent.press(screen.getByTestId("identity-next")));
    await act(async () => fireEvent.press(screen.getByText("Back")));
    expect(steps().map((s) => s.step)).toEqual(["identity", "training", "identity"]);
    expect(steps()[0]).toEqual({ step: "identity", step_index: 0, step_count: 2, source: "profile_setup" });
  });

  it("sends nothing in Edit Profile", async () => {
    render(<SetupWizard {...PROPS} hasAcceptedTos isEditing />);
    await act(async () => fireEvent.press(screen.getByTestId("identity-next")));
    expect(steps()).toEqual([]);
  });
});
