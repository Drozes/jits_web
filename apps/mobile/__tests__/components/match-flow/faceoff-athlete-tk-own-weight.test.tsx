/**
 * A timekeeper-mode athlete's own-weight face-off (board P-TKS-03 frames 1 to
 * 5b, P-TKS-04 frame 1; slice B): one state-table case per frame, asserting
 * its strings by deck id, on the real face-off provider and slice B's three
 * pieces (top, above the camera, body); the data layer, the channel and the
 * recorder are stubbed.
 *  - frame 1: TIMED BY in the plate's footer, NOT READY marks, THEIR STATED
 *    WEIGHT, the flag link, the gap strip, READY WHEN YOU ARE, Ready at {w};
 *    no rating anywhere (X-02);
 *  - frame 1d: at the cap, the timekeeper-mode reason and no switch;
 *  - frame 2: after Ready, YOUR PHONE FILMS THIS MATCH, WAITING FOR {OPP},
 *    the prop footer, Edit still there;
 *  - frame 3: everyone ready, {TK} STARTS THE MATCH and the countdown line,
 *    no beeps without the audio capability;
 *  - frame 5: the seat AWAY with the countdown, You stay ready, the swap;
 *  - frame 5b: CAN'T FILM YET only after 20 s (negative before);
 *  - the flag link sits in a card with no button (the 24 px rule), and no
 *    button is ever drawn above the camera slot.
 */
import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { View } from "react-native";
import { act, fireEvent, render, within } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: jest.fn(), push: jest.fn(), back: jest.fn() }) }));
jest.mock("@jits/shared/api/queries", () => ({ getMatchDetails: jest.fn() }));
jest.mock("@jits/shared/api/mutations", () => ({ cancelSessionMatch: jest.fn(), startMatch: jest.fn() }));
jest.mock("@jits/shared/api/match-video-upload", () => ({
  setMatchRecordingIntent: jest.fn(async () => ({ ok: true, data: undefined })),
  canUploadMatchVideo: (...a: unknown[]) => mockPreflight(...a),
}));
const mockPreflight = jest.fn();
jest.mock("expo-file-system/legacy", () => ({ getFreeDiskStorageAsync: async () => 64 * 1024 * 1024 * 1024 }));
jest.mock("@/lib/invites/location", () => ({
  ...jest.requireActual("@/lib/invites/location"),
  readLocationOnce: jest.fn(async () => ({ status: "denied", canAskAgain: true })),
}));
jest.mock("@/lib/arena/location-telemetry", () => ({ logMatchStartLocation: jest.fn() }));
jest.mock("@/components/match-flow/match-recorder-context", () => ({
  useMatchRecorder: () => ({ permission: { granted: true, canAskAgain: true }, state: "idle", requestPermission: jest.fn() }),
}));
const mockMarkReady = jest.fn();
const mockSwap = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  markReady: (...a: unknown[]) => mockMarkReady(...a),
  swapMatchTimekeeper: (...a: unknown[]) => mockSwap(...a),
  getTimekeeperMatchState: jest.fn(async () => ({ ok: true, data: null })),
}));
jest.mock("@jits/shared/hooks/use-session-match-sync", () => ({
  useSessionMatchSync: () =>
    Object.fromEntries(
      ["broadcastWeighedIn", "broadcastRecordingOptIn", "broadcastReady", "broadcastTimerStarted", "broadcastMatchCancelled"].map((n) => [
        n,
        jest.fn(() => Promise.resolve("ok")),
      ]),
    ),
}));

import type { SeatView, TimekeeperMatchState } from "@jits/shared/api/timekeeper";
import { FaceoffProvider } from "@/components/match-flow/faceoff/faceoff-context";
import {
  OwnWeightFaceoffAboveCamera,
  OwnWeightFaceoffActions,
  OwnWeightFaceoffBody,
  OwnWeightFaceoffTop,
  OWN_WEIGHT_BELOW_READY_MIN_HEIGHT,
  type OwnWeightFaceoffProps,
} from "@/components/match-flow/faceoff/own-weight-faceoff";
import { FLAG_LINK_TEST_ID } from "@/components/match-flow/faceoff/own-weight-opponent-card";
import { MatchFlowProvider } from "@/lib/match-flow/match-flow-context";
import { MatchSyncProvider } from "@/lib/match-flow/match-sync-context";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { useOwnWeightFilming } from "@/lib/match-flow/own-weight-filming";
import { __resetFilmCardStoreForTests } from "@/lib/match-flow/own-weight-film-store";
import { __resetAiConsentForTests } from "@/lib/moderation/ai-consent";
import { __resetServerClockForTests } from "@/lib/arena/incoming-challenges";
import { CH, OP, TK, tkFlow, tkState } from "../../support/timekeeper-faceoff";
import { testIDsInOrder } from "../../support/rendered-above";

