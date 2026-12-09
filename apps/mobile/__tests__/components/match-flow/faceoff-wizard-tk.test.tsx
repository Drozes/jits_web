/**
 * The wizard wires the face-off for both modes (slice M3): the real wizard,
 * reconciler, step renderer and face-off; only the data layer, the realtime
 * hook and the recorder are stubbed.
 *  - a timekeeper-mode athlete's face-off takes the match flow (the
 *    timekeeper's row, the face-off timeout, the merged ready) and never
 *    starts the match; their Leave names the opponent and the timekeeper
 *    (TK-E4);
 *  - the timekeeper's header (TK-K0, TK-D9, their Leave: TK-K14) sits above
 *    the camera, where an athlete's face-off header goes, and their rows and
 *    Start below it;
 *  - a two-athlete face-off shows none of it, and its Leave is the shipped one;
 *  - while the server reads the seated timekeeper offline before the start,
 *    an athlete's face-off shows TK-D7 under its TK-D9 (one chip on screen);
 *    the timekeeper's own face-off never does (spec 4.3, jits-o47s.29 item 3).
 */
import * as React from "react";
import { Alert, AppState } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textPrimary: "#fff", textSecondary: "#aaa", statePositive: "#0f0" }),
  useResolvedColorScheme: () => "dark",
}));
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    channel: () => {
      const chan: Record<string, unknown> = {};
      chan.on = () => chan;
      chan.subscribe = () => chan;
      return chan;
    },
    getChannels: () => [],
    removeChannel: async () => undefined,
  },
}));
jest.mock("@/lib/video/use-film-status", () => require("../../support/film-status-mock").unavailableFilmStatusModule());
jest.mock("@jits/shared/hooks/use-match-videos-realtime", () => ({ useMatchVideosRealtime: () => ({ subscribed: true }) }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: mockDismissTo, push: jest.fn(), back: jest.fn() }) }));
jest.mock("@/lib/network/mutation-queue", () => ({
  mutationQueue: { size: () => 0, subscribe: () => () => {}, enqueue: (_k: string, fn: () => unknown) => fn() },
  isQueuedResult: () => false,
}));
jest.mock("@/lib/error-tracking/sentry", () => ({ captureException: jest.fn() }));
jest.mock("@/lib/match-flow/use-keep-awake", () => ({ useMatchKeepAwake: () => undefined }));
/** The recorder's camera answer; a case may refuse it (the M-2 case below). */
const mockRecorderPermission: { current: { granted: boolean; canAskAgain: boolean } } = { current: { granted: true, canAskAgain: true } };
jest.mock("@/components/match-flow/match-recorder-context", () => ({
  MatchRecorderProvider: ({ children }: { children: React.ReactNode }) => children,
  useMatchRecorder: () => ({
    permission: mockRecorderPermission.current,
    // The microphone answer (integration review M-1): with it the post-accept step can mount on the timekeeper's face-off.
    micPermission: { granted: true, canAskAgain: true },
    state: "idle",
    stop: jest.fn(() => Promise.resolve()),
  }),
}));
/** The permission source the post-accept step reads and asks through: the camera askable, then refused with no re-ask. */
jest.mock("@/lib/video/capture-permissions", () => ({
  capturePermissionSource: () => ({
    getCamera: async () => ({ granted: false, canAskAgain: true }),
    getMicrophone: async () => ({ granted: true, canAskAgain: true }),
    requestCamera: async () => ({ granted: false, canAskAgain: false }),
    requestMicrophone: async () => ({ granted: true, canAskAgain: true }),
  }),
}));
jest.mock("@/components/match-flow/match-recorder-surface", () => {
  const R = jest.requireActual("react");
  const RN = jest.requireActual("react-native");
  return { MatchRecorderCamera: () => R.createElement(RN.View, { testID: "camera-slot" }) };
});
jest.mock("@jits/shared/api/match-video-upload", () => ({ setMatchRecordingIntent: async () => ({ ok: true, data: null }) }));
jest.mock("@/lib/invites/location", () => ({
  ...jest.requireActual("@/lib/invites/location"),
  readLocationOnce: jest.fn(async () => ({ status: "denied", canAskAgain: true })),
}));
jest.mock("@/lib/arena/location-telemetry", () => ({ logMatchStartLocation: jest.fn() }));

