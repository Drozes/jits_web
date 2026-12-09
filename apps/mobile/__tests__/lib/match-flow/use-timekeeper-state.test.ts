/**
 * `useTimekeeperState` (lib/match-flow/use-timekeeper-state.ts): the
 * timekeeper-mode state read (`get_timekeeper_match_state`) for the wizard
 * (TEST-PLAN 3.2, M1): re-read on a realtime row, on the 4 s poll, on the
 * return to the foreground and on demand; a two-athlete match
 * (`not_timekeeper_mode`) yields null; a former timekeeper (NOT_PARTICIPANT)
 * is reported as lost access (TK-K17); disabled reads nothing; one read in
 * flight and a stale response never wins.
 */
import { AppState } from "react-native";
import { act, renderHook } from "@testing-library/react-native";

interface MockChannel {
  topic: string;
  bindings: unknown[];
  handlers: (() => void)[];
  status: ((s: string) => void) | null;
}
const mockRealtime: { built: MockChannel[]; registry: Set<unknown> } = { built: [], registry: new Set() };
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    channel: (topic: string) => {
      const chan: Record<string, unknown> & MockChannel = { topic, bindings: [], handlers: [], status: null };
      chan.on = (_e: string, binding: unknown, handler: () => void) => {
        chan.bindings.push(binding);
        chan.handlers.push(handler);
        return chan;
      };
      chan.subscribe = (cb?: (s: string) => void) => {
        chan.status = cb ?? null;
        return chan;
      };
      mockRealtime.built.push(chan);
      mockRealtime.registry.add(chan);
      return chan;
    },
    getChannels: () => [...mockRealtime.registry],
    removeChannel: async (chan: unknown) => {
      mockRealtime.registry.delete(chan);
    },
  },
}));

const mockGetState = jest.fn();
const mockTick = jest.fn();
const mockMyTimekeeping = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  getTimekeeperMatchState: (...a: unknown[]) => mockGetState(...a),
  tickTimekeeperMatch: (...a: unknown[]) => mockTick(...a),
  getMyTimekeeping: (...a: unknown[]) => mockMyTimekeeping(...a),
}));

import {
  COUNTDOWN_VALUE_POLL_MS,
  nextTickDeadline,
  OWN_WEIGHT_FACEOFF_POLL_MS,
  SEAT_END_REASON_RETRY_MS,
  SEAT_END_REASON_WAIT_MS,
  TICK_GRACE_MS,
  TICK_MAX_ATTEMPTS,
  TICK_RETRY_BACKOFF_MS,
  TICK_RETRY_WINDOW_MS,
  tickDeadlines,
  TIMEKEEPER_STATE_POLL_MS,
  timekeeperStatePollMs,
  useTimekeeperState,
} from "@/lib/match-flow/use-timekeeper-state";
import { getServerClockOffsetMs } from "@/lib/arena/incoming-challenges";
import type { TimekeeperMatchState } from "@jits/shared/api/timekeeper";

const STATE = (n: number) => ({ ready: [], startBlockers: [], marker: n });

let appStateHandlers: ((s: string) => void)[] = [];

async function flush() {
  await act(async () => {
    for (let i = 0; i < 4; i++) await Promise.resolve();
  });
}