const NOW = Date.parse("2026-12-05T12:00:00.000Z");

function seat(o: Partial<SeatView> = {}): SeatView {
  return {
    timekeeper: { id: TK, displayName: "Jo Cruz", avatarUrl: null },
    state: "not_ready",
    seatedAt: "2026-12-05T11:59:55.000Z",
    awaySince: null,
    seatFailAt: null,
    cantFilmSince: "2026-12-05T11:59:55.000Z",
    ...o,
  };
}

function state(o: { ready?: string[]; seat?: SeatView | null; swap?: boolean } = {}): TimekeeperMatchState {
  return {
    ...tkState({ ready: o.ready ?? [], weights: { [CH]: 172.5, [OP]: 171.4 }, startBlockers: [] }),
    seat: o.seat === undefined ? seat() : o.seat,
    swapAvailable: o.swap ?? true,
    readAt: 1,
  } as TimekeeperMatchState;
}

/** The wizard's slots in order: the top, the above-camera piece, the camera slot, the body (section 6.7). */
function Screen({ st }: { st: TimekeeperMatchState }) {
  const flow = tkFlow(CH, { state: st, subFlag: false });
  const me = flow.roles.me!;
  const opponent = flow.roles.opponent!;
  const props: OwnWeightFaceoffProps = { matchId: "M1", mode: "timekeeper", me, opponent, durationSeconds: 300 };
  useOwnWeightFilming({ matchId: "M1", athleteId: CH, enabled: true, mode: "timekeeper", durationSeconds: 300, myReady: st.ready.some((r) => r.athleteId === CH) });
  return (
    <MatchFlowProvider match={flow.match} roles={flow.roles} tkState={st}>
      <MatchSyncProvider
        value={{ onChannelStatus: () => {}, reconcileNow: jest.fn(), markExiting: () => {}, subscribeSnapshot: () => () => {}, timekeeperModeSelfId: CH }}
      >
        <FaceoffProvider
          active
          phase="ready"
          matchId="M1"
          exitHref="/arena"
          meId={CH}
          opponentId={OP}
          myWeight={172.5}
          opponentWeight={171.4}
          weightsRated
          onWeighedIn={() => {}}
          onStarted={() => {}}
          onCancelledRemotely={() => {}}
          flow={flow}
        >
          <OwnWeightFaceoffTop {...props} />
          <OwnWeightFaceoffAboveCamera {...props} />
          <View testID="camera-slot" />
          <OwnWeightFaceoffBody {...props} />
          {/* The wizard docks the action block under its scroll (VISUAL-CONFORMANCE M-2). */}
          <OwnWeightFaceoffActions {...props} />
        </FaceoffProvider>
      </MatchSyncProvider>
    </MatchFlowProvider>
  );
}

async function flush() {
  for (let i = 0; i < 12; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  __resetServerClockForTests();
  jest.clearAllMocks();
  __resetFilmCardStoreForTests();
  __resetAiConsentForTests({ athleteId: CH, consentAt: "2026-10-14T12:00:00Z", known: true });
  mockPreflight.mockResolvedValue({ ok: true, data: { allowed: true, reason: null } });
});
afterEach(() => {
  jest.useRealTimers();
});