const mockGetMatchDetails = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  getMatchDetails: (...a: unknown[]) => mockGetMatchDetails(...a),
  getMatchConfirmations: async () => [],
  getMatchDetailsWithConfirmations: async (...a: unknown[]) => {
    const match = await mockGetMatchDetails(...a);
    return match ? { match, confirmations: [] } : null;
  },
  getSubmissionTypes: async () => [],
  getRatingStakes: async () => null,
}));
const mockGetTkState = jest.fn();
const mockRelease = jest.fn();
const mockMyTimekeeping = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  getTimekeeperMatchState: (...a: unknown[]) => mockGetTkState(...a),
  releaseTimekeeperSeat: (...a: unknown[]) => mockRelease(...a),
  getMyTimekeeping: (...a: unknown[]) => mockMyTimekeeping(...a),
}));
const mockStart = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({ startMatch: (...a: unknown[]) => mockStart(...a), cancelSessionMatch: jest.fn() }));
jest.mock("@jits/shared/api/match-weights", () => ({
  ...jest.requireActual("@jits/shared/api/match-weights"),
  getMatchChallengeWeights: async () => ({ challengerId: "ch-1", opponentId: "op-1", challengerWeight: 168, opponentWeight: 170.2 }),
}));
jest.mock("@jits/shared/api/match-weight-checks", () => ({
  ...jest.requireActual("@jits/shared/api/match-weight-checks"),
  getMatchWeightChecks: async () => ({ ok: false, error: { code: "UNKNOWN", message: "n/a" } }),
}));
// A plain object, like the hook's own return (timekeeper mode spreads it, `useStepMatchSync`).
const mockBroadcast = Object.fromEntries(
  [
    "broadcastTimerStarted",
    "broadcastTimerPaused",
    "broadcastTimerResumed",
    "broadcastMatchEnded",
    "broadcastReady",
    "broadcastResultSubmitted",
    "broadcastResultConfirmed",
    "broadcastMatchCancelled",
    "broadcastMatchDisputed",
    "broadcastWeighedIn",
    "broadcastRecordingOptIn",
    "broadcastResultClaimed",
  ].map((name) => [name, jest.fn((..._a: unknown[]) => Promise.resolve("ok"))]),
);
/** The face-off's sync handlers (the one that listens for the timekeeper's timer_started). */
let mockSyncHandlers: { onTimerStarted?: (startedAt: string, actorId?: string) => void } = {};
jest.mock("@jits/shared/hooks/use-session-match-sync", () => ({
  useSessionMatchSync: (p: { onTimerStarted?: (startedAt: string, actorId?: string) => void }) => {
    if (p?.onTimerStarted) mockSyncHandlers = p;
    return mockBroadcast;
  },
}));

import { MatchFlowWizard } from "@/components/match-flow/match-flow-wizard";
import { __resetPostAcceptSeatsForTests } from "@/components/match-flow/faceoff/faceoff-timekeeper";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { __resetAiConsentForTests } from "@/lib/moderation/ai-consent";
import { __resetRecordingOptInForTests } from "@/lib/match-flow/recording-optin";
import { CH, OP, TK, tkMatch, tkState } from "../../support/timekeeper-faceoff";

