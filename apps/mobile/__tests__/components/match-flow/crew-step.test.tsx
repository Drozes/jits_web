/**
 * "Who's timing?" end to end inside the crew step (P-TKS-01 frames 2 to 7,
 * slice A): one state-table test per board frame, rendered from a
 * timekeeper-mode state fixture through `MatchFlowProvider` (as the wizard
 * does), each asserting the frame's strings by deck id, plus the presses
 * (picks in order, Ask again, swap, keep looking, cancel, the edit sheet)
 * and the negative cases. The wrappers are mocked.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});
jest.mock("@/lib/theme/use-theme", () => ({
  useResolvedColorScheme: () => "dark",
  useThemedTokens: () => jest.requireActual("@/lib/tokens").darkTokens,
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: jest.fn(), push: jest.fn(), back: jest.fn() }) }));
jest.mock("@jits/shared/api/mutations", () => ({ cancelSessionMatch: jest.fn() }));

const mockSections = jest.fn();
const mockSearch = jest.fn();
const mockAdd = jest.fn();
const mockSwap = jest.fn();
const mockExtend = jest.fn();
const mockCancelSearch = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  getTimekeeperCandidateSections: (...a: unknown[]) => mockSections(...a),
  searchTimekeeperCandidates: (...a: unknown[]) => mockSearch(...a),
  addTimekeeperToQueue: (...a: unknown[]) => mockAdd(...a),
  swapMatchTimekeeper: (...a: unknown[]) => mockSwap(...a),
  extendTimekeeperSearch: (...a: unknown[]) => mockExtend(...a),
  cancelTimekeeperSearch: (...a: unknown[]) => mockCancelSearch(...a),
}));

const mockEditSheet = jest.fn();
jest.mock("@/components/match-flow/faceoff/own-weight-edit-sheet", () => ({
  OwnWeightEditSheet: (props: unknown) => {
    mockEditSheet(props);
    return null;
  },
}));

const mockSetup = { needed: false, running: false, run: jest.fn() };
// Harness TS-31: a few cases run slice B's real setup under the real crew step (the consent sheet, the prompts).
let mockRealSetup = false;
jest.mock("@/lib/moderation/use-filming-setup", () => ({
  useFilmingSetup: (id: string) => (mockRealSetup ? jest.requireActual("@/lib/moderation/use-filming-setup").useFilmingSetup(id) : mockSetup),
}));
const mockRecorder: { permission: { granted: boolean; canAskAgain: boolean }; requestPermission: jest.Mock } = {
  permission: { granted: false, canAskAgain: true },
  requestPermission: jest.fn(),
};
jest.mock("@/components/match-flow/match-recorder-context", () => ({
  ...jest.requireActual("@/components/match-flow/match-recorder-context"),
  useMatchRecorder: () => mockRecorder,
}));
const mockConsentApi = { getAiProcessingConsent: jest.fn(), recordAiProcessingConsent: jest.fn() };
jest.mock("@jits/shared/api/moderation", () => ({
  ...jest.requireActual("@jits/shared/api/moderation"),
  getAiProcessingConsent: (...a: unknown[]) => mockConsentApi.getAiProcessingConsent(...a),
  recordAiProcessingConsent: (...a: unknown[]) => mockConsentApi.recordAiProcessingConsent(...a),
}));
// The pinned picks footer (m-8) pads by the safe area; there is no provider in a unit render.
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

import type { MatchDetails } from "@jits/shared/api/queries";
import type { CandidateSections, QueueEntryStatus, QueueRow, TimekeeperCandidateCard, TimekeeperMatchState } from "@jits/shared/api/timekeeper";
import { TK_STATE_ADDITIONS } from "../../support/timekeeper-state-additions";
import { ScrollView } from "react-native";
import { __resetCrewPinnedFooterForTests, CrewPinnedFooter, CrewStep } from "@/components/match-flow/crew/crew-step";
import { __resetFilmingSetupCardForTests } from "@/components/match-flow/crew/filming-setup-card";
import { __resetCrewRefreshForTests, refreshCrew, useCrewRefreshing } from "@/components/match-flow/crew/crew-refresh";
import { MatchFlowProvider } from "@/lib/match-flow/match-flow-context";
import { MatchSyncProvider } from "@/lib/match-flow/match-sync-context";
import { deriveMatchRoles } from "@/lib/match-flow/match-roles";
import { SHIPPED_COPY, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { __resetServerClockForTests } from "@/lib/arena/incoming-challenges";
import { toast } from "@/components/ui/toast";

const NOW = Date.parse("2026-12-05T10:00:00.000Z");
const REYES = "a0000000-0000-4000-8000-000000000001";
const OKAFOR = "a0000000-0000-4000-8000-000000000002";
const at = (ms: number) => new Date(NOW + ms).toISOString();

const athlete = (id: string, name: string) => ({
  athlete_id: id,
  display_name: name,
  current_elo: id === REYES ? 1512 : 1487,
  current_weight: 170,
  profile_photo_url: null,
  role: "competitor",
  outcome: null,
  elo_before: null,
  elo_after: null,
  elo_delta: 0,
  weight_division_gap: null,
});

const MATCH = {
  id: "M1",
  status: "pending",
  participants: [athlete(REYES, "Marco Reyes"), athlete(OKAFOR, "Dayo Okafor")],
  challenger_id: REYES,
  requires_timekeeper: true,
  timekeeper_id: null,
  timekeeper: null,
  timekeeper_deadline_at: at(598_000),
} as unknown as MatchDetails;

let seq = 0;
function q(athleteId: string, displayName: string, status: QueueEntryStatus, over: Partial<QueueRow> = {}): QueueRow {
  seq += 1;
  return {
    entryId: seq,
    position: seq,
    athleteId,
    displayName,
    avatarUrl: null,
    status,
    source: "manual",
    addedBy: REYES,
    requestId: null,
    askedAt: null,
    openedAt: null,
    expiresAt: null,
    standbyUntil: null,
    timedForChallengerCount: 0,
    timedForOpponentCount: 0,
    friendOf: null,
    sameGym: false,
    pickedBy: null,
    closedAt: null,
    seatEndReason: null,
    ...over,
  };
}

function state(over: Partial<TimekeeperMatchState> = {}): TimekeeperMatchState {
  return {
    ...TK_STATE_ADDITIONS,
    ready: [],
    athleteChecks: [],
    timekeeperChecks: [],
    openRequest: null,
    lastRequestOutcome: null,
    presence: null,
    offlineSince: null,
    noContestAt: null,
    reviewPending: false,
    timeoutAt: null,
    weights: [
      { athleteId: REYES, weight: 172.5 },
      { athleteId: OKAFOR, weight: 171.4 },
    ],
    editOpen: false,
    editClosesAt: null,
    startBlockers: ["timekeeper_required"],
    queue: [],
    find: { deadlineAt: at(598_000), extensionUsed: false, decisionDeadlineAt: null },
    ...over,
  };
}

function card(athleteId: string, displayName: string, over: Partial<TimekeeperCandidateCard> = {}): TimekeeperCandidateCard {
  return {
    athleteId,
    displayName,
    profilePhotoUrl: null,
    avatarUrl: null,
    isLive: true,
    distanceBand: "on_the_mat",
    friendOf: null,
    sameGym: false,
    timedForChallengerCount: 0,
    timedForOpponentCount: 0,
    pickedBy: null,
    busyAs: null,
    queueStatus: null,
    ...over,
  };
}

/** Frame 2's people: J. Cruz (recent, timed 4 of mine), S. Patel (here now), P. Shah (my friend, not nearby). */
const SECTIONS: CandidateSections = {
  recent: [card("cruz", "Jordan Cruz", { timedForChallengerCount: 4 })],
  hereNow: [card("patel", "Sam Patel")],
  friends: [card("shah", "Priya Shah", { friendOf: "challenger", isLive: false, distanceBand: null })],
};

