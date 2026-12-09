/**
 * The two-athlete own-weight face-off (D-9; plan 5.3 Tests, ACCEPTANCE TA-03
 * to TA-14, TA-16, TA-18): the real wizard, reconciler, step renderer,
 * face-off provider and slice B's own-weight face-off; only the data layer,
 * the channel and the recorder are stubbed.
 *
 * The state table: not ready, ready, both ready (the auto-start from the
 * server's ready rows), opponent edited after my ready (UPDATED, the cleared
 * line and one haptic), my ready refused `weight_changed` (one silent
 * re-read, then UPDATED), a second `weight_changed` after the re-read (still
 * UPDATED, and Sentry), `weight_seen_required`, a two-decimal opponent
 * weight (171.38 drawn 171.4, sent 171.38), an opponent with no weight,
 * start refused `athletes_not_ready`, the flag open as flagger and as
 * flagged, the flag used, the big-change tap, the trace tag.
 *
 * The regression case "the forced plate is gone": none of
 * `faceoff-weight-check-plate`, `weight-check-prompt`, `weight-check-confirm`
 * or `weight-check-flag` is rendered and `checkOpponentWeight` is never
 * called in an own-weight match; its negative control, the same fixture with
 * the cap `legacy_check` (no `own_weight_only`), renders the plate.
 */
import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert, AppState, BackHandler } from "react-native";
import { act, fireEvent, render, within } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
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
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: jest.fn(), push: jest.fn(), back: jest.fn() }) }));
jest.mock("@/lib/network/mutation-queue", () => ({
  mutationQueue: { size: () => 0, subscribe: () => () => {}, enqueue: (_k: string, fn: () => unknown) => fn() },
  isQueuedResult: () => false,
}));
const mockCapture = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({ captureException: jest.fn(), captureMessage: (...a: unknown[]) => mockCapture(...a) }));
const mockHaptic = jest.fn();
jest.mock("@/lib/motion", () => ({
  ...jest.requireActual("@/lib/motion"),
  haptics: new Proxy({}, { get: (_t, name: string) => () => mockHaptic(name) }),
}));
jest.mock("@/lib/match-flow/use-keep-awake", () => ({ useMatchKeepAwake: () => undefined }));
jest.mock("@/components/match-flow/match-recorder-context", () => ({
  MatchRecorderProvider: ({ children }: { children: React.ReactNode }) => children,
  useMatchRecorder: () => ({ permission: { granted: true, canAskAgain: true }, state: "idle", stop: jest.fn(() => Promise.resolve()), requestPermission: jest.fn() }),
}));
jest.mock("@/components/match-flow/match-recorder-surface", () => {
  const R = jest.requireActual("react");
  const RN = jest.requireActual("react-native");
  return { MatchRecorderCamera: ({ optedIn }: { optedIn: boolean }) => R.createElement(RN.View, { testID: optedIn ? "camera-slot-on" : "camera-slot" }) };
});
const mockIntent = jest.fn(async () => ({ ok: true, data: undefined }));
jest.mock("@jits/shared/api/match-video-upload", () => ({
  setMatchRecordingIntent: (...a: unknown[]) => mockIntent(...(a as [])),
  canUploadMatchVideo: async () => ({ ok: true, data: { allowed: true, reason: null } }),
}));
jest.mock("expo-file-system/legacy", () => ({ getFreeDiskStorageAsync: async () => 64 * 1024 * 1024 * 1024 }));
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
const mockGetState = jest.fn();
const mockMarkReady = jest.fn();
const mockReweigh = jest.fn();
const mockFlag = jest.fn();
const mockAnswer = jest.fn();
const mockDecide = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  getTimekeeperMatchState: (...a: unknown[]) => mockGetState(...a),
  markReady: (...a: unknown[]) => mockMarkReady(...a),
  reweighOwnWeight: (...a: unknown[]) => mockReweigh(...a),
  flagOpponentWeight: (...a: unknown[]) => mockFlag(...a),
  answerWeightFlag: (...a: unknown[]) => mockAnswer(...a),
  decideWeightFlag: (...a: unknown[]) => mockDecide(...a),
  tickTimekeeperMatch: async () => ({ ok: true, data: { applied: [] } }),
}));
const mockStart = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({ startMatch: (...a: unknown[]) => mockStart(...a), cancelSessionMatch: jest.fn() }));
jest.mock("@jits/shared/api/match-weights", () => ({
  ...jest.requireActual("@jits/shared/api/match-weights"),
  getMatchChallengeWeights: async () => ({ challengerId: "me", opponentId: "opp", challengerWeight: 172.5, opponentWeight: 171.38 }),
}));
const mockGetChecks = jest.fn();
const mockCheckOpponent = jest.fn();
jest.mock("@jits/shared/api/match-weight-checks", () => ({
  ...jest.requireActual("@jits/shared/api/match-weight-checks"),
  getMatchWeightChecks: (...a: unknown[]) => mockGetChecks(...a),
  checkOpponentWeight: (...a: unknown[]) => mockCheckOpponent(...a),
}));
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
type Handlers = Record<string, ((...a: unknown[]) => void) | undefined>;
let mockHandlers: Handlers = {};
// Every render of the app Switch, passed through to the real one (INVESTIGATE-FILM-SWITCH section 5).
const mockSwitchRenders: { testID?: string; value: boolean }[] = [];
jest.mock("@/components/ui/switch", () => {
  const actual = jest.requireActual("@/components/ui/switch");
  const ReactActual = jest.requireActual("react");
  return {
    ...actual,
    Switch: (props: { testID?: string; value: boolean }) => {
      mockSwitchRenders.push({ testID: props.testID, value: props.value });
      return ReactActual.createElement(actual.Switch, props);
    },
  };
});
jest.mock("@jits/shared/hooks/use-session-match-sync", () => ({
  useSessionMatchSync: (p: Handlers) => {
    if (p.onReadySignal) mockHandlers = p;
    return mockBroadcast;
  },
}));

