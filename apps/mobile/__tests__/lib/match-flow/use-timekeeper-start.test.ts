/**
 * The timekeeper's Start (timekeeper mode spec 4.2 Start, R13; slice M3):
 *  - the gate follows the server's `start_blockers` in their order (the
 *    `_tk_start_blockers` list `start_match` refuses with the first of), and
 *    only then the client's camera gate (D12);
 *  - Start calls `start_match` once per tap, never from an effect and never
 *    again by itself (A29: no automatic retry in timekeeper mode); a success
 *    sends `timer_started` naming the timekeeper and re-reads the match;
 *  - Start and the timekeeper's Leave exclude each other (`StartClaim`,
 *    `useStartClaim`): no Start while a Leave is in flight, no Leave from the
 *    Start's claim on, and none after the Start went through (A5, R21);
 *  - PM29: a blocker refusal says the title alone, any other failure adds
 *    the guidance, an already-started refusal says nothing; with no reply
 *    after SEND_CEILING_MS the press ends as that failure and Start comes
 *    back, while the claim (no Leave) is held until every Start call sent
 *    has answered, and never given back once any call was refused as
 *    already started (the re-read moves the screen).
 */
import * as React from "react";
import { act, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockStart = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  startMatchAsTimekeeper: (...a: unknown[]) => mockStart(...a),
}));

const mockTrackOnce = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: jest.fn(), trackOnce: (...a: unknown[]) => mockTrackOnce(...a) }));

import { mapTimekeeperError } from "@jits/shared/api/timekeeper";
import { toast } from "@/components/ui/toast";
import { MatchSyncProvider } from "@/lib/match-flow/match-sync-context";
import { MatchFlowProvider } from "@/lib/match-flow/match-flow-context";
import type { MatchDetails } from "@jits/shared/api/queries";
import type { MatchRoles } from "@/lib/match-flow/match-roles";
import {
  useStartClaim,
  useTimekeeperStart,
  type StartClaim,
  type StartGate,
} from "@/lib/match-flow/use-timekeeper-start";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";

const OPEN: StartGate = { canStart: true, reason: null };

// The gate itself (blockers, the reason naming the athlete, the camera) is a pure rule of
// `timekeeper-faceoff-view.ts`, table-tested in `timekeeper-faceoff-view.test.ts` (slice C).