const reconcileNow = jest.fn();
const SYNC = {
  onChannelStatus: jest.fn(),
  reconcileNow,
  markExiting: jest.fn(),
  subscribeSnapshot: () => () => {},
  noteCancelActor: jest.fn(),
  timekeeperModeSelfId: REYES,
};

/** Stands in for Foundation's wizard RefreshControl (SLICE-A Request 2): it reads `useCrewRefreshing`. */
function PullControl() {
  useCrewRefreshing();
  return null;
}

let withPull = false;

function tree(viewer: string, tkState: TimekeeperMatchState | null) {
  return (
    <MatchFlowProvider match={MATCH} roles={deriveMatchRoles(MATCH, viewer)!} tkState={tkState}>
      <MatchSyncProvider value={SYNC}>
        {withPull ? <PullControl /> : null}
        <CrewStep matchId="M1" exitHref="/arena" />
      </MatchSyncProvider>
    </MatchFlowProvider>
  );
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setImmediate(r));
  });
}

async function mount(tkState: TimekeeperMatchState | null = state(), viewer = REYES) {
  const s = render(tree(viewer, tkState));
  await flush();
  return s;
}

beforeEach(() => {
  jest.clearAllMocks();
  seq = 0;
  mockSetup.needed = false;
  mockSetup.running = false;
  mockSetup.run.mockResolvedValue("done");
  jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate"] });
  mockSections.mockResolvedValue({ ok: true, data: SECTIONS });
  mockSearch.mockResolvedValue({ ok: true, data: [] });
  mockAdd.mockResolvedValue({ ok: true, data: { entryId: 9, asked: true } });
  mockSwap.mockResolvedValue({ ok: true, data: undefined });
  mockExtend.mockResolvedValue({ ok: true, data: { deadlineAt: at(300_000) } });
  mockCancelSearch.mockResolvedValue({ ok: true, data: undefined });
  __resetServerClockForTests();
  __resetFilmingSetupCardForTests();
  __resetCrewRefreshForTests();
  __resetCrewPinnedFooterForTests();
  withPull = false;
});
afterEach(() => {
  jest.useRealTimers();
  __resetServerClockForTests();
});