import type { TimekeeperMatchState, WeightFlagView } from "@jits/shared/api/timekeeper";
import { MatchFlowWizard } from "@/components/match-flow/match-flow-wizard";
import { OWN_WEIGHT_BELOW_READY_MIN_HEIGHT, ownWeightBelowReadyMinHeight } from "@/components/match-flow/faceoff/own-weight-faceoff";
import { OWN_WEIGHT_STATUS_MIN_HEIGHT } from "@/components/match-flow/faceoff/own-weight-status";
import { toast } from "@/components/ui/toast";
import { TIMEKEEPER_COPY as C, SHIPPED_COPY } from "@/lib/match-flow/timekeeper-copy";
import { OWN_WEIGHT_SHIPPED } from "@/lib/match-flow/own-weight-copy";
import { WEIGHT_CHANGED_REPEAT_EVENT } from "@/lib/match-flow/use-own-weight-faceoff";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import { PERSISTENT_RETRY_CAP_MS } from "@/lib/match-flow/use-dual-auto-start";
import { __resetAiConsentForTests } from "@/lib/moderation/ai-consent";
import { __resetRecordingOptInForTests } from "@/lib/match-flow/recording-optin";
import { __resetFilmCardStoreForTests } from "@/lib/match-flow/own-weight-film-store";
import { TK_STATE_ADDITIONS } from "../../support/timekeeper-state-additions";

const ME = "me";
const OPP = "opp";

const participant = (id: string, name: string, elo: number | null) => ({
  athlete_id: id,
  display_name: name,
  current_elo: elo,
  current_weight: 170,
  profile_photo_url: null,
  role: "competitor",
  outcome: null,
  elo_before: null,
  elo_after: null,
  elo_delta: null,
  weight_division_gap: null,
});

function match(ownWeight: boolean) {
  return {
    id: "M1",
    challenge_id: "C1",
    session_id: null,
    match_type: "ranked",
    duration_seconds: 360,
    status: "pending",
    result: null,
    started_at: null,
    completed_at: null,
    paused_at: null,
    total_paused_duration: 0,
    timekeeper_id: null,
    participants: [participant(OPP, "Dan Okafor", null), participant(ME, "Mina Reyes", 1512)],
    requires_timekeeper: false,
    tk_weight_check_required: false,
    challenger_id: ME,
    timekeeper: null,
    ...(ownWeight ? { own_weight_only: true } : {}),
  };
}

let readSeq = 1;
function state(o: Partial<Omit<TimekeeperMatchState, "flag">> & { readyIds?: string[]; flag?: Partial<WeightFlagView> } = {}): TimekeeperMatchState {
  const { readyIds = [], flag, ...rest } = o;
  return {
    ...TK_STATE_ADDITIONS,
    mode: "two_athlete",
    viewerRole: "challenger",
    readAt: readSeq++,
    ready: readyIds.map((athleteId) => ({ athleteId, readyAt: "2026-12-05T12:00:00.000Z" })),
    weights: [
      { athleteId: ME, weight: 172.5 },
      { athleteId: OPP, weight: 171.38 },
    ],
    underProfileLbs: null,
    myReadyEditsLeft: 2,
    athleteChecks: [],
    timekeeperChecks: [],
    openRequest: null,
    lastRequestOutcome: null,
    presence: null,
    offlineSince: null,
    noContestAt: null,
    reviewPending: false,
    timeoutAt: null,
    editOpen: false,
    editClosesAt: null,
    startBlockers: readyIds.length === 2 ? [] : ["athletes_not_ready"],
    ...rest,
    flag: { ...TK_STATE_ADDITIONS.flag, ...flag },
  } as TimekeeperMatchState;
}

