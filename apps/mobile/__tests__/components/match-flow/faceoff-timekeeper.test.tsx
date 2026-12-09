/**
 * The timekeeper's face-off (board P-TKS-05; slice C), mounted as the wizard
 * mounts it: inside the face-off provider, inactive.
 *  - the header: TK-K0, START WITHIN 10 MIN until 3:00 then TK-D9, the plate
 *    with names only;
 *  - one row per athlete, challenger first, READY or NOT READY, no weight and
 *    no rating anywhere on this phone (B-19, X-02, a text scan);
 *  - Start (TK-K6) with its reason at 13 px naming the athlete (frame 1), the
 *    action line after an opponent edit (frame 2), the hold naming nobody,
 *    ALLOW RECORDING TO START (frame 6), the stay-in-the-app line, one Start;
 *  - camera denied: `release_timekeeper_seat` with `camera_denied` at once,
 *    then the reasoned exit (frame 5) with Open Settings only after the
 *    release returned (X-11); consent refused: `consent_refused`;
 *  - Leave in the header (also Android back): the seat's drop-out before the
 *    start (TK-K14), gone while Start is in flight and after it went through.
 */
import * as React from "react";
import { Alert, BackHandler, Dimensions, Linking } from "react-native";
import { act, fireEvent, render, within } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: mockDismissTo, push: jest.fn(), back: jest.fn() }) }));
jest.mock("@jits/shared/api/queries", () => ({ getMatchDetails: jest.fn() }));
const mockCancel = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({ cancelSessionMatch: (...a: unknown[]) => mockCancel(...a), startMatch: jest.fn() }));
jest.mock("@jits/shared/api/match-video-upload", () => ({
  setMatchRecordingIntent: jest.fn(async () => ({ ok: true, data: null })),
}));
jest.mock("@/lib/invites/location", () => ({
  ...jest.requireActual("@/lib/invites/location"),
  readLocationOnce: jest.fn(async () => ({ status: "denied", canAskAgain: true })),
}));
jest.mock("@/lib/arena/location-telemetry", () => ({ logMatchStartLocation: jest.fn() }));
const mockRecorder: {
  permission: { granted: boolean; canAskAgain: boolean } | null;
  micPermission: { granted: boolean; canAskAgain: boolean } | null;
  cameraReady: boolean;
} = {
  permission: { granted: true, canAskAgain: true },
  micPermission: { granted: true, canAskAgain: true },
  cameraReady: true,
};
jest.mock("@/components/match-flow/match-recorder-context", () => ({ useMatchRecorder: () => mockRecorder }));
/**
 * The permission source the post-accept step reads and asks through
 * (Foundation's `capturePermissionSource`, PM-TKS-63; integration of slice A
 * request 4). Granted by default; a case sets the answers it needs.
 */
type Answer = { granted: boolean; canAskAgain: boolean };
const GRANTED: Answer = { granted: true, canAskAgain: true };
const mockSource = {
  camera: GRANTED as Answer,
  mic: GRANTED as Answer,
  requestCamera: null as (() => Promise<Answer>) | null,
  requestMicrophone: null as (() => Promise<Answer>) | null,
};
jest.mock("@/lib/video/capture-permissions", () => ({
  capturePermissionSource: () => ({
    getCamera: async () => mockSource.camera,
    getMicrophone: async () => mockSource.mic,
    requestCamera: () => (mockSource.requestCamera ? mockSource.requestCamera() : Promise.resolve(mockSource.camera)),
    requestMicrophone: () => (mockSource.requestMicrophone ? mockSource.requestMicrophone() : Promise.resolve(mockSource.mic)),
  }),
}));
const mockStart = jest.fn();
const mockLeave = jest.fn();
const mockRelease = jest.fn();
const mockTouch = jest.fn(async (..._a: unknown[]) => ({ ok: true, data: { seenAt: "", seatState: null } }));
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  startMatchAsTimekeeper: (...a: unknown[]) => mockStart(...a),
  leaveMatchAsTimekeeper: (...a: unknown[]) => mockLeave(...a),
  releaseTimekeeperSeat: (...a: unknown[]) => mockRelease(...a),
  touchMatchTimekeeper: (...a: unknown[]) => mockTouch(...a),
}));
const mockPermissionLog = jest.fn();
jest.mock("@/lib/match-flow/timekeeper-telemetry", () => ({
  ...jest.requireActual("@/lib/match-flow/timekeeper-telemetry"),
  logTimekeeperPermission: (...a: unknown[]) => mockPermissionLog(...a),
}));
const mockSend = {
  broadcastTimerStarted: jest.fn(() => Promise.resolve("ok")),
  broadcastMatchCancelled: jest.fn(() => Promise.resolve("ok")),
  broadcastRecordingOptIn: jest.fn(() => Promise.resolve("ok")),
  broadcastWeighedIn: jest.fn(() => Promise.resolve("ok")),
  broadcastReady: jest.fn(() => Promise.resolve("ok")),
};
const mockRecordConsent = jest.fn();
jest.mock("@jits/shared/api/moderation", () => ({
  ...jest.requireActual("@jits/shared/api/moderation"),
  recordAiProcessingConsent: (...a: unknown[]) => mockRecordConsent(...a),
}));
jest.mock("@jits/shared/hooks/use-session-match-sync", () => ({ useSessionMatchSync: () => mockSend }));

import type { TimekeeperMatchState } from "@jits/shared/api/timekeeper";
import { FaceoffProvider } from "@/components/match-flow/faceoff/faceoff-context";
import {
  FaceoffTimekeeper,
  FaceoffTimekeeperTop,
  START_REASON_SLOT_MIN_HEIGHT,
  __resetPostAcceptSeatsForTests,
  startReasonCandidates,
  type StartReasonCandidateMap,
} from "@/components/match-flow/faceoff/faceoff-timekeeper";
import { toast } from "@/components/ui/toast";
import { MatchFlowProvider } from "@/lib/match-flow/match-flow-context";
import { MatchSyncProvider } from "@/lib/match-flow/match-sync-context";
import { stepSeams } from "@/lib/match-flow/step-seams";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { timekeeperSeatNote, clearTimekeeperSeat } from "@/lib/match-flow/use-timekeeper-presence";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import { __resetAiConsentForTests } from "@/lib/moderation/ai-consent";
import { AI_CONSENT_COPY } from "@/lib/moderation/moderation-copy";
import { AI_PROCESSING_CONSENT_VERSION, TIMEKEEPER_CONSENT_VERSION } from "@jits/shared/api/moderation";
import { CH, OP, TK, timekeeperFaceoffProps, tkFlow, tkMatch, tkState } from "../../support/timekeeper-faceoff";
import { deriveMatchRoles } from "@/lib/match-flow/match-roles";

const mockReconcile = jest.fn();

function Screen({ state = tkState(), subFlag = true }: { state?: TimekeeperMatchState | null; subFlag?: boolean }) {
  const flow = tkFlow(TK, { subFlag, state });
  // The step renderer's input, exactly as it builds it (PM26).
  return (
    <MatchFlowProvider match={flow.match} roles={flow.roles} tkState={flow.tkState}>
      <MatchSyncProvider
        value={{
          onChannelStatus: () => {},
          reconcileNow: mockReconcile,
          markExiting: () => {},
          subscribeSnapshot: () => () => {},
          timekeeperModeSelfId: TK,
        }}
      >
        <FaceoffProvider {...timekeeperFaceoffProps(flow)}>
          <FaceoffTimekeeperTop />
          <FaceoffTimekeeper matchId="M1" durationSeconds={300} exitHref="/arena" />
        </FaceoffProvider>
      </MatchSyncProvider>
    </MatchFlowProvider>
  );
}