function setup(enabled = true, pollMs: number | null = TIMEKEEPER_STATE_POLL_MS, matchId = "M1") {
  return renderHook(
    (p: { enabled: boolean; pollMs: number | null; matchId: string }) => useTimekeeperState(p),
    { initialProps: { enabled, pollMs, matchId } },
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockRealtime.built = [];
  mockRealtime.registry.clear();
  appStateHandlers = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation(((_: string, h: (s: string) => void) => {
    appStateHandlers.push(h);
    return { remove: jest.fn() };
  }) as never);
  mockGetState.mockResolvedValue({ ok: true, data: STATE(1) });
  mockTick.mockResolvedValue({ ok: true, data: { applied: [] } });
  mockMyTimekeeping.mockResolvedValue({ ok: true, data: { match: null, endedSeat: null } });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("useTimekeeperState: reads", () => {
  it("reads the match's state on mount", async () => {
    const { result } = setup();
    await flush();
    expect(mockGetState).toHaveBeenCalledWith(expect.anything(), "M1");
    expect(result.current.state).toEqual(STATE(1));
    expect(result.current.lostAccess).toBe(false);
  });

  it("a two-athlete match (not_timekeeper_mode) yields null", async () => {
    mockGetState.mockResolvedValue({ ok: true, data: null });
    const { result } = setup();
    await flush();
    expect(result.current.state).toBeNull();
  });

  it("reads nothing and opens nothing while disabled (a two-athlete match)", async () => {
    const { result } = setup(false);
    await flush();
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    act(() => result.current.refresh());
    await flush();
    expect(mockGetState).not.toHaveBeenCalled();
    expect(mockRealtime.built).toHaveLength(0);
    expect(appStateHandlers).toHaveLength(0);
    expect(result.current.state).toBeNull();
  });

  it("re-reads when a timekeeper-mode row of this match changes", async () => {
    setup();
    await flush();
    const chan = mockRealtime.built[0];
    expect(chan.topic).toMatch(/^timekeeper-state:M1:\d+$/);
    expect(chan.bindings).toEqual(
      [
        "match_ready",
        "match_timekeeper_requests",
        "match_timekeeper_weight_checks",
        // Timekeeper mode, simplified (section 6.9): the queue and the weight flags.
        "match_timekeeper_queue",
        "match_weight_flags",
      ].map((table) => ({
        event: "*",
        schema: "public",
        table,
        filter: "match_id=eq.M1",
      })),
    );
    mockGetState.mockClear();
    mockGetState.mockResolvedValue({ ok: true, data: STATE(2) });
    act(() => chan.handlers[1]());
    await flush();
    expect(mockGetState).toHaveBeenCalledTimes(1);
  });

  it("re-reads on the 4 s poll", async () => {
    setup();
    await flush();
    mockGetState.mockClear();
    for (let i = 0; i < 3; i++) {
      act(() => {
        jest.advanceTimersByTime(TIMEKEEPER_STATE_POLL_MS);
      });
      await flush();
    }
    expect(mockGetState).toHaveBeenCalledTimes(3);
  });

  it("does not poll when the step needs no poll", async () => {
    setup(true, null);
    await flush();
    mockGetState.mockClear();
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    await flush();
    expect(mockGetState).not.toHaveBeenCalled();
  });

  it("re-reads on the return to the foreground, and pauses the poll in the background", async () => {
    setup();
    await flush();
    mockGetState.mockClear();
    act(() => appStateHandlers.forEach((h) => h("background")));
    act(() => {
      jest.advanceTimersByTime(20_000);
    });
    await flush();
    expect(mockGetState).not.toHaveBeenCalled();
    act(() => appStateHandlers.forEach((h) => h("active")));
    await flush();
    expect(mockGetState).toHaveBeenCalledTimes(1);
  });

  it("re-reads on demand (refresh)", async () => {
    const { result } = setup();
    await flush();
    mockGetState.mockClear();
    act(() => result.current.refresh());
    await flush();
    expect(mockGetState).toHaveBeenCalledTimes(1);
  });

  it("re-reads after its channel is rebuilt following a server close (jits-fa9x)", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    setup();
    await flush();
    const first = mockRealtime.built[0];
    act(() => first.status?.("SUBSCRIBED"));
    mockRealtime.registry.delete(first);
    act(() => first.status?.("CLOSED"));
    act(() => {
      jest.advanceTimersByTime(1_000);
    });
    expect(mockRealtime.built).toHaveLength(2);
    mockGetState.mockClear();
    act(() => mockRealtime.built[1].status?.("SUBSCRIBED"));
    await flush();
    expect(mockGetState).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe("useTimekeeperState: results", () => {
  it("reports lost access for NOT_PARTICIPANT (a timekeeper no longer seated, TK-K17)", async () => {
    mockGetState.mockResolvedValue({ ok: false, error: { code: "NOT_PARTICIPANT", message: "x" } });
    const { result } = setup();
    await flush();
    expect(result.current.lostAccess).toBe(true);
    expect(result.current.seatEndReason).toBeNull();
  });

  it("asks the server why the seat ended before reporting the loss (C11, REVIEW-FOUNDATION-r1 m2)", async () => {
    mockGetState.mockResolvedValue({ ok: false, error: { code: "NOT_PARTICIPANT", message: "x" } });
    mockMyTimekeeping.mockResolvedValue({
      ok: true,
      data: { match: null, endedSeat: { matchId: "M1", reason: "camera_denied", endedAt: "T", athletes: [] } },
    });
    const { result } = setup();
    await flush();
    expect(result.current.lostAccess).toBe(true);
    expect(result.current.seatEndReason).toBe("camera_denied");
  });

  it("an ended seat on another match, or no answer in time, reads no reason", async () => {
    mockGetState.mockResolvedValue({ ok: false, error: { code: "NOT_PARTICIPANT", message: "x" } });
    mockMyTimekeeping.mockResolvedValue({
      ok: true,
      data: { match: null, endedSeat: { matchId: "M9", reason: "seat_failed", endedAt: "T", athletes: [] } },
    });
    const other = setup();
    await flush();
    expect(other.result.current.seatEndReason).toBeNull();
    other.unmount();
    mockMyTimekeeping.mockImplementation(() => new Promise(() => undefined));
    const slow = setup();
    await flush();
    expect(slow.result.current.lostAccess).toBe(false);
    act(() => {
      jest.advanceTimersByTime(SEAT_END_REASON_WAIT_MS);
    });
    await flush();
    expect(slow.result.current.lostAccess).toBe(true);
    expect(slow.result.current.seatEndReason).toBeNull();
  });

  it("W2: a reason that answers after 3 s (over the old 1.5 s bound) still lands, within the wait", async () => {
    expect(SEAT_END_REASON_WAIT_MS).toBeGreaterThanOrEqual(5_000);
    mockGetState.mockResolvedValue({ ok: false, error: { code: "NOT_PARTICIPANT", message: "x" } });
    mockMyTimekeeping.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve({ ok: true, data: { match: null, endedSeat: { matchId: "M1", reason: "camera_denied", endedAt: "T", athletes: [] } } }),
            3_000,
          ),
        ),
    );
    const { result } = setup();
    await flush();
    act(() => {
      jest.advanceTimersByTime(1_600);
    });
    await flush();
    // Still waiting where the old bound would already have given up.
    expect(result.current.lostAccess).toBe(false);
    act(() => {
      jest.advanceTimersByTime(1_400);
    });
    await flush();
    expect(result.current.lostAccess).toBe(true);
    expect(result.current.seatEndReason).toBe("camera_denied");
  });

  it("W2: a failed reason read is asked once more inside the wait; two failures read no reason", async () => {
    mockGetState.mockResolvedValue({ ok: false, error: { code: "NOT_PARTICIPANT", message: "x" } });
    mockMyTimekeeping
      .mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "offline" } })
      .mockResolvedValueOnce({ ok: true, data: { match: null, endedSeat: { matchId: "M1", reason: "consent_refused", endedAt: "T", athletes: [] } } });
    const retried = setup();
    await flush();
    expect(retried.result.current.lostAccess).toBe(false);
    act(() => {
      jest.advanceTimersByTime(SEAT_END_REASON_RETRY_MS);
    });
    await flush();
    expect(mockMyTimekeeping).toHaveBeenCalledTimes(2);
    expect(retried.result.current.seatEndReason).toBe("consent_refused");
    retried.unmount();
    mockMyTimekeeping.mockClear();
    mockMyTimekeeping.mockRejectedValue(new Error("down"));
    const failed = setup();
    await flush();
    act(() => {
      jest.advanceTimersByTime(SEAT_END_REASON_RETRY_MS);
    });
    await flush();
    expect(mockMyTimekeeping).toHaveBeenCalledTimes(2);
    expect(failed.result.current.lostAccess).toBe(true);
    expect(failed.result.current.seatEndReason).toBeNull();
  });

  it("keeps the last state on any other failure", async () => {
    const { result } = setup();
    await flush();
    mockGetState.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "offline" } });
    act(() => result.current.refresh());
    await flush();
    expect(result.current.state).toEqual(STATE(1));
    expect(result.current.lostAccess).toBe(false);
  });

  it("survives a read that throws", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockGetState.mockRejectedValueOnce(new Error("boom"));
    const { result } = setup();
    await flush();
    expect(result.current.state).toBeNull();
    act(() => result.current.refresh());
    await flush();
    expect(result.current.state).toEqual(STATE(1));
    warn.mockRestore();
  });

  it("keeps one read in flight and runs one trailing read; the newest answer wins", async () => {
    let release: (v: unknown) => void = () => {};
    mockGetState.mockImplementationOnce(
      () =>
        new Promise((res) => {
          release = res;
        }),
    );
    const { result } = setup();
    act(() => {
      result.current.refresh();
      result.current.refresh();
    });
    expect(mockGetState).toHaveBeenCalledTimes(1);
    mockGetState.mockResolvedValue({ ok: true, data: STATE(3) });
    await act(async () => {
      release({ ok: true, data: STATE(2) });
    });
    await flush();
    expect(mockGetState).toHaveBeenCalledTimes(2);
    expect(result.current.state).toEqual(STATE(3));
  });

  it("starts from nothing for another match", async () => {
    const { result, rerender } = setup();
    await flush();
    expect(result.current.state).toEqual(STATE(1));
    mockGetState.mockImplementation(() => new Promise(() => {}));
    rerender({ enabled: true, pollMs: TIMEKEEPER_STATE_POLL_MS, matchId: "M2" });
    expect(result.current.state).toBeNull();
    expect(mockGetState).toHaveBeenLastCalledWith(expect.anything(), "M2");
  });

  it("drops a late read of the previous match, then reads the new one", async () => {
    let release: (v: unknown) => void = () => {};
    mockGetState.mockImplementationOnce(
      () =>
        new Promise((res) => {
          release = res;
        }),
    );
    const { result, rerender } = setup();
    mockGetState.mockResolvedValue({ ok: true, data: STATE(9) });
    rerender({ enabled: true, pollMs: TIMEKEEPER_STATE_POLL_MS, matchId: "M2" });
    await act(async () => {
      release({ ok: true, data: STATE(1) });
    });
    await flush();
    expect(result.current.state).toEqual(STATE(9));
    expect(mockGetState).toHaveBeenLastCalledWith(expect.anything(), "M2");
  });

  it("never delivers after unmount", async () => {
    let release: (v: unknown) => void = () => {};
    mockGetState.mockImplementationOnce(
      () =>
        new Promise((res) => {
          release = res;
        }),
    );
    const { unmount } = setup();
    unmount();
    expect(mockRealtime.registry.size).toBe(0);
    await act(async () => {
      release({ ok: true, data: STATE(2) });
    });
  });
});