async function flush() {
  for (let i = 0; i < 10; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

async function mount(ownWeight = true, first: TimekeeperMatchState = state()) {
  mockGetMatchDetails.mockResolvedValue(match(ownWeight));
  mockGetState.mockResolvedValue({ ok: true, data: first });
  const screen = render(<MatchFlowWizard exitHref="/arena" exitLabel="Back to Arena" matchId="M1" currentAthleteId={ME} />);
  await flush();
  return screen;
}

/** The server's state changes; the receiver re-reads on the other phone's hint (plan 5.3 Freshness). */
async function serverSays(next: TimekeeperMatchState) {
  mockGetState.mockResolvedValue({ ok: true, data: next });
  act(() => mockHandlers.onReadySignal?.(OPP));
  await flush();
}

const FORCED_PLATE_IDS = ["faceoff-weight-check-plate", "weight-check-prompt", "weight-check-confirm", "weight-check-flag"];

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  jest.spyOn(AppState, "addEventListener").mockImplementation((() => ({ remove: jest.fn() })) as never);
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  __resetRecordingOptInForTests(false);
  __resetFilmCardStoreForTests();
  __resetAiConsentForTests({ athleteId: ME, consentAt: "2026-10-14T12:00:00Z", known: true });
  mockHandlers = {};
  mockGetChecks.mockResolvedValue({
    ok: true,
    data: {
      matchId: "M1",
      required: true,
      blocked: false,
      canStart: false,
      weights: { [ME]: 172.5, [OPP]: 171.38 },
      checks: [
        { checkerId: ME, subjectId: OPP, status: "pending", weightSeen: null, flagCount: 0, flaggedAt: null, reweighedAt: null, updatedAt: null },
        { checkerId: OPP, subjectId: ME, status: "pending", weightSeen: null, flagCount: 0, flaggedAt: null, reweighedAt: null, updatedAt: null },
      ],
    },
  });
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe("the state table", () => {
  it("not ready: one button with my weight, the opponent's weight as information, the gap strip, the shipped status line, the rating kept", async () => {
    const s = await mount();
    s.getByTestId("match-step-ready");
    expect(s.getByTestId("ready-button").props.accessibilityLabel).toBe("Ready at 172.5 lbs");
    // 171.38 is drawn 171.4 (PM-TKS-38).
    expect(within(s.getByTestId("own-weight-opponent-weight")).getByText("D. OKAFOR · 171.4 LBS")).toBeTruthy();
    s.getByText("1.1 LBS APART · SAME DIVISION");
    expect(s.queryByTestId("own-weight-gap-note")).toBeNull();
    s.getByText(OWN_WEIGHT_SHIPPED.bothTapReady);
    s.getByText(C["TKS-033"]);
    s.getByText(C["TKS-136"]);
    // PM-TKS-24: the shipped rating stays on the own-weight plate.
    s.getByText("ELO 1512");
    s.getByText("UNRATED");
    // TA-07: no seat footer, no timekeeper line, no camera line.
    expect(s.queryByTestId("vs-plate-seat")).toBeNull();
    expect(s.queryByText(/TIMED BY|IS GETTING THE CAMERA UP|STARTS THE MATCH/)).toBeNull();
  });

  it("Ready writes the intent first, then sends the raw two-decimal opponent weight (171.38, never the label)", async () => {
    const order: string[] = [];
    mockIntent.mockImplementationOnce(async () => {
      order.push("intent");
      return { ok: true, data: undefined };
    });
    mockMarkReady.mockImplementationOnce(async () => {
      order.push("ready");
      return { ok: true, data: state({ readyIds: [ME] }) };
    });
    const s = await mount();
    fireEvent.press(s.getByTestId("ready-button"));
    await flush();
    expect(mockMarkReady).toHaveBeenCalledWith(expect.anything(), "M1", 171.38);
    expect(order).toEqual(["intent", "ready"]);
    expect(mockIntent).toHaveBeenCalledWith(expect.anything(), "M1", true);
    // Ready: the switch became the state line and the hint went to the other phone.
    s.getByText(C["TKS-149"]);
    s.getByText(SHIPPED_COPY.waitingFor("D. OKAFOR"));
    s.getByText(C["TKS-152"]);
    expect(mockBroadcast.broadcastReady).toHaveBeenCalledWith(ME);
    expect(s.queryByTestId("ready-button")).toBeNull();
  });

  it("both ready: the match starts on its own from the server's rows (never the broadcast), with the countdown length", async () => {
    mockStart.mockResolvedValue({ ok: true, data: { started_at: "2026-12-05T12:01:00.000Z", countdown_seconds: 10 } });
    const s = await mount(true, state({ readyIds: [ME] }));
    // The broadcast alone starts nothing.
    act(() => mockHandlers.onReadySignal?.(OPP));
    expect(mockStart).not.toHaveBeenCalled();
    await serverSays(state({ readyIds: [ME, OPP] }));
    expect(mockStart).toHaveBeenCalledWith(expect.anything(), "M1");
    expect(s.queryByTestId("match-step-ready")).toBeNull();
  });

  it("the opponent edited after my ready: UPDATED with the line, my ready cleared, the cleared line and one haptic", async () => {
    const s = await mount(true, state({ readyIds: [ME] }));
    await serverSays(
      state({
        readyIds: [],
        weights: [
          { athleteId: ME, weight: 172.5 },
          { athleteId: OPP, weight: 175 },
        ],
        weightUpdates: [{ athleteId: OPP, at: "2026-12-05T12:02:00.000Z", source: "reweigh" }],
      }),
    );
    s.getByTestId("own-weight-updated");
    s.getByText(C["TKS-161"]);
    s.getByText(C["TKS-160"]({ athleteB: "D. Okafor", lbs: "175.0" }));
    // The block is one accessible element labelled with the line (the harness reads it by testID); no layout change.
    const updated = s.getByTestId("own-weight-updated");
    expect(updated.type).toBe("View");
    expect(updated.props.accessible).toBe(true);
    expect(updated.props.accessibilityLabel).toBe(C["TKS-160"]({ athleteB: "D. Okafor", lbs: "175.0" }));
    expect(updated.props.style).toEqual({ gap: 6 });
    within(updated).getByText(C["TKS-161"]);
    s.getByText(C["TKS-162"]);
    s.getByText("2.5 LBS APART · SAME DIVISION");
    expect(s.getByTestId("vs-plate-left-readiness").props.accessibilityLabel).toBe("NOT READY");
    expect(mockHaptic).toHaveBeenCalledTimes(1);
    s.getByTestId("ready-button");
  });

  it("PM-TKS-89: the opponent's edit clears my ready while a start call is in flight: Ready and the cleared line at once; the held call's athletes_not_ready is one silent re-read", async () => {
    let resolveStart: (v: unknown) => void = () => undefined;
    mockStart.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolveStart = r;
        }),
    );
    const s = await mount(true, state({ readyIds: [ME, OPP] }));
    expect(mockStart).toHaveBeenCalledTimes(1);
    // The held call shows STARTING MATCH... and no Ready.
    s.getByText(SHIPPED_COPY.starting);
    expect(s.queryByTestId("ready-button")).toBeNull();
    await serverSays(
      state({
        readyIds: [],
        weights: [
          { athleteId: ME, weight: 172.5 },
          { athleteId: OPP, weight: 175 },
        ],
        weightUpdates: [{ athleteId: OPP, at: "2026-12-05T12:02:00.000Z", source: "reweigh" }],
      }),
    );
    // At once, with the call still out: Ready and the cleared line win over STARTING MATCH....
    s.getByTestId("ready-button");
    s.getByText(C["TKS-162"]);
    expect(s.queryByText(SHIPPED_COPY.starting)).toBeNull();
    const reads = mockGetState.mock.calls.length;
    await act(async () => resolveStart({ ok: false, error: { code: "ATHLETES_NOT_READY", message: "x" } }));
    await flush();
    // No error surface: no toast, the same screen, Ready still there, one silent re-read.
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
    expect(mockGetState.mock.calls.length).toBe(reads + 1);
    s.getByTestId("match-step-ready");
    s.getByTestId("ready-button");
  });

  it("a flag answer clears nothing visible as an edit (negative: no UPDATED for a flag answer)", async () => {
    const s = await mount(true, state({ readyIds: [ME] }));
    await serverSays(state({ readyIds: [ME], weightUpdates: [{ athleteId: OPP, at: "2026-12-05T12:02:00.000Z", source: "flag_answer" }] }));
    expect(s.queryByTestId("own-weight-updated")).toBeNull();
    expect(mockHaptic).not.toHaveBeenCalled();
  });

  it("my ready refused weight_changed: one silent re-read, no toast, then UPDATED", async () => {
    mockMarkReady.mockResolvedValueOnce({ ok: false, error: { code: "WEIGHT_CHANGED", message: "x" } });
    const s = await mount();
    const reads = mockGetState.mock.calls.length;
    fireEvent.press(s.getByTestId("ready-button"));
    await flush();
    expect(mockGetState.mock.calls.length).toBe(reads + 1);
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
    s.getByTestId("own-weight-updated");
    s.getByText(C["TKS-162"]);
    expect(mockCapture).not.toHaveBeenCalledWith(WEIGHT_CHANGED_REPEAT_EVENT, expect.anything());
  });

  it("a second weight_changed after the re-read: still UPDATED, and Sentry hears it", async () => {
    mockMarkReady.mockResolvedValue({ ok: false, error: { code: "WEIGHT_CHANGED", message: "x" } });
    const s = await mount();
    fireEvent.press(s.getByTestId("ready-button"));
    await flush();
    fireEvent.press(s.getByTestId("ready-button"));
    await flush();
    s.getByTestId("own-weight-updated");
    expect(mockCapture).toHaveBeenCalledWith(WEIGHT_CHANGED_REPEAT_EVENT, expect.objectContaining({ level: "warning" }));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("weight_seen_required is the same silent re-read", async () => {
    mockMarkReady.mockResolvedValueOnce({ ok: false, error: { code: "WEIGHT_SEEN_REQUIRED", message: "x" } });
    const s = await mount();
    fireEvent.press(s.getByTestId("ready-button"));
    await flush();
    s.getByTestId("own-weight-updated");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("weight_flagged keeps the shipped hold message", async () => {
    mockMarkReady.mockResolvedValueOnce({ ok: false, error: { code: "WEIGHT_FLAGGED", message: "x" } });
    const s = await mount();
    fireEvent.press(s.getByTestId("ready-button"));
    await flush();
    expect(toast.info).toHaveBeenCalledWith({ text1: SHIPPED_COPY.matchOnHold });
  });

  it("an opponent with no weight: the line says -- and Ready sends null", async () => {
    mockMarkReady.mockImplementationOnce(async () => ({ ok: true, data: state({ readyIds: [ME] }) }));
    const s = await mount(
      true,
      state({
        weights: [
          { athleteId: ME, weight: 172.5 },
          { athleteId: OPP, weight: null },
        ],
      }),
    );
    s.getByText("D. OKAFOR · -- LBS");
    expect(s.queryByTestId("own-weight-gap")).toBeNull();
    fireEvent.press(s.getByTestId("ready-button"));
    await flush();
    expect(mockMarkReady).toHaveBeenCalledWith(expect.anything(), "M1", null);
  });

  it("start refused athletes_not_ready: silent re-read, no toast, UPDATED", async () => {
    mockStart.mockResolvedValue({ ok: false, error: { code: "ATHLETES_NOT_READY", message: "x" } });
    const s = await mount(true, state({ readyIds: [ME, OPP] }));
    await flush();
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
    s.getByTestId("own-weight-updated");
    // The run stopped: no retry loop on the stale view.
    await flush();
    expect(mockStart).toHaveBeenCalledTimes(1);
  });

  it("the trace tag, neutral, when the opponent is more than 5.0 lbs under profile", async () => {
    const s = await mount(true, state({ underProfileLbs: 8 }));
    s.getByText("8.0 LBS UNDER PROFILE");
  });

  it("no trace tag otherwise (negative)", async () => {
    const s = await mount();
    expect(s.queryByTestId("own-weight-trace")).toBeNull();
  });
});

describe("the flag (P-TKS-04, two-athlete)", () => {
  it("the first sheet asks only for a re-weigh; asking flags and the link becomes YOUR FLAG IS USED", async () => {
    mockFlag.mockImplementationOnce(async () => ({ ok: true, data: state({ flag: { status: "open", flaggerId: ME, subjectId: OPP, myFlagUsed: true } }) }));
    const s = await mount();
    fireEvent.press(s.getByTestId("own-weight-flag-link"));
    s.getByTestId("weight-flag-sheet");
    s.getByText(C["TKS-179"]({ athleteB: "D. Okafor" }));
    s.getByText(C["TKS-181"]);
    s.getByText(C["TKS-182"]);
    expect(s.queryByText(C["TKS-203"])).toBeNull();
    fireEvent.press(s.getByTestId("weight-flag-ask"));
    await flush();
    expect(mockFlag).toHaveBeenCalledWith(expect.anything(), "M1");
    s.getByText(C["TKS-197"]);
    s.getByText(SHIPPED_COPY.hold);
    expect(s.queryByTestId("ready-button")).toBeNull();
  });

  it("flagged: the amber panel, the hold once, the film card hidden; Submit and keep send the flagger's raw weight seen", async () => {
    mockAnswer.mockImplementation(async () => ({ ok: true, data: state({ readyIds: [ME], flag: { status: "answered", flaggerId: OPP, subjectId: ME, answer: "kept" } }) }));
    const s = await mount(true, state({ flag: { status: "open", flaggerId: OPP, subjectId: ME } }));
    // VISUAL-CONFORMANCE m-3 (PM-TKS-91): the kicker is small mono caps in amber, as P-TKS-04 frame 3 draws it.
    expect(s.getByTestId("weight-flag-questioned-kicker").props.children).toBe(C["TKS-185"]({ athleteA: "D. Okafor" }).toUpperCase());
    expect(s.queryByText(C["TKS-185"]({ athleteA: "D. Okafor" }))).toBeNull();
    expect(s.getAllByText(SHIPPED_COPY.hold)).toHaveLength(1);
    expect(s.queryByTestId("own-weight-film-card")).toBeNull();
    fireEvent.press(s.getByTestId("weight-flag-keep"));
    await flush();
    // PM-TKS-56: the flagger's raw two-decimal weight as shown (171.38).
    expect(mockAnswer).toHaveBeenCalledWith(expect.anything(), "M1", null, 171.38);
    s.getByText(C["TKS-194"]({ athleteA: "D. Okafor" }));
  });

  it("flagged, the answer refused weight_changed (PM-TKS-56): silent re-read, then UPDATED", async () => {
    mockAnswer.mockResolvedValueOnce({ ok: false, error: { code: "WEIGHT_CHANGED", message: "x" } });
    const s = await mount(true, state({ flag: { status: "open", flaggerId: OPP, subjectId: ME } }));
    fireEvent.press(s.getByTestId("weight-flag-keep"));
    await flush();
    expect(toast.error).not.toHaveBeenCalled();
    s.getByTestId("own-weight-updated");
  });

  it("VISUAL-CONFORMANCE m-6: the flagger sees RE-WEIGHED and YOUR FLAG IS USED on one row; negative: no row without a re-weigh", async () => {
    const answered = { status: "answered" as const, flaggerId: ME, subjectId: OPP, answer: "reweighed" as const, before: 171.4, after: 173, myFlagUsed: true, decideBy: "2099-01-01T00:00:00Z" };
    const s = await mount(true, state({ flag: answered }));
    const row = s.getByTestId("own-weight-reweighed-row");
    within(row).getByTestId("own-weight-reweighed");
    within(row).getByTestId("own-weight-flag-used");
    expect(row.props.style.flexDirection).toBe("row");
    await serverSays(state({ flag: { ...answered, answer: "kept" } }));
    expect(s.queryByTestId("own-weight-reweighed-row")).toBeNull();
  });

  it("VISUAL-CONFORMANCE m-4: the flagged athlete waits in the amber-ruled panel, YOU RE-WEIGHED and the weight on one row, the wait as a heading", async () => {
    const answered = { status: "answered" as const, flaggerId: OPP, subjectId: ME, answer: "reweighed" as const, before: 172.5, after: 173, myFlagUsed: false, decideBy: "2099-01-01T00:00:00Z" };
    const s = await mount(true, state({ flag: answered }));
    const panel = s.getByTestId("weight-flag-subject-waits");
    expect([panel.props.style.borderWidth, panel.props.style.borderLeftWidth]).toEqual([1, 3]);
    const row = s.getByTestId("weight-flag-subject-waits-row");
    expect(row.props.style.flexDirection).toBe("row");
    within(row).getByText(C["TKS-193"]);
    within(row).getByText("173.0 LBS");
    within(s.getByTestId("weight-flag-subject-waits-heading")).getByText(C["TKS-194"]({ athleteA: "D. Okafor" }));
    // Negative: a kept weight has no re-weigh row.
    await serverSays(state({ flag: { ...answered, answer: "kept" } }));
    expect(s.queryByTestId("weight-flag-subject-waits-row")).toBeNull();
  });

  it("the flagger's decision card after an answer, cancel behind a hairline; under the soft limit continue only", async () => {
    const answered = { status: "answered" as const, flaggerId: ME, subjectId: OPP, answer: "reweighed" as const, before: 171.4, after: 173, myFlagUsed: true, decideBy: "2099-01-01T00:00:00Z" };
    const s = await mount(true, state({ flag: answered }));
    s.getByText(C["TKS-198"]({ athleteB: "D. Okafor", w: "173.0" }));
    s.getByText(C["TKS-199"]({ w: "171.4" }));
    s.getByText(C["TKS-200"]({ w: "173.0" }));
    s.getByTestId("weight-flag-cancel");
    await serverSays(state({ flag: { ...answered, cancelAllowed: false } }));
    expect(s.queryByTestId("weight-flag-cancel")).toBeNull();
    s.getByText(C["TKS-N07"]);
  });

  it("no answer in 2:00 (B-41): the no-answer card with its own chip; continue sends the decision", async () => {
    mockDecide.mockImplementation(async () => ({ ok: true, data: state({ flag: { status: "closed" } }) }));
    const s = await mount(
      true,
      state({ flag: { status: "unanswered", flaggerId: ME, subjectId: OPP, before: 171.38, myFlagUsed: true, decideBy: "2099-01-01T00:00:00Z" } }),
    );
    s.getByText(C["TKS-223"]({ athleteB: "D. Okafor" }));
    s.getByText(C["TKS-224"]({ w: "171.4" }));
    s.getByText(C["TKS-227"]({ w: "171.4" }));
    fireEvent.press(s.getByTestId("weight-flag-continue"));
    await flush();
    expect(mockDecide).toHaveBeenCalledWith(expect.anything(), "M1", "continue");
  });
});

describe("Not my weight? Edit", () => {
  it("the big-change second tap above 5.0 lbs, then Save and ready", async () => {
    mockReweigh.mockImplementation(async () => ({ ok: true, data: state({ weights: [{ athleteId: ME, weight: 165 }, { athleteId: OPP, weight: 171.38 }] }) }));
    mockMarkReady.mockImplementation(async () => ({ ok: true, data: state({ readyIds: [ME] }) }));
    const s = await mount();
    fireEvent.press(s.getByTestId("own-weight-edit"));
    fireEvent.changeText(s.getByTestId("own-weight-edit-input"), "165");
    fireEvent.press(s.getByTestId("own-weight-edit-save"));
    s.getByText(C["TKS-045"]);
    s.getByText(C["TKS-046"]({ from: "172.5", to: "165.0", d: "7.5" }));
    expect(mockReweigh).not.toHaveBeenCalled();
    fireEvent.press(s.getByTestId("own-weight-edit-confirm-big"));
    await flush();
    expect(mockReweigh).toHaveBeenCalledWith(expect.anything(), "M1", 165);
    expect(mockMarkReady).toHaveBeenCalledWith(expect.anything(), "M1", 171.38);
  });

  it("no edits left after Ready: the link is disabled (B-40)", async () => {
    const s = await mount(true, state({ readyIds: [ME], myReadyEditsLeft: 0 }));
    expect(s.getByTestId("own-weight-edit").props.accessibilityState.disabled).toBe(true);
  });
});

describe("the film card in a two-athlete match (TA-09)", () => {
  it("ON by default, the preview mounted, the opponent's choice line in the card", async () => {
    const s = await mount();
    s.getByTestId("camera-slot-on");
    s.getByText(C["TKS-138"]);
    s.getByText("D. OKAFOR · CHOOSING");
    act(() => mockHandlers.onRecordingOptIn?.(OPP, true));
    s.getByText("D. OKAFOR RECORDING");
  });

  it("No one is recording this match: both OFF, a solid amber rule (never dashed)", async () => {
    const s = await mount();
    fireEvent(s.getByTestId("own-weight-film-switch"), "valueChange", false);
    await flush();
    act(() => mockHandlers.onRecordingOptIn?.(OPP, false));
    const alert = s.getByTestId("own-weight-nobody-recording");
    within(alert).getByText(OWN_WEIGHT_SHIPPED.nobodyRecording);
    expect(alert.props.style.borderStyle).toBeUndefined();
    // VISUAL-CONFORMANCE m-5: the boards' 3 pt amber left rule with a 1 pt amber edge.
    expect([alert.props.style.borderWidth, alert.props.style.borderLeftWidth]).toEqual([1, 3]);
    s.getByTestId("camera-slot");
  });
});

/**
 * VISUAL-CONFORMANCE M-2, m-7, m-10 (PM-TKS-91): the own-weight action block (status line, Ready, Edit, the swap)
 * is docked under the wizard's scroll, so nothing that mounts, unmounts or grows in the scroll (the film preview on
 * the switch, the late nobody-recording alert, the opponent's UPDATED line) can move Ready.
 */
describe("Ready never moves with the scroll's content (VISUAL-CONFORMANCE M-2)", () => {
  type Node = { type?: string; props?: { testID?: string }; children?: (Node | string)[] | null };
  const contains = (n: Node | string | null | undefined, id: string): boolean =>
    n != null && typeof n !== "string" && (n.props?.testID === id || (n.children ?? []).some((c) => contains(c, id)));
  const find = (n: Node | string | null | undefined, pred: (x: Node) => boolean): Node | null => {
    if (n == null || typeof n === "string") return null;
    if (pred(n)) return n;
    for (const c of n.children ?? []) {
      const hit = find(c, pred);
      if (hit) return hit;
    }
    return null;
  };
  const ids = (n: Node | string | null | undefined, out: string[] = []): string[] => {
    if (n == null || typeof n === "string") return out;
    if (n.props?.testID) out.push(n.props.testID);
    (n.children ?? []).forEach((c) => ids(c, out));
    return out;
  };
  const parts = (s: ReturnType<typeof render>) => {
    // The scroll and the dock are siblings at the root, so the tree can come back as a list.
    const json = s.toJSON() as unknown as Node | Node[];
    const root: Node = Array.isArray(json) ? { children: json } : json;
    const scroll = find(root, (x) => x.type === "RCTScrollView");
    const dock = find(root, (x) => x.props?.testID === "own-weight-actions-dock");
    return { scroll, dock };
  };

  it("Ready is in the dock under the scroll, never inside it", async () => {
    const s = await mount();
    const { scroll, dock } = parts(s);
    expect(contains(dock, "ready-button")).toBe(true);
    expect(contains(scroll, "ready-button")).toBe(false);
    expect(contains(scroll, "own-weight-film-card")).toBe(true);
  });

  it("the film switch and the late nobody-recording alert change the scroll, never the dock", async () => {
    const s = await mount();
    const before = ids(parts(s).dock);
    fireEvent(s.getByTestId("own-weight-film-switch"), "valueChange", false);
    await flush();
    act(() => mockHandlers.onRecordingOptIn?.(OPP, false));
    await flush();
    const { scroll, dock } = parts(s);
    expect(contains(scroll, "own-weight-nobody-recording")).toBe(true);
    expect(ids(dock)).toEqual(before);
  });

  it("the opponent's UPDATED line before my ready arrives in the scroll; the dock is unchanged (m-7)", async () => {
    const s = await mount(true, state({ readyIds: [] }));
    const before = ids(parts(s).dock);
    await serverSays(state({ readyIds: [], weights: [{ athleteId: ME, weight: 172.5 }, { athleteId: OPP, weight: 175 }], weightUpdates: [{ athleteId: OPP, at: "2026-12-05T12:02:00.000Z", source: "reweigh" }] }));
    const { scroll, dock } = parts(s);
    expect(contains(scroll, "own-weight-updated")).toBe(true);
    expect(contains(dock, "own-weight-updated")).toBe(false);
    const structure = (list: string[]) => list.filter((id) => !id.startsWith("own-weight-status-"));
    expect(structure(ids(dock))).toEqual(structure(before));
  });

  it("m-10 and r2-5: the status line keeps two lines' height and the Edit row under Ready keeps its place, so neither moves Ready", async () => {
    const s = await mount();
    expect(s.getByTestId("own-weight-status").props.style.minHeight).toBe(OWN_WEIGHT_STATUS_MIN_HEIGHT);
    // r2-5: a two-athlete match has no seat, so no swap: one 44 pt row, not the timekeeper mode's two.
    expect(s.getByTestId("own-weight-actions-below").props.style.minHeight).toBe(44);
    expect(ownWeightBelowReadyMinHeight("two_athlete")).toBe(44);
    expect(ownWeightBelowReadyMinHeight("timekeeper")).toBe(OWN_WEIGHT_BELOW_READY_MIN_HEIGHT);
  });

  it("negative: a legacy two-athlete match has no dock; its Ready stays in the scroll as shipped", async () => {
    const s = await mount(false);
    expect(s.queryByTestId("own-weight-actions-dock")).toBeNull();
  });
});

describe("the forced plate is gone (plan 5.3 regression)", () => {
  it("own-weight: no plate, no prompt, no check buttons, and check_opponent_weight is never called, on any state", async () => {
    const s = await mount();
    for (const id of FORCED_PLATE_IDS) expect(s.queryByTestId(id)).toBeNull();
    fireEvent.press(s.getByTestId("ready-button"));
    await flush();
    for (const id of FORCED_PLATE_IDS) expect(s.queryByTestId(id)).toBeNull();
    expect(mockCheckOpponent).not.toHaveBeenCalled();
    expect(mockGetChecks).not.toHaveBeenCalled();
  });

  it("negative control: the same fixture on the legacy rules renders the plate", async () => {
    const s = await mount(false);
    s.getByTestId("match-step-weight");
    fireEvent.press(s.getByTestId("weight-confirm"));
    await flush();
    s.getByTestId("faceoff-weight-check-plate");
    s.getByTestId("weight-check-confirm");
    expect(s.queryByTestId("own-weight-opponent-card")).toBeNull();
    expect(mockGetState).not.toHaveBeenCalled();
  });
});

describe("the announce (plan 5.3 Freshness)", () => {
  it("repeats only the filming choice; weigh-in and ready go out once, as hints after an own write", async () => {
    mockMarkReady.mockImplementation(async () => ({ ok: true, data: state({ readyIds: [ME] }) }));
    const s = await mount();
    expect(mockBroadcast.broadcastWeighedIn).not.toHaveBeenCalled();
    expect(mockBroadcast.broadcastReady).not.toHaveBeenCalled();
    expect(mockBroadcast.broadcastRecordingOptIn).toHaveBeenCalledWith(ME, true);
    fireEvent.press(s.getByTestId("ready-button"));
    await flush();
    expect(mockBroadcast.broadcastReady).toHaveBeenCalledTimes(1);
  });
});

describe("REVIEW-B-r1 fixes", () => {
  it("m-5: until the first state read lands, Ready is disabled and names the match weight (never '--')", async () => {
    mockGetMatchDetails.mockResolvedValue(match(true));
    mockGetState.mockReturnValue(new Promise(() => undefined));
    const s = render(<MatchFlowWizard exitHref="/arena" exitLabel="Back to Arena" matchId="M1" currentAthleteId={ME} />);
    await flush();
    const ready = s.getByTestId("ready-button");
    expect(ready.props.accessibilityState.disabled).toBe(true);
    expect(ready.props.accessibilityLabel).toBe("Ready at 172.5 lbs");
    fireEvent.press(ready);
    await flush();
    expect(mockMarkReady).not.toHaveBeenCalled();
  });

  it("M-2: a failed start is re-armed by the next state change (the run never stops for good)", async () => {
    mockStart.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    mockGetMatchDetails.mockResolvedValue(match(true));
    await mount(true, state({ readyIds: [ME, OPP] }));
    expect(mockStart).toHaveBeenCalledTimes(1);
    mockStart.mockResolvedValue({ ok: true, data: { started_at: "2026-12-05T12:01:00.000Z", countdown_seconds: 3 } });
    await serverSays(state({ readyIds: [ME, OPP], weights: [{ athleteId: ME, weight: 172.5 }, { athleteId: OPP, weight: 171.4 }] }));
    expect(mockStart).toHaveBeenCalledTimes(2);
  });

  it("r2-1 (integration): a failed run is held while Leave's alert is open; Keep Waiting lets it go on", async () => {
    jest.useFakeTimers();
    try {
      let buttons: { text?: string; onPress?: () => void }[] = [];
      const alert = jest.spyOn(Alert, "alert").mockImplementation((_t, _m, b) => {
        buttons = (b ?? []) as typeof buttons;
      });
      mockStart.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
      mockGetMatchDetails.mockResolvedValue(match(true));
      const s = await mount(true, state({ readyIds: [ME, OPP] }));
      expect(mockStart).toHaveBeenCalledTimes(1);
      fireEvent.press(s.getByTestId("faceoff-leave"));
      expect(alert).toHaveBeenCalledTimes(1);
      // The alert stays open past every backoff, and the state changes: no start under it.
      mockStart.mockResolvedValue({ ok: true, data: { started_at: "2026-12-05T12:01:00.000Z", countdown_seconds: 3 } });
      await act(async () => {
        jest.advanceTimersByTime(20_000);
      });
      await serverSays(state({ readyIds: [ME, OPP], weights: [{ athleteId: ME, weight: 172.5 }, { athleteId: OPP, weight: 171.4 }] }));
      expect(mockStart).toHaveBeenCalledTimes(1);
      // Keep Waiting: the run goes on.
      await act(async () => buttons[0].onPress?.());
      await flush();
      expect(mockStart).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it("m-7: a weight_flagged start refusal re-reads the state and never the legacy weight checks", async () => {
    mockStart.mockResolvedValue({ ok: false, error: { code: "WEIGHT_FLAGGED", message: "x" } });
    const s = await mount(true, state({ readyIds: [ME, OPP] }));
    expect(mockStart).toHaveBeenCalled();
    expect(mockGetChecks).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalled();
    s.getByTestId("match-step-ready");
  });

  it("m-9: no 'Not my weight? Edit' while a flag holds the match", async () => {
    const s = await mount(true, state({ flag: { status: "open", flaggerId: ME, subjectId: OPP, myFlagUsed: true } }));
    expect(s.queryByTestId("own-weight-edit")).toBeNull();
  });

  it("m-1, m-2, m-3: the decision card is amber-ruled with a dot; cancel is negative text 24 px or more under the primary", async () => {
    const answered = { status: "answered" as const, flaggerId: ME, subjectId: OPP, answer: "reweighed" as const, before: 171.4, after: 173, myFlagUsed: true, decideBy: "2099-01-01T00:00:00Z" };
    const s = await mount(true, state({ flag: answered }));
    const card = s.getByTestId("weight-flag-decide");
    expect(card.props.style.borderLeftWidth).toBe(3);
    within(card).getByTestId("weight-flag-card-dot");
    const zone = s.getByTestId("weight-flag-cancel-zone");
    const z = zone.props.style;
    expect(z.marginTop + z.paddingTop).toBeGreaterThanOrEqual(24);
    expect(z.borderTopWidth).toBe(1);
    const order = testIds(s);
    expect(order.indexOf("weight-flag-cancel")).toBeGreaterThan(order.indexOf("weight-flag-continue"));
    const cancelText = within(s.getByTestId("weight-flag-cancel")).getByText(C["TKS-203"]);
    expect(String(cancelText.props.className)).toMatch(/text-negative/);
    expect(String(cancelText.props.className)).toMatch(/uppercase/);
  });

  it("m-4: 'Your weight now' is drawn upper case (deck upper true)", async () => {
    const s = await mount(true, state({ flag: { status: "open", flaggerId: OPP, subjectId: ME } }));
    expect(s.getByTestId("weight-flag-answer-label").props.children).toBe("YOUR WEIGHT NOW");
  });

  it("m-10: the opponent's name and weight are read by VoiceOver (no grouping label replaces them)", async () => {
    const s = await mount();
    const row = s.getByTestId("own-weight-opponent-row");
    expect(row.props.accessible).toBeFalsy();
    expect(row.props.accessibilityLabel).toBeUndefined();
  });
});

function testIds(s: ReturnType<typeof render>): string[] {
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    const n = node as { props?: { testID?: string }; children?: unknown };
    if (n.props?.testID) out.push(n.props.testID);
    walk(n.children);
  };
  walk(s.toJSON());
  return out;
}

/**
 * REVIEW-HOLISTIC-MOBILE MAJOR-1 (PM-TKS-93), through the real wizard: on the own-weight face-off a `start_match`
 * or a cancel that never answers ends at SEND_CEILING_MS, so Leave and Android back always work again.
 */
describe("MAJOR-1: a hung start or cancel never traps the athlete", () => {
  it("start_match never answers: Leave hidden and back inert while it runs; at the ceiling Leave is drawn and back opens the alert; a hung cancel frees Leave again", async () => {
    jest.useFakeTimers();
    const handlers: (() => boolean | null | undefined)[] = [];
    const back = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_e, h) => {
      handlers.push(h);
      return { remove: jest.fn() };
    });
    const pressBack = () => act(() => void handlers[handlers.length - 1]?.());
    const cancel = jest.requireMock("@jits/shared/api/mutations").cancelSessionMatch as jest.Mock;
    try {
      let buttons: { text?: string; onPress?: () => void }[] = [];
      const alert = jest.spyOn(Alert, "alert").mockImplementation((_t, _m, b) => {
        buttons = (b ?? []) as typeof buttons;
      });
      mockStart.mockImplementation(() => new Promise(() => {}));
      cancel.mockImplementation(() => new Promise(() => {}));
      const s = await mount(true, state({ readyIds: [ME, OPP] }));
      expect(mockStart).toHaveBeenCalledTimes(1);
      expect(s.queryByTestId("faceoff-leave")).toBeNull();
      pressBack();
      expect(alert).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(SEND_CEILING_MS);
      });
      await flush();
      s.getByTestId("faceoff-leave");
      pressBack();
      expect(alert).toHaveBeenCalledTimes(1);
      // Cancel Match, and the cancel never answers: Leave refuses until the ceiling, then opens the alert again.
      await act(async () => buttons[1].onPress?.());
      await flush();
      expect(cancel).toHaveBeenCalledTimes(1);
      fireEvent.press(s.getByTestId("faceoff-leave"));
      expect(alert).toHaveBeenCalledTimes(1);
      await act(async () => {
        jest.advanceTimersByTime(SEND_CEILING_MS);
      });
      await flush();
      expect(toast.error).toHaveBeenCalledWith({ text1: "Could not cancel", description: SHIPPED_COPY.checkConnection });
      // The failed run waits its longest backoff, so Leave stays free: no new start under the athlete's thumb.
      expect(mockStart).toHaveBeenCalledTimes(1);
      fireEvent.press(s.getByTestId("faceoff-leave"));
      expect(alert).toHaveBeenCalledTimes(2);
    } finally {
      back.mockRestore();
      jest.useRealTimers();
    }
  });
});

/**
 * REVIEW-HOLISTIC-MOBILE Round 2, through the real wizard (`use-faceoff.ts`'s wiring):
 *  - R2-n2: a cancel with no reply holds the start for the longest backoff even when no start failed, so
 *    start_match never races the cancel that may still land;
 *  - R2-n1: the legacy two-athlete face-off's Leave stays unbounded (no ceiling, as shipped).
 */
describe("Round 2: the lost cancel's backoff, and the legacy Leave unbounded", () => {
  const NEVER = () => new Promise<never>(() => {});
  const cancelMock = () => jest.requireMock("@jits/shared/api/mutations").cancelSessionMatch as jest.Mock;
  async function confirmLeave(s: ReturnType<typeof render>) {
    let buttons: { text?: string; onPress?: () => void }[] = [];
    const alert = jest.spyOn(Alert, "alert").mockImplementation((_t, _m, b) => {
      buttons = (b ?? []) as typeof buttons;
    });
    fireEvent.press(s.getByTestId("faceoff-leave"));
    expect(alert).toHaveBeenCalledTimes(1);
    await act(async () => buttons[1].onPress?.());
    await flush();
    return alert;
  }
  const pass = async (ms: number) => {
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
    await flush();
  };

  it("R2-n2: the opponent turns ready while my cancel hangs; at the ceiling no start fires at once, one does after the backoff", async () => {
    jest.useFakeTimers();
    try {
      mockStart.mockResolvedValue({ ok: true, data: { started_at: "2026-12-05T12:01:00.000Z", countdown_seconds: 3 } });
      cancelMock().mockImplementation(NEVER);
      const s = await mount(true, state({ readyIds: [ME] }));
      await confirmLeave(s);
      expect(cancelMock()).toHaveBeenCalledTimes(1);
      await serverSays(state({ readyIds: [ME, OPP] }));
      expect(mockStart).not.toHaveBeenCalled();
      await pass(SEND_CEILING_MS);
      expect(toast.error).toHaveBeenCalledWith({ text1: "Could not cancel", description: SHIPPED_COPY.checkConnection });
      // No start races the lost cancel: Leave stays free for the backoff.
      expect(mockStart).not.toHaveBeenCalled();
      s.getByTestId("faceoff-leave");
      await pass(PERSISTENT_RETRY_CAP_MS);
      expect(mockStart).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("R2-n1: the legacy face-off's cancel that never answers keeps the shipped unbounded wait (no ceiling, no toast, Leave refuses)", async () => {
    jest.useFakeTimers();
    try {
      cancelMock().mockImplementation(NEVER);
      const s = await mount(false);
      s.getByTestId("match-step-weight");
      const alert = await confirmLeave(s);
      expect(cancelMock()).toHaveBeenCalledTimes(1);
      await pass(SEND_CEILING_MS * 3);
      expect(toast.error).not.toHaveBeenCalled();
      // Still cancelling: Leave does nothing (no second alert).
      const leave = s.queryByTestId("faceoff-leave");
      if (leave) fireEvent.press(leave);
      expect(alert).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

/**
 * INVESTIGATE-FILM-SWITCH section 5: the film switch's value must equal the new choice in the very render the change
 * is made. A render with the old value makes React Native's Switch send the native control back (setValue), and the
 * next press is then dropped (the first press back ON was lost). Through the real wizard, card and store.
 */
describe("the film switch never renders the old value after a change", () => {
  const values = () => mockSwitchRenders.filter((r) => r.testID === "own-weight-film-switch").map((r) => r.value);

  it("ON, then OFF, ON, ON: every render after each change carries the new value, and the choice reaches the store", async () => {
    const s = await mount();
    expect(values().at(-1)).toBe(true);
    const press = async (next: boolean) => {
      mockSwitchRenders.length = 0;
      fireEvent(s.getByTestId("own-weight-film-switch"), "valueChange", next);
      await flush();
      return values();
    };
    const off = await press(false);
    expect(off.length).toBeGreaterThan(0);
    expect(off).not.toContain(true);
    expect(s.getByTestId("own-weight-film-switch").props.accessibilityLabel ?? "").not.toContain(", on");
    s.getByTestId("camera-slot");
    const on = await press(true);
    expect(on.length).toBeGreaterThan(0);
    expect(on).not.toContain(false);
    // The first press back ON took: the preview is mounted again.
    s.getByTestId("camera-slot-on");
    const again = await press(true);
    expect(again).not.toContain(false);
    s.getByTestId("camera-slot-on");
  });
});
