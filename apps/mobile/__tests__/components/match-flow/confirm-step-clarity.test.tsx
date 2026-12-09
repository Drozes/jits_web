/**
 * Confirm step clarity (jits-g2zv, UX-07) and its haptics (jits-4zp.7).
 *
 * - The subtitle is plain English, not "RANKED. ELO ALREADY APPLIED...".
 * - The viewer's own pending panel reads "Your call" with an empty circle,
 *   not the spinner the opponent's pending panel keeps ("Confirming...").
 * - Under Confirm / Dispute: "If you leave without disputing, it counts as
 *   confirming." then "Locks automatically in {n} h." (jits-02vo.7), with
 *   the lock time from dispute_locks_at, else completed_at +
 *   match_result_lock_seconds().
 * - After confirming, the step moves on to the verdict, even while the
 *   opponent is still pending: no "Continue without waiting" exit.
 * - A successful confirm gives a light impact (`haptics.press`); a failed one
 *   the error buzz.
 * - A submission result draws the tap marks still and silent for the winner
 *   only; the loser sees none (Adding Flare; X-10, A1).
 * - No rating on the confirm step, in both modes (timekeeper mode A25): it
 *   shows who won, how it ended (TK-R6) and the match length (TK-R7), and
 *   the helper is TK-R8 (the shipped rating sentence is gone); the rating
 *   shows on the verdict.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { ActivityIndicator } from "react-native";
import { resetLockSecondsCache } from "@/lib/match-flow/use-dispute-locks-at";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/components/ui/toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textSecondary: "#aaa", statePositive: "#0f0", textOnAccent: "#000" }),
  useResolvedColorScheme: () => "dark",
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy(
    {},
    { get: (_t: Record<string, unknown>, prop: string) => (prop === "__esModule" ? true : stub) },
  );
});

const mockImpact = jest.fn((_s: unknown) => Promise.resolve());
jest.mock("expo-haptics", () => ({
  impactAsync: (s: unknown) => mockImpact(s),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
const mockHapticError = jest.fn(() => Promise.resolve());
jest.mock("@/lib/match-flow/use-haptics", () => ({
  matchHaptics: { error: () => mockHapticError(), resultRecorded: jest.fn() },
}));

const mockConfirm = jest.fn();
const mockDispute = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({
  confirmMatchResult: (...a: unknown[]) => mockConfirm(...a),
  disputeMatchResult: (...a: unknown[]) => mockDispute(...a),
}));
const mockLockSeconds = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  getMatchResultLockSeconds: (...a: unknown[]) => mockLockSeconds(...a),
}));
jest.mock("@/lib/network/mutation-queue", () => ({
  mutationQueue: { enqueue: (_k: string, fn: () => unknown) => fn() },
  isQueuedResult: () => false,
}));
jest.mock("@/lib/match-flow/match-sync-context", () => ({
  SEND_GRACE_MS: 1_500,
  useMatchSyncContext: () => ({ reconcileNow: jest.fn() }),
  useStepMatchSync: () => ({
    broadcastResultConfirmed: jest.fn(() => Promise.resolve()),
    broadcastMatchDisputed: jest.fn(() => Promise.resolve()),
  }),
}));

import { ConfirmStep } from "@/components/match-flow/steps/confirm-step";
import { ConfirmPanel, ResultBanner } from "@/components/match-flow/steps/confirm-step-panels";

type StepProps = React.ComponentProps<typeof ConfirmStep>;

/** The viewer, with the rating the match stamped: the confirm step must not show it (A25). */
const ME_RATED = { athleteId: "me-1", displayName: "Mina Park", eloBefore: 1498, eloAfter: 1489, eloDelta: -9 };

