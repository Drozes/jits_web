/**
 * The self-run start policy on its own (`useDualAutoStart`, timekeeper mode
 * ARCHITECTURE 2.3 "Start policy"; owner decision A29). The face-off tests
 * reach it through the whole face-off; these pin the hook's own inputs and
 * edges that the face-off cannot reach on its own:
 *  - `enabled` false (timekeeper mode's caps) never calls `start_match`, even
 *    with both athletes ready and the weight gate open; the default does;
 *  - a retry attempt refused by the weight gate goes back to the checks, and
 *    the next ready is a new run (its own attempts, its own toast);
 *  - a retry attempt that lost the race follows the DB's started match;
 *  - `stop()` (Leave's) ends a failed run between attempts, and does nothing
 *    with no failure or with a call in flight.
 */
import * as React from "react";
import { act, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockStart = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({ startMatch: (...a: unknown[]) => mockStart(...a) }));
const mockGetMatchDetails = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({ getMatchDetails: (...a: unknown[]) => mockGetMatchDetails(...a) }));
const mockTrackOnce = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: jest.fn(), trackOnce: (...a: unknown[]) => mockTrackOnce(...a) }));

import { toast } from "@/components/ui/toast";
import { MatchFlowProvider } from "@/lib/match-flow/match-flow-context";
import type { MatchDetails } from "@jits/shared/api/queries";
import type { MatchRoles } from "@/lib/match-flow/match-roles";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import { SHIPPED_COPY } from "@/lib/match-flow/timekeeper-copy";
import {
  MAX_START_ATTEMPTS,
  PERSISTENT_RETRY_CAP_MS,
  START_RETRY_BACKOFF_MS,
  persistentRetryDelayMs,
  useDualAutoStart,
} from "@/lib/match-flow/use-dual-auto-start";

const REFUSED = { ok: false, error: { code: "UNKNOWN", message: "Match is not pending" } };
const GATED = { ok: false, error: { code: "WEIGHT_FLAGGED", message: "Weight flagged" } };
const NOT_STARTED = { id: "M1", status: "pending", started_at: null };
const STARTED_AT = "2026-10-21T12:00:03.000Z";

interface Inputs {
  enabled?: boolean;
  opponentReady: boolean;
  canStart: boolean;
}

/**
 * The hook as `useFaceoff` composes it: this athlete's ready is local state,
 * set by a tap and cleared by the weight gate and by giving up (`onWeightGate`,
 * `onGaveUp`), so a refusal never leaves ready set behind the hook's back.
 */
function setup(initial: Inputs & { myReady: boolean }) {
  const startedRef = { current: false };
  const cancelledRef = { current: false };
  const onStarted = jest.fn();
  const onWeightGate = jest.fn();
  const onGaveUp = jest.fn();
  const broadcastTimerStarted = jest.fn(() => Promise.resolve("ok"));
  const hook = renderHook(
    (i: Inputs) => {
      const [myReady, setMyReady] = React.useState(initial.myReady);
      const start = useDualAutoStart({
        matchId: "M1",
        ...i,
        myReady,
        startedRef,
        cancelledRef,
        broadcastTimerStarted,
        onStarted,
        onWeightGate: () => {
          onWeightGate();
          setMyReady(false);
        },
        onGaveUp: () => {
          onGaveUp();
          setMyReady(false);
        },
      });
      return { ...start, myReady, tapReady: () => setMyReady(true) };
    },
    { initialProps: initial },
  );
  return { ...hook, startedRef, cancelledRef, onStarted, onWeightGate, onGaveUp, broadcastTimerStarted };
}

async function settle() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await settle();
}

const BOTH_READY: Inputs & { myReady: boolean } = { myReady: true, opponentReady: true, canStart: true };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockGetMatchDetails.mockResolvedValue(NOT_STARTED);
});
afterEach(() => {
  jest.useRealTimers();
});