async function flush() {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

const textOf = (s: ReturnType<typeof render>, id: string) => s.getByTestId(id).props.children;

beforeEach(() => {
  jest.clearAllMocks();
  clearTimekeeperSeat();
  mockRecorder.permission = { granted: true, canAskAgain: true };
  mockRecorder.micPermission = { granted: true, canAskAgain: true };
  mockRecorder.cameraReady = true;
  mockSource.camera = GRANTED;
  mockSource.mic = GRANTED;
  mockSource.requestCamera = null;
  mockSource.requestMicrophone = null;
  __resetPostAcceptSeatsForTests();
  mockRelease.mockResolvedValue({ ok: true, data: { status: "pending", reason: "camera_denied" } });
  __resetAiConsentForTests({ athleteId: TK, consentAt: "2026-10-14T12:00:00Z", known: true });
  mockStart.mockResolvedValue({ ok: true, data: { startedAt: "2026-10-21T12:06:00.000Z" } });
});

/** Every text on screen, joined (the B-19 and X-02 value scans). */
const allText = (s: ReturnType<typeof render>) => {
  const out: string[] = [];
  const walk = (n: unknown) => {
    if (n == null) return;
    if (typeof n === "string") return void out.push(n);
    if (Array.isArray(n)) return void n.forEach(walk);
    const node = n as { children?: unknown[] | null; props?: { accessibilityLabel?: string } };
    if (node.props?.accessibilityLabel) out.push(node.props.accessibilityLabel);
    (node.children ?? []).forEach(walk);
  };
  walk(s.toJSON());
  return out.join(" | ");
};
/** A weight ("170.2", "168 LBS") or a rating ("1487", "ELO 1500") on screen. */
const WEIGHT_OR_RATING = /\b\d{2,3}(?:\.\d)?\s*(?:LBS|lbs)\b|\b\d{2,3}\.\d\b|\bELO\b|\bUNRATED\b|(?<![\d:.])\b\d{3,4}\b(?![\d:.])/;

const OPEN = { ready: [CH, OP], startBlockers: [] };

describe("header (TK-K0; START WITHIN 10 MIN, then TK-D9 from 3:00; the plate)", () => {
  it("names the screen; START WITHIN 10 MIN while more than 3:00 is left; the athletes' header is not theirs", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-21T12:00:01.000Z"));
    try {
      const s = render(<Screen />);
      await flush();
      expect(textOf(s, "faceoff-timekeeper-top-label")).toBe(C["TK-K0"]);
      expect(textOf(s, "faceoff-start-within")).toBe("START WITHIN 10 MIN");
      expect(s.queryByTestId("timeout-chip-text")).toBeNull();
      expect(s.queryByTestId("faceoff-top-label")).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("from 3:00: NO CONTEST IN {m:ss} takes its place and counts down (frame 2)", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-21T12:07:01.000Z"));
    try {
      const s = render(<Screen />);
      await flush();
      expect(textOf(s, "timeout-chip-text")).toBe("NO CONTEST IN 2:59");
      expect(s.queryByTestId("faceoff-start-within")).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(5_000);
      });
      expect(textOf(s, "timeout-chip-text")).toBe("NO CONTEST IN 2:54");
    } finally {
      jest.useRealTimers();
    }
  });

  it("negative: at 3:01 the chip is not there yet", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-21T12:06:59.000Z"));
    try {
      const s = render(<Screen />);
      await flush();
      expect(s.queryByTestId("timeout-chip-text")).toBeNull();
      s.getByTestId("faceoff-start-within");
    } finally {
      jest.useRealTimers();
    }
  });

  it("the plate names both athletes, challenger first, with no weight and no rating", async () => {
    const s = render(<Screen />);
    await flush();
    s.getByTestId("faceoff-timekeeper-plate");
    expect(s.queryByTestId("faceoff-timekeeper-plate-left-weight")).toBeNull();
    expect(s.queryByTestId("faceoff-timekeeper-plate-left-rating")).toBeNull();
  });
});