async function flush() {
  for (let i = 0; i < 8; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

async function mount(viewerId: string, match: unknown) {
  mockGetMatchDetails.mockResolvedValue(match);
  const screen = render(<MatchFlowWizard exitHref="/arena" exitLabel="Back to Arena" matchId="M1" currentAthleteId={viewerId} />);
  await flush();
  return screen;
}

/** The testIDs in render order (a depth-first walk of the host tree). */
function testIdOrder(screen: ReturnType<typeof render>): string[] {
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    const n = node as { props?: { testID?: string }; children?: unknown };
    if (n.props?.testID) out.push(n.props.testID);
    walk(n.children);
  };
  walk(screen.toJSON());
  return out;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-10-21T12:05:00.000Z"));
  jest.clearAllMocks();
  jest.spyOn(AppState, "addEventListener").mockImplementation((() => ({ remove: jest.fn() })) as never);
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  __resetRecordingOptInForTests(false);
  mockGetTkState.mockResolvedValue({ ok: true, data: tkState({ ready: [CH] }) });
  mockRecorderPermission.current = { granted: true, canAskAgain: true };
  mockMyTimekeeping.mockResolvedValue({ ok: true, data: { match: null, endedSeat: null } });
  mockSyncHandlers = {};
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("a timekeeper-mode athlete", () => {
  it("mounts on the one own-weight face-off (ready) with its plate and one ready button, and never starts the match", async () => {
    // PM-TKS-58 (CONTRACT part 2 6.4 stub pin replaced by slice B).
    // Timekeeper mode, simplified (CONTRACT.md part 2 section 5): a seated
    // athlete has no weigh-in step. Slice B landed the own-weight face-off
    // (P-TKS-03): the plate's readiness in place of the shipped plates, and
    // "Ready at {w} lbs" with this athlete's rated weight (170.2 in the fixture).
    __resetAiConsentForTests({ athleteId: OP, consentAt: "2026-10-14T12:00:00Z", known: true });
    const screen = await mount(OP, tkMatch());
    screen.getByTestId("match-step-ready");
    expect(screen.queryByTestId("match-step-weight")).toBeNull();
    screen.getByTestId("vs-plate");
    expect(screen.getByTestId("ready-button").props.accessibilityLabel).toBe(C["TKS-142"]({ weightA: "170.2" }));
    expect(screen.getByTestId("vs-plate-right-readiness").props.accessibilityLabel).toBe("READY");
    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    await flush();
    expect(mockStart).not.toHaveBeenCalled();
  });

  it("the own-weight face-off's slots (section 6.7): its top above the camera slot, its body below", async () => {
    __resetAiConsentForTests({ athleteId: OP, consentAt: "2026-10-14T12:00:00Z", known: true });
    const screen = await mount(OP, tkMatch());
    const order = testIdOrder(screen);
    // The stubs stand in until slice B: the top is the shipped FaceoffTop, the body the shipped ready phase.
    expect(order.indexOf("faceoff-top-label")).toBeGreaterThanOrEqual(0);
    expect(order.indexOf("faceoff-top-label")).toBeLessThan(order.indexOf("camera-slot"));
    expect(order.indexOf("camera-slot")).toBeLessThan(order.indexOf("ready-button"));
  });

  it("Leave names the opponent and the timekeeper (TK-E4)", async () => {
    __resetAiConsentForTests({ athleteId: OP, consentAt: "2026-10-14T12:00:00Z", known: true });
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const screen = await mount(OP, tkMatch());
    fireEvent.press(screen.getByLabelText("Cancel match"));
    const want = C["TK-E4"]("M. Reyes");
    expect(alert.mock.calls[0].slice(0, 2)).toEqual([want.title, want.body]);
    expect(want.body).toBe("M. Reyes and your timekeeper go back to the Arena.");
  });
});

describe("the timekeeper", () => {
  it("has their header above the camera and their rows and Start below it", async () => {
    __resetAiConsentForTests({ athleteId: TK, consentAt: "2026-10-14T12:00:00Z", known: true });
    const screen = await mount(TK, tkMatch());
    const order = testIdOrder(screen);
    const header = order.indexOf("faceoff-timekeeper-top-label");
    const camera = order.indexOf("camera-slot");
    const body = order.indexOf("faceoff-timekeeper");
    expect(header).toBeGreaterThanOrEqual(0);
    expect(header).toBeLessThan(camera);
    expect(camera).toBeLessThan(body);
    expect(screen.getByTestId("faceoff-timekeeper-top-label").props.children).toBe(C["TK-K0"]);
    screen.getByTestId(`faceoff-athlete-row-${CH}`);
    screen.getByTestId("faceoff-start");
    // The athletes' header is not theirs. Their Leave is in their own
    // header: the seat's drop-out (A5, R21), asked with TK-K14.
    expect(screen.queryByTestId("faceoff-top-label")).toBeNull();
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const leave = screen.getByTestId("faceoff-leave");
    expect(order.indexOf("faceoff-leave")).toBeLessThan(camera);
    expect(leave.props.accessibilityLabel).toBe("Leave");
    fireEvent.press(leave);
    const want = C["TK-K14"]({ a: "M. Reyes", b: "D. Okafor" });
    // PM-TKS-88 M-1: the body is TKS-N13.
    expect(alert.mock.calls[0].slice(0, 2)).toEqual([want.title, C["TKS-N13"]({ athleteA: "M. Reyes", athleteB: "D. Okafor" })]);
  });
});

describe("the timekeeper offline before the start (TK-D7, spec 4.3)", () => {
  const offline = () => ({ ok: true, data: tkState({ ready: [CH], presence: "offline" }) });

  it("an athlete's own-weight face-off no longer draws TK-D7: an away timekeeper is the seat's AWAY (P-TKS-03 frame 5, slice B)", async () => {
    // PM-TKS-58 (D-7 / P-TKS-03 frame 5; CONTRACT part 2 6.4 stub pin replaced by slice B).
    __resetAiConsentForTests({ athleteId: OP, consentAt: "2026-10-14T12:00:00Z", known: true });
    mockGetTkState.mockResolvedValue(offline());
    const screen = await mount(OP, tkMatch());
    screen.getByTestId("match-step-ready");
    expect(screen.queryByTestId("live-timekeeper-offline")).toBeNull();
    expect(screen.queryByText("J. CRUZ IS OFFLINE")).toBeNull();
  });

  it("the timekeeper's own face-off never shows them offline", async () => {
    __resetAiConsentForTests({ athleteId: TK, consentAt: "2026-10-14T12:00:00Z", known: true });
    mockGetTkState.mockResolvedValue(offline());
    const screen = await mount(TK, tkMatch());
    screen.getByTestId("faceoff-timekeeper");
    // The state that reads them offline has landed: only that read makes the challenger READY
    // (PM-TKS-58, C7: the timekeeper's header shows the TK-D9 chip only from 3:00, so it no longer proves the landing).
    expect(screen.getByTestId(`faceoff-athlete-row-${CH}`).props.accessibilityLabel).toBe("M. Reyes, READY");
    expect(screen.queryByTestId("live-timekeeper-offline")).toBeNull();
    expect(screen.queryByText("J. CRUZ IS OFFLINE")).toBeNull();
  });

  it("a two-athlete match never shows it", async () => {
    __resetAiConsentForTests({ athleteId: OP, consentAt: "2026-10-14T12:00:00Z", known: true });
    mockGetTkState.mockResolvedValue(offline());
    const match = { ...(tkMatch() as object), requires_timekeeper: false, tk_weight_check_required: false, timekeeper_id: null, timekeeper: null };
    const screen = await mount(OP, match);
    screen.getByTestId("match-step-weight");
    expect(screen.queryByTestId("live-timekeeper-offline")).toBeNull();
  });
});

/**
 * REVIEW-C-r1 M-2, slice C integration item 2: the camera-denied exit (P-TKS-05
 * frame 5) survives the wizard's lost-seat path. A denied camera, the release
 * (`release_timekeeper_seat` with `camera_denied`), a NOT_PARTICIPANT state
 * read, and frame 5 (its four lines and Open Settings) stays on screen until
 * Back to Home exits. Signs F05.5-a to F05.5-e.
 */
describe("the timekeeper's camera refused: frame 5 until Back to Home (M-2)", () => {
  it("release, NOT_PARTICIPANT, polls: frame 5 stays with its four lines and Open Settings; Back to Home exits", async () => {
    __resetAiConsentForTests({ athleteId: TK, consentAt: "2026-10-14T12:00:00Z", known: true });
    mockRecorderPermission.current = { granted: false, canAskAgain: false };
    mockRelease.mockResolvedValue({ ok: true, data: { status: "pending", reason: "camera_denied" } });
    mockMyTimekeeping.mockResolvedValue({
      ok: true,
      data: { match: null, endedSeat: { matchId: "M1", reason: "camera_denied", endedAt: "T", athletes: [] } },
    });
    const screen = await mount(TK, tkMatch());
    expect(mockRelease).toHaveBeenCalledWith(expect.anything(), "M1", "camera_denied");
    // The seat is gone: the next state read refuses this phone.
    mockGetTkState.mockResolvedValue({ ok: false, error: { code: "NOT_PARTICIPANT", message: "x" } });
    for (let i = 0; i < 4; i++) {
      await act(async () => {
        jest.advanceTimersByTime(4_000);
      });
      await flush();
    }
    expect(screen.getAllByTestId("faceoff-camera-denied-exit")).toHaveLength(1);
    screen.getByText("YOU'RE NO LONGER TIMEKEEPING");
    screen.getByText("Camera access is off, so you can't time this match.");
    screen.getByText("We asked the next person in the queue. M. Reyes and D. Okafor stay ready. Nothing counts against you.");
    screen.getByText("To timekeep another match, allow the camera for ELO RATED in Settings.");
    screen.getByTestId("faceoff-open-settings");
    expect(mockDismissTo).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId("faceoff-back-home"));
    expect(mockDismissTo).toHaveBeenCalledWith("/");
  });
});

/**
 * REVIEW-INTEG-MOBILE-r1 M-1, through the wizard: the camera refused inside
 * the post-accept step, and the recorder's foreground re-read (refused, no
 * re-ask) lands while the step's release is in flight. The step stays up, the
 * seat is released once, and frame 5 shows at once and stays through the
 * NOT_PARTICIPANT polls until Back to Home.
 */
describe("the timekeeper's camera refused inside the post-accept step (integration review M-1)", () => {
  it("one release, no Start under the release, frame 5 at once and through four polls", async () => {
    __resetPostAcceptSeatsForTests();
    __resetAiConsentForTests({ athleteId: TK, consentAt: "2026-10-14T12:00:00Z", known: true });
    mockRecorderPermission.current = { granted: false, canAskAgain: true };
    let resolveRelease: (v: unknown) => void = () => undefined;
    mockRelease.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolveRelease = r;
        }),
    );
    mockRelease.mockResolvedValue({ ok: false, error: { code: "NOT_PARTICIPANT", message: "x" } });
    mockMyTimekeeping.mockResolvedValue({
      ok: true,
      data: { match: null, endedSeat: { matchId: "M1", reason: "camera_denied", endedAt: "T", athletes: [] } },
    });
    const screen = await mount(TK, tkMatch());
    screen.getByTestId("post-accept-permissions");
    expect(mockRelease).toHaveBeenCalledTimes(1);
    // The OS prompt closed: the recorder re-reads the camera, and a state poll re-renders the face-off.
    mockRecorderPermission.current = { granted: false, canAskAgain: false };
    await act(async () => {
      jest.advanceTimersByTime(4_000);
    });
    await flush();
    screen.getByTestId("post-accept-permissions");
    expect(screen.queryByTestId("faceoff-start")).toBeNull();
    await act(async () => {
      resolveRelease({ ok: true, data: { status: "pending", reason: "camera_denied" } });
    });
    await flush();
    expect(screen.getAllByTestId("faceoff-camera-denied-exit")).toHaveLength(1);
    // Under frame 5 the face-off behind it can never start the match.
    expect(screen.getByTestId("faceoff-start").props.accessibilityState.disabled).toBe(true);
    mockGetTkState.mockResolvedValue({ ok: false, error: { code: "NOT_PARTICIPANT", message: "x" } });
    for (let i = 0; i < 4; i++) {
      await act(async () => {
        jest.advanceTimersByTime(4_000);
      });
      await flush();
    }
    expect(mockRelease).toHaveBeenCalledTimes(1);
    expect(screen.getAllByTestId("faceoff-camera-denied-exit")).toHaveLength(1);
    expect(mockDismissTo).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId("faceoff-back-home"));
    expect(mockDismissTo).toHaveBeenCalledWith("/");
  });
});

