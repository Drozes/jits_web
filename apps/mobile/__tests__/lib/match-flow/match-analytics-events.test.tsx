/**
 * PostHog match events from the match-flow hooks (specs/posthog-analytics
 * section 7): match_result_recorded (14), match_disputed (16) and the leave
 * paths of match_abandoned (17). Each fires once, after success, with exactly
 * its listed properties, and nothing on a failure. The mode and role come
 * from the `MatchFlowProvider`; outside one nothing is sent.
 *
 * Sources: lib/match-flow/match-analytics.ts, use-record-result.ts,
 * use-dispute-submit.ts, use-faceoff-leave.ts, use-timekeeper-live-leave.ts
 */
import * as React from "react";
import { Alert } from "react-native";
import { act, renderHook } from "@testing-library/react-native";

const mockTrack = jest.fn();
const mockTrackOnce = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: (...a: unknown[]) => mockTrackOnce(...a),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("expo-haptics", () => ({
  impactAsync: () => Promise.resolve(),
  notificationAsync: () => Promise.resolve(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
}));
jest.mock("@/lib/match-flow/use-haptics", () => ({
  matchHaptics: { resultRecorded: () => Promise.resolve(), error: () => Promise.resolve() },
}));
const mockRecord = jest.fn();
const mockCancel = jest.fn();
const mockDispute = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({
  recordMatchResult: (...a: unknown[]) => mockRecord(...a),
  cancelSessionMatch: (...a: unknown[]) => mockCancel(...a),
  disputeMatchResult: (...a: unknown[]) => mockDispute(...a),
}));
let mockQueued = false;
jest.mock("@/lib/network/mutation-queue", () => ({
  mutationQueue: { enqueue: (_k: string, fn: () => unknown) => fn() },
  isQueuedResult: () => mockQueued,
}));
let mockTkSelf: string | undefined;
jest.mock("@/lib/match-flow/match-sync-context", () => ({
  SEND_GRACE_MS: 1_500,
  useMatchSyncContext: () => ({ reconcileNow: jest.fn(), markExiting: jest.fn(), timekeeperModeSelfId: mockTkSelf }),
  useStepMatchSync: () => ({
    broadcastResultSubmitted: () => Promise.resolve("ok"),
    broadcastResultConfirmed: () => Promise.resolve("ok"),
    broadcastResultClaimed: () => Promise.resolve("ok"),
  }),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: jest.fn(), push: jest.fn() }) }));
jest.mock("@/lib/match-flow/exit-to", () => ({ exitMatchTo: jest.fn() }));
const mockLeaveSeat = jest.fn();
jest.mock("@/lib/match-flow/timekeeper-actions", () => ({
  ...jest.requireActual("@/lib/match-flow/timekeeper-actions"),
  leaveSeat: (...a: unknown[]) => mockLeaveSeat(...a),
}));

import { MatchFlowProvider } from "@/lib/match-flow/match-flow-context";
import type { MatchDetails } from "@jits/shared/api/queries";
import type { MatchRoles } from "@/lib/match-flow/match-roles";
import { abandonStage } from "@/lib/match-flow/match-analytics";
import { useRecordResult } from "@/lib/match-flow/use-record-result";
import { useDisputeSubmit } from "@/lib/match-flow/use-dispute-submit";
import { useFaceoffLeave, type FaceoffLeaveParams } from "@/lib/match-flow/use-faceoff-leave";
import { useTimekeeperLiveLeave } from "@/lib/match-flow/use-timekeeper-live-leave";

const MATCH = { id: "M1", challenge_id: "ch-1" } as unknown as MatchDetails;

function flowWrapper(mode: "self_run" | "timekeeper", viewer: "challenger" | "opponent" | "timekeeper") {
  const roles = { mode, viewer } as unknown as MatchRoles;
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <MatchFlowProvider match={MATCH} roles={roles}>
        {children}
      </MatchFlowProvider>
    );
  };
}