function renderStep(overrides: Partial<StepProps> = {}) {
  return render(
    <ConfirmStep
      matchId="M1"
      me={ME_RATED}
      opponent={{ athleteId: "opp-1", displayName: "Demo Red" }}
      resultData={{ result: "submission", winnerId: "me-1" }}
      confirmedAthleteIds={[]}
      submissionName={null}
      finishTimeSeconds={null}
      disputeLocksAt={null}
      onCompleted={jest.fn()}
      {...overrides}
    />,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  resetLockSecondsCache();
  mockConfirm.mockResolvedValue({ ok: true, data: {} });
  mockLockSeconds.mockResolvedValue(86_400);
});
afterEach(() => jest.useRealTimers());

describe("ResultBanner subtitle", () => {
  it("says what to do, without the rating sentence (TK-R8, A25)", () => {
    const { getByText, queryByText } = render(
      <ResultBanner resultData={null} currentAthleteId="me-1" />,
    );
    getByText("Confirm if this is right, or dispute it and an admin will review.");
    expect(queryByText(/rating/i)).toBeNull();
    expect(queryByText(/ELO already applied/i)).toBeNull();
  });

  it("subtitle override replaces the default line (practice has no dispute)", () => {
    const { getByText, queryByText } = render(
      <ResultBanner
        resultData={null}
        currentAthleteId="me-1"
        subtitle="Confirm if this is right."
      />,
    );
    getByText("Confirm if this is right.");
    expect(queryByText(/dispute/i)).toBeNull();
  });

  it("keeps the harness verdict and testID", () => {
    const { getByTestId } = render(
      <ResultBanner
        resultData={{ result: "draw" }}
        currentAthleteId="me-1"
      />,
    );
    expect(getByTestId("confirm-verdict").props.children).toBe("DRAW");
    // WP2 draw decision: the draw headline is amber (attention).
    expect(getByTestId("confirm-verdict").props.className).toMatch(/\btext-attention\b/);
  });
});