describe("P-TKS-03 frame 1: not ready", () => {
  it("the plate with the seat footer, the stated weight, the flag link, the gap, the camera line, one Ready", async () => {
    const s = render(<Screen st={state()} />);
    await flush();
    expect(s.getByTestId("faceoff-top-label").props.children).toBe(C["TKS-130"]);
    within(s.getByTestId("vs-plate-seat")).getByText("J. CRUZ");
    expect(s.getByTestId("vs-plate-seat-mark").props.accessibilityLabel).toBe("NOT READY");
    expect(s.getByTestId("vs-plate-left-readiness").props.accessibilityLabel).toBe("NOT READY");
    s.getByText(C["TKS-134"]);
    s.getByText(C["TKS-135"]({ athleteB: "D. Okafor", weightB: "171.4" }));
    s.getByText(C["TKS-136"]);
    s.getByText("1.1 LBS APART · SAME DIVISION");
    s.getByText(C["TKS-141"]({ timekeeper: "J. Cruz" }));
    expect(s.getByTestId("ready-button").props.accessibilityLabel).toBe("Ready at 172.5 lbs");
    s.getByText(C["TKS-033"]);
    // The opponent's choice line is kept in timekeeper mode.
    s.getByText("D. OKAFOR · CHOOSING");
    s.getByText(C["TKS-138"]);
    s.getByText(C["TKS-139"]);
  });

  it("no rating anywhere on a timekeeper-mode face-off (X-02)", async () => {
    const s = render(<Screen st={state()} />);
    await flush();
    expect(s.queryByText(/ELO \d|UNRATED/)).toBeNull();
    expect(s.queryByTestId("vs-plate-left-rating")).toBeNull();
  });

  it("no 'No one is recording' in timekeeper mode, even with both OFF (the timekeeper always films)", async () => {
    const s = render(<Screen st={state()} />);
    await flush();
    fireEvent(s.getByTestId("own-weight-film-switch"), "valueChange", false);
    await flush();
    expect(s.queryByTestId("own-weight-nobody-recording")).toBeNull();
  });
});

describe("P-TKS-03 frame 1d: at the upload cap", () => {
  it("the state line and the timekeeper-mode reason, no switch", async () => {
    mockPreflight.mockResolvedValue({ ok: true, data: { allowed: false, reason: "rate_limited" } });
    const s = render(<Screen st={state()} />);
    await flush();
    s.getByText(C["TKS-146"]);
    s.getByText(C["TKS-147"]);
    expect(s.queryByTestId("own-weight-film-switch")).toBeNull();
    expect(s.queryByText(C["TKS-N01"])).toBeNull();
  });
});

describe("P-TKS-03 frames 2 and 3: ready", () => {
  it("frame 2: the state line, WAITING FOR the opponent, the prop footer, Edit still there", async () => {
    const s = render(<Screen st={state({ ready: [CH] })} />);
    await flush();
    s.getByText(C["TKS-149"]);
    s.getByText(C["TKS-150"]);
    s.getByText(C["TKS-151"]({ athleteB: "D. Okafor" }));
    s.getByText(C["TKS-152"]);
    s.getByText(C["TKS-033"]);
    expect(s.queryByTestId("ready-button")).toBeNull();
    expect(s.queryByTestId("own-weight-film-switch")).toBeNull();
  });

  it("frame 3: everyone ready, the timekeeper starts; no beeps line without the audio capability", async () => {
    const s = render(<Screen st={state({ ready: [CH, OP], seat: seat({ state: "ready", cantFilmSince: null }) })} />);
    await flush();
    s.getByText(C["TK-F5"]("J. Cruz"));
    s.getByText(C["TKS-158"]);
    expect(s.queryByText(/BEEPS/)).toBeNull();
    expect(s.getByTestId("vs-plate-seat-mark").props.accessibilityLabel).toBe("READY");
  });
});

describe("P-TKS-03 frames 5 and 5b: the seat", () => {
  it("frame 5: AWAY with the countdown to the seat failing, You stay ready, the swap", async () => {
    mockSwap.mockResolvedValue({ ok: true, data: undefined });
    const s = render(<Screen st={state({ ready: [CH, OP], seat: seat({ state: "away", awaySince: "2026-12-05T11:59:54.000Z", seatFailAt: "2026-12-05T12:00:24.000Z" }) })} />);
    await flush();
    expect(s.getByTestId("vs-plate-seat-mark").props.accessibilityLabel).toBe("AWAY");
    s.getByText(C["TKS-164"]({ timekeeper: "J. Cruz", m: "0:24" }));
    s.getByText(C["TKS-165"]);
    fireEvent.press(s.getByTestId("own-weight-swap"));
    await flush();
    expect(mockSwap).toHaveBeenCalledWith({ tag: "client" }, "M1");
  });

  it("the swap is gone once used (negative)", async () => {
    const s = render(<Screen st={state({ ready: [CH, OP], swap: false, seat: seat({ state: "away", seatFailAt: "2026-12-05T12:00:24.000Z" }) })} />);
    await flush();
    expect(s.queryByTestId("own-weight-swap")).toBeNull();
  });

  it("frame 5b: CAN'T FILM YET only once 20 s have passed without a camera", async () => {
    const s = render(<Screen st={state({ ready: [CH, OP], seat: seat({ cantFilmSince: "2026-12-05T11:59:50.000Z" }) })} />);
    await flush();
    expect(s.queryByText(C["TKS-166"]({ timekeeper: "J. Cruz" }))).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(10_500);
    });
    s.getByText(C["TKS-166"]({ timekeeper: "J. Cruz" }));
    s.getByText(C["TKS-165"]);
    s.getByTestId("own-weight-swap");
  });
});

