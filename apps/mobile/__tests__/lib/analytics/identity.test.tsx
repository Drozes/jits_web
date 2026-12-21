/**
 * AnalyticsBootstrap identity and screen tracking (specs/posthog-analytics
 * 6.4, 6.5, 6.6): athletes.id is the distinct id with only three person
 * properties, re-renders send nothing, an athlete switch resets first,
 * sign-out resets once, and an anonymous signed-out cold start never resets.
 * The Agreement step's Sign out resets an identified pending athlete and
 * clears the `signup_flow` super-property (jits-643p.24).
 */
import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { posthogMock } from "../../support/posthog-mock";

jest.mock("posthog-react-native", () => require("../../support/posthog-mock").posthogModule());

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { POSTHOG_KEY: "phc_test_key" } } },
}));

let mockAuth: {
  user: { id: string } | null;
  athlete: { id: string; status: string; platform_role: string | null; is_bot: boolean } | null;
  isLoading: boolean;
  signOut?: () => Promise<void>;
};
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => mockAuth }));

let mockSegments: string[] = [];
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useSegments: () => mockSegments, useRouter: () => ({ replace: mockReplace }) }));

import { AgreementSignOut } from "@/components/onboarding/agreement-sign-out";
import {
  AnalyticsBootstrap,
  __resetAnalyticsForTests,
  flushAnalytics,
  getSignupFlowProperty,
  setSignupFlowProperty,
  identifyAthlete,
  initAnalytics,
  resetAnalytics,
} from "@/lib/analytics";

const g = globalThis as { __DEV__?: boolean };
const ORIGINAL_DEV = g.__DEV__;

function athlete(id: string, status = "active", platformRole: string | null = null, isBot = false) {
  return { id, status, platform_role: platformRole, is_bot: isBot };
}

function client() {
  const all = posthogMock().__instances;
  expect(all).toHaveLength(1);
  return all[0];
}

async function settle() {
  await act(async () => {
    await flushAnalytics();
  });
}

beforeEach(() => {
  __resetAnalyticsForTests();
  posthogMock().__instances.length = 0;
  posthogMock().__behaviour.persistedDistinctId = null;
  posthogMock().__behaviour.ready = null;
  g.__DEV__ = false;
  mockAuth = { user: null, athlete: null, isLoading: false };
  mockSegments = [];
  initAnalytics();
});

afterAll(() => {
  g.__DEV__ = ORIGINAL_DEV;
  __resetAnalyticsForTests();
});

describe("AnalyticsBootstrap identity", () => {
  it("identifies an athlete once, with exactly the three person properties", async () => {
    const view = render(<AnalyticsBootstrap />);
    await settle();
    expect(client().identify).not.toHaveBeenCalled();

    mockAuth = { user: { id: "auth-uid-1" }, athlete: null, isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().identify).not.toHaveBeenCalled();

    mockAuth = { user: { id: "auth-uid-1" }, athlete: athlete("ath-1", "active", "founder"), isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().identify).toHaveBeenCalledTimes(1);
    const [distinctId, props] = client().identify.mock.calls[0];
    expect(distinctId).toBe("ath-1");
    expect(props).toEqual({ athlete_status: "active", platform_role: "founder", is_bot: false });
    for (const forbidden of ["email", "display_name", "first_name", "last_name", "date_of_birth", "current_weight", "gender", "city", "instagram_handle"]) {
      expect(props).not.toHaveProperty(forbidden);
    }
    expect(client().reset).not.toHaveBeenCalled();
  });

  it("sends no second identify when the same athlete re-renders", async () => {
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-1"), isLoading: false };
    const view = render(<AnalyticsBootstrap />);
    await settle();
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-1"), isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().identify).toHaveBeenCalledTimes(1);
  });

  it("re-identifies when the status changes", async () => {
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-1", "pending"), isLoading: false };
    const view = render(<AnalyticsBootstrap />);
    await settle();
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-1", "active"), isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().identify.mock.calls.map((c) => c[1].athlete_status)).toEqual(["pending", "active"]);
    expect(client().reset).not.toHaveBeenCalled();
  });

  it("resets before identifying a different athlete", async () => {
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-A"), isLoading: false };
    const view = render(<AnalyticsBootstrap />);
    await settle();
    mockAuth = { user: { id: "u2" }, athlete: athlete("ath-B"), isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    const c = client();
    expect(c.reset).toHaveBeenCalledTimes(1);
    expect(c.identify.mock.calls.map((call) => call[0])).toEqual(["ath-A", "ath-B"]);
    expect(c.reset.mock.invocationCallOrder[0]).toBeLessThan(c.identify.mock.invocationCallOrder[1]);
  });

  it("resets once when the user becomes null", async () => {
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-1"), isLoading: false };
    const view = render(<AnalyticsBootstrap />);
    await settle();
    mockAuth = { user: null, athlete: null, isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().reset).toHaveBeenCalledTimes(1);

    // The same athlete signing back in is identified again.
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-1"), isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().identify).toHaveBeenCalledTimes(2);
  });

  it("never resets an anonymous client on a signed-out cold start", async () => {
    mockAuth = { user: null, athlete: null, isLoading: true };
    const view = render(<AnalyticsBootstrap />);
    await settle();
    mockAuth = { user: null, athlete: null, isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().reset).not.toHaveBeenCalled();
  });

  it("does not reset an identified client while the session is still restoring", async () => {
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-1"), isLoading: false };
    const view = render(<AnalyticsBootstrap />);
    await settle();
    // A persisted identity from the last launch, then a cold start: user is
    // null while isLoading, which is not a sign-out.
    mockAuth = { user: null, athlete: null, isLoading: true };
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().reset).not.toHaveBeenCalled();
  });
});