describe("timekeeperStatePollMs", () => {
  it("polls every step but an athlete's verdict", () => {
    for (const step of ["crew", "weight", "ready", "live", "end", "result", "confirm"] as const) {
      expect(timekeeperStatePollMs(step, "challenger")).toBe(4_000);
      expect(timekeeperStatePollMs(step, "timekeeper")).toBe(4_000);
    }
    expect(timekeeperStatePollMs("summary", "timekeeper")).toBe(4_000);
    expect(timekeeperStatePollMs("summary", "opponent")).toBeNull();
    expect(timekeeperStatePollMs(null, "timekeeper")).toBeNull();
  });

  it("the done screen stops once settled; every other step ignores it (jits-o47s.44)", () => {
    expect(timekeeperStatePollMs("summary", "timekeeper", true)).toBeNull();
    expect(timekeeperStatePollMs("summary", "timekeeper", false)).toBe(4_000);
    for (const step of ["crew", "weight", "ready", "live", "end", "result", "confirm"] as const) {
      expect(timekeeperStatePollMs(step, "timekeeper", true)).toBe(4_000);
      expect(timekeeperStatePollMs(step, "challenger", true)).toBe(4_000);
    }
  });
});

describe("timekeeperStatePollMs: the own-weight rules (CONTRACT.md part 2 section 6.9)", () => {
  const twoAthlete = (countdownKnown: boolean, weightRules: "own_only" | "legacy_check" = "own_only") =>
    ({ mode: "self_run", weightRules, countdownKnown }) as const;

  it("a two-athlete own-weight match polls 2 s on the face-off and 1 s on live until the countdown is known", () => {
    expect(timekeeperStatePollMs("ready", "challenger", false, twoAthlete(false))).toBe(OWN_WEIGHT_FACEOFF_POLL_MS);
    expect(timekeeperStatePollMs("live", "opponent", false, twoAthlete(false))).toBe(COUNTDOWN_VALUE_POLL_MS);
    expect(timekeeperStatePollMs("live", "opponent", false, twoAthlete(true))).toBeNull();
    for (const step of ["weight", "end", "result", "confirm", "summary"] as const) {
      expect(timekeeperStatePollMs(step, "challenger", false, twoAthlete(false))).toBeNull();
    }
    expect([OWN_WEIGHT_FACEOFF_POLL_MS, COUNTDOWN_VALUE_POLL_MS]).toEqual([2_000, 1_000]);
  });

  it("a legacy two-athlete match never polls", () => {
    for (const step of ["weight", "ready", "live", "result"] as const) {
      expect(timekeeperStatePollMs(step, "challenger", false, twoAthlete(false, "legacy_check"))).toBeNull();
    }
  });

  it("timekeeper mode keeps the shipped cadence with the rules passed", () => {
    const tk = { mode: "timekeeper", weightRules: "own_only", countdownKnown: false } as const;
    expect(timekeeperStatePollMs("ready", "challenger", false, tk)).toBe(TIMEKEEPER_STATE_POLL_MS);
    expect(timekeeperStatePollMs("summary", "timekeeper", true, tk)).toBeNull();
    expect(timekeeperStatePollMs("summary", "opponent", false, tk)).toBeNull();
  });
});