describe("frame 2: Who's timing? (challenger, nobody queued)", () => {
  it("draws the board's strings by deck id", async () => {
    const s = await mount();
    expect(s.getByTestId("crew-top-label")).toHaveTextContent(C["TKS-025"]);
    expect(s.getByTestId("crew-leave").props.accessibilityLabel).toBe("Cancel match");
    expect(s.getByTestId("crew-title")).toHaveTextContent(C["TKS-026"]);
    expect(s.getByTestId("crew-lead-0")).toHaveTextContent(C["TKS-027"]);
    expect(s.getByTestId("crew-lead-1")).toHaveTextContent(C["TKS-028"]({ athleteB: "D. Okafor" }));
    expect(s.getByTestId("crew-deadline-text")).toHaveTextContent(C["TKS-029"]({ m: "9:58" }));
    // PM-TKS-88 m-10: spoken as TKS-N46, never TK-W1's "Match cancels in" (false on the first window, which extends).
    expect(s.getByTestId("crew-deadline").props.accessibilityLabel).toBe(C["TKS-N46"]({ spoken: "9 minutes 58 seconds" }));
    expect(s.getByTestId("crew-deadline").props.accessibilityLabel).not.toMatch(/cancels/i);
    s.getByText(C["TKS-030"]);
    expect(s.getByTestId("crew-weight-value")).toHaveTextContent("172.5 LBS");
    s.getByText(C["TKS-032"]);
    s.getByText(C["TKS-033"]);
    expect(s.getByTestId("crew-search").props.placeholder).toBe(C["TKS-A003"]);
    expect(s.getByTestId("crew-section-recent-header")).toHaveTextContent(C["TKS-011"]);
    expect(s.getByTestId("crew-section-here-header")).toHaveTextContent(C["TKS-019"]);
    expect(s.getByTestId("crew-section-here-right")).toHaveTextContent(C["TKS-020"]);
    expect(s.getByTestId("crew-section-friends-header")).toHaveTextContent("FRIENDS");
    expect(s.getByTestId("crew-candidate-cruz-relation")).toHaveTextContent(C["TKS-034"]({ n: "4", m: "0", athleteB: "D. Okafor" }));
    expect(s.getByTestId("crew-candidate-cruz-location")).toHaveTextContent(C["TKS-013"]);
    expect(s.getByTestId("crew-candidate-shah-relation")).toHaveTextContent(C["TKS-037"]);
    expect(s.getByTestId("crew-candidate-shah-not-nearby")).toHaveTextContent(C["TKS-038"]);
    expect(mockSections).toHaveBeenCalledWith(expect.anything(), "M1");
  });

  it("no primary and no picks line before a pick; nothing above them appears with the first pick", async () => {
    const s = await mount();
    expect(s.queryByTestId("crew-ask")).toBeNull();
    expect(s.queryByTestId("crew-picks-line")).toBeNull();
    fireEvent.press(s.getByTestId("crew-pick-cruz"));
    fireEvent.press(s.getByTestId("crew-pick-patel"));
    expect(s.getByTestId("crew-ask")).toHaveTextContent(C["TKS-040"]({ timekeeper: "J. Cruz", n: "1" }));
    expect(s.getByTestId("crew-picks-line")).toHaveTextContent(C["TKS-039"]({ n: "2", athleteB: "D. Okafor", k: "1" }));
    expect(s.getByTestId("crew-pick-cruz")).toHaveTextContent("1");
    expect(s.getByTestId("crew-pick-patel")).toHaveTextContent("2");
    expect(s.getByTestId("crew-pick-cruz").props.accessibilityLabel).toBe(C["TKS-A004"]({ timekeeper: "J. Cruz" }));
  });

  it("at most 2 picks for one athlete: a third tick is disabled", async () => {
    const s = await mount();
    fireEvent.press(s.getByTestId("crew-pick-cruz"));
    fireEvent.press(s.getByTestId("crew-pick-patel"));
    fireEvent.press(s.getByTestId("crew-pick-shah"));
    expect(s.getByTestId("crew-pick-shah").props.accessibilityState).toEqual(expect.objectContaining({ checked: false, disabled: true }));
  });

  it("one pick reads 'Add {Name}'", async () => {
    const s = await mount();
    fireEvent.press(s.getByTestId("crew-pick-patel"));
    expect(s.getByTestId("crew-ask")).toHaveTextContent(C["TKS-068"]({ hereNow: "S. Patel" }));
  });

  it("Ask adds each pick in tick order, then re-reads", async () => {
    const s = await mount();
    fireEvent.press(s.getByTestId("crew-pick-patel"));
    fireEvent.press(s.getByTestId("crew-pick-cruz"));
    fireEvent.press(s.getByTestId("crew-ask"));
    await flush();
    expect(mockAdd.mock.calls.map((c) => c[2])).toEqual(["patel", "cruz"]);
    expect(reconcileNow).toHaveBeenCalled();
    expect(s.queryByTestId("crew-ask")).toBeNull();
  });

  it("a refused add stops there, says nothing and re-reads the state", async () => {
    mockAdd.mockResolvedValueOnce({ ok: false, error: { code: "QUEUE_FULL", message: "" } });
    const s = await mount();
    fireEvent.press(s.getByTestId("crew-pick-patel"));
    fireEvent.press(s.getByTestId("crew-pick-cruz"));
    fireEvent.press(s.getByTestId("crew-ask"));
    await flush();
    expect(mockAdd).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
    expect(reconcileNow).toHaveBeenCalled();
  });

  describe("Ask with two picks: a refusal about one person goes on to the next (holistic review MINOR-5)", () => {
    /** Ticks S. Patel then J. Cruz, the first add answered with `first`, and presses Ask. */
    async function askBoth(first: unknown) {
      mockAdd.mockResolvedValueOnce(first);
      const s = await mount();
      fireEvent.press(s.getByTestId("crew-pick-patel"));
      fireEvent.press(s.getByTestId("crew-pick-cruz"));
      fireEvent.press(s.getByTestId("crew-ask"));
      await flush();
      return s;
    }
    const refusal = (code: string, extra: Record<string, unknown> = {}) => ({ ok: false, error: { code, message: "Server words", ...extra } });
    // A press that stops early leaves queued answers behind; clearAllMocks keeps them, so they go here.
    afterEach(() => mockAdd.mockReset());

    it.each([
      ["timekeeper", "TK-P8"],
      ["competitor", "TK-P9"],
    ] as const)("busy as %s: the second pick is still added, the deck's busy words say why, and the tick goes", async (busyAs, id) => {
      const s = await askBoth(refusal("TIMEKEEPER_BUSY", { busyAs }));
      expect(mockAdd.mock.calls.map((c) => c[2])).toEqual(["patel", "cruz"]);
      expect(toast.info).toHaveBeenCalledTimes(1);
      expect(toast.info).toHaveBeenCalledWith(C[id]);
      // Negative (PM-TKS-97): busy keeps its shipped words, never TKS-N49.
      expect(toast.info).not.toHaveBeenCalledWith(C["TKS-N49"]({ name: "S. Patel" }));
      expect(toast.error).not.toHaveBeenCalled();
      expect(s.queryByTestId("crew-ask")).toBeNull();
      expect(reconcileNow).toHaveBeenCalled();
    });

    it.each(["TIMEKEEPER_UNAVAILABLE", "TIMEKEEPER_IS_COMPETITOR"])(
      "PM-TKS-97: %s says TKS-N49 with the person's name (title only, no reason), unticks the pick, and the second pick is still asked",
      async (code) => {
        const s = await askBoth(refusal(code));
        expect(mockAdd.mock.calls.map((c) => c[2])).toEqual(["patel", "cruz"]);
        expect(toast.info).toHaveBeenCalledTimes(1);
        expect(toast.info).toHaveBeenCalledWith(C["TKS-N49"]({ name: "S. Patel" }));
        expect(C["TKS-N49"]({ name: "S. Patel" })).toBe("S. Patel can't be asked for this match.");
        // Unticked: no pick is left, so the Ask primary is gone.
        expect(s.queryByTestId("crew-ask")).toBeNull();
        expect(toast.error).not.toHaveBeenCalled();
        expect(s.queryByText("Server words")).toBeNull();
        expect(reconcileNow).toHaveBeenCalled();
      },
    );

    it("PM-TKS-97: both picks refused that way get one toast each, in tick order", async () => {
      mockAdd.mockResolvedValueOnce(refusal("TIMEKEEPER_UNAVAILABLE"));
      const s = await askBoth(refusal("TIMEKEEPER_IS_COMPETITOR"));
      expect(mockAdd).toHaveBeenCalledTimes(2);
      expect((toast.info as jest.Mock).mock.calls.map((c) => c[0])).toEqual([C["TKS-N49"]({ name: "S. Patel" }), C["TKS-N49"]({ name: "J. Cruz" })]);
      expect(s.queryByTestId("crew-ask")).toBeNull();
    });

    it.each(["ALREADY_QUEUED", "ALREADY_ASKED"])("negative (PM-TKS-97): %s is unchanged: the second pick is added, the tick goes, no toast (the queue card shows that person)", async (code) => {
      const s = await askBoth(refusal(code));
      expect(mockAdd.mock.calls.map((c) => c[2])).toEqual(["patel", "cruz"]);
      expect(s.queryByTestId("crew-ask")).toBeNull();
      expect(toast.info).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it.each(["MATCH_NOT_PENDING", "NOT_TIMEKEEPER_MODE", "QUEUE_FULL", "QUEUE_ADDER_LIMIT"])(
      "negative: %s is about the match, so the press still stops at the first pick and says nothing",
      async (code) => {
        const s = await askBoth(refusal(code));
        expect(mockAdd).toHaveBeenCalledTimes(1);
        expect(toast.info).not.toHaveBeenCalled();
        expect(toast.error).not.toHaveBeenCalled();
        expect(s.queryByTestId("crew-ask")).toBeNull();
        expect(reconcileNow).toHaveBeenCalled();
      },
    );

    it("negative: a failure after a skipped pick still says check your connection", async () => {
      mockAdd.mockResolvedValueOnce(refusal("TIMEKEEPER_UNAVAILABLE"));
      mockAdd.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "" } });
      const s = await mount();
      fireEvent.press(s.getByTestId("crew-pick-patel"));
      fireEvent.press(s.getByTestId("crew-pick-cruz"));
      fireEvent.press(s.getByTestId("crew-ask"));
      await flush();
      expect(mockAdd).toHaveBeenCalledTimes(2);
      expect(toast.error).toHaveBeenCalledWith(SHIPPED_COPY.checkConnection);
    });
  });

  it("an add with no reply within the ceiling says check your connection", async () => {
    mockAdd.mockReturnValueOnce(new Promise(() => undefined));
    const s = await mount();
    fireEvent.press(s.getByTestId("crew-pick-patel"));
    fireEvent.press(s.getByTestId("crew-ask"));
    expect(s.getByTestId("crew-ask").props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    await flush();
    expect(toast.error).toHaveBeenCalledWith(SHIPPED_COPY.checkConnection);
  });

  it("one ceiling for the whole press: two slow adds end the press at SEND_CEILING_MS, not 40 s (review m-7)", async () => {
    mockAdd.mockImplementationOnce(() => new Promise((r) => setTimeout(() => r({ ok: true, data: { entryId: 1, asked: true } }), 15_000)));
    mockAdd.mockImplementationOnce(() => new Promise(() => undefined));
    const s = await mount();
    fireEvent.press(s.getByTestId("crew-pick-cruz"));
    fireEvent.press(s.getByTestId("crew-pick-patel"));
    fireEvent.press(s.getByTestId("crew-ask"));
    await act(async () => {
      jest.advanceTimersByTime(15_000);
    });
    await flush();
    expect(mockAdd).toHaveBeenCalledTimes(2);
    expect(toast.error).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    await flush();
    expect(toast.error).toHaveBeenCalledWith(SHIPPED_COPY.checkConnection);
    expect(s.queryByTestId("crew-ask")).toBeNull();
  });

  it("Not my weight? Edit opens the own-weight sheet from the finder with the rated weights", async () => {
    const s = await mount(state({ myReadyEditsLeft: 2 }));
    fireEvent.press(s.getByTestId("crew-weight-edit"));
    expect(mockEditSheet).toHaveBeenLastCalledWith(
      expect.objectContaining({
        visible: true,
        matchId: "M1",
        origin: "finder",
        currentLbs: 172.5,
        opponentWeightSeen: 171.4,
        opponentName: "D. Okafor",
        editsLeft: 2,
      }),
    );
  });

  it("no rating anywhere on the finder (X-02)", async () => {
    const s = await mount();
    expect(s.queryByText(/1512|1487|ELO/)).toBeNull();
  });
});