describe("AnalyticsBootstrap cold start and a slow or failing SDK", () => {
  /** Rebuild the client as a cold start would find it. */
  function coldStart(opts: { persisted?: string; ready?: () => Promise<void> }) {
    __resetAnalyticsForTests();
    posthogMock().__instances.length = 0;
    posthogMock().__behaviour.persistedDistinctId = opts.persisted ?? null;
    posthogMock().__behaviour.ready = opts.ready ?? null;
    initAnalytics();
  }

  it("a persisted identity A restoring as A identifies A without a reset", async () => {
    coldStart({ persisted: "ath-A" });
    mockAuth = { user: null, athlete: null, isLoading: true };
    const view = render(<AnalyticsBootstrap />);
    await settle();
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-A"), isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().reset).not.toHaveBeenCalled();
    expect(client().identify.mock.calls.map((c) => c[0])).toEqual(["ath-A"]);
  });

  it("a persisted identity A restoring as B resets, then identifies B", async () => {
    coldStart({ persisted: "ath-A" });
    mockAuth = { user: { id: "u2" }, athlete: athlete("ath-B"), isLoading: false };
    render(<AnalyticsBootstrap />);
    await settle();
    const c = client();
    expect(c.reset).toHaveBeenCalledTimes(1);
    expect(c.identify.mock.calls.map((call) => call[0])).toEqual(["ath-B"]);
    expect(c.reset.mock.invocationCallOrder[0]).toBeLessThan(c.identify.mock.invocationCallOrder[0]);
  });

  it("a persisted identity with the user signed out resets once the session restores as signed out", async () => {
    coldStart({ persisted: "ath-A" });
    mockAuth = { user: null, athlete: null, isLoading: true };
    const view = render(<AnalyticsBootstrap />);
    await settle();
    expect(client().reset).not.toHaveBeenCalled();
    mockAuth = { user: null, athlete: null, isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().reset).toHaveBeenCalledTimes(1);
  });

  it("ready() rejecting still identifies, and later work is not stalled", async () => {
    coldStart({ ready: () => Promise.reject(new Error("storage")) });
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-1"), isLoading: false };
    const view = render(<AnalyticsBootstrap />);
    await settle();
    expect(client().identify).toHaveBeenCalledTimes(1);
    mockAuth = { user: null, athlete: null, isLoading: false };
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().reset).toHaveBeenCalledTimes(1);
  });

  it("a hung ready() times out after 5 s instead of stalling identity and flush", async () => {
    jest.useFakeTimers();
    try {
      coldStart({ ready: () => new Promise<void>(() => undefined) });
      mockAuth = { user: { id: "u1" }, athlete: athlete("ath-1"), isLoading: false };
      render(<AnalyticsBootstrap />);
      let flushed = false;
      void flushAnalytics().then(() => {
        flushed = true;
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(4_900);
      });
      expect(client().identify).not.toHaveBeenCalled();
      expect(flushed).toBe(false);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(200);
      });
      expect(client().identify).toHaveBeenCalledTimes(1);
      expect(flushed).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it("an identify that throws is retried by the next identical call; a sent one is not", async () => {
    const input = { athleteId: "ath-1", status: "active", platformRole: null, isBot: false };
    client().identify.mockImplementationOnce(() => {
      throw new Error("sdk");
    });
    identifyAthlete(input);
    await settle();
    identifyAthlete(input);
    await settle();
    identifyAthlete(input);
    await settle();
    expect(client().identify).toHaveBeenCalledTimes(2);
  });

  it("an identify queued before a reset does not suppress the retry of a failed re-identify", async () => {
    const input = { athleteId: "ath-1", status: "active", platformRole: null, isBot: false };
    // A is queued, then a reset, then A again before the chain runs.
    identifyAthlete(input);
    resetAnalytics();
    client()
      .identify.mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => {
        throw new Error("sdk");
      });
    identifyAthlete(input);
    await settle();
    expect(client().identify).toHaveBeenCalledTimes(2);
    // The re-identify failed: the next identical call retries it.
    identifyAthlete(input);
    await settle();
    expect(client().identify).toHaveBeenCalledTimes(3);
  });
});