describe("athlete rows: READY or NOT READY, never a weight (frames 1 to 3)", () => {
  it("challenger first, ready from the server", async () => {
    const s = render(<Screen state={tkState({ ready: [OP] })} />);
    await flush();
    const rows = s.getAllByTestId(/^faceoff-athlete-row-/).map((r) => r.props.testID);
    expect(rows).toEqual([`faceoff-athlete-row-${CH}`, `faceoff-athlete-row-${OP}`]);
    expect(s.getByTestId(`faceoff-athlete-row-${CH}`).props.accessibilityLabel).toBe("M. Reyes, NOT READY");
    expect(s.getByTestId(`faceoff-athlete-row-${OP}`).props.accessibilityLabel).toBe("D. Okafor, READY");
  });

  it("B-19, X-02: no weight and no rating anywhere on this phone, whatever the state carries (a text scan)", async () => {
    // The fixture's state still carries weights (168, 170.2): an older server's superset.
    for (const state of [tkState(), tkState({ ready: [CH] }), tkState(OPEN), tkState({ startBlockers: ["weight_flagged"] })]) {
      const s = render(<Screen state={state} />);
      await flush();
      expect([allText(s), WEIGHT_OR_RATING.test(allText(s))]).toEqual([allText(s), false]);
      s.unmount();
    }
  });

  it("the scan is not blind: it catches a weight and a rating", () => {
    expect(WEIGHT_OR_RATING.test("170.2 LBS")).toBe(true);
    expect(WEIGHT_OR_RATING.test("168 LBS")).toBe(true);
    expect(WEIGHT_OR_RATING.test("ELO 1500")).toBe(true);
    expect(WEIGHT_OR_RATING.test("1487")).toBe(true);
    // Any standalone 3 or 4 digit number is a rating, whatever its range (review C-r1 n-2).
    expect(WEIGHT_OR_RATING.test("2015")).toBe(true);
    expect(WEIGHT_OR_RATING.test("Rating 987")).toBe(true);
    expect(WEIGHT_OR_RATING.test("UNRATED")).toBe(true);
    expect(WEIGHT_OR_RATING.test("REC 01:40 | OF 06:00 | START WITHIN 10 MIN")).toBe(false);
    expect(WEIGHT_OR_RATING.test("D. OKAFOR UPDATED WEIGHT · ASK M. REYES TO TAP READY")).toBe(false);
    expect(WEIGHT_OR_RATING.test("NO CONTEST IN 2:59")).toBe(false);
  });

  it("frame 7: what the board removed is absent (no weight confirm, no WEIGHING IN, no verdict)", async () => {
    const s = render(<Screen />);
    await flush();
    expect(allText(s)).not.toMatch(/WEIGHING IN|WEIGHED IN|Confirm|Doesn't look right|Withdraw flag|CONFIRM BOTH WEIGHTS/);
  });
});

describe("Start (TK-K6) and its reason (frames 1, 2, 3, 6; P-TKS-04 frame 6)", () => {
  const reasonFor = async (state: TimekeeperMatchState) => {
    const s = render(<Screen state={state} />);
    await flush();
    const reason = s.queryByTestId("faceoff-start-reason")?.props.accessibilityLabel ?? null;
    const disabled = s.getByTestId("faceoff-start").props.accessibilityState.disabled;
    s.unmount();
    return { reason, disabled };
  };

  it("frame 1: WAITING FOR D. OKAFOR at 13 px (C6)", async () => {
    const s = render(<Screen state={tkState({ ready: [CH], startBlockers: ["athletes_not_ready"] })} />);
    await flush();
    expect(s.getByTestId("faceoff-start-reason").props.accessibilityLabel).toBe("WAITING FOR D. OKAFOR");
    const reason = s.getByTestId("faceoff-start-reason-text");
    expect(reason.props.children).toBe("WAITING FOR D. OKAFOR");
    const style = Object.assign({}, ...[reason.props.style].flat(3).filter(Boolean));
    expect(style.fontSize).toBeGreaterThanOrEqual(13);
  });

  it("frame 2: after D. Okafor's own-weight edit, the change and the action", async () => {
    const state = { ...tkState({ ready: [OP], startBlockers: ["athletes_not_ready"] }), weightUpdates: [{ athleteId: OP, at: "2026-10-21T12:01:00Z", source: "reweigh" as const }] };
    expect(await reasonFor(state)).toEqual({ reason: "D. OKAFOR UPDATED WEIGHT · ASK M. REYES TO TAP READY", disabled: true });
  });

  it("a weight hold names nobody", async () => {
    expect(await reasonFor(tkState({ ready: [CH, OP], startBlockers: ["weight_flagged"] }))).toEqual({ reason: "ON HOLD · WEIGHT CHECK", disabled: true });
  });

  it("PM-TKS-88 M-3: during a weight hold the line under Start is TKS-211 (P-TKS-04 frame 6), not the stay-in-the-app line", async () => {
    const held = render(<Screen state={tkState({ ready: [CH, OP], startBlockers: ["weight_flagged"] })} />);
    await flush();
    // The harness reads the line by an accessible View's testID and label (idb lists no Text's testID).
    const hold = held.getByTestId("faceoff-hold-line");
    expect(hold.props.accessible).toBe(true);
    expect(hold.props.accessibilityLabel).toBe(C["TKS-211"]);
    within(hold).getByText(C["TKS-211"]);
    expect(hold.type).toBe("View");
    expect(held.queryByTestId("faceoff-stay-in-app")).toBeNull();
    held.unmount();
    // Negative: with no hold the stay-in-the-app line is back and TKS-211 is gone.
    const open = render(<Screen state={tkState({ ready: [CH, OP], startBlockers: [] })} />);
    await flush();
    expect(textOf(open, "faceoff-stay-in-app")).toBe(C["TKS-228"]);
    expect(open.queryByTestId("faceoff-hold-line")).toBeNull();
  });

  it("before the first state read: WAITING FOR BOTH ATHLETES", async () => {
    expect(await reasonFor(null as unknown as TimekeeperMatchState)).toEqual({ reason: C["TK-K7"], disabled: true });
  });

  it("the camera not up yet: WAITING FOR YOUR CAMERA", async () => {
    mockRecorder.permission = { granted: false, canAskAgain: true };
    expect(await reasonFor(tkState(OPEN))).toEqual({ reason: C["TK-K10"], disabled: true });
  });

  it("frame 3: both ready, the camera up: Start open, no reason; one Start; the stay-in-the-app line", async () => {
    const s = render(<Screen state={tkState(OPEN)} />);
    await flush();
    expect(s.queryByTestId("faceoff-start-reason")).toBeNull();
    expect(s.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(false);
    // One Start: the one primary on the screen.
    expect(s.getAllByTestId("faceoff-start")).toHaveLength(1);
    expect(s.getAllByText(/^start match$/i)).toHaveLength(1);
    expect(textOf(s, "faceoff-stay-in-app")).toBe("Stay in the app. Away for more than 30 s, we ask someone else.");
  });

  it("the locked record line is the camera slot's now, beside the preview (VISUAL-CONFORMANCE m-2): never in the body", async () => {
    const s = render(<Screen />);
    await flush();
    expect(s.queryByTestId("faceoff-record-locked")).toBeNull();
    expect(s.queryByText("Record from my phone")).toBeNull();
  });

  it("no auto-start: the tap starts, sends timer_started as the timekeeper and re-reads; the sounds line is the shipped fallback (no audio in this build)", async () => {
    let finish: (v: unknown) => void = () => undefined;
    mockStart.mockImplementation(() => new Promise((r) => (finish = r)));
    const s = render(<Screen state={tkState(OPEN)} />);
    await flush();
    expect(mockStart).not.toHaveBeenCalled();
    fireEvent.press(s.getByTestId("faceoff-start"));
    await flush();
    expect(mockStart).toHaveBeenCalledWith({ tag: "client" }, "M1");
    expect(textOf(s, "faceoff-starting")).toBe("STARTING MATCH...");
    expect(textOf(s, "faceoff-started-line")).toBe(C["TK-L0"]);
    expect(allText(s)).not.toContain("LISTEN FOR THE BEEPS");
    await act(async () => finish({ ok: true, data: { startedAt: "2026-10-21T12:06:00.000Z" } }));
    await flush();
    expect(mockSend.broadcastTimerStarted).toHaveBeenCalledWith("2026-10-21T12:06:00.000Z", TK);
    expect(mockReconcile).toHaveBeenCalled();
  });

  it("the heartbeat learns the camera from the face-off (B-14): before the start, camera ready", async () => {
    render(<Screen />);
    await flush();
    expect(timekeeperSeatNote("M1")).toEqual({ cameraReady: true, phase: "before_start" });
  });
});

describe("camera denied: the seat ends at once, with the reason (frame 5; B-43, X-11)", () => {
  let openSettings: jest.SpyInstance;
  beforeEach(() => {
    openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined as never);
  });
  afterEach(() => openSettings.mockRestore());

  it("release_timekeeper_seat with camera_denied at once, then the exit with Open Settings and Back to Home", async () => {
    let released: (v: unknown) => void = () => undefined;
    mockRelease.mockImplementation(() => new Promise((r) => (released = r)));
    mockRecorder.permission = { granted: false, canAskAgain: false };
    const s = render(<Screen state={tkState({ ready: [CH, OP] })} />);
    await flush();
    expect(mockRelease).toHaveBeenCalledTimes(1);
    expect(mockRelease).toHaveBeenCalledWith({ tag: "client" }, "M1", "camera_denied");
    // While seated, nothing sends the timekeeper to Settings (X-11).
    expect(s.queryByTestId("faceoff-open-settings")).toBeNull();
    expect(s.queryByTestId("faceoff-camera-denied-exit")).toBeNull();
    expect(s.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(true);
    await act(async () => released({ ok: true, data: { status: "pending", reason: "camera_denied" } }));
    await flush();
    s.getByTestId("faceoff-camera-denied-exit");
    s.getByText("YOU'RE NO LONGER TIMEKEEPING");
    s.getByText("Camera access is off, so you can't time this match.");
    s.getByText("We asked the next person in the queue. M. Reyes and D. Okafor stay ready. Nothing counts against you.");
    s.getByText("To timekeep another match, allow the camera for ELO RATED in Settings.");
    fireEvent.press(s.getByTestId("faceoff-open-settings"));
    expect(openSettings).toHaveBeenCalledTimes(1);
    fireEvent.press(s.getByTestId("faceoff-back-home"));
    expect(mockDismissTo).toHaveBeenCalledWith("/");
    expect(mockPermissionLog).toHaveBeenCalledWith({ matchId: "M1", permission: "camera", result: "blocked", surface: "faceoff" });
  });

  it("negative: a release that fails never offers Settings, and says Couldn't leave after its tries", async () => {
    jest.useFakeTimers();
    try {
      mockRelease.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "network" } });
      mockRecorder.permission = { granted: false, canAskAgain: false };
      const s = render(<Screen />);
      await flush();
      for (let i = 0; i < 3; i++) {
        await act(async () => {
          jest.advanceTimersByTime(2_000);
        });
        await flush();
      }
      expect(mockRelease).toHaveBeenCalledTimes(3);
      expect(s.queryByTestId("faceoff-open-settings")).toBeNull();
      expect(toast.error).toHaveBeenCalledWith({ text1: "Couldn't leave", description: "Check your connection and try again." });
      expect(openSettings).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("negative: a camera the OS can still ask for releases nothing while the prompt is open", async () => {
    // Integration (slice A request 4): the post-accept step asks; the face-off releases nothing while the OS prompt is up.
    mockRecorder.permission = { granted: false, canAskAgain: true };
    mockSource.camera = { granted: false, canAskAgain: true };
    mockSource.requestCamera = () => new Promise(() => undefined);
    render(<Screen />);
    await flush();
    expect(mockRelease).not.toHaveBeenCalled();
  });

  it("the match already started (reason_not_allowed): no exit, the live Leave applies", async () => {
    mockRelease.mockResolvedValue({ ok: false, error: { code: "REASON_NOT_ALLOWED", message: "x" } });
    mockRecorder.permission = { granted: false, canAskAgain: false };
    const s = render(<Screen />);
    await flush();
    expect(s.queryByTestId("faceoff-camera-denied-exit")).toBeNull();
    expect(mockReconcile).toHaveBeenCalled();
  });

  it("X-11 source scan: Settings is reachable only from the camera exit, after the seat is gone", () => {
    const fs = require("fs") as typeof import("fs");
    const path = require("path") as typeof import("path");
    const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", "..", "..", rel), "utf8");
    const faceoff = read("components/match-flow/faceoff/faceoff-timekeeper.tsx");
    const exitAt = faceoff.indexOf("function CameraDeniedExit");
    expect(exitAt).toBeGreaterThan(0);
    const calls = [...faceoff.matchAll(/Linking\.openSettings\(/g)].map((m) => m.index ?? 0);
    expect(calls.length).toBe(1);
    expect(calls[0]).toBeGreaterThan(exitAt);
    for (const rel of [
      "components/match-flow/faceoff/timekeeper-consent-gate.tsx",
      "components/match-flow/faceoff/faceoff-athlete-row.tsx",
      "components/match-flow/live/timekeeper-live-screen.tsx",
      "components/match-flow/live/timekeeper-live-plates.tsx",
      "components/match-flow/steps/live-step.tsx",
    ]) {
      expect([rel, /openSettings/.test(read(rel))]).toEqual([rel, false]);
    }
  });
});

/**
 * VISUAL-CONFORMANCE M-1 (PM-TKS-91): nothing mounts or unmounts above Start.
 * The structural siblings above Start (the record line, the consent slot once
 * shown, the rows, the reason slot) are the same before and after the moment
 * Start turns red, so its position does not change.
 */
function structureAboveStart(s: ReturnType<typeof render>): string[] {
  const ids: string[] = [];
  const walk = (n: unknown) => {
    if (n == null || typeof n === "string") return;
    if (Array.isArray(n)) return void n.forEach(walk);
    const node = n as { props?: { testID?: string }; children?: unknown[] | null };
    const id = node.props?.testID;
    if (id === "faceoff-start") throw ids;
    if (id && /^(faceoff-consent-slot|faceoff-start-reason-slot|faceoff-athlete-row-.+)$/.test(id)) ids.push(id);
    (node.children ?? []).forEach(walk);
  };
  try {
    walk(s.toJSON());
  } catch (found) {
    return found as string[];
  }
  throw new Error("no Start on screen");
}

/**
 * VISUAL-CONFORMANCE Round 2 r2-2: the reason slot holds the tallest reason it can show for these names at this
 * text size, so a long name or the largest Dynamic Type size never moves Start when the reason changes or goes.
 * Jest lays nothing out, so the test plays the layout pass: each laid-out candidate reports a height that grows
 * with its length, as wrapping does.
 */
describe("r2-2: the reason slot holds at the largest text size and with long names", () => {
  const LONG = { [CH]: "Maximiliana Vandersloot-Kowalczyk", [OP]: "Bartholomew Okafor-Abernathy" } as const;
  const LARGEST = 3.1; // iOS accessibility XXXL, as React Native reports it
  let undo: (() => void) | null = null;
  const setFontScale = (fontScale: number) => {
    const window = Dimensions.get("window");
    const screen = Dimensions.get("screen");
    act(() => Dimensions.set({ window: { ...window, fontScale }, screen }));
    undo = () => act(() => Dimensions.set({ window, screen }));
  };
  afterEach(() => {
    undo?.();
    undo = null;
  });

  function LongScreen({ state }: { state: TimekeeperMatchState | null }) {
    const match = tkMatch();
    const named = {
      ...match,
      participants: match.participants.map((x) => ({ ...x, display_name: LONG[x.athlete_id as keyof typeof LONG] })),
    } as typeof match;
    const roles = deriveMatchRoles(named, TK)!;
    const flow = { match: named, roles, tkState: state };
    return (
      <MatchFlowProvider match={flow.match} roles={flow.roles} tkState={flow.tkState}>
        <MatchSyncProvider value={{ onChannelStatus: () => {}, reconcileNow: mockReconcile, markExiting: () => {}, subscribeSnapshot: () => () => {}, timekeeperModeSelfId: TK }}>
          <FaceoffProvider {...timekeeperFaceoffProps(flow)}>
            <FaceoffTimekeeper matchId="M1" durationSeconds={300} exitHref="/arena" />
          </FaceoffProvider>
        </MatchSyncProvider>
      </MatchFlowProvider>
    );
  }
  type ReactTestInstance = ReturnType<ReturnType<typeof render>["getByTestId"]>;
  const textIn = (n: ReactTestInstance | string): string => (typeof n === "string" ? n : n.children.map(textIn).join(""));
  /** The sizer's laid-out candidates (hidden from VoiceOver, so RNTL needs includeHiddenElements). */
  const sizerRows = (s: ReturnType<typeof render>) =>
    s.getByTestId("faceoff-start-reason-slot-sizer", { includeHiddenElements: true }).children.filter((c: ReactTestInstance | string): c is ReactTestInstance => typeof c !== "string");
  /** The layout pass: 14 mono characters to a line at this size, 17 pt lines times the text size. */
  const layOut = (s: ReturnType<typeof render>, scale: number) => {
    const heights: number[] = [];
    for (const row of sizerRows(s)) {
      const h = Math.ceil(textIn(row).length / 14) * 17 * scale;
      heights.push(h);
      act(() => row.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 358, height: h } } }));
    }
    return Math.max(...heights);
  };
  const slotHeight = (s: ReturnType<typeof render>) => s.getByTestId("faceoff-start-reason-slot").props.style.minHeight as number;
  const edited = (updater: string) => ({
    ...tkState({ ready: [updater], startBlockers: ["athletes_not_ready"] }),
    weightUpdates: [{ athleteId: updater, at: "2026-10-21T12:01:00Z", source: "reweigh" as const }],
  });

  it("every reason the gate can show is among the laid-out candidates (both names in both places)", async () => {
    const states: (TimekeeperMatchState | null)[] = [
      null,
      tkState({ ready: [CH], startBlockers: ["athletes_not_ready"] }),
      tkState({ ready: [OP], startBlockers: ["athletes_not_ready"] }),
      edited(CH),
      edited(OP),
      tkState({ ready: [CH, OP], startBlockers: ["weight_flagged"] }),
    ];
    const seen = new Set<string>();
    for (const state of states) {
      const s = render(<LongScreen state={state} />);
      await flush();
      const shown = s.getByTestId("faceoff-start-reason").props.accessibilityLabel as string;
      seen.add(shown);
      expect([shown, sizerRows(s).map(textIn).includes(shown)]).toEqual([shown, true]);
      s.unmount();
    }
    expect(seen).toContain("M. VANDERSLOOT-KOWALCZYK UPDATED WEIGHT · ASK B. OKAFOR-ABERNATHY TO TAP READY");
    expect(seen).toContain("B. OKAFOR-ABERNATHY UPDATED WEIGHT · ASK M. VANDERSLOOT-KOWALCZYK TO TAP READY");
    // The camera and consent lines too (frames 6 and the camera gate), without rendering those states here.
    const all = startReasonCandidates(["M. Vandersloot-Kowalczyk", "B. Okafor-Abernathy"]);
    for (const id of ["TK-K7", "TK-K10", "TKS-209", "TKS-239"] as const) expect(all).toContain(C[id]);
    expect(all).toHaveLength(4 + 2 + 2);
  });

  it("m-1: the candidate map is keyed by every StartReason kind, so a new kind fails typecheck until it is listed", () => {
    const one = () => [];
    // @ts-expect-error a map without the camera kind (or any other) is not a StartReasonCandidateMap
    const missing: StartReasonCandidateMap = { waiting_both: one, waiting_for: one, ask_ready: one, hold: one, allow_recording: one };
    const complete: StartReasonCandidateMap = { waiting_both: one, waiting_for: one, ask_ready: one, hold: one, allow_recording: one, camera: one };
    expect(Object.keys(complete).sort()).toEqual(["allow_recording", "ask_ready", "camera", "hold", "waiting_both", "waiting_for"]);
    expect(missing).toBeDefined();
  });

  it("at the largest text size with long names: the floor scales, the slot takes the tallest candidate, and Start never moves", async () => {
    setFontScale(LARGEST);
    const s = render(<LongScreen state={tkState({ ready: [CH], startBlockers: ["athletes_not_ready"] })} />);
    await flush();
    // Before the layout pass: two lines at this text size.
    expect(slotHeight(s)).toBeCloseTo(START_REASON_SLOT_MIN_HEIGHT * LARGEST);
    const tallest = layOut(s, LARGEST);
    // The long "UPDATED WEIGHT · ASK" line is far taller than two lines here.
    expect(tallest).toBeGreaterThan(START_REASON_SLOT_MIN_HEIGHT * LARGEST * 2);
    expect(slotHeight(s)).toBe(tallest);
    const before = structureAboveStart(s);
    // The reason changes to the tallest one, then clears as Start opens: the slot holds.
    s.rerender(<LongScreen state={edited(OP)} />);
    await flush();
    expect(slotHeight(s)).toBe(tallest);
    s.rerender(<LongScreen state={tkState(OPEN)} />);
    await flush();
    expect(s.queryByTestId("faceoff-start-reason")).toBeNull();
    expect(s.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(false);
    expect(slotHeight(s)).toBe(tallest);
    expect(structureAboveStart(s)).toEqual(before);
  });

  it("negative: a later, shorter layout never shrinks the slot", async () => {
    const s = render(<LongScreen state={tkState({ ready: [CH], startBlockers: ["athletes_not_ready"] })} />);
    await flush();
    const tallest = layOut(s, 1);
    expect(slotHeight(s)).toBe(Math.max(tallest, START_REASON_SLOT_MIN_HEIGHT * Dimensions.get("window").fontScale));
    const held = slotHeight(s);
    for (const row of sizerRows(s)) act(() => row.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 1 } } }));
    expect(slotHeight(s)).toBe(held);
  });

  it("the sizer is invisible, inert and hidden from VoiceOver and TalkBack", async () => {
    const s = render(<LongScreen state={tkState({ ready: [CH], startBlockers: ["athletes_not_ready"] })} />);
    await flush();
    const sizer = s.getByTestId("faceoff-start-reason-slot-sizer", { includeHiddenElements: true });
    expect(sizer.props).toMatchObject({ pointerEvents: "none", accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" });
    expect(sizer.props.style).toMatchObject({ position: "absolute", opacity: 0 });
    // Negative: the default (VoiceOver's) query does not see it.
    expect(s.queryByTestId("faceoff-start-reason-slot-sizer")).toBeNull();
  });
});