describe("the start policy input (enabled)", () => {
  it("false never calls start_match, with both ready and the weight gate open", async () => {
    mockStart.mockResolvedValue({ ok: true, data: { started_at: STARTED_AT } });
    const h = setup({ ...BOTH_READY, enabled: false });
    await advance(30_000);
    expect(mockStart).not.toHaveBeenCalled();
    expect(h.result.current.starting).toBe(false);
    expect(h.onStarted).not.toHaveBeenCalled();
  });

  it("the default (and true) calls it once, and announces the start", async () => {
    for (const enabled of [undefined, true]) {
      jest.clearAllMocks();
      mockStart.mockResolvedValue({ ok: true, data: { started_at: STARTED_AT } });
      const h = setup({ ...BOTH_READY, enabled });
      await settle();
      expect(mockStart).toHaveBeenCalledTimes(1);
      expect(h.broadcastTimerStarted).toHaveBeenCalledWith(STARTED_AT);
      expect(h.onStarted).toHaveBeenCalledWith(STARTED_AT);
      h.unmount();
    }
  });

  it("switching it off mid-run stops the next attempt", async () => {
    mockStart.mockResolvedValue(REFUSED);
    const h = setup(BOTH_READY);
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(1);
    h.rerender({ opponentReady: true, canStart: true, enabled: false });
    await advance(10_000);
    expect(mockStart).toHaveBeenCalledTimes(1);
  });
});

describe("a retry attempt (A29)", () => {
  it("refused by the weight gate: back to the checks, and the next ready is a new run with its own toast", async () => {
    mockStart.mockResolvedValueOnce(REFUSED).mockResolvedValueOnce(GATED).mockResolvedValue(REFUSED);
    const h = setup(BOTH_READY);
    await settle();
    expect(toast.error).toHaveBeenCalledTimes(1);
    await advance(START_RETRY_BACKOFF_MS[0]);
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(h.onWeightGate).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalledWith({ text1: "Match on hold", description: "Weight flagged" });
    expect(h.onGaveUp).not.toHaveBeenCalled();
    expect(h.startedRef.current).toBe(false);
    // Ready is cleared on the gate; nothing more is called meanwhile.
    expect(h.result.current.myReady).toBe(false);
    await advance(10_000);
    expect(mockStart).toHaveBeenCalledTimes(2);
    // A fresh ready is a new run: an attempt at once, and its first failure toasts again.
    act(() => h.result.current.tapReady());
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(3);
    expect(toast.error).toHaveBeenCalledTimes(2);
    // And that run keeps the full bound of its own.
    await advance(START_RETRY_BACKOFF_MS[0]);
    await advance(START_RETRY_BACKOFF_MS[1]);
    expect(mockStart).toHaveBeenCalledTimes(2 + MAX_START_ATTEMPTS);
    expect(h.onGaveUp).toHaveBeenCalledTimes(1);
  });

  it("that lost the race follows the DB's started match, with no second toast and no further call", async () => {
    mockStart.mockResolvedValue(REFUSED);
    mockGetMatchDetails.mockResolvedValueOnce(NOT_STARTED).mockResolvedValue({ id: "M1", status: "in_progress", started_at: STARTED_AT });
    const h = setup(BOTH_READY);
    await settle();
    expect(toast.error).toHaveBeenCalledTimes(1);
    await advance(START_RETRY_BACKOFF_MS[0]);
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(h.onStarted).toHaveBeenCalledWith(STARTED_AT);
    // The loser does not re-announce the winner's start.
    expect(h.broadcastTimerStarted).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
    await advance(30_000);
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(h.onGaveUp).not.toHaveBeenCalled();
  });
});