describe("frame 3: the queue, one ask at a time (challenger, queue full)", () => {
  const queue = () => [
    q("cruz", "Jordan Cruz", "asking", { openedAt: at(-22_000), expiresAt: at(38_000), timedForChallengerCount: 4 }),
    q("patel", "Sam Patel", "queued"),
    q("mori", "Kai Mori", "queued", { addedBy: OKAFOR, sameGym: true }),
  ];

  it("draws the queue card and the warm-up line, no lists, no Ask", async () => {
    const s = await mount(state({ queue: queue() }));
    expect(s.getAllByText(C["TKS-027"])).toHaveLength(1);
    expect(s.queryByText(C["TKS-028"]({ athleteB: "D. Okafor" }))).toBeNull();
    expect(s.getByTestId("crew-queue-title")).toHaveTextContent(C["TKS-049"]);
    expect(s.getByTestId("crew-queue-summary")).toHaveTextContent(C["TKS-050"]);
    expect(s.getByTestId("crew-queue").props.accessibilityLabel).toBe(C["TKS-A014"]);
    expect(s.getByTestId("crew-queue-cruz-mark")).toHaveTextContent(C["TKS-051"]);
    expect(s.getByTestId("crew-queue-cruz-clock")).toHaveTextContent("0:38");
    expect(s.getByTestId("crew-queue-cruz-relation")).toHaveTextContent(C["TKS-014"]({ n: "4" }));
    expect(s.getByTestId("crew-queue-patel-mark")).toHaveTextContent(C["TKS-053"]);
    expect(s.getByTestId("crew-queue-mori-relation")).toHaveTextContent(C["TKS-055"]({ athleteB: "D. Okafor" }));
    s.getByText(C["TKS-056"]);
    s.getByText(C["TKS-057"]);
    expect(s.queryByTestId("crew-search")).toBeNull();
    expect(s.queryByTestId("crew-ask")).toBeNull();
  });

  it("SENT before the asked person opened it", async () => {
    const rows = queue();
    rows[0] = { ...rows[0], openedAt: null };
    const s = await mount(state({ queue: rows }));
    expect(s.getByTestId("crew-queue-cruz-mark")).toHaveTextContent(C["TKS-066"]);
  });
});

describe("frame 3b: a no and a lapse free 2 places (the other athlete)", () => {
  const queue = () => [
    q("cruz", "Jordan Cruz", "declined", { timedForChallengerCount: 4, closedAt: at(-60_000) }),
    q("patel", "Sam Patel", "no_answer", { closedAt: at(-10_000) }),
    q("mori", "Kai Mori", "asking", { addedBy: OKAFOR, sameGym: true, expiresAt: at(52_000) }),
  ];

  it("draws the board's strings from the other athlete's side", async () => {
    mockSections.mockResolvedValue({ ok: true, data: { recent: [], hereNow: [card("lima", "Rui Lima", { friendOf: "challenger" })], friends: [] } });
    const s = await mount(state({ queue: queue() }), OKAFOR);
    expect(s.getByTestId("crew-lead-0")).toHaveTextContent(C["TKS-058"]({ athleteA: "M. Reyes" }));
    expect(s.getByTestId("crew-queue-summary")).toHaveTextContent(C["TKS-060"]({ a: "J. Cruz", b: "S. Patel", n: "2" }));
    expect(s.getByTestId("crew-queue-cruz-relation")).toHaveTextContent(C["TKS-061"]({ n: "4", athleteA: "M. Reyes", m: "0" }));
    expect(s.getByTestId("crew-queue-cruz-mark")).toHaveTextContent(C["TKS-062"]);
    expect(s.getByTestId("crew-queue-patel-mark")).toHaveTextContent(C["TKS-063"]);
    expect(s.getByTestId("crew-queue-patel-ask-again")).toHaveTextContent(C["TKS-064"]);
    expect(s.getByTestId("crew-queue-patel-ask-again").props.accessibilityLabel).toBe(C["TKS-A015"]({ bench: "S. Patel" }));
    expect(s.getByTestId("crew-queue-mori-relation")).toHaveTextContent(C["TKS-065"]);
    expect(s.getByTestId("crew-queue-mori-mark")).toHaveTextContent(C["TKS-066"]);
    expect(s.getByTestId("crew-candidate-lima-relation")).toHaveTextContent(C["TK-P5b"]("M. Reyes").toUpperCase());
    fireEvent.press(s.getByTestId("crew-pick-lima"));
    expect(s.getByTestId("crew-ask")).toHaveTextContent(C["TKS-068"]({ hereNow: "R. Lima" }));
  });

  it("Ask again re-adds the person once", async () => {
    const s = await mount(state({ queue: queue() }), OKAFOR);
    fireEvent.press(s.getByTestId("crew-queue-patel-ask-again"));
    await flush();
    expect(mockAdd).toHaveBeenCalledWith(expect.anything(), "M1", "patel");
  });

  it("no Ask again on a row already asked again", async () => {
    const rows = [...queue(), q("patel", "Sam Patel", "no_answer", { source: "reask", closedAt: at(-1_000) })];
    const s = await mount(state({ queue: rows }), OKAFOR);
    expect(s.queryByTestId("crew-queue-patel-ask-again")).toBeNull();
  });
});

