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
jest.mock("@jits/shared/api/timekeeper", () => ({
  getTimekeeperMatchState: (...a: unknown[]) => mockGetState(...a),
  tickTimekeeperMatch: (...a: unknown[]) => mockTick(...a),
}));

import {
  COUNTDOWN_VALUE_POLL_MS,
  nextTickDeadline,
  OWN_WEIGHT_FACEOFF_POLL_MS,
  TICK_GRACE_MS,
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

describe("the client tick (section 6.9)", () => {
  const at = (ms: number) => new Date(Date.now() + ms).toISOString();

  it("nextTickDeadline takes the earliest server-enforced deadline, and null without one", () => {
    const s = {
      ready: [],
      startBlockers: [],
      timeoutAt: at(60_000),
      noContestAt: null,
      flag: { answerBy: at(30_000), decideBy: null },
      queue: [{ status: "asking", expiresAt: at(45_000) }],
      standby: null,
      seat: { seatFailAt: at(20_000) },
      find: { deadlineAt: at(90_000), decisionDeadlineAt: null },
    } as unknown as TimekeeperMatchState;
    expect(nextTickDeadline(s)).toBe(s.seat!.seatFailAt);
    expect(nextTickDeadline(STATE(1) as unknown as TimekeeperMatchState)).toBeNull();
  });

  it("ticks once at the deadline plus the grace, then re-reads; the same deadline never ticks twice", async () => {
    const deadline = at(10_000);
    mockGetState.mockResolvedValue({ ok: true, data: { ...STATE(1), timeoutAt: deadline } });
    setup(true, null); // no poll: every read below is the tick's
    await flush();
    mockGetState.mockClear();
    act(() => {
      jest.advanceTimersByTime(10_000 + TICK_GRACE_MS - 50);
    });
    expect(mockTick).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(100);
    });
    await flush();
    expect(mockTick).toHaveBeenCalledTimes(1);
    expect(mockTick).toHaveBeenCalledWith(expect.anything(), "M1");
    expect(mockGetState).toHaveBeenCalledTimes(1);
    // The re-read still carries the same deadline: no second tick.
    act(() => {
      jest.advanceTimersByTime(30_000);
    });
    await flush();
    expect(mockTick).toHaveBeenCalledTimes(1);
  });

  it("a refused tick (RATE_LIMITED) is ignored and still re-reads", async () => {
    mockTick.mockResolvedValue({ ok: false, error: { code: "RATE_LIMITED" } });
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
