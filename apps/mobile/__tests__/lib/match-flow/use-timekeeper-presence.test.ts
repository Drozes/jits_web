/**
 * `useTimekeeperPresence` (lib/match-flow/use-timekeeper-presence.ts; slice
 * M4, TEST-PLAN 3.2): the seated timekeeper's 15 s heartbeat
 * (`touch_match_timekeeper`, R23), only while seated and in the foreground,
 * and it stops on exit: unmount, the seat or the match gone, or a refusal
 * that says so. iOS `inactive` (the notification shade) is not background.
 */
import { AppState } from "react-native";
import { act, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
const mockTouch = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  touchMatchTimekeeper: (...a: unknown[]) => mockTouch(...a),
}));
const mockBackgrounded = jest.fn();
jest.mock("@/lib/match-flow/timekeeper-telemetry", () => ({
  logTimekeeperBackgrounded: (...a: unknown[]) => mockBackgrounded(...a),
}));

import {
  LOST_BEAT_MS,
  TIMEKEEPER_HEARTBEAT_MS,
  clearTimekeeperSeat,
  noteTimekeeperSeat,
  timekeeperSeatNote,
  useTimekeeperPresence,
} from "@/lib/match-flow/use-timekeeper-presence";

/** A normal beat: the camera as last noted (null leaves the server's value). */
const BEAT = (cameraReady: boolean | null = null) => ({ cameraReady });

const OK = { ok: true, data: { seenAt: "2026-10-20T12:00:00Z" } };
let appStateHandlers: ((s: string) => void)[] = [];

async function flush() {
  await act(async () => {
    for (let i = 0; i < 4; i++) await Promise.resolve();
  });
}

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await flush();
}