describe("stop() (Leave during a failed run)", () => {
  it("between attempts: no retry, and ready is given up", async () => {
    mockStart.mockResolvedValue(REFUSED);
    const h = setup(BOTH_READY);
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(1);
    act(() => h.result.current.stop());
    expect(h.onGaveUp).toHaveBeenCalledTimes(1);
    expect(h.result.current.myReady).toBe(false);
    await advance(30_000);
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(h.startedRef.current).toBe(false);
  });

  it("with no failure: nothing (the shipped Leave)", async () => {
    mockStart.mockResolvedValue({ ok: true, data: { started_at: STARTED_AT } });
    const h = setup({ myReady: true, opponentReady: false, canStart: true });
    await settle();
    act(() => h.result.current.stop());
    expect(h.onGaveUp).not.toHaveBeenCalled();
    expect(h.result.current.myReady).toBe(true);
    h.rerender({ opponentReady: true, canStart: true });
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(1);
  });

  it("with a call in flight: nothing (Leave is hidden then, and refuses)", async () => {
    let answer!: (v: unknown) => void;
    mockStart.mockResolvedValue(REFUSED);
    mockStart.mockResolvedValueOnce(REFUSED).mockReturnValueOnce(new Promise((r) => (answer = r)));
    const h = setup(BOTH_READY);
    await settle();
    await advance(START_RETRY_BACKOFF_MS[0]);
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(h.startedRef.current).toBe(true);
    act(() => h.result.current.stop());
    expect(h.onGaveUp).not.toHaveBeenCalled();
    expect(h.result.current.myReady).toBe(true);
    await act(async () => {
      answer(REFUSED);
    });
    await settle();
    // The run goes on as A29 says: still one toast, the last attempt after the 4 s wait.
    expect(toast.error).toHaveBeenCalledTimes(1);
    await advance(START_RETRY_BACKOFF_MS[1]);
    expect(mockStart).toHaveBeenCalledTimes(MAX_START_ATTEMPTS);
    expect(h.onGaveUp).toHaveBeenCalledTimes(1);
  });
});

describe("own-weight rules (plan 5.3 Refusals, section 7)", () => {
  function ownWeight(initial: { myReady: boolean; opponentReady: boolean }, withStale = true) {
    const startedRef = { current: false };
    const cancelledRef = { current: false };
    const onStarted = jest.fn();
    const onStaleView = jest.fn();
    const hook = renderHook(
      (i: { myReady: boolean; opponentReady: boolean }) =>
        useDualAutoStart({
          matchId: "M1",
          myReady: i.myReady,
          opponentReady: i.opponentReady,
          canStart: true,
          startedRef,
          cancelledRef,
          broadcastTimerStarted: jest.fn(() => Promise.resolve("ok")),
          onStarted,
          onWeightGate: jest.fn(),
          onGaveUp: jest.fn(),
          ...(withStale ? { onStaleView } : {}),
        }),
      { initialProps: initial },
    );
    return { ...hook, onStarted, onStaleView };
  }

  it("athletes_not_ready is a stale view: no toast, no retry, the caller re-reads; a fresh pair starts again", async () => {
    mockStart.mockResolvedValue({ ok: false, error: { code: "ATHLETES_NOT_READY", message: "x" } });
    const h = ownWeight({ myReady: true, opponentReady: true });
    await settle();
    expect(h.onStaleView).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime?.(10_000);
    });
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(1);
    // The server's rows show the opponent not ready, then ready again: a new run.
    mockStart.mockResolvedValue({ ok: true, data: { started_at: STARTED_AT, countdown_seconds: 10 } });
    h.rerender({ myReady: true, opponentReady: false });
    await settle();
    h.rerender({ myReady: true, opponentReady: true });
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(h.onStarted).toHaveBeenCalledWith(STARTED_AT, 10);
  });

  it("negative: without onStaleView (a legacy match) the shipped failure path applies", async () => {
    mockStart.mockResolvedValue({ ok: false, error: { code: "ATHLETES_NOT_READY", message: "x" } });
    mockGetMatchDetails.mockResolvedValue(NOT_STARTED);
    const h = ownWeight({ myReady: true, opponentReady: true }, false);
    await settle();
    expect(h.onStaleView).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("a legacy start passes only the instant, as shipped", async () => {
    mockStart.mockResolvedValue({ ok: true, data: { started_at: STARTED_AT } });
    const h = ownWeight({ myReady: true, opponentReady: true }, false);
    await settle();
    expect(h.onStarted).toHaveBeenCalledWith(STARTED_AT);
    expect(h.onStarted.mock.calls[0]).toHaveLength(1);
  });
});