describe("item 7: the reason is an accessible View with the testID, the line unchanged inside it", () => {
  it("the wrapper carries the testID and the label; the Text keeps its type; the wrapper adds no style", async () => {
    const s = render(<Screen state={tkState({ ready: [CH, OP], startBlockers: ["weight_flagged"] })} />);
    await flush();
    const wrapper = s.getByTestId("faceoff-start-reason");
    expect(wrapper.type).toBe("View");
    expect(wrapper.props.accessible).toBe(true);
    expect(wrapper.props.accessibilityLabel).toBe("ON HOLD · WEIGHT CHECK");
    expect(wrapper.props.style).toBeUndefined();
    const text = within(wrapper).getByTestId("faceoff-start-reason-text");
    expect(text.type).toBe("Text");
    expect(text.props.children).toBe("ON HOLD · WEIGHT CHECK");
    expect(Object.assign({}, ...[text.props.style].flat(3).filter(Boolean))).toMatchObject({ textAlign: "center" });
    // Negative: no reason, no wrapper.
    s.rerender(<Screen state={tkState(OPEN)} />);
    await flush();
    expect(s.queryByTestId("faceoff-start-reason")).toBeNull();
  });
});

describe("Start never moves when it turns red (VISUAL-CONFORMANCE M-1)", () => {
  it("the reason slot stays, two lines tall, when the reason goes", async () => {
    const s = render(<Screen state={tkState({ ready: [CH] })} />);
    await flush();
    const before = structureAboveStart(s);
    s.getByTestId("faceoff-start-reason");
    expect(s.getByTestId("faceoff-start-reason-slot").props.style.minHeight).toBe(START_REASON_SLOT_MIN_HEIGHT * Dimensions.get("window").fontScale);
    s.rerender(<Screen state={tkState(OPEN)} />);
    await flush();
    expect(s.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(false);
    // Negative: the reason itself is gone, its slot is not.
    expect(s.queryByTestId("faceoff-start-reason")).toBeNull();
    expect(s.getByTestId("faceoff-start-reason-slot").props.style.minHeight).toBe(START_REASON_SLOT_MIN_HEIGHT * Dimensions.get("window").fontScale);
    expect(structureAboveStart(s)).toEqual(before);
  });

  it("frame 6: the consent fallback sits above the rows (m-1) and keeps its slot after consent, invisible and inert", async () => {
    __resetAiConsentForTests({ athleteId: TK, consentAt: null, known: true });
    const s = render(<Screen state={tkState(OPEN)} />);
    await flush();
    const before = structureAboveStart(s);
    expect(before.indexOf("faceoff-consent-slot")).toBeLessThan(before.indexOf(`faceoff-athlete-row-${CH}`));
    expect(s.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(true);
    act(() => __resetAiConsentForTests({ athleteId: TK, consentAt: "2026-12-08T12:00:00Z", known: true }));
    await flush();
    expect(s.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(false);
    expect(structureAboveStart(s)).toEqual(before);
    // Hidden from accessibility once consent is current, so the query must include hidden elements.
    const slot = s.getByTestId("faceoff-consent-slot", { includeHiddenElements: true });
    expect(slot.props.style.opacity).toBe(0);
    expect(slot.props.pointerEvents).toBe("none");
    expect(slot.props.accessibilityElementsHidden).toBe(true);
  });

  it("negative: with consent current from the start there is no consent slot at all (frames 1 to 3)", async () => {
    const s = render(<Screen state={tkState(OPEN)} />);
    await flush();
    expect(s.queryByTestId("faceoff-consent-slot")).toBeNull();
    expect(structureAboveStart(s)).not.toContain("faceoff-consent-slot");
  });
});

describe("the consent fallback (frame 6; B-43 consent_refused)", () => {
  beforeEach(() => {
    __resetAiConsentForTests({ athleteId: TK, consentAt: null, known: true });
  });

  it("TK-T8, Allow and film, and ALLOW RECORDING TO START with both ready", async () => {
    const s = render(<Screen state={tkState(OPEN)} />);
    await flush();
    s.getByText(C["TK-T8"]);
    s.getByTestId("faceoff-consent-open");
    expect(s.getByTestId("faceoff-start-reason").props.accessibilityLabel).toBe("ALLOW RECORDING TO START");
    expect(s.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(true);
  });

  it("Not now refuses: the seat is released with consent_refused at once", async () => {
    const s = render(<Screen state={tkState(OPEN)} />);
    await flush();
    fireEvent.press(s.getByText(AI_CONSENT_COPY.notNow));
    await flush();
    expect(mockRelease).toHaveBeenCalledWith({ tag: "client" }, "M1", "consent_refused");
    // The camera exit is the camera's; a consent refusal leaves through the wizard's reasoned exit.
    expect(s.queryByTestId("faceoff-camera-denied-exit")).toBeNull();
  });

});

describe("Start, the face-off's guard and PM29", () => {
  describe("PM29: an honest Start", () => {
    const OPEN = { ready: [CH, OP], timekeeperChecks: [[CH, "confirmed"], [OP, "confirmed"]] as [string, "confirmed"][], startBlockers: [] };

    it.each([
      ["a blocker refusal (the reason line says why)", "WEIGHT_FLAGGED", { text1: "Couldn't start match" }],
      ["any other failure", "UNKNOWN", { text1: "Couldn't start match", description: "Check your connection and try again." }],
    ])("%s: the toast, Start back, a re-read", async (_name, code, toastArgs) => {
      mockStart.mockResolvedValue({ ok: false, error: { code, message: "server words" } });
      const s = render(<Screen state={tkState(OPEN)} />);
      await flush();
      fireEvent.press(s.getByTestId("faceoff-start"));
      await flush();
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledWith(toastArgs);
      expect(mockReconcile).toHaveBeenCalled();
      s.getByTestId("faceoff-start");
    });

    it("moved on (MATCH_NOT_PENDING: the match already started): no toast, a re-read, and Leave stays hidden until the read moves the screen", async () => {
      mockStart.mockResolvedValue({ ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
      const s = render(<Screen state={tkState(OPEN)} />);
      await flush();
      s.getByTestId("faceoff-leave");
      fireEvent.press(s.getByTestId("faceoff-start"));
      await flush();
      expect(toast.error).not.toHaveBeenCalled();
      expect(mockReconcile).toHaveBeenCalled();
      // A Leave now would make a started match a timekeeper_left no contest.
      expect(s.queryByTestId("faceoff-leave")).toBeNull();
      expect(mockLeave).not.toHaveBeenCalled();
    });

    it("a retry refused as already started while the first call is still out, then the first call's late failure: Leave never comes back", async () => {
      jest.useFakeTimers();
      try {
        let first!: (v: unknown) => void;
        let second!: (v: unknown) => void;
        mockStart.mockReturnValueOnce(new Promise((r) => (first = r))).mockReturnValueOnce(new Promise((r) => (second = r)));
        const s = render(<Screen state={tkState(OPEN)} />);
        await flush();
        fireEvent.press(s.getByTestId("faceoff-start"));
        await flush();
        await act(async () => {
          jest.advanceTimersByTime(SEND_CEILING_MS);
        });
        fireEvent.press(s.getByTestId("faceoff-start"));
        await flush();
        expect(mockStart).toHaveBeenCalledTimes(2);
        // The retry meets a match that is no longer pending: no toast, a re-read, no Leave.
        await act(async () => {
          second({ ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
        });
        await flush();
        expect(toast.error).toHaveBeenCalledTimes(1);
        expect(s.queryByTestId("faceoff-leave")).toBeNull();
        // The first call's reply was lost: it fails late. Still no Leave, and nothing more is said.
        await act(async () => {
          first({ ok: false, error: { code: "UNKNOWN", message: "network" } });
        });
        await flush();
        expect(toast.error).toHaveBeenCalledTimes(1);
        expect(s.queryByTestId("faceoff-leave")).toBeNull();
        expect(mockLeave).not.toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    });

    it("no reply: Starting just before the ceiling; at it Couldn't start match with the guidance and Start back, while Leave stays hidden until that call answers", async () => {
      jest.useFakeTimers();
      try {
        let answer!: (v: unknown) => void;
        mockStart.mockReturnValueOnce(new Promise((r) => (answer = r)));
        const s = render(<Screen state={tkState(OPEN)} />);
        await flush();
        fireEvent.press(s.getByTestId("faceoff-start"));
        await flush();
        await act(async () => {
          jest.advanceTimersByTime(SEND_CEILING_MS - 1);
        });
        s.getByText("STARTING MATCH...");
        expect(toast.error).not.toHaveBeenCalled();
        const reads = mockReconcile.mock.calls.length;
        await act(async () => {
          jest.advanceTimersByTime(1);
        });
        expect(toast.error).toHaveBeenCalledTimes(1);
        expect(toast.error).toHaveBeenCalledWith({ text1: "Couldn't start match", description: "Check your connection and try again." });
        expect(mockReconcile.mock.calls.length).toBeGreaterThan(reads);
        expect(s.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(false);
        // That Start might still land: no Leave yet.
        expect(s.queryByTestId("faceoff-leave")).toBeNull();
        // It answers (refused): nothing more is said, and Leave is back.
        await act(async () => {
          answer({ ok: false, error: { code: "UNKNOWN", message: "server words" } });
        });
        await flush();
        expect(toast.error).toHaveBeenCalledTimes(1);
        s.getByTestId("faceoff-leave");
      } finally {
        jest.useRealTimers();
      }
    });

    it("a retry after the ceiling while the first call is still out: Leave waits for both; a late landing keeps it gone and the retry's refusal is silent", async () => {
      jest.useFakeTimers();
      try {
        let first!: (v: unknown) => void;
        let second!: (v: unknown) => void;
        mockStart.mockReturnValueOnce(new Promise((r) => (first = r))).mockReturnValueOnce(new Promise((r) => (second = r)));
        const s = render(<Screen state={tkState(OPEN)} />);
        await flush();
        fireEvent.press(s.getByTestId("faceoff-start"));
        await flush();
        await act(async () => {
          jest.advanceTimersByTime(SEND_CEILING_MS);
        });
        fireEvent.press(s.getByTestId("faceoff-start"));
        await flush();
        expect(mockStart).toHaveBeenCalledTimes(2);
        s.getByText("STARTING MATCH...");
        // The first Start lands late: the match started.
        await act(async () => {
          first({ ok: true, data: { startedAt: "2026-10-21T12:06:00.000Z" } });
        });
        await flush();
        expect(mockSend.broadcastTimerStarted).toHaveBeenCalledWith("2026-10-21T12:06:00.000Z", TK);
        expect(s.queryByTestId("faceoff-leave")).toBeNull();
        // The retry meets the started match: no toast; Leave stays gone.
        await act(async () => {
          second({ ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
        });
        await flush();
        expect(toast.error).toHaveBeenCalledTimes(1);
        expect(s.queryByTestId("faceoff-leave")).toBeNull();
      } finally {
        jest.useRealTimers();
      }
    });

    it("unmounted with a Start out: the ceiling timer is cleared and nothing shows", async () => {
      jest.useFakeTimers();
      try {
        mockStart.mockReturnValueOnce(new Promise(() => undefined));
        const s = render(<Screen state={tkState(OPEN)} />);
        await flush();
        fireEvent.press(s.getByTestId("faceoff-start"));
        await flush();
        s.unmount();
        await act(async () => {
          jest.advanceTimersByTime(SEND_CEILING_MS * 2);
        });
        expect(toast.error).not.toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    });
  });
});

describe("Leave: the seat's drop-out before the start (A5, R21; TK-K14)", () => {
  const OPEN_GATE = { ready: [CH, OP], timekeeperChecks: [[CH, "confirmed"], [OP, "confirmed"]] as [string, "confirmed"][], startBlockers: [] };
  let backHandlers: (() => boolean | null | undefined)[] = [];

  beforeEach(() => {
    backHandlers = [];
    jest.spyOn(BackHandler, "addEventListener").mockImplementation(((_e: string, h: () => boolean) => {
      backHandlers.push(h);
      return { remove: jest.fn() };
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  /** Taps the alert's action (`Leave`), or its safe button. */
  const alertTaps = (button: 0 | 1) =>
    jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => buttons?.[button]?.onPress?.());

  it("is in the header, called Leave (it cancels nothing), and asks TK-K14 naming both athletes, challenger first", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const s = render(<Screen />);
    await flush();
    const leave = s.getByTestId("faceoff-leave");
    expect(leave.props.accessibilityLabel).toBe("Leave");
    expect(s.queryByLabelText("Cancel match")).toBeNull();
    fireEvent.press(leave);
    const want = C["TK-K14"]({ a: "M. Reyes", b: "D. Okafor" });
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, body, buttons] = alert.mock.calls[0];
    // PM-TKS-88 M-1: TK-K14's title and buttons, the body TKS-N13; never TK-K14's false body.
    const n13 = C["TKS-N13"]({ athleteA: "M. Reyes", athleteB: "D. Okafor" });
    expect({ title, body, buttons: buttons?.map((b) => b.text) }).toEqual({ title: want.title, body: n13, buttons: [want.cancel, want.confirm] });
    expect(body).not.toBe(want.body);
  });

  it("confirmed: leave_match_as_timekeeper, then TK-K17 and the exit, with no cancel for the athletes", async () => {
    mockLeave.mockResolvedValue({ ok: true, data: { status: "pending" } });
    alertTaps(1);
    const s = render(<Screen />);
    await flush();
    fireEvent.press(s.getByTestId("faceoff-leave"));
    await flush();
    expect(mockLeave).toHaveBeenCalledWith({ tag: "client" }, "M1");
    expect(mockCancel).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith({ text1: C["TK-K17"] });
    expect(mockDismissTo).toHaveBeenCalledWith("/arena");
  });

  it("Keep timekeeping does nothing", async () => {
    alertTaps(0);
    const s = render(<Screen />);
    await flush();
    fireEvent.press(s.getByTestId("faceoff-leave"));
    await flush();
    expect(mockLeave).not.toHaveBeenCalled();
    s.getByTestId("faceoff-leave");
  });

  it("Android back is Leave and never pops the match screen", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    render(<Screen />);
    await flush();
    expect(backHandlers.length).toBeGreaterThan(0);
    let handled: boolean | null | undefined;
    act(() => {
      handled = backHandlers[backHandlers.length - 1]();
    });
    expect(handled).toBe(true);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toBe(C["TK-K14"]({ a: "M. Reyes", b: "D. Okafor" }).title);
  });

  it("is gone while Start is in flight and stays gone once it went through; back does nothing then", async () => {
    let resolve!: (v: unknown) => void;
    mockStart.mockReturnValue(new Promise((r) => (resolve = r)));
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const s = render(<Screen state={tkState(OPEN_GATE)} />);
    await flush();
    s.getByTestId("faceoff-leave");
    fireEvent.press(s.getByTestId("faceoff-start"));
    await flush();
    expect(s.queryByTestId("faceoff-leave")).toBeNull();
    let handled: boolean | null | undefined;
    act(() => {
      handled = backHandlers[backHandlers.length - 1]();
    });
    expect(handled).toBe(true);
    expect(alert).not.toHaveBeenCalled();
    await act(async () => {
      resolve({ ok: true, data: { startedAt: "2026-10-21T12:06:00.000Z" } });
    });
    await flush();
    expect(s.queryByTestId("faceoff-leave")).toBeNull();
    expect(mockLeave).not.toHaveBeenCalled();
  });

  it("a refused Start gives Leave back", async () => {
    mockStart.mockResolvedValue({ ok: false, error: { code: "ATHLETES_NOT_READY", message: "server words" } });
    const s = render(<Screen state={tkState(OPEN_GATE)} />);
    await flush();
    fireEvent.press(s.getByTestId("faceoff-start"));
    await flush();
    s.getByTestId("faceoff-leave");
  });

  it("no Start while the Leave is in flight", async () => {
    mockLeave.mockReturnValue(new Promise(() => {}));
    alertTaps(1);
    const s = render(<Screen state={tkState(OPEN_GATE)} />);
    await flush();
    fireEvent.press(s.getByTestId("faceoff-leave"));
    await flush();
    expect(mockLeave).toHaveBeenCalledTimes(1);
    fireEvent.press(s.getByTestId("faceoff-start"));
    await flush();
    expect(mockStart).not.toHaveBeenCalled();
  });

  it("a Leave the server refuses (the match moved on) re-arms and re-reads, with no server text", async () => {
    mockLeave.mockResolvedValue({ ok: false, error: { code: "MATCH_NOT_PENDING", message: "server words" } });
    alertTaps(1);
    const s = render(<Screen />);
    await flush();
    fireEvent.press(s.getByTestId("faceoff-leave"));
    await flush();
    expect(mockReconcile).toHaveBeenCalled();
    expect(mockDismissTo).not.toHaveBeenCalled();
    expect(JSON.stringify([(toast.error as jest.Mock).mock.calls, (toast.info as jest.Mock).mock.calls])).not.toContain("server words");
    expect(s.getByTestId("faceoff-leave").props.accessibilityState).toMatchObject({ disabled: false });
  });
});

/**
 * Integration (Foundation merge window; slice A request 4, slice C item 1,
 * PM-TKS-63): the post-accept step on the timekeeper's face-off, through
 * Foundation's permission source.
 */
describe("the post-accept camera and microphone step on the face-off", () => {
  it("M-1 (integration review): the recorder reads the refusal while the step's release is in flight; one release, then frame 5", async () => {
    mockRecorder.permission = { granted: false, canAskAgain: true };
    mockSource.camera = { granted: false, canAskAgain: true };
    mockSource.requestCamera = async () => ({ granted: false, canAskAgain: false });
    let resolveRelease: (v: unknown) => void = () => undefined;
    mockRelease.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolveRelease = r;
        }),
    );
    mockRelease.mockResolvedValue({ ok: false, error: { code: "NOT_PARTICIPANT", message: "x" } });
    const s = render(<Screen state={tkState({ ready: [CH, OP] })} />);
    await flush();
    await flush();
    expect(mockRelease).toHaveBeenCalledTimes(1);
    // The OS prompt closed: AppState inactive then active, the recorder re-reads the camera (refused, no re-ask).
    mockRecorder.permission = { granted: false, canAskAgain: false };
    s.rerender(<Screen state={tkState({ ready: [CH, OP] })} />);
    await flush();
    // The step stays up through its own release: no Start for a timekeeper being released.
    s.getByTestId("post-accept-permissions");
    expect(s.queryByTestId("faceoff-start")).toBeNull();
    await act(async () => {
      resolveRelease({ ok: true, data: { status: "pending", reason: "camera_denied" } });
    });
    await flush();
    await flush();
    expect(mockRelease).toHaveBeenCalledTimes(1);
    s.getByTestId("faceoff-camera-denied-exit");
    expect(s.queryByTestId("post-accept-permissions")).toBeNull();
    // Under frame 5 the face-off behind it can never start the match.
    expect(s.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(true);
  });

  it("both granted: no step, the face-off at once", async () => {
    const s = render(<Screen />);
    await flush();
    expect(s.queryByTestId("post-accept-permissions")).toBeNull();
    s.getByTestId("faceoff-start");
  });

  it("a camera the OS can ask for, then refused: one release (by the step), then frame 5", async () => {
    mockRecorder.permission = { granted: false, canAskAgain: true };
    mockSource.camera = { granted: false, canAskAgain: true };
    mockSource.requestCamera = async () => ({ granted: false, canAskAgain: false });
    const s = render(<Screen state={tkState({ ready: [CH, OP] })} />);
    await flush();
    await flush();
    expect(mockRelease).toHaveBeenCalledTimes(1);
    expect(mockRelease).toHaveBeenCalledWith({ tag: "client" }, "M1", "camera_denied");
    s.getByTestId("faceoff-camera-denied-exit");
    // The recorder then reads the camera refused with no re-ask: the face-off does not release a second time.
    mockRecorder.permission = { granted: false, canAskAgain: false };
    s.rerender(<Screen state={tkState({ ready: [CH, OP] })} />);
    await flush();
    expect(mockRelease).toHaveBeenCalledTimes(1);
  });

  it("the microphone refused: frame 3b, then the face-off; the seat is kept", async () => {
    jest.useFakeTimers();
    try {
      mockRecorder.micPermission = { granted: false, canAskAgain: true };
      mockSource.mic = { granted: false, canAskAgain: true };
      mockSource.requestMicrophone = async () => ({ granted: false, canAskAgain: false });
      const s = render(<Screen />);
      await flush();
      s.getByTestId("post-accept-permissions");
      expect(s.queryByTestId("faceoff-start")).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(3_000);
      });
      await flush();
      expect(s.queryByTestId("post-accept-permissions")).toBeNull();
      s.getByTestId("faceoff-start");
      expect(mockRelease).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("once per seat: a remount after the step finished does not ask again", async () => {
    mockRecorder.micPermission = { granted: false, canAskAgain: true };
    mockSource.mic = { granted: false, canAskAgain: true };
    let asks = 0;
    mockSource.requestMicrophone = async () => {
      asks += 1;
      return GRANTED;
    };
    const first = render(<Screen />);
    await flush();
    expect(asks).toBe(1);
    first.unmount();
    const second = render(<Screen />);
    await flush();
    expect(asks).toBe(1);
    second.getByTestId("faceoff-start");
  });

  it("r2-n1: a seat the step released keeps Start off even while the recorder still reads the camera as granted", async () => {
    // A stale recorder read: the camera granted, the microphone missing, so the step opens for the microphone;
    // the step's own read finds the camera refused and releases the seat for it.
    mockRecorder.permission = { granted: true, canAskAgain: true };
    mockRecorder.micPermission = { granted: false, canAskAgain: true };
    mockSource.camera = { granted: false, canAskAgain: true };
    mockSource.mic = { granted: false, canAskAgain: true };
    mockSource.requestCamera = async () => ({ granted: false, canAskAgain: false });
    mockSource.requestMicrophone = async () => GRANTED;
    const s = render(<Screen state={tkState(OPEN)} />);
    await flush();
    await flush();
    expect(mockRelease).toHaveBeenCalledTimes(1);
    s.getByTestId("faceoff-camera-denied-exit");
    expect(s.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(true);
  });

  it("n-3: a step finished before the state read named the seat counts for that seat once named", async () => {
    mockRecorder.micPermission = { granted: false, canAskAgain: true };
    mockSource.mic = { granted: false, canAskAgain: true };
    let asks = 0;
    mockSource.requestMicrophone = async () => {
      asks += 1;
      return GRANTED;
    };
    const seated: TimekeeperMatchState = {
      ...tkState(),
      seat: { timekeeper: { id: TK, displayName: "J. Cruz", avatarUrl: null }, state: "ready", seatedAt: "2026-10-21T12:01:00.000Z", awaySince: null, seatFailAt: null, cantFilmSince: null },
    };
    const first = render(<Screen state={null} />);
    await flush();
    expect(asks).toBe(1);
    first.rerender(<Screen state={seated} />);
    await flush();
    first.unmount();
    const second = render(<Screen state={seated} />);
    await flush();
    expect(asks).toBe(1);
    expect(second.queryByTestId("post-accept-permissions")).toBeNull();
  });

  it("a camera already refused with no re-ask stays the face-off's own release (no step)", async () => {
    mockRecorder.permission = { granted: false, canAskAgain: false };
    const s = render(<Screen />);
    await flush();
    expect(s.queryByTestId("post-accept-permissions")).toBeNull();
    expect(mockRelease).toHaveBeenCalledTimes(1);
  });
});