/**
 * Moved from the retired merged-ready suite (F-final, R-B9): a
 * timekeeper-mode athlete never starts the match, and the timekeeper's
 * timer_started is only a hint to re-read (M-R8); the reconciler moves the
 * screen on the DB's status.
 */
describe("a timekeeper-mode athlete's start (M-R8, spec 4.2 Start)", () => {
  it("both athletes ready on the server: this phone never calls start_match", async () => {
    __resetAiConsentForTests({ athleteId: OP, consentAt: "2026-10-14T12:00:00Z", known: true });
    mockGetTkState.mockResolvedValue({ ok: true, data: tkState({ ready: [CH, OP] }) });
    const screen = await mount(OP, tkMatch());
    screen.getByTestId("match-step-ready");
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        jest.advanceTimersByTime(4_000);
      });
      await flush();
    }
    expect(mockStart).not.toHaveBeenCalled();
  });

  it("the timekeeper's timer_started only re-reads; this phone stays on the face-off until the match reads in progress", async () => {
    __resetAiConsentForTests({ athleteId: OP, consentAt: "2026-10-14T12:00:00Z", known: true });
    const screen = await mount(OP, tkMatch());
    const reads = mockGetMatchDetails.mock.calls.length;
    act(() => mockSyncHandlers.onTimerStarted?.("2026-10-21T12:06:00.000Z", TK));
    await flush();
    expect(mockGetMatchDetails.mock.calls.length).toBeGreaterThan(reads);
    screen.getByTestId("match-step-ready");
    expect(mockStart).not.toHaveBeenCalled();
  });
});

