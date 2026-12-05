/**
 * The timekeeper's pause against the real timer, the real pause resync and
 * the real live controls (review C-r1 M-1, m-1, m-3, m-8; from the
 * reviewer's scratch test `zz-review-c-stale-ack.test.tsx`, made real):
 *  - M-1: the server took the pause but the reply was lost: the rollback's
 *    own read (direct, or the reconciler's snapshot) applies the server's
 *    pause at once, never held back as stale;
 *  - m-1: an old tap's acceptance landing after a resume never pauses the
 *    phone again while the server runs (it re-reads instead);
 *  - m-3: no resume while the pause syncs;
 *  - m-8: an end pressed while the pause syncs is not rolled back under.
 */
import * as React from "react";
import { act, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockResume = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({
  pauseMatch: jest.fn(),
  resumeMatch: (...a: unknown[]) => mockResume(...a),
}));
const mockGetMatch = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({ getMatchDetails: (...a: unknown[]) => mockGetMatch(...a) }));
const mockPauseAt = jest.fn();
const mockEnd = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  endMatchClock: (...a: unknown[]) => mockEnd(...a),
  pauseMatchAt: (...a: unknown[]) => mockPauseAt(...a),
  leaveMatchAsTimekeeper: jest.fn(),
  mapTimekeeperError: jest.requireActual("@jits/shared/api/timekeeper").mapTimekeeperError,
}));

import { useSessionMatchTimer } from "@jits/shared/hooks/use-session-match-timer";
import { usePauseResync } from "@/lib/match-flow/use-pause-resync";
import { useLiveControls } from "@/lib/match-flow/use-live-controls";
import { MatchSyncProvider } from "@/lib/match-flow/match-sync-context";

const START = "2026-12-05T12:00:00.000Z";
const TAP_MS = Date.parse("2026-12-05T12:02:46.000Z");

function mount() {
  let listener: ((m: never) => void) | null = null;
  const reconcileNow = jest.fn();
  const value = {
    onChannelStatus: jest.fn(),
    reconcileNow,
    markExiting: jest.fn(),
    noteCancelActor: jest.fn(),
    subscribeSnapshot: (l: (m: never) => void) => {
      listener = l;
      return () => undefined;
    },
    timekeeperModeSelfId: "tk-1",
  };
  const sync = {
    broadcastTimerResumed: jest.fn(),
    broadcastTimerPaused: jest.fn(),
    broadcastMatchEnded: jest.fn(() => Promise.resolve("ok")),
    broadcastMatchCancelled: jest.fn(),
  };
  const endedRef = { current: false };
  const onEnded = jest.fn();
  const wrapper = ({ children }: { children: React.ReactNode }) => React.createElement(MatchSyncProvider, { value: value as never }, children);
  const { result } = renderHook(
    () => {
      const timer = usePauseResync(
        useSessionMatchTimer({ durationSeconds: 360, startedAt: START, pausedAt: null, totalPausedDuration: 0 }),
        null,
        0,
      );
      const controls = useLiveControls({ matchId: "M1", timer, sync: sync as never, endedRef, onEnded, endVia: "end_match_clock" });
      return { timer, controls };
    },
    { wrapper },
  );
  const snapshot = (m: Record<string, unknown>) => act(async () => listener?.({ status: "in_progress", total_paused_duration: 0, ...m } as never));
  return { result, sync, reconcileNow, snapshot, endedRef, onEnded };
}

const flush = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
const advance = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(TAP_MS);
  jest.clearAllMocks();
  mockGetMatch.mockResolvedValue(null);
});
afterEach(() => jest.useRealTimers());