describe("the client tick (section 6.9, REVIEW-FOUNDATION-r1 M1)", () => {
  const at = (ms: number) => new Date(Date.now() + ms).toISOString();
  const APPLIED = { ok: true, data: { applied: ["step"] } };
  const NOTHING = { ok: true, data: { applied: [] } };

  /**
   * Mount with no poll and run the clock in 100 ms steps up to `untilMs`,
   * recording when each tick fired. The server is modelled by `states`: the
   * read returns `states[k]`, where k is how many ticks so far applied
   * something (an APPLIED answer), clamped to the last one.
   */
  async function tickTimes(states: Record<string, unknown>[], untilMs: number): Promise<number[]> {
    const t0 = Date.now();
    const times: number[] = [];
    let appliedSoFar = 0;
    mockTick.mockImplementation(async () => {
      times.push(Date.now() - t0);
      const answer = (tickAnswers.shift() ?? APPLIED) as { ok: boolean; data?: { applied: string[] } };
      if (answer.ok && answer.data && answer.data.applied.length > 0) appliedSoFar += 1;
      return answer;
    });
    mockGetState.mockImplementation(async () => ({
      ok: true,
      data: { ...STATE(1), ...states[Math.min(appliedSoFar, states.length - 1)] },
    }));
    setup(true, null);
    await flush();
    for (let t = 0; t < untilMs; t += 100) {
      act(() => {
        jest.advanceTimersByTime(100);
      });
      await flush();
    }
    return times;
  }
  let tickAnswers: unknown[] = [];
  beforeEach(() => {
    tickAnswers = [];
  });

  it("tickDeadlines lists every server-enforced deadline once, soonest first; nextTickDeadline skips the done ones", () => {
    const s = {
      ready: [],
      startBlockers: [],
      timeoutAt: at(60_000),
      noContestAt: null,
      flag: { answerBy: at(30_000), decideBy: null },
      queue: [{ status: "asking", expiresAt: at(45_000) }],
      standby: null,
      seat: { seatFailAt: at(20_000) },
      find: { deadlineAt: at(90_000), decisionDeadlineAt: at(60_000) },
    } as unknown as TimekeeperMatchState;
    expect(tickDeadlines(s)).toEqual([at(20_000), at(30_000), at(45_000), at(60_000), at(90_000)]);
    expect(nextTickDeadline(s)).toBe(at(20_000));
    expect(nextTickDeadline(s, new Set([at(20_000), at(30_000)]))).toBe(at(45_000));
    expect(tickDeadlines(STATE(1) as unknown as TimekeeperMatchState)).toEqual([]);
    expect(nextTickDeadline(STATE(1) as unknown as TimekeeperMatchState)).toBeNull();
  });

  // [label, server states by ticks applied so far, the server's answers in order, how long to run, tick times (ms after mount)]
  const ROWS: [string, () => Record<string, unknown>[], unknown[], number, number[]][] = [
    [
      "one deadline: once, at the deadline plus the grace, never before; gone from the re-read, never again",
      () => [{ timeoutAt: at(5_000) }, {}],
      [APPLIED],
      20_000,
      [5_500],
    ],
    [
      "several deadlines in a row: the passed finder deadline stays in the state (bounded retries), the decision deadline is still ticked",
      () => [
        { find: { deadlineAt: at(10_000), decisionDeadlineAt: null } },
        { find: { deadlineAt: at(10_000), decisionDeadlineAt: at(70_000) } },
        { find: null },
      ],
      [APPLIED, NOTHING, NOTHING, APPLIED],
      80_000,
      [10_500, 11_500, 13_500, 70_500],
    ],
    [
      "an answered flag: answer-by passes with nothing due, decide-by is still ticked",
      () => [{ flag: { answerBy: at(5_000), decideBy: at(20_000) } }, {}],
      [NOTHING, NOTHING, NOTHING, APPLIED],
      30_000,
      [5_500, 6_500, 8_500, 20_500],
    ],
    [
      "an early fire: still shown after the tick, ticked again after the backoff, gone once applied",
      () => [{ seat: { seatFailAt: at(3_000) } }, {}],
      [NOTHING, APPLIED],
      20_000,
      [3_500, 4_500],
    ],
    [
      "R2-N1: a tick that applies an earlier deadline does not retire a later one still shown",
      // A (5.0 s) ticks early and applies nothing; B (5.05 s) ticks and the server applies A only; B is still shown, so B is ticked again.
      () => [{ timeoutAt: at(5_000), noContestAt: at(5_050) }, { noContestAt: at(5_050) }, {}],
      [NOTHING, APPLIED, APPLIED],
      20_000,
      [5_500, 5_550, 6_550],
    ],
    [
      "a refusal (RATE_LIMITED) is retried while the deadline is shown, at most three times in all",
      () => [{ standby: { until: at(2_000) } }],
      [{ ok: false, error: { code: "RATE_LIMITED" } }, { ok: false, error: { code: "RATE_LIMITED" } }, { ok: false, error: { code: "RATE_LIMITED" } }],
      30_000,
      [2_500, 3_500, 5_500],
    ],
    [
      "a stale deadline (passed long before the mount): one tick, no retry",
      () => [{ timeoutAt: at(-60_000) }],
      [NOTHING],
      10_000,
      [0],
    ],
  ];

  it.each(ROWS)("%s", async (_label, states, answers, untilMs, expected) => {
    tickAnswers = [...answers];
    const times = await tickTimes(states(), untilMs);
    // Each tick lands within the 100 ms step that contains its due time.
    expect(times.length).toBe(expected.length);
    times.forEach((t, i) => {
      expect(t).toBeGreaterThanOrEqual(expected[i]);
      expect(t).toBeLessThan(expected[i] + 100);
    });
    expect(mockTick).toHaveBeenCalledWith(expect.anything(), "M1");
  });

  it("re-reads after every tick", async () => {
    tickAnswers = [APPLIED];
    mockGetState.mockResolvedValue({ ok: true, data: { ...STATE(1), timeoutAt: at(1_000) } });
    setup(true, null);
    await flush();
    mockGetState.mockClear();
    act(() => {
      jest.advanceTimersByTime(1_000 + TICK_GRACE_MS);
    });
    await flush();
    expect(mockTick).toHaveBeenCalledTimes(1);
    expect(mockGetState).toHaveBeenCalledTimes(1);
  });

  it("the first read of a pending timekeeper-mode match with a finder ticks at once (PM-TKS-30), only once", async () => {
    mockGetState.mockResolvedValue({
      ok: true,
      data: { ...STATE(1), mode: "timekeeper", status: "pending", find: { deadlineAt: null, decisionDeadlineAt: null } },
    });
    setup();
    await flush();
    expect(mockTick).toHaveBeenCalledTimes(1);
    act(() => {
      jest.advanceTimersByTime(TIMEKEEPER_STATE_POLL_MS * 2);
    });
    await flush();
    expect(mockTick).toHaveBeenCalledTimes(1);
  });

  it("ticks nothing while disabled, and nothing in the background", async () => {
    mockGetState.mockResolvedValue({ ok: true, data: { ...STATE(1), timeoutAt: at(1_000) } });
    setup(false);
    await flush();
    act(() => {
      jest.advanceTimersByTime(5_000);
    });
    expect(mockTick).not.toHaveBeenCalled();
    setup();
    await flush();
    act(() => appStateHandlers.forEach((h) => h("background")));
    act(() => {
      jest.advanceTimersByTime(5_000);
    });
    await flush();
    expect(mockTick).not.toHaveBeenCalled();
  });

  it("the retry rule's constants", () => {
    expect([TICK_GRACE_MS, TICK_RETRY_BACKOFF_MS, TICK_MAX_ATTEMPTS, TICK_RETRY_WINDOW_MS]).toEqual([500, 1_000, 3, 15_000]);
  });
});

// Last in the file: it establishes the module-wide server clock estimate.
describe("every read is a server clock sample (section 6.2)", () => {
  it("feeds server_now at the request's midpoint into the Arena estimator", async () => {
    const serverNow = new Date(Date.now() - 5_000).toISOString();
    mockGetState.mockResolvedValue({ ok: true, data: { ...STATE(1), serverNow } });
    setup();
    await flush();
    // The device is 5 s ahead of the server (the read resolves in the same instant under fake timers).
    expect(getServerClockOffsetMs()).toBe(5_000);
  });
});
