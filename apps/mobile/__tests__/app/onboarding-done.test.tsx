/**
 * jits-643p.6 (specs/signup-gk section 5 row D, PM10): You're in. Shown only
 * straight after activation in this session (the real guard runs here), it
 * reads the starting number and the athlete's first name, and its two
 * choices track push_priming_choice, release the push hold (Turn on) or keep
 * it (Not now, the bootstrap asks after the first match exit), end "just
 * activated" and go Home, or to the invite when one is pending.
 *
 * Source: apps/mobile/app/onboarding/done.tsx, lib/onboarding/use-push-priming.ts
 */
import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/lib/theme/use-theme", () => ({
  useResolvedColorScheme: () => "dark",
  useThemedTokens: () => ({ textTertiary: "#8D929D", textSecondary: "#9CA3AF", textPrimary: "#E8EDF2", stateNegative: "#F00" }),
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy(
    {},
    {
      get: (_t: Record<string, unknown>, prop: string) =>
        prop === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${prop}` }),
    },
  );
});
let mockAuth: Record<string, unknown> = {};
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => mockAuth }));
let mockPendingInvite: unknown = null;
jest.mock("@/lib/invites/use-pending-invite", () => ({
  usePendingInvite: () => ({ pending: mockPendingInvite, loaded: true }),
}));
const mockReplace = jest.fn();
const mockScreenOptions: unknown[] = [];
jest.mock("expo-router", () => {
  const { View } = jest.requireActual("react-native");
  const Stack = Object.assign(View, {
    Screen: ({ options }: { options: unknown }) => {
      mockScreenOptions.push(options);
      return null;
    },
  });
  return { useRouter: () => ({ replace: mockReplace, push: jest.fn() }), Stack };
});
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a), trackOnce: jest.fn() }));
jest.mock("@jits/shared/api/onboarding", () => ({
  ...jest.requireActual("@jits/shared/api/onboarding"),
  getPublicFlags: () => Promise.resolve({ ok: true, data: { signup_gk: true } }),
}));

const mockWindow = { current: { width: 375, fontScale: 1 } };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ ...mockWindow.current, height: 800, scale: 3 }),
}));

import OnboardingDoneScreen from "@/app/onboarding/done";
import { ONBOARDING_TITLE_MAX_FONT_SCALE } from "@/components/onboarding/onboarding-title";
import { STARTING_NUMBER_MAX_FONT_SCALE, startingNumberFontScaleCap } from "@/components/onboarding/starting-number";
import { __resetSignupFlagForTests } from "@/lib/onboarding/signup-flow-flag";
import { clearJustActivated, markJustActivated, wasJustActivated } from "@/lib/onboarding/session";
import { deferPushUntilFirstMatch, isPushDeferred } from "@/lib/invites/pending-invite";
import { DEVICE_WRITE_BUDGET_MS } from "@/lib/onboarding/settle-within";

const ACTIVE = { id: "a1", status: "active", first_name: "Ana", last_name: "Silva" };

async function showDone() {
  render(<OnboardingDoneScreen />);
  await waitFor(() => expect(screen.getByTestId("onboarding-done")).toBeTruthy());
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockScreenOptions.length = 0;
  __resetSignupFlagForTests();
  await AsyncStorage.clear();
  mockPendingInvite = null;
  mockAuth = { user: { id: "u1" }, athlete: ACTIVE, isLoading: false, refreshAthlete: jest.fn() };
  markJustActivated();
});

afterEach(() => clearJustActivated());

it("straight after activation: the starting number, the first name, the body and the priming card", async () => {
  await showDone();
  expect(screen.getByTestId("done-starting-number")).toHaveTextContent("1500");
  expect(screen.getByText("Your starting number")).toBeTruthy();
  expect(screen.getByTestId("done-title")).toHaveTextContent("You’re in, Ana.");
  expect(screen.getByText("Every new athlete starts at 1500. Win ranked matches and your number climbs.")).toBeTruthy();
  expect(screen.getByText("Get told when someone challenges you")).toBeTruthy();
  expect(screen.getByTestId("done-turn-on")).toBeTruthy();
  expect(screen.getByTestId("done-not-now")).toBeTruthy();
  expect(mockTrack).toHaveBeenCalledWith("onboarding_step_viewed", { step: "done", step_index: 0, has_invite: false });
  expect(mockScreenOptions).toContainEqual({ gestureEnabled: false });
});

it("largest text sizes: the 1500 stays on one line, capped at 1.3x; the title caps at 2x (jits-643p.14, .15)", async () => {
  await showDone();
  const numeral = screen.getByTestId("done-starting-number");
  expect(numeral.props.numberOfLines).toBe(1);
  expect(numeral.props.maxFontSizeMultiplier).toBe(STARTING_NUMBER_MAX_FONT_SCALE);
  expect(STARTING_NUMBER_MAX_FONT_SCALE).toBe(1.3);
  expect(screen.getByTestId("done-title").props.maxFontSizeMultiplier).toBe(ONBOARDING_TITLE_MAX_FONT_SCALE);
  expect(screen.getByLabelText("Your starting number, 1500")).toBeTruthy();
});

describe("the numeral never shrinks to fit (jits-643p.22: iOS can collapse a fitted line to 4pt)", () => {
  /** Four display-96 mono cells less three numeral-tracking gaps. */
  const AT_1X = 4 * 96 * 0.6 - 3 * 3.84;
  afterEach(() => {
    mockWindow.current = { width: 375, fontScale: 1 };
  });

  it("has no font-fit props", async () => {
    await showDone();
    const numeral = screen.getByTestId("done-starting-number");
    expect(numeral.props.adjustsFontSizeToFit).toBeUndefined();
    expect(numeral.props.minimumFontScale).toBeUndefined();
  });

  it("320pt at AX5: still the 1.3 cap, and the capped numeral fits the 292pt column", async () => {
    mockWindow.current = { width: 320, fontScale: 3.1 };
    await showDone();
    expect(screen.getByTestId("done-starting-number").props.maxFontSizeMultiplier).toBe(1.3);
    expect(AT_1X * 1.3).toBeLessThanOrEqual(320 - 28);
  });

  it("a narrower window caps lower, never under 1", () => {
    expect(startingNumberFontScaleCap(430)).toBe(1.3);
    expect(startingNumberFontScaleCap(313)).toBe(1.3);
    expect(startingNumberFontScaleCap(300)).toBe(1.24);
    expect(startingNumberFontScaleCap(280)).toBe(1.15);
    expect(startingNumberFontScaleCap(200)).toBe(1);
    for (const w of [260, 280, 300, 312, 320, 375]) {
      const s = startingNumberFontScaleCap(w);
      expect(AT_1X * s).toBeLessThanOrEqual(w - 28 + 1e-9);
    }
  });

  it("at 1x nothing changes: the same 1500 at display-96", async () => {
    mockWindow.current = { width: 320, fontScale: 1 };
    await showDone();
    const numeral = screen.getByTestId("done-starting-number");
    expect(numeral).toHaveTextContent("1500");
    expect(numeral.props.className).toContain("text-display-96");
  });
});

it("an already-active athlete (not activated in this session) never sees it: Home", async () => {
  clearJustActivated();
  render(<OnboardingDoneScreen />);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(app)/(home)"));
  expect(screen.queryByTestId("onboarding-done")).toBeNull();
});

it("a pending athlete never sees it either: back to the step they owe", async () => {
  mockAuth = { ...mockAuth, athlete: { ...ACTIVE, status: "pending", date_of_birth: null } };
  render(<OnboardingDoneScreen />);
  await waitFor(() => expect(mockReplace).toHaveBeenCalled());
  expect(screen.queryByTestId("onboarding-done")).toBeNull();
});

it("Turn on notifications: tracks turn_on, releases the push hold, ends the session mark, goes Home", async () => {
  await deferPushUntilFirstMatch();
  await showDone();
  await act(async () => {
    fireEvent.press(screen.getByTestId("done-turn-on"));
  });
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(app)/(home)"));
  expect(mockTrack).toHaveBeenCalledWith("push_priming_choice", { choice: "turn_on" });
  expect(await isPushDeferred()).toBe(false);
  expect(wasJustActivated()).toBe(false);
});

it("Not now: tracks not_now, keeps the push hold, goes Home", async () => {
  await deferPushUntilFirstMatch();
  await showDone();
  await act(async () => {
    fireEvent.press(screen.getByTestId("done-not-now"));
  });
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(app)/(home)"));
  expect(mockTrack).toHaveBeenCalledWith("push_priming_choice", { choice: "not_now" });
  expect(await isPushDeferred()).toBe(true);
  expect(wasJustActivated()).toBe(false);
});

it("with a pending invite, either choice goes to the invite claim", async () => {
  mockPendingInvite = { code: "abc", kind: "challenge" };
  await showDone();
  await act(async () => {
    fireEvent.press(screen.getByTestId("done-not-now"));
  });
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/invite/claim"));
});

it("one choice only: a second tap does nothing", async () => {
  await showDone();
  await act(async () => {
    fireEvent.press(screen.getByTestId("done-not-now"));
    fireEvent.press(screen.getByTestId("done-turn-on"));
  });
  await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
  expect(mockTrack.mock.calls.filter((c) => c[0] === "push_priming_choice")).toEqual([
    ["push_priming_choice", { choice: "not_now" }],
  ]);
});

it("Turn on with a hung push-hold release still leaves after the budget (back is off here)", async () => {
  await deferPushUntilFirstMatch();
  await showDone();
  jest.useFakeTimers();
  try {
    // releasePushDeferral reads the hold first: that read never settles.
    jest.spyOn(AsyncStorage, "getItem").mockImplementation(() => new Promise<string | null>(() => {}));
    await act(async () => {
      fireEvent.press(screen.getByTestId("done-turn-on"));
    });
    expect(mockReplace).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(DEVICE_WRITE_BUDGET_MS);
    });
    expect(mockReplace).toHaveBeenCalledWith("/(app)/(home)");
    expect(mockTrack).toHaveBeenCalledWith("push_priming_choice", { choice: "turn_on" });
    expect(wasJustActivated()).toBe(false);
  } finally {
    jest.restoreAllMocks();
    jest.useRealTimers();
  }
});