describe("M-1: the server took the pause but its reply was lost", () => {
  it("the rollback's own direct read shows the server's pause: applied at once, band PAUSED, the pause hint sent once", async () => {
    const tap = new Date(TAP_MS).toISOString();
    mockPauseAt.mockReturnValueOnce(new Promise(() => undefined));
    const m = mount();
    await act(async () => void m.result.current.controls.handlePauseResume());
    mockGetMatch.mockResolvedValueOnce({ status: "in_progress", paused_at: tap, total_paused_duration: 0 });
    await advance(5_000);
    await flush();
    expect(m.result.current.timer.paused).toBe(true);
    expect(m.result.current.controls.pauseView).toBe("paused");
    expect(m.sync.broadcastTimerPaused).toHaveBeenCalledTimes(1);
    expect(m.sync.broadcastTimerPaused).toHaveBeenCalledWith(tap, "tk-1");
  });

  it("the reconciler's re-read 300 ms after the rollback is applied, not discarded as stale (the reviewer's case)", async () => {
    const tap = new Date(TAP_MS).toISOString();
    mockPauseAt.mockReturnValueOnce(new Promise(() => undefined));
    const m = mount();
    await act(async () => void m.result.current.controls.handlePauseResume());
    await advance(5_000);
    await flush();
    expect(m.reconcileNow).toHaveBeenCalled();
    expect(m.result.current.timer.paused).toBe(false);
    await advance(300);
    await m.snapshot({ paused_at: tap });
    expect(m.result.current.timer.paused).toBe(true);
    expect(m.result.current.controls.pauseView).toBe("paused");
  });

  it("negative: a read that shows the clock running keeps NOT SYNCED and the clock on server time", async () => {
    mockPauseAt.mockReturnValueOnce(new Promise(() => undefined));
    mockGetMatch.mockResolvedValue({ status: "in_progress", paused_at: null, total_paused_duration: 0 });
    const m = mount();
    await act(async () => void m.result.current.controls.handlePauseResume());
    await advance(5_000);
    await flush();
    await m.snapshot({ paused_at: null });
    expect(m.result.current.timer.paused).toBe(false);
    expect(m.result.current.controls.pauseView).toBe("not_synced");
    expect(m.sync.broadcastTimerPaused).not.toHaveBeenCalled();
  });
});

describe("m-1: an old tap's late acceptance after a resume", () => {
  it("never pauses the phone again while the server runs; it re-reads instead (the reviewer's case)", async () => {
    const m = mount();
    let reply1: (v: unknown) => void = () => undefined;
    mockPauseAt.mockReturnValueOnce(new Promise((r) => (reply1 = r)));
    const tap1 = new Date(Date.now()).toISOString();
    await act(async () => void m.result.current.controls.handlePauseResume());
    expect(m.result.current.controls.pauseView).toBe("syncing");
    await advance(5_000);
    await flush();
    expect(m.result.current.timer.paused).toBe(false);
    // The next poll shows the server's pause: applied.
    await advance(5_000);
    await m.snapshot({ paused_at: tap1 });
    expect(m.result.current.timer.paused).toBe(true);
    // The timekeeper resumes and the server resumes.
    mockResume.mockResolvedValueOnce({ ok: true, data: { total_paused_duration: 10 } });
    await act(async () => void m.result.current.controls.handlePauseResume());
    await flush();
    expect(m.result.current.timer.paused).toBe(false);
    const reads = m.reconcileNow.mock.calls.length;
    const hints = m.sync.broadcastTimerPaused.mock.calls.length;
    // Tap 1's acceptance finally lands.
    await act(async () => reply1({ ok: true, data: { pausedAt: tap1 } }));
    await flush();
    expect(m.result.current.timer.paused).toBe(false);
    expect(m.result.current.controls.pauseView).toBe("running");
    expect(m.sync.broadcastTimerPaused.mock.calls.length).toBe(hints);
    expect(m.reconcileNow.mock.calls.length).toBe(reads + 1);
  });

  it("negative: a new tap after the resume is accepted as usual", async () => {
    const m = mount();
    mockPauseAt.mockResolvedValueOnce({ ok: false, error: { code: "PAUSE_TOO_LATE", message: "x" } });
    await act(async () => void m.result.current.controls.handlePauseResume());
    await flush();
    await m.snapshot({ paused_at: null });
    // A second tap, accepted.
    await advance(7_000);
    const tap2 = new Date(Date.now()).toISOString();
    mockPauseAt.mockResolvedValueOnce({ ok: true, data: { pausedAt: tap2 } });
    await act(async () => void m.result.current.controls.handlePauseResume());
    await flush();
    expect(m.result.current.timer.paused).toBe(true);
    expect(m.sync.broadcastTimerPaused).toHaveBeenCalledWith(tap2, "tk-1");
  });
});

describe("m-3: no resume while the pause syncs", () => {
  it("a Resume press while SYNCING (the clock reads paused) sends nothing", async () => {
    mockPauseAt.mockReturnValueOnce(new Promise(() => undefined));
    const m = mount();
    await act(async () => void m.result.current.controls.handlePauseResume());
    expect(m.result.current.timer.paused).toBe(true);
    expect(m.result.current.controls.pauseView).toBe("syncing");
    await act(async () => void m.result.current.controls.handlePauseResume());
    await flush();
    expect(mockResume).not.toHaveBeenCalled();
    expect(mockPauseAt).toHaveBeenCalledTimes(1);
    expect(m.result.current.controls.busy).toBeNull();
  });
});

