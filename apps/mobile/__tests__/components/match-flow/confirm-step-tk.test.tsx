/**
 * The confirm step, two-athlete only. D-8 gave a timekeeper-mode athlete no
 * confirm step (the timekeeper's result stands; a dispute is the verdict's),
 * and the F-final cleanup (D-11) removed the step's timekeeper branch: the
 * recorder header (TK-R5, TK-R5b, TK-RC1, TK-RC2), the edit count, the honest
 * press of PM29 and the TK-RC3 notice. What stays pinned here is that the
 * two-athlete confirm is the shipped one.
 */
import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render } from "@testing-library/react-native";
import { resetLockSecondsCache } from "@/lib/match-flow/use-dispute-locks-at";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  toast: {
    success: (...a: unknown[]) => mockToast.success(...a),
    error: (...a: unknown[]) => mockToast.error(...a),
    info: (...a: unknown[]) => mockToast.info(...a),
  },
}));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textSecondary: "#aaa", statePositive: "#0f0", textOnAccent: "#000" }),
  useResolvedColorScheme: () => "dark",
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy({}, { get: (_t: Record<string, unknown>, prop: string) => (prop === "__esModule" ? true : stub) });
});
jest.mock("expo-haptics", () => ({ impactAsync: jest.fn(() => Promise.resolve()), ImpactFeedbackStyle: { Light: "light" } }));
const mockHapticError = jest.fn(() => Promise.resolve());
jest.mock("@/lib/match-flow/use-haptics", () => ({ matchHaptics: { error: () => mockHapticError(), resultRecorded: jest.fn() } }));
const mockConfirm = jest.fn();
const mockDispute = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({
  confirmMatchResult: (...a: unknown[]) => mockConfirm(...a),
  disputeMatchResult: (...a: unknown[]) => mockDispute(...a),
}));
jest.mock("@jits/shared/api/queries", () => ({ getMatchResultLockSeconds: jest.fn(async () => 86_400) }));
const mockIsQueued = jest.fn((_v: unknown) => false);
jest.mock("@/lib/network/mutation-queue", () => ({
  mutationQueue: { enqueue: (_k: string, fn: () => unknown) => fn() },
  isQueuedResult: (v: unknown) => mockIsQueued(v),
}));
const mockReconcileNow = jest.fn();
/** The step's broadcast handlers, as it last passed them. */
const mockSync: { onResultConfirmed?: (athleteId: string) => void; onMatchDisputed?: (athleteId: string) => void } = {};
jest.mock("@/lib/match-flow/match-sync-context", () => ({
  SEND_GRACE_MS: 1_500,
  useMatchSyncContext: () => ({ reconcileNow: mockReconcileNow }),
  useStepMatchSync: (p: { onResultConfirmed?: (athleteId: string) => void; onMatchDisputed?: (athleteId: string) => void }) => {
    mockSync.onResultConfirmed = p.onResultConfirmed;
    mockSync.onMatchDisputed = p.onMatchDisputed;
    return {
      broadcastResultConfirmed: jest.fn(() => Promise.resolve()),
      broadcastMatchDisputed: jest.fn(() => Promise.resolve()),
    };
  },
}));
import { ADVANCE_AFTER_CONFIRM_MS, ConfirmStep } from "@/components/match-flow/steps/confirm-step";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";

type StepProps = React.ComponentProps<typeof ConfirmStep>;

/** The viewer with the rating the match stamped. */
const ME = { athleteId: "me-1", displayName: "Mina Park", eloBefore: 1498, eloAfter: 1510, eloDelta: 12 };

function props(overrides: Partial<StepProps> = {}): StepProps {
  return {
    matchId: "M1",
    me: ME,
    opponent: { athleteId: "opp-1", displayName: "Demo Okafor" },
    resultData: { result: "submission", winnerId: "me-1" },
    confirmedAthleteIds: [],
    submissionName: "Armbar",
    finishTimeSeconds: 228,
    disputeLocksAt: null,
    matchLengthSeconds: 300,
    onCompleted: jest.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  resetLockSecondsCache();
  mockSync.onResultConfirmed = undefined;
  mockSync.onMatchDisputed = undefined;
  mockConfirm.mockResolvedValue({ ok: true, data: {} });
  mockDispute.mockResolvedValue({ ok: true, data: {} });
  mockIsQueued.mockReturnValue(false);
});
afterEach(() => jest.useRealTimers());