describe("AnalyticsBootstrap screens", () => {
  it("sends the route template per change, deduping consecutive names", async () => {
    mockSegments = ["(app)", "(tabs)", "(home)"];
    const view = render(<AnalyticsBootstrap />);
    mockSegments = ["(app)", "match", "[matchId]"];
    view.rerender(<AnalyticsBootstrap />);
    view.rerender(<AnalyticsBootstrap />);
    mockSegments = ["(app)", "film-room"];
    view.rerender(<AnalyticsBootstrap />);
    mockSegments = ["(app)", "(tabs)", "arena"];
    view.rerender(<AnalyticsBootstrap />);
    await settle();
    expect(client().screen.mock.calls).toEqual([["/home"], ["/match/[matchId]"], ["/arena"]]);
  });

  it("sends nothing for the root redirect", async () => {
    mockSegments = [];
    render(<AnalyticsBootstrap />);
    await settle();
    expect(client().screen).not.toHaveBeenCalled();
  });
});

describe("Agreement sign-out (jits-643p.24)", () => {
  function AgreementWithBootstrap() {
    return (
      <>
        <AnalyticsBootstrap />
        <AgreementSignOut />
      </>
    );
  }

  async function signOutFromAgreement(view: ReturnType<typeof render>) {
    mockAuth.signOut = async () => {
      mockAuth = { ...mockAuth, user: null, athlete: null };
      view.rerender(<AgreementWithBootstrap />);
    };
    view.rerender(<AgreementWithBootstrap />);
    await act(async () => {
      fireEvent.press(screen.getByTestId("agreement-sign-out"));
    });
    await settle();
  }

  it("an identified pending athlete is reset once and their signup flow is cleared", async () => {
    setSignupFlowProperty("gk");
    mockAuth = { user: { id: "u1" }, athlete: athlete("ath-1", "pending"), isLoading: false };
    const view = render(<AgreementWithBootstrap />);
    await settle();
    expect(client().identify).toHaveBeenCalledWith("ath-1", expect.objectContaining({ athlete_status: "pending" }));
    await signOutFromAgreement(view);
    expect(client().reset).toHaveBeenCalledTimes(1);
    expect(getSignupFlowProperty()).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
  });

  it("before the record (no athlete row, anonymous) nothing is reset and the flow carries on", async () => {
    setSignupFlowProperty("gk");
    mockAuth = { user: { id: "u1" }, athlete: null, isLoading: false };
    const view = render(<AgreementWithBootstrap />);
    await settle();
    await signOutFromAgreement(view);
    expect(client().reset).not.toHaveBeenCalled();
    expect(getSignupFlowProperty()).toBe("gk");
  });
});