/** Press the destructive button of the last Alert. */
function confirmAlert() {
  const calls = (Alert.alert as jest.Mock).mock.calls;
  const buttons = calls[calls.length - 1][2] as { style?: string; onPress?: () => void }[];
  buttons.find((b) => b.style === "destructive")?.onPress?.();
}

const events = (name: string) => mockTrack.mock.calls.filter(([e]) => e === name).map(([, p]) => p);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  mockQueued = false;
  mockTkSelf = undefined;
});

describe("abandonStage", () => {
  it.each([
    [null, "before_start"],
    ["crew", "before_start"],
    ["weight", "before_start"],
    ["ready", "before_start"],
    ["live", "live"],
    ["end", "after_live"],
    ["result", "after_live"],
    ["confirm", "after_live"],
    ["summary", "after_live"],
  ] as const)("%s is %s", (step, stage) => {
    expect(abandonStage(step)).toBe(stage);
  });
});

describe("match_result_recorded (14)", () => {
  it("fires once after the record landed, with result type and queued", async () => {
    mockRecord.mockResolvedValue({ ok: true, data: {} });
    const { result } = renderHook(() => useRecordResult({ matchId: "M1", onRecorded: jest.fn() }), {
      wrapper: flowWrapper("self_run", "challenger"),
    });
    await act(async () => {
      await result.current.submit({ outcome: "submission", winnerId: "a", submissionCode: "rnc" });
    });
    expect(events("match_result_recorded")).toEqual([
      { match_id: "M1", mode: "self_run", role: "challenger", result_type: "submission", queued: false },
    ]);
  });

  it("marks a result queued offline", async () => {
    mockQueued = true;
    mockRecord.mockResolvedValue({ ok: true, data: { queued: true } });
    const { result } = renderHook(() => useRecordResult({ matchId: "M1", onRecorded: jest.fn() }), {
      wrapper: flowWrapper("self_run", "opponent"),
    });
    await act(async () => {
      await result.current.submit({ outcome: "draw" });
    });
    expect(events("match_result_recorded")).toEqual([
      { match_id: "M1", mode: "self_run", role: "opponent", result_type: "draw", queued: true },
    ]);
  });

  it("sends nothing for a refused record, or outside a provider", async () => {
    mockRecord.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "nope" } });
    const a = renderHook(() => useRecordResult({ matchId: "M1", onRecorded: jest.fn() }), {
      wrapper: flowWrapper("self_run", "challenger"),
    });
    await act(async () => {
      await a.result.current.submit({ outcome: "draw" });
    });
    mockRecord.mockResolvedValue({ ok: true, data: {} });
    const b = renderHook(() => useRecordResult({ matchId: "M1", onRecorded: jest.fn() }));
    await act(async () => {
      await b.result.current.submit({ outcome: "draw" });
    });
    expect(events("match_result_recorded")).toEqual([]);
  });
});

describe("match_disputed (16)", () => {
  function mount() {
    return renderHook(
      () => useDisputeSubmit({ matchId: "M1", onCancel: jest.fn(), onSubmitted: jest.fn() }),
      { wrapper: flowWrapper("timekeeper", "opponent") },
    );
  }

  it("sends has_reason only, never the reason text", async () => {
    mockDispute.mockResolvedValue({ ok: true, data: undefined });
    const { result } = mount();
    await act(async () => {
      await result.current.submit("he tapped late, my name is Jane");
    });
    expect(events("match_disputed")).toEqual([{ match_id: "M1", mode: "timekeeper", has_reason: true }]);
    expect(JSON.stringify(mockTrack.mock.calls)).not.toContain("tapped");
  });

  it("has_reason false with no reason typed, or only whitespace", async () => {
    mockDispute.mockResolvedValue({ ok: true, data: undefined });
    const { result } = mount();
    await act(async () => {
      await result.current.submit("");
    });
    const second = mount();
    await act(async () => {
      await second.result.current.submit("   ");
    });
    expect(events("match_disputed")).toEqual([
      { match_id: "M1", mode: "timekeeper", has_reason: false },
      { match_id: "M1", mode: "timekeeper", has_reason: false },
    ]);
  });

  it("sends nothing for a refused dispute", async () => {
    mockDispute.mockResolvedValue({ ok: false, error: { code: "DISPUTE_WINDOW_CLOSED", message: "closed" } });
    const { result } = mount();
    await act(async () => {
      await result.current.submit("x");
    });
    expect(events("match_disputed")).toEqual([]);
  });
});