/**
 * VISUAL-CONFORMANCE m-9 and Round 2 r2-1: the timekeeper's Record is bottom-anchored through a chain of
 * flexGrow (the wizard's scroll content, the renderer's result View, the form) and the block's auto top margin.
 * Every link is checked here, through the real wizard, so removing any one of them is red.
 */
describe("the timekeeper's result form is bottom-anchored through the wizard (r2-1)", () => {
  type Node = { type?: string; props?: { testID?: string; style?: unknown; contentContainerStyle?: unknown }; children?: (Node | string)[] | null };
  const flat = (st: unknown): Record<string, unknown> =>
    Array.isArray(st) ? Object.assign({}, ...st.map(flat)) : ((st ?? {}) as Record<string, unknown>);
  /** The chain of host nodes from the root down to the node with `id`. */
  const pathTo = (n: Node | string | null | undefined, id: string, trail: Node[] = []): Node[] | null => {
    if (n == null || typeof n === "string") return null;
    const here = [...trail, n];
    if (n.props?.testID === id) return here;
    for (const c of n.children ?? []) {
      const hit = pathTo(c, id, here);
      if (hit) return hit;
    }
    return null;
  };

  it("every node from the scroll content down to the Record block grows, and the block sits on an auto margin", async () => {
    __resetAiConsentForTests({ athleteId: TK, consentAt: "2026-10-14T12:00:00Z", known: true });
    const ended = { ...(tkMatch() as object), status: "in_progress", started_at: "2026-10-21T12:00:00.000Z", ended_at: "2026-10-21T12:05:00.000Z", final_elapsed_s: 300 };
    const screen = await mount(TK, ended);
    const json = screen.toJSON() as unknown as Node | Node[];
    const root: Node = Array.isArray(json) ? { children: json } : json;
    const path = pathTo(root, "result-record-block");
    expect(path).not.toBeNull();
    const scrollAt = path!.findIndex((x) => x.type === "RCTScrollView");
    expect(scrollAt).toBeGreaterThanOrEqual(0);
    expect(flat(path![scrollAt].props?.contentContainerStyle).flexGrow).toBe(1);
    // Every host View between the scroll's content and the form grows (the renderer's result View, the form).
    const formAt = path!.findIndex((x) => x.props?.testID === "result-form-tk");
    const between = path!.slice(scrollAt + 2, formAt + 1).filter((x) => x.type === "View");
    expect(between.length).toBeGreaterThanOrEqual(2);
    for (const v of between) expect([v.props?.testID ?? "(view)", flat(v.props?.style).flexGrow]).toEqual([v.props?.testID ?? "(view)", 1]);
    expect(flat(path![path!.length - 1].props?.style).marginTop).toBe("auto");
  });
});