function setAppState(next: string) {
  act(() => {
    for (const h of appStateHandlers) h(next);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  appStateHandlers = [];
  mockTouch.mockResolvedValue(OK);
  jest.spyOn(AppState, "addEventListener").mockImplementation(((_e: string, h: (s: string) => void) => {
    appStateHandlers.push(h);
    return {
      remove: () => {
        appStateHandlers = appStateHandlers.filter((x) => x !== h);
      },
    };
  }) as never);
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
  clearTimekeeperSeat();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("while seated and in the foreground", () => {
  it("beats at once, then every 15 s, for this match", async () => {
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    expect(mockTouch).toHaveBeenCalledTimes(1);
    expect(mockTouch).toHaveBeenCalledWith({ tag: "client" }, "M1", BEAT());
    await advance(TIMEKEEPER_HEARTBEAT_MS - 1);
    expect(mockTouch).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(mockTouch).toHaveBeenCalledTimes(2);
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(4);
  });

  it("is 15 s, a quarter of the 60 s the server waits before it reads offline", () => {
    expect(TIMEKEEPER_HEARTBEAT_MS).toBe(15_000);
  });

  it("a slow beat makes the next tick skip, never two calls at once", async () => {
    let resolve: (v: unknown) => void = () => undefined;
    mockTouch.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(1);
    resolve(OK);
    await flush();
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(2);
  });

  it("a beat that never settles (a dead connection, no HTTP timeout) does not silence the seat", async () => {
    mockTouch.mockImplementationOnce(() => new Promise(() => undefined));
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    expect(LOST_BEAT_MS).toBeGreaterThan(TIMEKEEPER_HEARTBEAT_MS);
    expect(LOST_BEAT_MS).toBeLessThan(TIMEKEEPER_HEARTBEAT_MS * 2);
    // One tick skips while the beat might still land; the next presumes it lost.
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(1);
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(2);
    // The network is back: one beat per tick from here on.
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(3);
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(4);
  });

  it("at most one beat per tick while every beat hangs", async () => {
    mockTouch.mockImplementation(() => new Promise(() => undefined));
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    for (let tick = 1; tick <= 8; tick++) {
      const before = mockTouch.mock.calls.length;
      await advance(TIMEKEEPER_HEARTBEAT_MS);
      expect(mockTouch.mock.calls.length - before).toBeLessThanOrEqual(1);
    }
    // A lost beat is replaced every other tick: 1 at once, then ticks 2, 4, 6 and 8.
    expect(mockTouch).toHaveBeenCalledTimes(5);
  });

  it("a late settle of a lost beat never clears the gate of the beat that replaced it", async () => {
    const pending: ((v: unknown) => void)[] = [];
    mockTouch.mockImplementation(() => new Promise((r) => pending.push(r)));
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    await advance(TIMEKEEPER_HEARTBEAT_MS * 2);
    expect(mockTouch).toHaveBeenCalledTimes(2);
    // The lost first beat lands late, while the second is still in flight.
    pending[0](OK);
    await flush();
    // The second beat's own gate still holds: the next tick skips.
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(2);
    pending[1](OK);
    await flush();
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(3);
  });

  it("keeps beating through a network failure (a rejection or an unknown refusal)", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockTouch.mockRejectedValueOnce(new Error("offline"));
    mockTouch.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(3);
  });
});

describe("only while seated", () => {
  it("never beats when not seated (an athlete, a two-athlete match, a finished match)", async () => {
    renderHook(() => useTimekeeperPresence("M1", false));
    await advance(TIMEKEEPER_HEARTBEAT_MS * 3);
    expect(mockTouch).not.toHaveBeenCalled();
    expect(appStateHandlers).toHaveLength(0);
  });

  it("stops when the seat goes (the match cancelled or completed) and starts again if it comes back", async () => {
    const { rerender } = renderHook(({ seated }: { seated: boolean }) => useTimekeeperPresence("M1", seated), {
      initialProps: { seated: true },
    });
    await flush();
    expect(mockTouch).toHaveBeenCalledTimes(1);
    rerender({ seated: false });
    await advance(TIMEKEEPER_HEARTBEAT_MS * 3);
    expect(mockTouch).toHaveBeenCalledTimes(1);
    rerender({ seated: true });
    await flush();
    expect(mockTouch).toHaveBeenCalledTimes(2);
  });

  it.each(["NOT_TIMEKEEPER", "NOT_PARTICIPANT", "NOT_TIMEKEEPER_MODE", "MATCH_NOT_PENDING"])(
    "stops on %s (the server says this phone no longer holds a live seat)",
    async (code) => {
      mockTouch.mockResolvedValue({ ok: false, error: { code, message: "x" } });
      renderHook(() => useTimekeeperPresence("M1", true));
      await flush();
      await advance(TIMEKEEPER_HEARTBEAT_MS * 4);
      expect(mockTouch).toHaveBeenCalledTimes(1);
    },
  );

  it("a new match beats for that match", async () => {
    const { rerender } = renderHook(({ id }: { id: string }) => useTimekeeperPresence(id, true), { initialProps: { id: "M1" } });
    await flush();
    rerender({ id: "M2" });
    await flush();
    expect(mockTouch).toHaveBeenLastCalledWith({ tag: "client" }, "M2", BEAT());
  });
});

describe("the foreground and exit", () => {
  it("sends one background beat, stops in the background, and beats again at once on the return (B-15)", async () => {
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    setAppState("background");
    await advance(TIMEKEEPER_HEARTBEAT_MS * 3);
    // The beat at mount, then the one background beat, and nothing while away.
    expect(mockTouch).toHaveBeenCalledTimes(2);
    expect(mockTouch).toHaveBeenLastCalledWith({ tag: "client" }, "M1", { cameraReady: null, backgrounded: true });
    setAppState("active");
    await flush();
    expect(mockTouch).toHaveBeenCalledTimes(3);
    // The return is a normal beat, which clears `backgrounded_at` on the server.
    expect(mockTouch).toHaveBeenLastCalledWith({ tag: "client" }, "M1", BEAT());
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(4);
  });

  it("negative: iOS inactive sends no background beat", async () => {
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    setAppState("inactive");
    await flush();
    expect(mockTouch.mock.calls.some((c) => (c[2] as { backgrounded?: boolean }).backgrounded)).toBe(false);
  });

  it("logs the time away on the return, with the seat's phase (section 13)", async () => {
    noteTimekeeperSeat("M1", { phase: "after_start" });
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    setAppState("background");
    await advance(42_000);
    expect(mockBackgrounded).not.toHaveBeenCalled();
    setAppState("active");
    await flush();
    expect(mockBackgrounded).toHaveBeenCalledTimes(1);
    expect(mockBackgrounded).toHaveBeenCalledWith({ matchId: "M1", phase: "after_start", secondsAway: 42 });
  });

  it("before the start by default (the face-off notes it)", async () => {
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    setAppState("background");
    await advance(5_000);
    setAppState("active");
    await flush();
    expect(mockBackgrounded).toHaveBeenCalledWith({ matchId: "M1", phase: "before_start", secondsAway: 5 });
  });

  it("keeps beating while iOS is inactive (notification shade, app switcher)", async () => {
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    setAppState("inactive");
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenCalledTimes(2);
  });

  it("does not beat when it mounts in the background", async () => {
    Object.defineProperty(AppState, "currentState", { value: "background", configurable: true });
    renderHook(() => useTimekeeperPresence("M1", true));
    await advance(TIMEKEEPER_HEARTBEAT_MS * 2);
    expect(mockTouch).not.toHaveBeenCalled();
  });

  it("stops on unmount (the wizard exits) and drops its AppState listener", async () => {
    const { unmount } = renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    unmount();
    await advance(TIMEKEEPER_HEARTBEAT_MS * 3);
    expect(mockTouch).toHaveBeenCalledTimes(1);
    expect(appStateHandlers).toHaveLength(0);
  });
});

describe("the camera on the seat (B-14)", () => {
  it("a camera note beats at once with camera_ready, and every later beat carries it", async () => {
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    expect(mockTouch).toHaveBeenCalledTimes(1);
    act(() => noteTimekeeperSeat("M1", { cameraReady: true }));
    await flush();
    expect(mockTouch).toHaveBeenCalledTimes(2);
    expect(mockTouch).toHaveBeenLastCalledWith({ tag: "client" }, "M1", BEAT(true));
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(mockTouch).toHaveBeenLastCalledWith({ tag: "client" }, "M1", BEAT(true));
  });

  it("negative: the same note again sends nothing; another match's note sends nothing", async () => {
    noteTimekeeperSeat("M1", { cameraReady: true });
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    expect(mockTouch).toHaveBeenCalledTimes(1);
    act(() => noteTimekeeperSeat("M1", { cameraReady: true }));
    act(() => noteTimekeeperSeat("M2", { cameraReady: false }));
    await flush();
    expect(mockTouch).toHaveBeenCalledTimes(1);
  });

  it("a note while a beat is out goes once that beat settles", async () => {
    let settle: (v: unknown) => void = () => undefined;
    mockTouch.mockImplementationOnce(() => new Promise((r) => (settle = r)));
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    act(() => noteTimekeeperSeat("M1", { cameraReady: false }));
    await flush();
    expect(mockTouch).toHaveBeenCalledTimes(1);
    await act(async () => settle(OK));
    await flush();
    expect(mockTouch).toHaveBeenCalledTimes(2);
    expect(mockTouch).toHaveBeenLastCalledWith({ tag: "client" }, "M1", BEAT(false));
  });

  it("the notes go with the seat", async () => {
    noteTimekeeperSeat("M1", { cameraReady: true, phase: "after_start" });
    const { unmount } = renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    unmount();
    expect(timekeeperSeatNote("M1")).toEqual({ cameraReady: null, phase: "before_start" });
  });
});

describe("the background beat's order (review C-r1 m-2)", () => {
  const kinds = () => mockTouch.mock.calls.map((c) => ((c[2] as { backgrounded?: boolean }).backgrounded ? "background" : "beat"));

  it("a beat still in flight when the app goes to the background goes first; the background beat follows once it settles", async () => {
    let settle: (v: unknown) => void = () => undefined;
    mockTouch.mockImplementationOnce(() => new Promise((r) => (settle = r)));
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    setAppState("background");
    await flush();
    // Held behind the beat in flight: a later-arriving plain beat would clear `backgrounded_at`.
    expect(kinds()).toEqual(["beat"]);
    await act(async () => settle(OK));
    await flush();
    expect(kinds()).toEqual(["beat", "background"]);
  });

  it("a beat in flight that never settles holds the background beat no longer than a lost beat", async () => {
    mockTouch.mockImplementationOnce(() => new Promise(() => undefined));
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    setAppState("background");
    await advance(LOST_BEAT_MS - 1);
    expect(kinds()).toEqual(["beat"]);
    await advance(1);
    expect(kinds()).toEqual(["beat", "background"]);
  });

  it("the return beat goes after the background beat has settled", async () => {
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    let settleBackground: (v: unknown) => void = () => undefined;
    mockTouch.mockImplementationOnce(() => new Promise((r) => (settleBackground = r)));
    setAppState("background");
    await flush();
    expect(kinds()).toEqual(["beat", "background"]);
    setAppState("active");
    await flush();
    expect(kinds()).toEqual(["beat", "background"]);
    await act(async () => settleBackground(OK));
    await flush();
    expect(kinds()).toEqual(["beat", "background", "beat"]);
  });
});

// jits-3dc2 (Android): the camera and microphone asks of this seat show a
// system dialog that reports "background". The beat keeps flowing through it
// (CONTRACT part 2, 5.4) and no AWAY is stamped; Home pressed with the dialog
// up sends the background beat once it settles. iOS never ignores.
describe("the Android permission dialog (jits-3dc2)", () => {
  const RN = require("react-native");
  const ORIGINAL_OS = RN.Platform.OS;
  const perms = () =>
    jest.requireActual("@/lib/permissions/permission-request") as typeof import("@/lib/permissions/permission-request");
  const backgroundBeats = () => mockTouch.mock.calls.filter((c) => (c[2] as { backgrounded?: boolean }).backgrounded).length;

  afterEach(() => {
    Object.defineProperty(RN.Platform, "OS", { value: ORIGINAL_OS, configurable: true });
    perms().__resetPermissionRequestsForTests();
  });

  it("a dialog's background sends no background beat and the beat keeps going", async () => {
    Object.defineProperty(RN.Platform, "OS", { value: "android", configurable: true });
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    let answer!: () => void;
    let request!: Promise<void>;
    act(() => {
      request = perms().trackPermissionRequest(() => new Promise<void>((r) => (answer = r)));
    });
    setAppState("background");
    await advance(TIMEKEEPER_HEARTBEAT_MS);
    expect(backgroundBeats()).toBe(0);
    expect(mockTouch).toHaveBeenCalledTimes(2);
    await act(async () => {
      answer();
      await request;
    });
    setAppState("active");
    await flush();
    expect(backgroundBeats()).toBe(0);
    expect(mockBackgrounded).not.toHaveBeenCalled();
  });

  it("Home pressed with the dialog up: the background beat goes once the prompt settles", async () => {
    Object.defineProperty(RN.Platform, "OS", { value: "android", configurable: true });
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    let answer!: () => void;
    let request!: Promise<void>;
    act(() => {
      request = perms().trackPermissionRequest(() => new Promise<void>((r) => (answer = r)));
    });
    Object.defineProperty(AppState, "currentState", { value: "background", configurable: true });
    setAppState("background");
    await flush();
    expect(backgroundBeats()).toBe(0);
    await act(async () => {
      answer();
      await request;
    });
    await advance(perms().SETTLE_REPLAY_DELAY_MS);
    expect(backgroundBeats()).toBe(1);
  });

  it("iOS: a background with a prompt up is a real one", async () => {
    Object.defineProperty(RN.Platform, "OS", { value: "ios", configurable: true });
    renderHook(() => useTimekeeperPresence("M1", true));
    await flush();
    act(() => {
      void perms().trackPermissionRequest(() => new Promise<void>(() => undefined));
    });
    setAppState("background");
    await flush();
    expect(backgroundBeats()).toBe(1);
  });
});