describe("ConfirmPanel states", () => {
  it("your-call: empty circle and 'Your call', no spinner", () => {
    const { getByText, UNSAFE_queryAllByType } = render(
      <ConfirmPanel label="You" side="you" state="your-call" />,
    );
    getByText("Your call");
    expect(UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
  });

  it("confirming: spinner and 'Confirming...'", () => {
    const { getByText, UNSAFE_queryAllByType } = render(
      <ConfirmPanel label="Demo Red" side="opponent" state="confirming" />,
    );
    getByText("Confirming...");
    expect(UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(1);
  });

  it("confirmed: check, no spinner", () => {
    const { getByText, UNSAFE_queryAllByType } = render(
      <ConfirmPanel label="You" side="you" state="confirmed" />,
    );
    getByText("Confirmed");
    expect(UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
  });
});

describe("ConfirmStep (opponent view, match-flow redesign)", () => {
  it("shows who won, how it ended and the match length, and no rating (A25); keeps the harness verdict", () => {
    const s = renderStep({
      resultData: { result: "submission", winnerId: "opp-1" },
      submissionName: "Rear-naked choke",
      finishTimeSeconds: 377,
    });
    s.getByText("D. Red won");
    s.getByText("HOW IT ENDED");
    expect(s.getByTestId("result-how-it-ended")).toHaveTextContent("Rear-naked choke");
    s.getByText("MATCH LENGTH");
    expect(s.getByTestId("result-match-length")).toHaveTextContent("06:17");
    expect(s.getByTestId("confirm-verdict")).toHaveTextContent("YOU LOST");
    // No rating block, though the viewer's rating moved (A25).
    expect(s.queryByText("YOUR RATING")).toBeNull();
    expect(s.queryByText("1498 \u2192 1489")).toBeNull();
    expect(s.queryByText("\u25bc \u22129")).toBeNull();
    // The helper without the rating sentence (TK-R8).
    expect(s.getByTestId("confirm-helper")).toHaveTextContent("Confirm if this is right, or dispute it and an admin will review.");
    expect(s.queryByText(/rating/i)).toBeNull();
    // The heading and the red CTA both say it.
    expect(s.getAllByText("Confirm result")).toHaveLength(2);
  });

  it("a draw: DRAW is how it ended, and the match length is the clock it reached (A25)", () => {
    const s = renderStep({ resultData: { result: "draw" }, finishTimeSeconds: 300 });
    s.getByText("Draw");
    expect(s.getByTestId("result-how-it-ended")).toHaveTextContent("DRAW");
    expect(s.getByTestId("result-match-length")).toHaveTextContent("05:00");
  });

  it("a draw rebuilt from the DB (no finish time): this phone's clock at the end is its length, else --:--", () => {
    const own = renderStep({ resultData: { result: "draw" }, finishTimeSeconds: null, matchLengthSeconds: 287 });
    expect(own.getByTestId("result-match-length")).toHaveTextContent("04:47");
    own.unmount();
    const none = renderStep({ resultData: { result: "draw" }, finishTimeSeconds: null });
    expect(none.getByTestId("result-how-it-ended")).toHaveTextContent("DRAW");
    expect(none.getByTestId("result-match-length")).toHaveTextContent("--:--");
  });

  it("X-10: draws the tap marks still and silent for the submission winner, none on a draw (Adding Flare, A1)", () => {
    jest.useFakeTimers();
    const sub = renderStep({ resultData: { result: "submission", winnerId: "me-1" }, submissionName: "Armbar" });
    expect(sub.getByTestId("verdict-tap-marks", { includeHiddenElements: true })).toBeTruthy();
    act(() => {
      jest.runAllTimers();
    });
    // No haptic before the athlete confirms: the moment belongs to the verdict.
    expect(mockImpact).not.toHaveBeenCalled();
    sub.unmount();
    const draw = renderStep({ resultData: { result: "draw" }, finishTimeSeconds: 300 });
    expect(draw.queryByTestId("verdict-tap-marks", { includeHiddenElements: true })).toBeNull();
  });

  it("X-10: the loser of a submission sees no tap marks on the recorded-result row (A1, every match)", () => {
    const loss = renderStep({ resultData: { result: "submission", winnerId: "opp-1" }, submissionName: "Armbar" });
    expect(loss.getByTestId("result-how-it-ended")).toHaveTextContent("Armbar");
    expect(loss.queryByTestId("verdict-tap-marks", { includeHiddenElements: true })).toBeNull();
    loss.unmount();
    // Negative control: the same fixture with me as the winner draws them.
    const win = renderStep({ resultData: { result: "submission", winnerId: "me-1" }, submissionName: "Armbar" });
    expect(win.getByTestId("verdict-tap-marks", { includeHiddenElements: true })).toBeTruthy();
  });

  it("the recorder is shown already confirmed (auto-confirmed server-side)", () => {
    const s = renderStep({ confirmedAthleteIds: ["opp-1"] });
    s.getByText("RESULT RECORDED BY D. RED");
    s.getByTestId("confirm-panel-opponent-confirmed");
    s.getByText("D. RED CONFIRMED \u2713");
    s.getByText("WAITING ON YOU");
  });

  it("dispute is a full-size secondary button; leaving counts as confirming, then the lock line (P-Confirm)", () => {
    const locks = new Date(Date.now() + 23.5 * 3_600_000).toISOString();
    const s = renderStep({ disputeLocksAt: locks });
    expect(s.getByTestId("confirm-dispute")).toBeTruthy();
    s.getByText("Dispute result");
    const notes = s.getByTestId("confirm-lock-notes");
    expect(notes).toHaveTextContent("If you leave without disputing, it counts as confirming.Locks automatically in 23 h.");
    expect(s.queryByText(/if nobody disputes/)).toBeNull();
    // dispute_locks_at in hand: no fallback RPC.
    expect(mockLockSeconds).not.toHaveBeenCalled();
  });

  it("falls back to completed_at + match_result_lock_seconds() without dispute_locks_at", async () => {
    const completedAt = new Date(Date.now() - 30 * 60_000).toISOString();
    const s = renderStep({ disputeLocksAt: null, completedAt });
    await s.findByText("Locks automatically in 23 h.");
    s.getByText("If you leave without disputing, it counts as confirming.");
    expect(mockLockSeconds).toHaveBeenCalledTimes(1);
  });

  it("with no lock time at all, keeps the leave line and hard-codes no window", async () => {
    mockLockSeconds.mockResolvedValue(null);
    const s = renderStep({ disputeLocksAt: null, completedAt: new Date().toISOString() });
    await act(async () => {});
    s.getByText("If you leave without disputing, it counts as confirming.");
    expect(s.queryByText(/Locks automatically/)).toBeNull();
  });

  it("hides dispute once the window has closed", () => {
    const s = renderStep({ disputeLocksAt: new Date(Date.now() - 1000).toISOString() });
    expect(s.queryByTestId("confirm-dispute")).toBeNull();
    s.getByText("The dispute window has closed.");
    expect(s.queryByText(/If you leave without disputing/)).toBeNull();
  });

  it("a dispute refused with dispute_window_closed closes the form and hides dispute", async () => {
    mockDispute.mockResolvedValue({ ok: false, error: { code: "DISPUTE_WINDOW_CLOSED", message: "Results lock 24 hours after the match." } });
    const s = renderStep();
    fireEvent.press(s.getByTestId("confirm-dispute"));
    await act(async () => {
      fireEvent.press(s.getByTestId("dispute-submit"));
    });
    expect(s.queryByTestId("dispute-submit")).toBeNull();
    expect(s.queryByTestId("confirm-dispute")).toBeNull();
    s.getByTestId("confirm-result");
  });

  it("before acting: 'Your call' for the viewer, 'Confirming...' for the opponent", () => {
    const { getByTestId } = renderStep();
    getByTestId("confirm-panel-you-your-call");
    getByTestId("confirm-panel-opponent-confirming");
    getByTestId("confirm-result");
    getByTestId("confirm-dispute");
  });

  it("after confirming: shows it, gives a light impact, and moves on while the opponent is pending", async () => {
    jest.useFakeTimers();
    const onCompleted = jest.fn();
    const { getByTestId, queryByTestId, queryByText } = renderStep({ onCompleted });
    await act(async () => {
      fireEvent.press(getByTestId("confirm-result"));
    });
    getByTestId("confirm-panel-you-confirmed");
    getByTestId("confirm-panel-opponent-confirming");
    expect(mockImpact).toHaveBeenCalledWith("light");
    // The verdict that follows is fresh even for an old match (Adding Flare).
    expect(require("@/components/ui/elo-system/play-once").isResultFresh("M1", "2020-01-01T00:00:00Z")).toBe(true);
    expect(mockHapticError).not.toHaveBeenCalled();
    // No leave exit and no dead-end wait: leaving counts as confirming.
    expect(queryByTestId("confirm-leave")).toBeNull();
    expect(queryByText(/Continue without waiting/)).toBeNull();
    expect(queryByText(/confirm later/i)).toBeNull();
    expect(onCompleted).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(1_500);
    });
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it("an athlete who already confirmed (DB row) moves straight on", () => {
    jest.useFakeTimers();
    const onCompleted = jest.fn();
    renderStep({ onCompleted, confirmedAthleteIds: ["me-1"] });
    act(() => {
      jest.advanceTimersByTime(1_500);
    });
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it("a failed confirm buzzes the error haptic and no success impact", async () => {
    mockConfirm.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "nope" } });
    const { getByTestId } = renderStep();
    await act(async () => {
      fireEvent.press(getByTestId("confirm-result"));
    });
    expect(mockHapticError).toHaveBeenCalledTimes(1);
    expect(mockImpact).not.toHaveBeenCalled();
    // Back to the viewer's turn.
    getByTestId("confirm-panel-you-your-call");
  });
});