describe("a two-athlete match", () => {
  it("shows no timekeeper row, no timeout chip and the shipped ready", async () => {
    __resetAiConsentForTests({ athleteId: OP, consentAt: "2026-10-14T12:00:00Z", known: true });
    const match = { ...(tkMatch() as object), requires_timekeeper: false, tk_weight_check_required: false, timekeeper_id: null, timekeeper: null };
    const screen = await mount(OP, match);
    screen.getByTestId("match-step-weight");
    expect(screen.queryByTestId("faceoff-timekeeper-row")).toBeNull();
    expect(screen.queryByTestId("timeout-chip")).toBeNull();
    expect(mockGetTkState).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId("weight-confirm"));
    await flush();
    expect(screen.getByTestId("ready-button").props.accessibilityLabel).toBe("I'm ready");
  });

  it("keeps the shipped Leave alert", async () => {
    __resetAiConsentForTests({ athleteId: OP, consentAt: "2026-10-14T12:00:00Z", known: true });
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const match = { ...(tkMatch() as object), requires_timekeeper: false, tk_weight_check_required: false, timekeeper_id: null, timekeeper: null };
    const screen = await mount(OP, match);
    fireEvent.press(screen.getByLabelText("Cancel match"));
    expect(alert.mock.calls[0].slice(0, 2)).toEqual(["Cancel match?", "Your opponent will be returned to the lobby."]);
    expect((alert.mock.calls[0][2] ?? []).map((b) => b.text)).toEqual(["Keep Waiting", "Cancel Match"]);
  });
});