describe("the two-athlete confirm is unchanged", () => {
  it("calls the shipped confirm (no count) and keeps its error description", async () => {
    mockConfirm.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "nope" } });
    const s = render(<ConfirmStep {...props({ matchLengthSeconds: null })} />);
    await act(async () => {
      fireEvent.press(s.getByTestId("confirm-result"));
    });
    expect(mockConfirm).toHaveBeenCalledWith({ tag: "client" }, "M1");
    expect(mockConfirm.mock.calls[0]).toHaveLength(2);
    expect(mockToast.error).toHaveBeenCalledWith({ text1: "Couldn't confirm", description: "nope" });
  });

  it("its dispute form is the shipped one: a refusal keeps the error's message and the form", async () => {
    mockDispute.mockResolvedValue({ ok: false, error: { code: "ALREADY_DISPUTED", message: "This result has already been disputed." } });
    const s = render(<ConfirmStep {...props({})} />);
    fireEvent.press(s.getByTestId("confirm-dispute"));
    await act(async () => {
      fireEvent.press(s.getByTestId("dispute-submit"));
    });
    expect(mockToast.error).toHaveBeenCalledWith({ text1: "Couldn't dispute", description: "This result has already been disputed." });
    s.getByTestId("dispute-submit");
    expect(mockReconcileNow).not.toHaveBeenCalled();
  });

  it("is never busy, and never toasts at the ceiling (the shipped press)", async () => {
    jest.useFakeTimers();
    mockConfirm.mockReturnValue(new Promise(() => undefined));
    const s = render(<ConfirmStep {...props({})} />);
    expect(s.getByTestId("confirm-result").props.accessibilityState).toEqual({ disabled: false, busy: false });
    await act(async () => {
      fireEvent.press(s.getByTestId("confirm-result"));
    });
    // The two-athlete row flips at the tap, as shipped.
    s.getByTestId("confirm-panel-you-confirmed");
    expect(s.queryByTestId("confirm-result-spinner")).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS * 2);
    });
    expect(mockToast.error).not.toHaveBeenCalled();
    expect(mockHapticError).not.toHaveBeenCalled();
  });

  it("moves on from the tap, before the reply, as shipped", async () => {
    jest.useFakeTimers();
    mockConfirm.mockReturnValue(new Promise(() => undefined));
    const onCompleted = jest.fn();
    const s = render(<ConfirmStep {...props({ onCompleted })} />);
    await act(async () => {
      fireEvent.press(s.getByTestId("confirm-result"));
    });
    act(() => {
      jest.advanceTimersByTime(ADVANCE_AFTER_CONFIRM_MS);
    });
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it("hears the opponent's confirm and dispute by broadcast, as shipped", () => {
    const onCompleted = jest.fn();
    const s = render(<ConfirmStep {...props({ onCompleted })} />);
    act(() => mockSync.onResultConfirmed?.("opp-1"));
    s.getByTestId("confirm-panel-opponent-confirmed");
    s.getByText("RESULT RECORDED BY D. OKAFOR");
    act(() => mockSync.onMatchDisputed?.("opp-1"));
    expect(mockToast.info).toHaveBeenCalledWith({ text1: "Result disputed", description: "Demo Okafor disputed the result. An admin will review it." });
    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(mockReconcileNow).not.toHaveBeenCalled();
  });

  it("still names the opponent once their confirmation shows", () => {
    const s = render(
      <ConfirmStep {...props({ confirmedAthleteIds: ["opp-1"] })} />,
    );
    s.getByText("RESULT RECORDED BY D. OKAFOR");
  });

  it("never reads or writes a confirm record on the device, even with this athlete listed as confirmed (M-R5)", async () => {
    (AsyncStorage.getItem as jest.Mock).mockClear();
    (AsyncStorage.setItem as jest.Mock).mockClear();
    const twoAthlete = {};
    const s = render(<ConfirmStep {...props({ ...twoAthlete, confirmedAthleteIds: ["me-1"] })} />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    s.rerender(<ConfirmStep {...props({ ...twoAthlete, confirmedAthleteIds: ["me-1", "opp-1"] })} />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(AsyncStorage.getItem).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });
});