describe("match_abandoned from the face-off Leave (17)", () => {
  function mount(leave?: "timekeeper_seat") {
    const viewer = leave ? "timekeeper" : "challenger";
    const mode = leave ? "timekeeper" : "self_run";
    const base = {
      matchId: "M1",
      exitHref: "/arena",
      startedRef: { current: false },
      cancelledRef: { current: false },
      broadcastMatchCancelled: () => Promise.resolve("ok"),
    };
    const params: FaceoffLeaveParams = leave
      ? { ...base, leave, roles: { opponent: null, athletes: [{ shortName: "A" }, { shortName: "B" }], timekeeper: null } as never }
      : base;
    return renderHook(() => useFaceoffLeave(params), { wrapper: flowWrapper(mode, viewer) });
  }

  it("an athlete's cancel sends self_left before the start, once per match", async () => {
    mockCancel.mockResolvedValue({ ok: true, data: undefined });
    const { result } = mount();
    act(() => result.current.leave());
    await act(async () => {
      confirmAlert();
    });
    expect(mockTrackOnce.mock.calls).toEqual([
      [
        "match_abandoned:M1",
        "match_abandoned",
        { match_id: "M1", mode: "self_run", role: "challenger", stage: "before_start", reason: "self_left" },
      ],
    ]);
  });

  it("a refused cancel sends nothing", async () => {
    mockCancel.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const { result } = mount();
    act(() => result.current.leave());
    await act(async () => {
      confirmAlert();
    });
    expect(mockTrackOnce).not.toHaveBeenCalled();
  });

  it("the timekeeper's seat leave sends timekeeper_left; a failed one nothing", async () => {
    mockLeaveSeat.mockResolvedValueOnce("failed");
    const { result } = mount("timekeeper_seat");
    act(() => result.current.leave());
    await act(async () => {
      confirmAlert();
    });
    expect(mockTrackOnce).not.toHaveBeenCalled();
    mockLeaveSeat.mockResolvedValueOnce("unseated");
    act(() => result.current.leave());
    await act(async () => {
      confirmAlert();
    });
    expect(mockTrackOnce.mock.calls).toEqual([
      [
        "match_abandoned:M1",
        "match_abandoned",
        { match_id: "M1", mode: "timekeeper", role: "timekeeper", stage: "before_start", reason: "timekeeper_left" },
      ],
    ]);
  });
});

describe("match_abandoned from the timekeeper's live Leave (17)", () => {
  function mount() {
    return renderHook(
      () =>
        useTimekeeperLiveLeave({
          matchId: "M1",
          endedRef: { current: false },
          busyRef: { current: null },
          setLeaving: jest.fn(),
          broadcastMatchCancelled: () => Promise.resolve("ok"),
        }),
      { wrapper: flowWrapper("timekeeper", "timekeeper") },
    );
  }

  it("a no contest sends timekeeper_left at stage live", async () => {
    mockLeaveSeat.mockResolvedValue("no_contest");
    const { result } = mount();
    act(() => result.current());
    await act(async () => {
      confirmAlert();
    });
    expect(mockTrackOnce.mock.calls).toEqual([
      [
        "match_abandoned:M1",
        "match_abandoned",
        { match_id: "M1", mode: "timekeeper", role: "timekeeper", stage: "live", reason: "timekeeper_left" },
      ],
    ]);
  });

  it("a failed leave, or one the server says moved on, sends nothing", async () => {
    for (const outcome of ["failed", "moved_on"]) {
      mockLeaveSeat.mockResolvedValueOnce(outcome);
      const { result, unmount } = mount();
      act(() => result.current());
      await act(async () => {
        confirmAlert();
      });
      unmount();
    }
    expect(mockTrackOnce).not.toHaveBeenCalled();
  });
});