describe("m-8: an end pressed while the pause syncs", () => {
  it("the 5 s rollback does not run under the ending screen", async () => {
    mockPauseAt.mockReturnValueOnce(new Promise(() => undefined));
    mockEnd.mockReturnValueOnce(new Promise(() => undefined));
    const m = mount();
    await act(async () => void m.result.current.controls.handlePauseResume());
    await act(async () => void m.result.current.controls.handleEnd());
    expect(m.endedRef.current).toBe(true);
    await advance(5_000);
    await flush();
    expect(m.result.current.controls.pauseView).toBe("syncing");
    expect(m.result.current.timer.paused).toBe(true);
    expect(m.reconcileNow).not.toHaveBeenCalled();
  });
});

describe("R2-M1: an end pressed during SYNCING that then fails (review C-r2)", () => {
  /** The reviewer's ordering: tap, END while syncing, the pause answered while the end is out, 6 s, the end fails. */
  async function endFailsAfterSync(m: ReturnType<typeof mount>, pauseReply: unknown, read: unknown) {
    let reply: (v: unknown) => void = () => undefined;
    mockPauseAt.mockReturnValueOnce(new Promise((r) => (reply = r)));
    let endReply: (v: unknown) => void = () => undefined;
    mockEnd.mockReturnValueOnce(new Promise((r) => (endReply = r)));
    await act(async () => void m.result.current.controls.handlePauseResume());
    await act(async () => void m.result.current.controls.handleEnd());
    await act(async () => reply(pauseReply));
    await flush();
    await advance(6_000);
    // m-8 still holds: no rollback while the end is in flight.
    expect(m.result.current.controls.pauseView).toBe("syncing");
    mockGetMatch.mockResolvedValue(read);
    await act(async () => endReply({ ok: false, error: { code: "UNKNOWN", message: "net" } }));
    await flush();
    expect(m.endedRef.current).toBe(false);
  }

  it("the server never paused: NOT SYNCED with the clock on server time; PAUSE and Leave work again (the reviewer's case)", async () => {
    const m = mount();
    await endFailsAfterSync(m, { ok: false, error: { code: "PAUSE_TOO_LATE", message: "x" } }, { status: "in_progress", paused_at: null, total_paused_duration: 0 });
    expect(m.result.current.controls.pauseView).toBe("not_synced");
    expect(m.result.current.timer.paused).toBe(false);
    await advance(10_000);
    await m.snapshot({ paused_at: null });
    // PAUSE goes out again.
    mockPauseAt.mockReturnValueOnce(new Promise(() => undefined));
    await act(async () => void m.result.current.controls.handlePauseResume());
    expect(mockPauseAt).toHaveBeenCalledTimes(2);
    // Leave asks again (after this new pause settles: roll it back first).
    await advance(5_000);
    await flush();
    const { Alert } = require("react-native");
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await act(async () => void m.result.current.controls.handleLeave());
    expect(alert).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });

  it("the server took the pause: band PAUSED from the direct read, and Resume works", async () => {
    const m = mount();
    const tap = new Date(TAP_MS).toISOString();
    await endFailsAfterSync(m, { ok: true, data: { pausedAt: tap } }, { status: "in_progress", paused_at: tap, total_paused_duration: 0 });
    expect(m.result.current.timer.paused).toBe(true);
    expect(m.result.current.controls.pauseView).toBe("paused");
    mockResume.mockResolvedValueOnce({ ok: true, data: { total_paused_duration: 11 } });
    await act(async () => void m.result.current.controls.handlePauseResume());
    await flush();
    expect(mockResume).toHaveBeenCalledTimes(1);
    expect(m.result.current.timer.paused).toBe(false);
  });

  it("an end that fails inside the 5 s leaves the tap's own timeout to fire on time", async () => {
    const m = mount();
    mockPauseAt.mockReturnValueOnce(new Promise(() => undefined));
    let endReply: (v: unknown) => void = () => undefined;
    mockEnd.mockReturnValueOnce(new Promise((r) => (endReply = r)));
    await act(async () => void m.result.current.controls.handlePauseResume());
    await act(async () => void m.result.current.controls.handleEnd());
    await advance(2_000);
    await act(async () => endReply({ ok: false, error: { code: "UNKNOWN", message: "net" } }));
    await flush();
    expect(m.result.current.controls.pauseView).toBe("syncing");
    await advance(3_000);
    await flush();
    expect(m.result.current.controls.pauseView).toBe("not_synced");
  });
});