describe("own-weight rules: the run never gives up (REVIEW-B-r1 M-2)", () => {
  function persistent(rearmKey = "k1") {
    const startedRef = { current: false };
    const cancelledRef = { current: false };
    const onStarted = jest.fn();
    const onGaveUp = jest.fn();
    const hook = renderHook(
      (i: { key: string }) =>
        useDualAutoStart({
          matchId: "M1",
          myReady: true,
          opponentReady: true,
          canStart: true,
          startedRef,
          cancelledRef,
          broadcastTimerStarted: jest.fn(() => Promise.resolve("ok")),
          onStarted,
          onWeightGate: jest.fn(),
          onGaveUp,
          onStaleView: jest.fn(),
          persistent: { rearmKey: i.key },
        }),
      { initialProps: { key: rearmKey } },
    );
    return { ...hook, onStarted, onGaveUp };
  }

  it("keeps retrying past the third failure with backoff, toasts once at the third, and starts after the give-up point", async () => {
    mockStart.mockResolvedValue(REFUSED);
    mockGetMatchDetails.mockResolvedValue(NOT_STARTED);
    const h = persistent();
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
    for (const wait of [START_RETRY_BACKOFF_MS[0], START_RETRY_BACKOFF_MS[1]]) {
      await act(async () => {
        jest.advanceTimersByTime(wait);
      });
      await settle();
    }
    expect(mockStart).toHaveBeenCalledTimes(MAX_START_ATTEMPTS);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(h.onGaveUp).not.toHaveBeenCalled();
    // Past the shipped give-up point: a fourth try after the capped wait, and it starts.
    mockStart.mockResolvedValue({ ok: true, data: { started_at: STARTED_AT, countdown_seconds: 3 } });
    await act(async () => {
      jest.advanceTimersByTime(PERSISTENT_RETRY_CAP_MS);
    });
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(MAX_START_ATTEMPTS + 1);
    expect(h.onStarted).toHaveBeenCalledWith(STARTED_AT, 3);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("a state change re-arms a waiting run at once", async () => {
    mockStart.mockResolvedValue(REFUSED);
    mockGetMatchDetails.mockResolvedValue(NOT_STARTED);
    const h = persistent("a");
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(1);
    h.rerender({ key: "b" });
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(2);
  });

  it("the waits: 2 s, 4 s, then 8 s for good", () => {
    expect([1, 2, 3, 4, 9].map(persistentRetryDelayMs)).toEqual([2_000, 4_000, 8_000, 8_000, 8_000]);
  });
});

/**
 * REVIEW-HOLISTIC-MOBILE MAJOR-1 and MINOR-6 (PM-TKS-93): the own-weight run (`persistent`) bounds each call by
 * SEND_CEILING_MS, so a hung `start_match` ends as a failure of the run and Leave comes back (`starting` false,
 * `startedRef` free: the face-off's `canLeave`); its toasts are the deck's words. The legacy run is unchanged.
 */
describe("MAJOR-1 and MINOR-6: the own-weight run is bounded and speaks the deck", () => {
  function run(persistent: boolean) {
    const startedRef = { current: false };
    const cancelledRef = { current: false };
    const onWeightGate = jest.fn();
    const hook = renderHook(() =>
      useDualAutoStart({
        matchId: "M1",
        myReady: true,
        opponentReady: true,
        canStart: true,
        startedRef,
        cancelledRef,
        broadcastTimerStarted: jest.fn(() => Promise.resolve("ok")),
        onStarted: jest.fn(),
        onWeightGate,
        onGaveUp: jest.fn(),
        ...(persistent ? { onStaleView: jest.fn(), persistent: { rearmKey: "k" } } : {}),
      }),
    );
    return { ...hook, startedRef, onWeightGate };
  }
  const NEVER = () => new Promise<never>(() => {});

  it("a start_match that never answers: Leave is back at the ceiling (not starting, the face-off free), and the run tries again", async () => {
    mockStart.mockImplementation(NEVER);
    const h = run(true);
    await settle();
    expect(h.result.current.starting).toBe(true);
    expect(h.startedRef.current).toBe(true);
    await advance(SEND_CEILING_MS - 1);
    expect(h.result.current.starting).toBe(true);
    await advance(1);
    expect(h.result.current.starting).toBe(false);
    expect(h.startedRef.current).toBe(false);
    // No second wait on the lost-race read after no reply at all; the first failure is silent (the shipped waits).
    expect(mockGetMatchDetails).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    // The run goes on after its backoff (a new attempt), Leave free in between.
    await advance(START_RETRY_BACKOFF_MS[0]);
    expect(mockStart).toHaveBeenCalledTimes(2);
  });

  it("negative: the legacy run keeps the shipped unbounded call (still starting long after the ceiling)", async () => {
    mockStart.mockImplementation(NEVER);
    const h = run(false);
    await settle();
    await advance(SEND_CEILING_MS * 3);
    expect(h.result.current.starting).toBe(true);
    expect(h.startedRef.current).toBe(true);
  });

  it("a lost-race read that never answers after a refusal also ends at the ceiling", async () => {
    mockStart.mockResolvedValue(REFUSED);
    mockGetMatchDetails.mockImplementation(NEVER);
    const h = run(true);
    await settle();
    expect(mockGetMatchDetails).toHaveBeenCalledTimes(1);
    expect(h.result.current.starting).toBe(true);
    await advance(SEND_CEILING_MS);
    expect(h.result.current.starting).toBe(false);
    expect(h.startedRef.current).toBe(false);
  });

  it("MINOR-6: the weight gate's toast is the deck's title alone; the third failure says check your connection, never the server's text", async () => {
    mockStart.mockResolvedValue(GATED);
    run(true);
    await settle();
    expect(toast.info).toHaveBeenCalledWith({ text1: SHIPPED_COPY.matchOnHold });
    jest.clearAllMocks();
    mockStart.mockResolvedValue(REFUSED);
    mockGetMatchDetails.mockResolvedValue(NOT_STARTED);
    run(true);
    await settle();
    for (const wait of START_RETRY_BACKOFF_MS) await advance(wait);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith({ text1: SHIPPED_COPY.couldNotStart, description: SHIPPED_COPY.checkConnection });
    expect(JSON.stringify((toast.error as jest.Mock).mock.calls)).not.toContain(REFUSED.error.message);
  });

  it("negative (MINOR-6): the legacy run keeps the shipped toasts with the server's text", async () => {
    // The shipped composition (`setup`): the weight gate and giving up clear this athlete's ready.
    mockStart.mockResolvedValue(GATED);
    const gated = setup(BOTH_READY);
    await settle();
    expect(toast.info).toHaveBeenCalledWith({ text1: "Match on hold", description: GATED.error.message });
    gated.unmount();
    jest.clearAllMocks();
    mockStart.mockResolvedValue(REFUSED);
    mockGetMatchDetails.mockResolvedValue(NOT_STARTED);
    setup(BOTH_READY);
    await settle();
    expect(toast.error).toHaveBeenCalledWith({ text1: "Couldn't start match", description: REFUSED.error.message });
  });
});

/**
 * REVIEW-HOLISTIC-MOBILE Round 2 R2-n2: after a cancel with no reply, a persistent run waits its longest backoff
 * before any start even when no start failed before (`stop()` acts only on a failed run), so no start races the
 * cancel that may still land.
 */
describe("R2-n2: backOff() holds a persistent run with no earlier failure", () => {
  function persistentRun() {
    const startedRef = { current: false };
    const cancelledRef = { current: false };
    const hook = renderHook(
      (i: { opponentReady: boolean }) =>
        useDualAutoStart({
          matchId: "M1",
          myReady: true,
          opponentReady: i.opponentReady,
          canStart: true,
          startedRef,
          cancelledRef,
          broadcastTimerStarted: jest.fn(() => Promise.resolve("ok")),
          onStarted: jest.fn(),
          onWeightGate: jest.fn(),
          onGaveUp: jest.fn(),
          onStaleView: jest.fn(),
          persistent: { rearmKey: "k" },
        }),
      { initialProps: { opponentReady: false } },
    );
    return hook;
  }
  /** Leave's alert is open (held) while the opponent turns ready; nothing has failed. */
  async function heldWhileOpponentReadies() {
    mockStart.mockResolvedValue({ ok: true, data: { started_at: STARTED_AT, countdown_seconds: 3 } });
    const h = persistentRun();
    await settle();
    act(() => h.result.current.hold(true));
    h.rerender({ opponentReady: true });
    await settle();
    expect(mockStart).not.toHaveBeenCalled();
    return h;
  }

  it("the lost cancel's backOff, then the hold released: no start at once, one after the longest backoff", async () => {
    const h = await heldWhileOpponentReadies();
    act(() => {
      h.result.current.backOff();
      h.result.current.hold(false);
    });
    await settle();
    expect(mockStart).not.toHaveBeenCalled();
    await advance(PERSISTENT_RETRY_CAP_MS - 1);
    expect(mockStart).not.toHaveBeenCalled();
    await advance(1);
    expect(mockStart).toHaveBeenCalledTimes(1);
  });

  it("negative: Keep Waiting (the hold released alone) starts at once, as shipped (r2-1)", async () => {
    const h = await heldWhileOpponentReadies();
    act(() => h.result.current.hold(false));
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(1);
  });

  it("negative: stop() with no failed start still does nothing (Leave's shipped semantics)", async () => {
    const h = await heldWhileOpponentReadies();
    act(() => {
      h.result.current.stop();
      h.result.current.hold(false);
    });
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(1);
  });
});

describe("product analytics (PostHog event 13, match_started)", () => {
  const ROLES = { mode: "self_run", viewer: "opponent" } as unknown as MatchRoles;
  const MATCH = { id: "M1", challenge_id: "ch-9" } as unknown as MatchDetails;
  function wrapper({ children }: { children: React.ReactNode }) {
    return (
      <MatchFlowProvider match={MATCH} roles={ROLES}>
        {children}
      </MatchFlowProvider>
    );
  }
  function mountInFlow() {
    return renderHook(
      () =>
        useDualAutoStart({
          matchId: "M1",
          myReady: true,
          opponentReady: true,
          canStart: true,
          startedRef: { current: false },
          cancelledRef: { current: false },
          broadcastTimerStarted: () => Promise.resolve("ok"),
          onStarted: jest.fn(),
          onWeightGate: jest.fn(),
          onGaveUp: jest.fn(),
        }),
      { wrapper },
    );
  }
  const EXPECTED = [
    "match_started:M1",
    "match_started",
    { match_id: "M1", mode: "self_run", role: "opponent", challenge_id: "ch-9" },
  ];

  it("fires once (trackOnce, keyed by match) when this phone's start lands", async () => {
    mockStart.mockResolvedValue({ ok: true, data: { started_at: STARTED_AT } });
    mountInFlow();
    await settle();
    expect(mockTrackOnce.mock.calls).toEqual([EXPECTED]);
  });

  it("fires when the race was lost but the match is live", async () => {
    mockStart.mockResolvedValue(REFUSED);
    mockGetMatchDetails.mockResolvedValue({ id: "M1", status: "in_progress", started_at: STARTED_AT });
    mountInFlow();
    await settle();
    expect(mockTrackOnce.mock.calls).toEqual([EXPECTED]);
  });

  it("sends nothing for a failed start (the race lost to a match that is not live)", async () => {
    mockStart.mockResolvedValue(REFUSED);
    const h = mountInFlow();
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(mockTrackOnce).not.toHaveBeenCalled();
    h.unmount();
  });

  it("sends nothing for a weight-gate refusal", async () => {
    mockStart.mockResolvedValueOnce(GATED).mockReturnValue(new Promise(() => undefined));
    const h = mountInFlow();
    await settle();
    expect(mockStart).toHaveBeenCalled();
    expect(mockTrackOnce).not.toHaveBeenCalled();
    h.unmount();
  });

  it("sends nothing outside a match flow provider (no roles)", async () => {
    mockStart.mockResolvedValue({ ok: true, data: { started_at: STARTED_AT } });
    setup(BOTH_READY);
    await settle();
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(mockTrackOnce).not.toHaveBeenCalled();
  });
});