describe("m-8 (PM-TKS-91): the picks footer is pinned below the wizard's scroll, so no list row can move the primary", () => {
  /** The wizard's arrangement: the step inside its one ScrollView, the pinned slot right after it (outside it). */
  function wizardTree(viewer: string, tkState: TimekeeperMatchState | null, slot: boolean, step = true) {
    return (
      <MatchFlowProvider match={MATCH} roles={deriveMatchRoles(MATCH, viewer)!} tkState={tkState}>
        <MatchSyncProvider value={SYNC}>
          <ScrollView testID="wizard-scroll">{step ? <CrewStep matchId="M1" exitHref="/arena" /> : null}</ScrollView>
          {slot ? <CrewPinnedFooter /> : null}
        </MatchSyncProvider>
      </MatchFlowProvider>
    );
  }
  async function mountWizard(slot: boolean, tkState: TimekeeperMatchState = state()) {
    const s = render(wizardTree(REYES, tkState, slot));
    await flush();
    return s;
  }

  type Json = { props: { testID?: string }; children: (Json | string)[] | null };
  /** Every testID in document (paint and layout) order. */
  function order(json: unknown, out: string[] = []): string[] {
    if (!json || typeof json !== "object") return out;
    if (Array.isArray(json)) {
      for (const k of json) order(k, out);
      return out;
    }
    const n = json as Json;
    if (n.props?.testID) out.push(n.props.testID);
    for (const k of n.children ?? []) order(k, out);
    return out;
  }
  /** The testIDs on the way from the node with this testID up to the root (its ancestors). */
  function ancestors(json: unknown, id: string, trail: string[] = []): string[] | null {
    if (!json || typeof json !== "object") return null;
    // A render with two roots (the scroll and the slot) is an array of them.
    const n = (Array.isArray(json) ? { props: {}, children: json } : json) as Json;
    if (n.props?.testID === id) return trail;
    const next = n.props?.testID ? [n.props.testID, ...trail] : trail;
    for (const k of n.children ?? []) {
      const hit = ancestors(k, id, next);
      if (hit) return hit;
    }
    return null;
  }
  /**
   * A row can move the primary when both sit in the same top-anchored scroll
   * and the row comes first: the primary's place is the sum of what is above it.
   */
  function rowCanMovePrimary(json: unknown, rowId: string): boolean {
    const row = ancestors(json, rowId);
    const primary = ancestors(json, "crew-ask");
    if (!row || !primary) throw new Error(`missing ${rowId} or crew-ask`);
    const ids = order(json);
    return row.includes("wizard-scroll") && primary.includes("wizard-scroll") && ids.indexOf(rowId) < ids.indexOf("crew-ask");
  }
  async function hereNow(rows: TimekeeperCandidateCard[]) {
    mockSections.mockResolvedValue({ ok: true, data: { ...SECTIONS, hereNow: rows } });
    await act(async () => {
      refreshCrew();
    });
    await flush();
  }

  it("the picks line and the primary sit in the slot after the scroll, outside the scroll and the step", async () => {
    const s = await mountWizard(true);
    expect(s.queryByTestId("crew-pinned-footer")).toBeNull();
    fireEvent.press(s.getByTestId("crew-pick-cruz"));
    fireEvent.press(s.getByTestId("crew-pick-patel"));
    expect(s.getByTestId("crew-ask")).toHaveTextContent(C["TKS-040"]({ timekeeper: "J. Cruz", n: "1" }));
    expect(s.getByTestId("crew-picks-line")).toHaveTextContent(C["TKS-039"]({ n: "2", athleteB: "D. Okafor", k: "1" }));
    const json = s.toJSON();
    for (const id of ["crew-ask", "crew-picks-line"]) {
      const up = ancestors(json, id)!;
      expect(up).toContain("crew-pinned-footer");
      expect(up).not.toContain("wizard-scroll");
      expect(up).not.toContain("crew-step");
    }
    // Exactly one primary: none left inline in the step.
    expect(s.getAllByTestId("crew-ask")).toHaveLength(1);
    // The slot follows the scroll directly, as its sibling.
    const ids = order(json);
    expect(ids.indexOf("crew-pinned-footer")).toBeGreaterThan(ids.indexOf("wizard-scroll"));
    expect(ancestors(json, "crew-pinned-footer")).not.toContain("wizard-scroll");
  });

  it("a HERE NOW row arriving, then leaving, above it never shares the scroll with the primary", async () => {
    const s = await mountWizard(true);
    fireEvent.press(s.getByTestId("crew-pick-cruz"));
    const slotBefore = ancestors(s.toJSON(), "crew-pinned-footer");
    await hereNow([card("patel", "Sam Patel"), card("lima", "Rui Lima")]);
    s.getByTestId("crew-pick-lima");
    expect(rowCanMovePrimary(s.toJSON(), "crew-pick-lima")).toBe(false);
    expect(ancestors(s.toJSON(), "crew-ask")).toContain("crew-pinned-footer");
    await hereNow([card("patel", "Sam Patel")]);
    expect(s.queryByTestId("crew-pick-lima")).toBeNull();
    expect(ancestors(s.toJSON(), "crew-ask")).toContain("crew-pinned-footer");
    expect(ancestors(s.toJSON(), "crew-pinned-footer")).toEqual(slotBefore);
    expect(s.getByTestId("crew-ask")).toHaveTextContent(C["TKS-068"]({ hereNow: "J. Cruz" }));
  });

  it("negative: without the slot (the old arrangement) the primary sits in the scroll after the live rows, so an arriving row moves it", async () => {
    const s = await mountWizard(false);
    fireEvent.press(s.getByTestId("crew-pick-cruz"));
    await hereNow([card("patel", "Sam Patel"), card("lima", "Rui Lima")]);
    const up = ancestors(s.toJSON(), "crew-ask")!;
    expect(up).toContain("wizard-scroll");
    expect(up).toContain("crew-step");
    expect(rowCanMovePrimary(s.toJSON(), "crew-pick-lima")).toBe(true);
    expect(s.queryByTestId("crew-pinned-footer")).toBeNull();
  });

  it("the pinned primary adds the picks in tick order and goes busy", async () => {
    mockAdd.mockReturnValueOnce(new Promise(() => undefined));
    const s = await mountWizard(true);
    fireEvent.press(s.getByTestId("crew-pick-patel"));
    fireEvent.press(s.getByTestId("crew-ask"));
    expect(mockAdd).toHaveBeenCalledWith(expect.anything(), "M1", "patel");
    expect(s.getByTestId("crew-ask").props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    expect(ancestors(s.toJSON(), "crew-ask")).toContain("crew-pinned-footer");
  });

  it("the slot is empty once the finder leaves: seated, or the step gone", async () => {
    const s = await mountWizard(true);
    fireEvent.press(s.getByTestId("crew-pick-cruz"));
    s.getByTestId("crew-pinned-footer");
    s.rerender(
      wizardTree(
        REYES,
        state({
          seat: { timekeeper: { id: "cruz", displayName: "Jordan Cruz", avatarUrl: null }, state: "not_ready", seatedAt: at(-1_000), awaySince: null, seatFailAt: null, cantFilmSince: null },
          queue: [q("cruz", "Jordan Cruz", "seated")],
        }),
        true,
      ),
    );
    await flush();
    expect(s.queryByTestId("crew-pinned-footer")).toBeNull();
    expect(s.queryByTestId("crew-ask")).toBeNull();
    s.rerender(wizardTree(REYES, state(), true, false));
    await flush();
    expect(s.queryByTestId("crew-pinned-footer")).toBeNull();
  });
});

describe("frame 3c: set up filming while you wait", () => {
  const queue = () => [q("cruz", "Jordan Cruz", "asking", { expiresAt: at(38_000) }), q("patel", "Sam Patel", "queued"), q("mori", "Kai Mori", "queued", { addedBy: OKAFOR })];

  it("offers the setup card in place of the warm-up line when setup is needed", async () => {
    mockSetup.needed = true;
    const s = await mount(state({ queue: queue() }));
    s.getByText(C["TKS-069"]);
    s.getByText(C["TKS-070"]);
    expect(s.getByTestId("crew-filming-setup-run")).toHaveTextContent(C["TKS-071"]);
    expect(s.getByTestId("crew-filming-setup-later").props.accessibilityLabel).toBe(C["TKS-A017"]);
    expect(s.queryByText(C["TKS-057"])).toBeNull();
  });

  it("Set up filming runs the setup; Not now puts the card away for this match", async () => {
    mockSetup.needed = true;
    const s = await mount(state({ queue: queue() }));
    fireEvent.press(s.getByTestId("crew-filming-setup-run"));
    await flush();
    expect(mockSetup.run).toHaveBeenCalledTimes(1);
    fireEvent.press(s.getByTestId("crew-filming-setup-later"));
    expect(s.queryByTestId("crew-filming-setup")).toBeNull();
    s.getByText(C["TKS-057"]);
  });

  it("a declined setup is not offered again on this finder", async () => {
    mockSetup.needed = true;
    mockSetup.run.mockResolvedValue("declined");
    const s = await mount(state({ queue: queue() }));
    fireEvent.press(s.getByTestId("crew-filming-setup-run"));
    await flush();
    expect(s.queryByTestId("crew-filming-setup")).toBeNull();
  });

  it("not shown when filming is already set up", async () => {
    const s = await mount(state({ queue: queue() }));
    expect(s.queryByTestId("crew-filming-setup")).toBeNull();
  });
});

describe("frame 4: seated, J. Cruz is timing", () => {
  const seated = () =>
    state({
      seat: { timekeeper: { id: "cruz", displayName: "Jordan Cruz", avatarUrl: null }, state: "not_ready", seatedAt: at(-1_000), awaySince: null, seatFailAt: null, cantFilmSince: null },
      swapAvailable: true,
      standby: { athleteId: "patel", displayName: "Sam Patel", until: at(60_000) },
      queue: [
        q("cruz", "Jordan Cruz", "seated", { timedForChallengerCount: 4 }),
        q("patel", "Sam Patel", "standby"),
        q("mori", "Kai Mori", "queued", { addedBy: OKAFOR, sameGym: true }),
      ],
    });

  it("draws the seated card, Next up with the standby row, my weight and OPENING THE FACE-OFF", async () => {
    const s = await mount(seated());
    s.getByText(C["TK-F1"]);
    expect(s.getByTestId("crew-seated-title")).toHaveTextContent(C["TKS-074"]({ timekeeper: "J. Cruz" }));
    expect(s.getByTestId("crew-seated-relation")).toHaveTextContent(C["TKS-034"]({ n: "4", m: "0", athleteB: "D. Okafor" }));
    s.getByText(C["TKS-075"]);
    s.getByText(C["TKS-076"]);
    expect(s.getByTestId("crew-swap").props.accessibilityLabel).toBe(C["TKS-A018"]({ timekeeper: "J. Cruz" }));
    expect(s.getByTestId("crew-queue-title")).toHaveTextContent(C["TKS-077"]);
    expect(s.getByTestId("crew-queue-summary")).toHaveTextContent(C["TKS-078"]({ bench: "S. Patel", timekeeper: "J. Cruz" }));
    expect(s.getByTestId("crew-queue-patel-mark")).toHaveTextContent(C["TKS-079"]);
    expect(s.getByTestId("crew-opening")).toHaveTextContent(C["TKS-080"]);
    expect(s.queryByTestId("crew-title")).toBeNull();
    expect(s.queryByTestId("crew-search")).toBeNull();
  });

  it("Ask someone else instead swaps", async () => {
    const s = await mount(seated());
    fireEvent.press(s.getByTestId("crew-swap"));
    await flush();
    expect(mockSwap).toHaveBeenCalledWith(expect.anything(), "M1");
  });

  it("no swap link once the swap is used", async () => {
    const s = await mount({ ...seated(), swapAvailable: false });
    expect(s.queryByTestId("crew-swap")).toBeNull();
  });
});

describe("frame 5: the seat fails, the next name is asked", () => {
  const failed = (rows: QueueRow[], ready = [REYES, OKAFOR]) =>
    state({ ready: ready.map((athleteId) => ({ athleteId, readyAt: at(-30_000) })), queue: rows });

  it("banner, both READY, and the queue asking the next name", async () => {
    const rows = [
      q("cruz", "Jordan Cruz", "seat_ended", { seatEndReason: "seat_failed", closedAt: at(-3_000) }),
      q("patel", "Sam Patel", "asking", { expiresAt: at(57_000) }),
      q("mori", "Kai Mori", "queued", { addedBy: OKAFOR, sameGym: true }),
    ];
    const s = await mount(failed(rows));
    expect(s.getByTestId("crew-seat-failed-text")).toHaveTextContent(C["TKS-081"]({ timekeeper: "J. Cruz", bench: "S. Patel" }));
    expect(s.getByTestId("crew-seat-failed-ready")).toHaveTextContent(C["TKS-082"]);
    expect(s.getByTestId("crew-plate-left-readiness")).toHaveTextContent(C["TK-K4"]);
    expect(s.getByTestId("crew-plate-right-readiness")).toHaveTextContent(C["TK-K4"]);
    expect(s.getByTestId("crew-queue-patel-mark")).toHaveTextContent(C["TKS-066"]);
    expect(s.getByTestId("crew-queue-patel-clock")).toHaveTextContent("0:57");
  });

  it("an empty queue after the failure reads the shipped TK-D1", async () => {
    const s = await mount(failed([q("cruz", "Jordan Cruz", "seat_ended", { seatEndReason: "away_prestart", closedAt: at(-3_000) })]));
    expect(s.getByTestId("crew-seat-failed-text")).toHaveTextContent(C["TK-D1"]("J. Cruz"));
  });

  it("no 'You both stay ready' unless both are ready", async () => {
    const rows = [q("cruz", "Jordan Cruz", "seat_ended", { seatEndReason: "seat_failed", closedAt: at(-3_000) })];
    const s = await mount(failed(rows, [REYES]));
    expect(s.queryByTestId("crew-seat-failed-ready")).toBeNull();
  });

  it("no banner after a swap, and none once stale: the finder shows", async () => {
    const swapped = await mount(failed([q("cruz", "Jordan Cruz", "seat_ended", { seatEndReason: "swapped", closedAt: at(-3_000) })]));
    expect(swapped.queryByTestId("crew-seat-failed")).toBeNull();
    swapped.getByTestId("crew-title");
    swapped.unmount();
    const stale = await mount(failed([q("cruz", "Jordan Cruz", "seat_ended", { seatEndReason: "seat_failed", closedAt: at(-120_000) })]));
    expect(stale.queryByTestId("crew-seat-failed")).toBeNull();
  });
});

describe("frame 6: nobody here, search, keep looking", () => {
  beforeEach(() => {
    mockSections.mockResolvedValue({ ok: true, data: { recent: [], hereNow: [], friends: [] } });
  });

  it("PULL TO REFRESH (with a pull control attached), the two empty lines, the keep-looking line and Leave match", async () => {
    withPull = true;
    const s = await mount();
    expect(s.getByTestId("crew-pull-hint")).toHaveTextContent(C["TKS-084"]);
    expect(s.getByTestId("crew-section-recent-empty")).toHaveTextContent(C["TKS-088"]);
    expect(s.getByTestId("crew-section-here-empty")).toHaveTextContent(C["TKS-089"]);
    expect(s.queryByTestId("crew-section-friends")).toBeNull();
    s.getByText(C["TKS-090"]);
    expect(s.getByTestId("crew-leave-match")).toHaveTextContent(C["TKS-091"]);
  });

  it("no PULL TO REFRESH hint while no pull control is attached (review m-3); the rest of frame 6 shows", async () => {
    const s = await mount();
    expect(s.queryByTestId("crew-pull-hint")).toBeNull();
    s.getByText(C["TKS-090"]);
  });

  it("a pull re-reads the people", async () => {
    withPull = true;
    await mount();
    const before = mockSections.mock.calls.length;
    await act(async () => {
      refreshCrew();
    });
    await flush();
    expect(mockSections.mock.calls.length).toBe(before + 1);
  });

  it("searches the server from 3 letters: SEARCH RESULTS, MEMBER, NOT NEARBY", async () => {
    mockSearch.mockResolvedValue({ ok: true, data: [card("silva", "Ana Silva", { isLive: false, distanceBand: null })] });
    const s = await mount();
    fireEvent.changeText(s.getByTestId("crew-search"), "Si");
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(mockSearch).not.toHaveBeenCalled();
    fireEvent.changeText(s.getByTestId("crew-search"), "Sil");
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    await flush();
    expect(mockSearch).toHaveBeenCalledWith(expect.anything(), "M1", "Sil");
    expect(s.getByTestId("crew-section-search-header")).toHaveTextContent(C["TKS-085"]);
    expect(s.getByTestId("crew-candidate-silva-relation")).toHaveTextContent(C["TKS-087"]);
    expect(s.getByTestId("crew-candidate-silva-not-nearby")).toHaveTextContent(C["TKS-038"]);
    expect(s.queryByTestId("crew-candidate-silva-location")).toBeNull();
    expect(s.queryByTestId("crew-pull-hint")).toBeNull();
  });

  it("a busy search result shows why instead of a tick", async () => {
    mockSearch.mockResolvedValue({ ok: true, data: [card("silva", "Ana Silva", { busyAs: "timekeeper" })] });
    const s = await mount();
    fireEvent.changeText(s.getByTestId("crew-search"), "Silva");
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    await flush();
    expect(s.getByTestId("crew-candidate-silva-busy")).toHaveTextContent(C["TK-P8"]);
    expect(s.queryByTestId("crew-pick-silva")).toBeNull();
  });

  it("not frame 6 while someone is recent or here", async () => {
    withPull = true;
    mockSections.mockResolvedValue({ ok: true, data: SECTIONS });
    const s = await mount();
    expect(s.queryByTestId("crew-pull-hint")).toBeNull();
    expect(s.queryByTestId("crew-nobody")).toBeNull();
  });
});

describe("frame 7: 0:00, keep looking once", () => {
  const deciding = (extensionUsed = false) => state({ find: { deadlineAt: at(-1_000), extensionUsed, decisionDeadlineAt: at(59_000) } });

  it("draws the decision card", async () => {
    const s = await mount(deciding());
    expect(s.getByTestId("crew-find-decision-chip")).toHaveTextContent(C["TKS-092"]);
    expect(s.getByTestId("crew-find-decision-title")).toHaveTextContent(C["TKS-093"]);
    expect(s.getByTestId("crew-find-decision-title").props.accessibilityLabel).toBe(C["TKS-A021"]);
    s.getByText(C["TKS-094"]);
    expect(s.getByTestId("crew-keep-looking")).toHaveTextContent(C["TKS-095"]);
    expect(s.getByTestId("crew-cancel-search")).toHaveTextContent(C["TKS-096"]);
  });

  it("Keep looking extends; Cancel match cancels the search", async () => {
    const s = await mount(deciding());
    fireEvent.press(s.getByTestId("crew-keep-looking"));
    await flush();
    expect(mockExtend).toHaveBeenCalledWith(expect.anything(), "M1");
    fireEvent.press(s.getByTestId("crew-cancel-search"));
    await flush();
    expect(mockCancelSearch).toHaveBeenCalledWith(expect.anything(), "M1");
  });

  it("no Keep looking once the extension is used", async () => {
    const s = await mount(deciding(true));
    expect(s.queryByTestId("crew-keep-looking")).toBeNull();
    s.getByTestId("crew-cancel-search");
  });

  it("no decision card before 0:00", async () => {
    const s = await mount();
    expect(s.queryByTestId("crew-find-decision")).toBeNull();
  });
});

describe("the deadline chip", () => {
  it("is amber, bold with the full rule at 2:00 or less, on the server's clock", async () => {
    const s = await mount(state({ find: { deadlineAt: at(108_000), extensionUsed: false, decisionDeadlineAt: null } }));
    expect(s.getByTestId("crew-deadline-text")).toHaveTextContent(C["TKS-029"]({ m: "1:48" }));
  });

  it("falls back to the match's deadline before the state carries a finder", async () => {
    const s = await mount(state({ find: null }));
    expect(s.getByTestId("crew-deadline-text")).toHaveTextContent(C["TKS-029"]({ m: "9:58" }));
  });
});

/**
 * Harness TS-31 run 177: a first-time athlete taps Set up filming and the button spun for good, because the finder
 * never rendered the "Before you film" sheet the setup waits on. Through the real crew step and slice B's real setup.
 */
describe("frame 3c with the real setup: the consent sheet shows and the run always ends", () => {
  const { __resetAiConsentForTests } = jest.requireActual("@/lib/moderation/ai-consent") as typeof import("@/lib/moderation/ai-consent");
  const { SEND_CEILING_MS } = jest.requireActual("@/lib/match-flow/send-timing") as typeof import("@/lib/match-flow/send-timing");
  const { AI_CONSENT_COPY } = jest.requireActual("@/lib/moderation/moderation-copy") as typeof import("@/lib/moderation/moderation-copy");
  const NEVER = () => new Promise<never>(() => undefined);
  beforeEach(() => {
    mockRealSetup = true;
    __resetAiConsentForTests({ athleteId: REYES, consentAt: null, known: true });
    mockRecorder.permission = { granted: false, canAskAgain: true };
    mockRecorder.requestPermission.mockImplementation(async () => {
      mockRecorder.permission.granted = true;
    });
    mockConsentApi.getAiProcessingConsent.mockResolvedValue({ ok: true, data: { consentAt: null, version: null } });
    mockConsentApi.recordAiProcessingConsent.mockResolvedValue({ ok: true, data: "2026-12-09T12:00:00.000Z" });
  });
  afterEach(() => {
    mockRealSetup = false;
  });
  const busy = (s: ReturnType<typeof render>) => s.getByTestId("crew-filming-setup-run").props.accessibilityState?.busy === true;
  const pass = async (ms: number) => {
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
    await flush();
  };

  it("Set up filming opens the Before you film sheet; Allow records consent, asks the prompts, and the offer goes", async () => {
    const s = await mount(state({ queue: [] }));
    fireEvent.press(s.getByTestId("crew-filming-setup-run"));
    await flush();
    s.getByTestId("ai-consent-allow");
    fireEvent.press(s.getByTestId("ai-consent-allow"));
    await flush();
    expect(mockConsentApi.recordAiProcessingConsent).toHaveBeenCalledTimes(1);
    expect(mockRecorder.requestPermission).toHaveBeenCalledTimes(1);
    expect(s.queryByTestId("crew-filming-setup")).toBeNull();
    expect(s.queryByTestId("ai-consent-allow")).toBeNull();
  });

  it("Not now in the sheet ends the run: the button is idle again, nothing recorded, no prompt (F01.3c-b: put away)", async () => {
    const s = await mount(state({ queue: [] }));
    fireEvent.press(s.getByTestId("crew-filming-setup-run"));
    await flush();
    expect(busy(s)).toBe(true);
    fireEvent.press(s.getByTestId("ai-consent-not-now"));
    await flush();
    expect(s.queryByTestId("ai-consent-allow")).toBeNull();
    expect(mockConsentApi.recordAiProcessingConsent).not.toHaveBeenCalled();
    expect(mockRecorder.requestPermission).not.toHaveBeenCalled();
    // A declined setup is not offered again on this finder (F01.3c-b, "offered once"): no spinner is left behind.
    expect(s.queryByTestId("crew-filming-setup")).toBeNull();
  });

  it("bounded: Allow whose consent write never answers stops spinning at the ceiling, says so, and Not now works", async () => {
    mockConsentApi.recordAiProcessingConsent.mockImplementation(NEVER);
    const s = await mount(state({ queue: [] }));
    fireEvent.press(s.getByTestId("crew-filming-setup-run"));
    await flush();
    fireEvent.press(s.getByTestId("ai-consent-allow"));
    await flush();
    expect(s.getByTestId("ai-consent-not-now").props.accessibilityState?.disabled).toBe(true);
    await pass(SEND_CEILING_MS);
    s.getByText(AI_CONSENT_COPY.failed);
    expect(s.getByTestId("ai-consent-not-now").props.accessibilityState?.disabled).not.toBe(true);
    fireEvent.press(s.getByTestId("ai-consent-not-now"));
    await flush();
    expect(s.queryByTestId("ai-consent-allow")).toBeNull();
    expect(s.queryByTestId("crew-filming-setup")).toBeNull();
  });

  it("bounded: the OS prompts get their own longer bound (60 s), then a request that never settles ends the run", async () => {
    const { PERMISSION_PROMPTS_BOUND_MS } = jest.requireActual("@/lib/moderation/use-filming-setup") as typeof import("@/lib/moderation/use-filming-setup");
    expect(PERMISSION_PROMPTS_BOUND_MS).toBe(60_000);
    __resetAiConsentForTests({ athleteId: REYES, consentAt: "2026-10-14T12:00:00Z", known: true });
    mockRecorder.requestPermission.mockImplementation(NEVER);
    const s = await mount(state({ queue: [] }));
    fireEvent.press(s.getByTestId("crew-filming-setup-run"));
    await flush();
    expect(busy(s)).toBe(true);
    // Negative: the network ceiling does not cut a person reading the prompts short.
    await pass(SEND_CEILING_MS);
    expect(busy(s)).toBe(true);
    await pass(PERMISSION_PROMPTS_BOUND_MS - SEND_CEILING_MS - 1);
    expect(busy(s)).toBe(true);
    await pass(1);
    await pass(2_000);
    expect(s.queryByTestId("crew-filming-setup")).toBeNull();
  });
});