describe("layout", () => {
  it("r2-5: in timekeeper mode the reserve under Ready keeps two rows (Edit and the swap), even with no swap yet", async () => {
    const s = render(<Screen st={state({ seat: seat({ state: "ready", cantFilmSince: null }) })} />);
    await flush();
    expect(s.queryByTestId("own-weight-swap")).toBeNull();
    expect(s.getByTestId("own-weight-actions-below").props.style.minHeight).toBe(OWN_WEIGHT_BELOW_READY_MIN_HEIGHT);
    expect(OWN_WEIGHT_BELOW_READY_MIN_HEIGHT).toBe(44 * 2 + 12);
  });

  it("the flag link sits in a card with no button, above the camera slot; every button is below it (24 px rule)", async () => {
    const s = render(<Screen st={state()} />);
    await flush();
    const card = s.getByTestId("own-weight-opponent-card");
    within(card).getByTestId(FLAG_LINK_TEST_ID);
    expect(within(card).queryAllByRole("button").filter((n) => n.props.testID !== FLAG_LINK_TEST_ID)).toHaveLength(0);
    const order = testIDsInOrder(s.toJSON());
    expect(order.indexOf(FLAG_LINK_TEST_ID)).toBeLessThan(order.indexOf("camera-slot"));
    expect(order.indexOf("camera-slot")).toBeLessThan(order.indexOf("ready-button"));
  });

  it("Ready sends the opponent's raw weight from the state", async () => {
    mockMarkReady.mockImplementation(async () => ({ ok: true, data: { ...state({ ready: [CH] }), readAt: 99 } }));
    const s = render(<Screen st={state()} />);
    await flush();
    fireEvent.press(s.getByTestId("ready-button"));
    await flush();
    expect(mockMarkReady).toHaveBeenCalledWith({ tag: "client" }, "M1", 171.4);
  });
});

describe("nothing appears above Ready (plan 5.2; REVIEW-B-r1 M-3)", () => {
  /** The testIDs drawn before Ready, with the status line's kind folded (its words change, its slot does not). */
  const above = (s: ReturnType<typeof render>) => {
    const order = testIDsInOrder(s.toJSON()).map((id) => (id.startsWith("own-weight-status-") ? "own-weight-status-line" : id));
    return order.slice(0, order.indexOf("ready-button"));
  };

  it.each([
    ["AWAY", seat({ state: "away", awaySince: "2026-12-05T11:59:54.000Z", seatFailAt: "2026-12-05T12:00:24.000Z" })],
    ["CAN'T FILM", seat({ cantFilmSince: "2026-12-05T11:59:00.000Z" })],
  ])("not ready, the seat goes %s: Ready keeps its place and the swap comes after it", async (_n, next) => {
    const s = render(<Screen st={state({ seat: seat({ state: "ready", cantFilmSince: null }) })} />);
    await flush();
    const before = above(s);
    s.rerender(<Screen st={{ ...state({ seat: next }), readAt: 2 }} />);
    await flush();
    expect(above(s)).toEqual(before);
    const order = testIDsInOrder(s.toJSON());
    expect(order.indexOf("own-weight-swap")).toBeGreaterThan(order.indexOf("ready-button"));
    expect(order.indexOf("own-weight-swap")).toBeGreaterThan(order.indexOf("own-weight-edit"));
  });

  it("ready (frames 5, 5b as drawn): the swap sits in the status block, no primary on screen", async () => {
    const s = render(<Screen st={state({ ready: [CH], seat: seat({ state: "away", seatFailAt: "2026-12-05T12:00:24.000Z" }) })} />);
    await flush();
    expect(s.queryByTestId("ready-button")).toBeNull();
    within(s.getByTestId("own-weight-status")).getByTestId("own-weight-swap");
  });
});

describe("casing per the deck (CONTRACT part 2 9.1)", () => {
  it("'Film from your phone too' is sentence case (upper false), drawn without the uppercase style", async () => {
    const s = render(<Screen st={state()} />);
    await flush();
    const title = s.getByTestId("own-weight-film-title");
    expect(title.props.children).toBe("Film from your phone too");
    expect(String(title.props.className ?? "")).not.toMatch(/uppercase/);
  });
});