describe("useTimekeeperStart", () => {
  const reconcileNow = jest.fn();
  const broadcast = jest.fn(() => Promise.resolve("ok"));
  function wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(
      MatchSyncProvider,
      {
        value: {
          onChannelStatus: () => {},
          reconcileNow,
          markExiting: () => {},
          subscribeSnapshot: () => () => {},
          timekeeperModeSelfId: "tk-1",
        },
      },
      children,
    );
  }
  const claimOk = jest.fn(() => true);
  const release = jest.fn();
  const claim: StartClaim = { claim: claimOk, release };
  const params = (gate: StartGate, c: StartClaim = claim) => ({
    matchId: "M1",
    timekeeperId: "tk-1",
    gate,
    claim: c,
    broadcastTimerStarted: broadcast,
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("calls start_match only on a tap, never by itself", async () => {
    mockStart.mockResolvedValue({ ok: true, data: { startedAt: "2026-10-21T12:00:00.000Z" } });
    renderHook(() => useTimekeeperStart(params(OPEN)), { wrapper });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockStart).not.toHaveBeenCalled();
  });

  it("a closed gate does nothing", async () => {
    const { result } = renderHook(() => useTimekeeperStart(params({ canStart: false, reason: { kind: "waiting_both" } })), { wrapper });
    await act(async () => {
      result.current.start();
    });
    expect(mockStart).not.toHaveBeenCalled();
  });

  it("success: timer_started names the timekeeper, then the match is re-read; Start stays busy", async () => {
    mockStart.mockResolvedValue({ ok: true, data: { startedAt: "2026-10-21T12:00:00.000Z" } });
    const { result } = renderHook(() => useTimekeeperStart(params(OPEN)), { wrapper });
    await act(async () => {
      result.current.start();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(mockStart).toHaveBeenCalledWith({ tag: "client" }, "M1");
    expect(broadcast).toHaveBeenCalledWith("2026-10-21T12:00:00.000Z", "tk-1");
    expect(reconcileNow).toHaveBeenCalled();
    expect(result.current.starting).toBe(true);
    // The claim is kept: Leave stays gone once the Start went through.
    expect(claimOk).toHaveBeenCalledTimes(1);
    expect(release.mock.calls).toEqual([[true]]);
  });

  it("a Leave in flight refuses the claim: no start_match, no toast", async () => {
    const leaving: StartClaim = { claim: jest.fn(() => false), release };
    const { result } = renderHook(() => useTimekeeperStart(params(OPEN, leaving)), { wrapper });
    await act(async () => {
      result.current.start();
    });
    expect(mockStart).not.toHaveBeenCalled();
    expect(result.current.starting).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
  });

  it("a closed gate never claims (Leave stays offered)", async () => {
    const { result } = renderHook(() => useTimekeeperStart(params({ canStart: false, reason: { kind: "waiting_both" } })), { wrapper });
    await act(async () => {
      result.current.start();
    });
    expect(claimOk).not.toHaveBeenCalled();
  });

  it("a double tap starts once", async () => {
    let resolve!: (v: unknown) => void;
    mockStart.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = renderHook(() => useTimekeeperStart(params(OPEN)), { wrapper });
    await act(async () => {
      result.current.start();
      result.current.start();
    });
    expect(mockStart).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolve({ ok: true, data: { startedAt: "2026-10-21T12:00:00.000Z" } });
    });
  });

  it("a refusal says Couldn't start match once, re-reads and is never retried by itself (A29)", async () => {
    jest.useFakeTimers();
    try {
      mockStart.mockResolvedValue({ ok: false, error: { code: "ATHLETES_NOT_READY", message: "Both athletes need to be ready." } });
      const { result } = renderHook(() => useTimekeeperStart(params(OPEN)), { wrapper });
      await act(async () => {
        result.current.start();
      });
      await act(async () => {
        await Promise.resolve();
      });
      expect(result.current.starting).toBe(false);
      // The claim is given back: Leave is offered again.
      expect(release.mock.calls).toEqual([[false]]);
      expect(toast.error).toHaveBeenCalledTimes(1);
      // The deck's title only: a timekeeper-mode surface never shows the server's text (M-R4).
      expect(toast.error).toHaveBeenCalledWith({ text1: "Couldn't start match" });
      expect(reconcileNow).toHaveBeenCalledTimes(1);
      await act(async () => {
        jest.advanceTimersByTime(120_000);
      });
      expect(mockStart).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(broadcast).not.toHaveBeenCalled();
      // Another tap is another single attempt.
      await act(async () => {
        result.current.start();
      });
      await act(async () => {
        await Promise.resolve();
      });
      expect(mockStart).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("useTimekeeperStart, PM29: honest Start", () => {
  const reconcileNow = jest.fn();
  const broadcast = jest.fn(() => Promise.resolve("ok"));
  function wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(
      MatchSyncProvider,
      { value: { onChannelStatus: () => {}, reconcileNow, markExiting: () => {}, subscribeSnapshot: () => () => {}, timekeeperModeSelfId: "tk-1" } },
      children,
    );
  }
  const release = jest.fn();
  const claim: StartClaim = { claim: () => true, release };
  const params = { matchId: "M1", timekeeperId: "tk-1", gate: OPEN, claim, broadcastTimerStarted: broadcast };
  const GUIDANCE = "Check your connection and try again.";

  /** start_match calls whose replies the test hands back, in order. */
  function deferStarts() {
    const replies: ((v: unknown) => void)[] = [];
    mockStart.mockImplementation(() => new Promise((r) => replies.push(r)));
    return (i: number, v: unknown) => act(async () => replies[i](v));
  }

  async function tap(result: { current: { start: () => void } }) {
    await act(async () => {
      result.current.start();
    });
  }

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  it.each([
    ["a blocker refusal: the title alone (the reason line says why)", "WEIGHT_RECHECK_PENDING", { text1: "Couldn't start match" }],
    ["any other failure: the title and the guidance", "NOT_TIMEKEEPER", { text1: "Couldn't start match", description: GUIDANCE }],
  ])("%s", async (_name, code, toastArgs) => {
    mockStart.mockResolvedValue({ ok: false, error: { code, message: "server words" } });
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    expect(toast.error).toHaveBeenCalledWith(toastArgs);
    expect(release.mock.calls).toEqual([[false]]);
    expect(result.current.starting).toBe(false);
  });

  // Every `_tk_start_blockers` HINT `start_match` refuses with, mapped as the
  // shared wrapper maps it: the title alone (UX spec 5.6; COPY-DECK Round 9,
  // "not for blocker refusals"), Leave back and a re-read.
  it.each([
    "timekeeper_required",
    "athletes_not_ready",
    "weight_flagged",
    "weight_recheck_pending",
    "weight_check_pending",
    "timekeeper_not_recording",
  ])("the blocker refusal %s: the title alone, the claim given back, a re-read", async (hint) => {
    const raised = { code: "P0001", hint, message: "server words", details: "" } as Parameters<typeof mapTimekeeperError>[0];
    const error = mapTimekeeperError(raised);
    expect(error.code).not.toBe("UNKNOWN");
    mockStart.mockResolvedValue({ ok: false, error });
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith({ text1: "Couldn't start match" });
    expect(release.mock.calls).toEqual([[false]]);
    expect(reconcileNow).toHaveBeenCalledTimes(1);
  });

  it("already started (MATCH_NOT_PENDING): no toast, a re-read, and the claim is kept (no Leave on a started match)", async () => {
    mockStart.mockResolvedValue({ ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    expect(toast.error).not.toHaveBeenCalled();
    expect(reconcileNow).toHaveBeenCalledTimes(1);
    expect(result.current.starting).toBe(false);
    expect(release).not.toHaveBeenCalled();
  });

  it("a retry refused as already started while the first call is still out, then the first call's late failure: the claim is never given back", async () => {
    const answer = deferStarts();
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    await tap(result);
    expect(mockStart).toHaveBeenCalledTimes(2);
    await answer(1, { ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
    expect(result.current.starting).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();
    // The first call's reply was lost: it fails late, with nothing more said and the claim still held.
    await answer(0, { ok: false, error: { code: "UNKNOWN", message: "network" } });
    expect(release).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("the first call's late already-started refusal after the ceiling: the claim is kept, nothing is said, and it re-reads", async () => {
    const answer = deferStarts();
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    expect(reconcileNow).toHaveBeenCalledTimes(1);
    await answer(0, { ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
    expect(release).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(reconcileNow).toHaveBeenCalledTimes(2);
  });

  // jits-o47s.38 item 1: once a Start was refused as already started, no
  // later failure of any press says "Couldn't start match" (a retry could
  // only be refused); the press still ends and re-reads.
  it("o47s.38 case A: already started, then a new tap whose call fails: no failure toast, the claim never given back", async () => {
    mockStart.mockResolvedValueOnce({ ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    mockStart.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "network" } });
    await tap(result);
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(toast.error).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
    expect(result.current.starting).toBe(false);
    expect(reconcileNow).toHaveBeenCalledTimes(2);
  });

  it("o47s.38 case B: already started, then a new tap with no reply: the ceiling ends it silently", async () => {
    mockStart.mockResolvedValueOnce({ ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    mockStart.mockImplementationOnce(() => new Promise(() => undefined));
    await tap(result);
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    expect(toast.error).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
    expect(result.current.starting).toBe(false);
  });

  it("o47s.38 case C: a first call out past the ceiling, a retry refused as already started, then a third tap whose call throws: nothing more said", async () => {
    const answer = deferStarts();
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    expect(toast.error).toHaveBeenCalledTimes(1);
    await tap(result);
    await answer(1, { ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
    mockStart.mockImplementationOnce(() => Promise.reject(new Error("offline")));
    await tap(result);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();
  });

  it("o47s.38 item 2: a tap refused as already started, then a tap answered UNKNOWN: Leave never comes back", async () => {
    mockStart.mockResolvedValueOnce({ ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
    mockStart.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "network" } });
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    await tap(result);
    expect(release).not.toHaveBeenCalled();
  });

  it("negative: without an already-started refusal, a failed tap still says so and gives Leave back", async () => {
    mockStart.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "network" } });
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    expect(toast.error).toHaveBeenCalledWith({ text1: "Couldn't start match", description: GUIDANCE });
    expect(release.mock.calls).toEqual([[false]]);
  });

  it("a thrown call is a failure with the guidance", async () => {
    mockStart.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    expect(toast.error).toHaveBeenCalledWith({ text1: "Couldn't start match", description: GUIDANCE });
    expect(release.mock.calls).toEqual([[false]]);
  });

  it("no reply: busy until the ceiling, then the failure and Start back; the claim is held until that call answers", async () => {
    const answer = deferStarts();
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS - 1);
    });
    expect(result.current.starting).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.starting).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith({ text1: "Couldn't start match", description: GUIDANCE });
    expect(reconcileNow).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();
    await answer(0, { ok: false, error: { code: "UNKNOWN", message: "network" } });
    expect(release.mock.calls).toEqual([[false]]);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("a retry while the first call is still out: the claim waits for both; the retry's own failure is said", async () => {
    const answer = deferStarts();
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    await tap(result);
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(result.current.starting).toBe(true);
    await answer(0, { ok: false, error: { code: "UNKNOWN", message: "network" } });
    // The retry is still out: no Leave, and the first's late failure is not said again.
    expect(release).not.toHaveBeenCalled();
    expect(result.current.starting).toBe(true);
    expect(toast.error).toHaveBeenCalledTimes(1);
    await answer(1, { ok: false, error: { code: "UNKNOWN", message: "network" } });
    expect(release.mock.calls).toEqual([[false]]);
    expect(result.current.starting).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(2);
  });

  it("a late Start that went through keeps Leave gone, says it started and re-reads", async () => {
    const answer = deferStarts();
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    await answer(0, { ok: true, data: { startedAt: "2026-10-21T12:00:00.000Z" } });
    expect(release.mock.calls).toEqual([[true]]);
    expect(broadcast).toHaveBeenCalledWith("2026-10-21T12:00:00.000Z", "tk-1");
    expect(reconcileNow).toHaveBeenCalledTimes(2);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("an answer in time clears the ceiling: nothing fires later", async () => {
    mockStart.mockResolvedValue({ ok: true, data: { startedAt: "2026-10-21T12:00:00.000Z" } });
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await tap(result);
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS * 2);
    });
    expect(toast.error).not.toHaveBeenCalled();
    expect(result.current.starting).toBe(true);
  });

  it("unmounted with a Start out: the ceiling's timer is cleared and nothing shows", async () => {
    deferStarts();
    const clear = jest.spyOn(global, "clearTimeout");
    try {
      const { result, unmount } = renderHook(() => useTimekeeperStart(params), { wrapper });
      await tap(result);
      const before = clear.mock.calls.length;
      unmount();
      expect(clear.mock.calls.length).toBeGreaterThan(before);
      await act(async () => {
        jest.advanceTimersByTime(SEND_CEILING_MS * 2);
      });
      expect(toast.error).not.toHaveBeenCalled();
    } finally {
      clear.mockRestore();
    }
  });
});

describe("useStartClaim: the face-off's Start and Leave guard", () => {
  const refs = (started = false, cancelled = false) => ({
    startedRef: { current: started },
    cancelledRef: { current: cancelled },
  });

  it("a claim hides Leave; giving it back offers Leave again", () => {
    const r = refs();
    const { result } = renderHook(() => useStartClaim(r.startedRef, r.cancelledRef));
    expect(result.current.claimed).toBe(false);
    let ok = false;
    act(() => {
      ok = result.current.claim.claim();
    });
    expect(ok).toBe(true);
    expect(result.current.claimed).toBe(true);
    act(() => result.current.claim.release(false));
    expect(result.current.claimed).toBe(false);
    expect(r.startedRef.current).toBe(false);
  });

  it("a Start that went through keeps Leave gone and marks the face-off started", () => {
    const r = refs();
    const { result } = renderHook(() => useStartClaim(r.startedRef, r.cancelledRef));
    act(() => {
      result.current.claim.claim();
    });
    act(() => result.current.claim.release(true));
    expect(result.current.claimed).toBe(true);
    expect(r.startedRef.current).toBe(true);
    // Nothing more to claim.
    let again = true;
    act(() => {
      again = result.current.claim.claim();
    });
    expect(again).toBe(false);
  });

  it("a Leave in flight (cancelledRef) refuses the claim", () => {
    const r = refs(false, true);
    const { result } = renderHook(() => useStartClaim(r.startedRef, r.cancelledRef));
    let ok = true;
    act(() => {
      ok = result.current.claim.claim();
    });
    expect(ok).toBe(false);
    expect(result.current.claimed).toBe(false);
  });
});

describe("product analytics (PostHog event 13, match_started, timekeeper mode)", () => {
  const ROLES = { mode: "timekeeper", viewer: "timekeeper" } as unknown as MatchRoles;
  const MATCH = { id: "M1", challenge_id: null } as unknown as MatchDetails;
  function wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(
      MatchSyncProvider,
      {
        value: {
          onChannelStatus: () => {},
          reconcileNow: () => {},
          markExiting: () => {},
          subscribeSnapshot: () => () => {},
          timekeeperModeSelfId: "tk-1",
        },
      },
      React.createElement(MatchFlowProvider, { match: MATCH, roles: ROLES, children }),
    );
  }
  const params = {
    matchId: "M1",
    timekeeperId: "tk-1",
    gate: OPEN,
    claim: { claim: () => true, release: () => {} } as StartClaim,
    broadcastTimerStarted: () => Promise.resolve("ok"),
  };
  beforeEach(() => jest.clearAllMocks());

  it("fires once (trackOnce, keyed by match) after the Start landed", async () => {
    mockStart.mockResolvedValue({ ok: true, data: { startedAt: "2026-10-21T12:00:00.000Z" } });
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await act(async () => {
      result.current.start();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockTrackOnce.mock.calls).toEqual([
      ["match_started:M1", "match_started", { match_id: "M1", mode: "timekeeper", role: "timekeeper", challenge_id: null }],
    ]);
  });

  it("sends nothing for a refused Start", async () => {
    const raised = { code: "P0001", hint: "athletes_not_ready", message: "x", details: "" } as Parameters<typeof mapTimekeeperError>[0];
    mockStart.mockResolvedValue({ ok: false, error: mapTimekeeperError(raised) });
    const { result } = renderHook(() => useTimekeeperStart(params), { wrapper });
    await act(async () => {
      result.current.start();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(mockTrackOnce).not.toHaveBeenCalled();
  });
});
