/**
 * The pre-pick list on the challenge-sent state (P-TKS-01 frame 1, D-15,
 * B-08; ACCEPTANCE F01.1-b to F01.1-f): the frame's strings by deck id, the
 * default ticks saved at once, a tap's save and its rollback, the cap of two,
 * no rating, and nothing once the challenge is no longer pending.
 *
 * Source: apps/mobile/components/arena/pre-pick-list.tsx,
 * apps/mobile/lib/arena/use-pre-picks.ts
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import type { CandidateSections, TimekeeperCandidateCard } from "@jits/shared/api/timekeeper";

jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy({}, { get: (_t: Record<string, unknown>, prop: string) => (prop === "__esModule" ? true : stub) });
});
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
// Row photos resolve storage keys against the project URL.
jest.mock("@/lib/env", () => ({
  ...jest.requireActual("@/lib/env"),
  env: { supabaseUrl: "https://example.supabase.co" },
}));

const mockCandidates = jest.fn();
const mockPicks = jest.fn();
const mockSetPicks = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  getChallengeTimekeeperCandidates: (...a: unknown[]) => mockCandidates(...a),
  getChallengeTimekeeperPicks: (...a: unknown[]) => mockPicks(...a),
  setChallengeTimekeeperPicks: (...a: unknown[]) => mockSetPicks(...a),
}));

import { PrePickList } from "@/components/arena/pre-pick-list";
import { PRE_PICK_POLL_MS } from "@/lib/arena/use-pre-picks";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

function card(id: string, name: string, over: Partial<TimekeeperCandidateCard> = {}): TimekeeperCandidateCard {
  return {
    athleteId: id,
    displayName: name,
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

/** The board's frame 1: J. Cruz (recent, live, 4), R. Lima (recent, offline, 1), S. Patel (here now). */
const FRAME_1: CandidateSections = {
  recent: [
    card("cruz", "Jorge Cruz", { timedForChallengerCount: 4 }),
    card("lima", "Rafael Lima", { isLive: false, distanceBand: null, timedForChallengerCount: 1 }),
  ],
  hereNow: [card("patel", "Sana Patel")],
  friends: [card("shah", "Priya Shah", { isLive: false, distanceBand: null })],
};

const picksOf = (ids: string[], names: Record<string, string> = {}) =>
  ids.map((id, i) => ({ position: (i + 1) as 1 | 2, athleteId: id, displayName: names[id] ?? id }));

async function flush() {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

/** What the server holds: a successful save writes it, the stored read returns it. */
let server: string[] = [];
const NAMES = { cruz: "Jorge Cruz", patel: "Sana Patel", lima: "Rafael Lima" };

beforeEach(() => {
  jest.useRealTimers();
  server = [];
  mockCandidates.mockReset().mockResolvedValue({ ok: true, data: FRAME_1 });
  mockPicks.mockReset().mockImplementation(() => Promise.resolve({ ok: true, data: picksOf(server, NAMES) }));
  mockSetPicks.mockReset().mockImplementation((_s: unknown, _c: string, ids: string[]) => {
    server = [...ids];
    return Promise.resolve({ ok: true, data: picksOf(ids, NAMES) });
  });
});

describe("row photos (jr_be profile_photo_in_cards)", () => {
  it("shows the real photo first, the cartoon avatar as fallback, initials without either", async () => {
    mockCandidates.mockResolvedValue({
      ok: true,
      data: {
        recent: [
          card("cruz", "Jorge Cruz", { profilePhotoUrl: "cruz/profile.jpg?v=3", avatarUrl: "cruz/avatars/1.png" }),
          card("lima", "Rafael Lima", { avatarUrl: "lima/avatars/1.png" }),
        ],
        hereNow: [card("patel", "Sana Patel")],
        friends: [],
      },
    });
    const s = render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    // Avatar32 draws the square Avatar (expo-image) since PFA M-2.
    const uris = s.UNSAFE_queryAllByType(require("expo-image").Image).map((i) => i.props.source?.uri);
    expect(uris.some((u: string) => u?.endsWith("/athlete-photos/cruz/profile.jpg?v=3"))).toBe(true);
    expect(uris.some((u: string) => u?.includes("cruz/avatars"))).toBe(false);
    expect(uris.some((u: string) => u?.endsWith("/athlete-photos/lima/avatars/1.png"))).toBe(true);
    expect(uris).toHaveLength(2);
  });
});

describe("frame 1: pre-pick while the opponent decides", () => {
  it("draws the frame's strings by deck id, and pre-ticks only the live recent timekeeper (saved at once)", async () => {
    const s = render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    expect(s.getByTestId("arena-pre-pick-title")).toHaveTextContent(C["TKS-009"]);
    expect(s.getByTestId("arena-pre-pick-lead")).toHaveTextContent(C["TKS-010"]({ athleteB: "D. Okafor" }));
    expect(s.getByText(C["TKS-011"])).toBeTruthy();
    expect(s.getByText(C["TKS-019"])).toBeTruthy();
    expect(s.getByText(C["TKS-020"])).toBeTruthy();
    // Rows: where they are and how often they timed for me.
    expect(s.getAllByText(C["TKS-013"]).length).toBe(2);
    // R. Lima and the friend P. Shah are offline.
    expect(s.getAllByText(C["TKS-018"]).length).toBe(2);
    expect(s.getByText(C["TKS-014"]({ n: "4" }))).toBeTruthy();
    expect(s.getByText(C["TKS-014"]({ n: "1" }))).toBeTruthy();
    // FRIENDS too (PM-TKS-65), and no search before the match exists.
    expect(s.getByTestId("arena-pre-pick-friends")).toBeTruthy();
    expect(s.getByText("P. Shah")).toBeTruthy();
    expect(s.queryByPlaceholderText(C["TKS-A003"])).toBeNull();
    // REVIEW-3 #12: J. Cruz (live) is ticked as pick 1, R. Lima (offline) is not.
    expect(mockSetPicks).toHaveBeenCalledWith({ tag: "client" }, "ch-1", ["cruz"]);
    expect(s.getByTestId("arena-pre-pick-row-cruz").props.accessibilityState).toMatchObject({ checked: true });
    expect(s.getByTestId("arena-pre-pick-row-lima").props.accessibilityState).toMatchObject({ checked: false });
    expect(s.getByTestId("arena-pre-pick-tick-cruz")).toHaveTextContent("1");
    // The footer names the first pick.
    expect(s.getByTestId("arena-pre-pick-footer")).toHaveTextContent(
      C["TKS-022"]({ timekeeper: "J. Cruz", athleteB: "D. Okafor" }),
    );
    expect(s.getByTestId("arena-pre-pick-footer")).toHaveTextContent("QUEUED: J. CRUZ · ASKED WHEN D. OKAFOR ACCEPTS");
    // Row labels (TKS-A004 for every row).
    expect(s.getByLabelText(C["TKS-A004"]({ timekeeper: "S. Patel" }))).toBeTruthy();
    // No rating anywhere (X-02).
    expect(s.queryByText(/ELO|\d{4}/)).toBeNull();
  });

  it("keeps stored picks as they are (no default ticks over them)", async () => {
    server = ["patel"];
    const s = render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    expect(mockSetPicks).not.toHaveBeenCalled();
    expect(s.getByTestId("arena-pre-pick-tick-patel")).toHaveTextContent("1");
    expect(s.getByTestId("arena-pre-pick-row-cruz").props.accessibilityState).toMatchObject({ checked: false });
  });

  it("a failed read of the stored picks never writes defaults over them", async () => {
    mockPicks.mockResolvedValue({ ok: false, error: { code: "RLS_VIOLATION", message: "" } });
    render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    expect(mockSetPicks).not.toHaveBeenCalled();
  });

  it("a failed first read of the stored picks is read again on the next poll, and shows what the server holds (review m-1)", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
    server = ["patel"];
    mockPicks.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "" } });
    const s = render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    expect(s.getByTestId("arena-pre-pick-row-patel").props.accessibilityState).toMatchObject({ checked: false });
    await act(async () => {
      jest.advanceTimersByTime(PRE_PICK_POLL_MS);
    });
    await flush();
    expect(s.getByTestId("arena-pre-pick-tick-patel")).toHaveTextContent("1");
    expect(mockSetPicks).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it("a default save that lands after SEND_CEILING_MS shows on the next read: the screen follows the server (review m-1 scratch case)", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
    let land: () => void = () => undefined;
    mockSetPicks.mockImplementationOnce(
      (_s: unknown, _c: string, ids: string[]) =>
        new Promise((resolve) => {
          land = () => {
            server = [...ids];
            resolve({ ok: true, data: picksOf(ids, NAMES) });
          };
        }),
    );
    const s = render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    expect(mockSetPicks).toHaveBeenCalledWith({ tag: "client" }, "ch-1", ["cruz"]);
    // No reply within the ceiling: the ticks roll back and the stored picks are read at once.
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    await flush();
    expect(s.getByTestId("arena-pre-pick-row-cruz").props.accessibilityState).toMatchObject({ checked: false });
    // The save lands late; the next two polls show what the server holds.
    await act(async () => {
      land();
    });
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        jest.advanceTimersByTime(PRE_PICK_POLL_MS);
      });
      await flush();
    }
    expect(s.getByTestId("arena-pre-pick-row-cruz").props.accessibilityState).toMatchObject({ checked: true });
    expect(s.getByTestId("arena-pre-pick-footer")).toHaveTextContent(C["TKS-022"]({ timekeeper: "J. Cruz", athleteB: "D. Okafor" }));
    expect(mockPicks.mock.calls.length).toBeGreaterThanOrEqual(3);
    jest.useRealTimers();
  });

  it("nobody live among the recent: nothing is pre-ticked and no footer", async () => {
    mockCandidates.mockResolvedValue({
      ok: true,
      data: { ...FRAME_1, recent: [card("lima", "Rafael Lima", { isLive: false })] },
    });
    const s = render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    expect(mockSetPicks).not.toHaveBeenCalled();
    expect(s.queryByTestId("arena-pre-pick-footer")).toBeNull();
  });

  it("a tap ticks a second pick, saves the whole set; a third tick is refused at two", async () => {
    const s = render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    mockSetPicks.mockClear();
    fireEvent.press(s.getByTestId("arena-pre-pick-row-patel"));
    await flush();
    expect(mockSetPicks).toHaveBeenLastCalledWith({ tag: "client" }, "ch-1", ["cruz", "patel"]);
    expect(s.getByTestId("arena-pre-pick-tick-patel")).toHaveTextContent("2");
    mockSetPicks.mockClear();
    fireEvent.press(s.getByTestId("arena-pre-pick-row-lima"));
    await flush();
    expect(mockSetPicks).not.toHaveBeenCalled();
    expect(s.getByTestId("arena-pre-pick-row-lima").props.accessibilityState).toMatchObject({ checked: false });
  });

  it("a refused save puts the previous ticks back", async () => {
    const s = render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    mockSetPicks.mockResolvedValueOnce({ ok: false, error: { code: "INVALID_PICK", message: "", athleteId: "patel" } });
    fireEvent.press(s.getByTestId("arena-pre-pick-row-patel"));
    await flush();
    expect(s.getByTestId("arena-pre-pick-row-patel").props.accessibilityState).toMatchObject({ checked: false });
    expect(s.getByTestId("arena-pre-pick-tick-cruz")).toHaveTextContent("1");
  });

  it("goes busy at once: a second tap while a save is in flight does nothing", async () => {
    const s = render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    let release: (v: unknown) => void = () => undefined;
    mockSetPicks.mockClear().mockImplementationOnce(() => new Promise((r) => (release = r)));
    fireEvent.press(s.getByTestId("arena-pre-pick-row-patel"));
    await flush();
    expect(s.getByTestId("arena-pre-pick-row-lima").props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(s.getByTestId("arena-pre-pick-row-cruz"));
    expect(mockSetPicks).toHaveBeenCalledTimes(1);
    await act(async () => {
      release({ ok: true, data: picksOf(["cruz", "patel"]) });
    });
    await flush();
    expect(s.getByTestId("arena-pre-pick-row-lima").props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("draws nothing once the challenge is no longer pending; with nobody to pick, only the title and lead", async () => {
    mockCandidates.mockResolvedValue({ ok: false, error: { code: "CHALLENGE_NOT_PENDING", message: "" } });
    const gone = render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await flush();
    expect(gone.queryByTestId("arena-pre-pick")).toBeNull();
    gone.unmount();

    mockCandidates.mockResolvedValue({ ok: true, data: { recent: [], hereNow: [], friends: [] } });
    const empty = render(<PrePickList challengeId="ch-2" opponentName="Daniel Okafor" />);
    await flush();
    expect(empty.getByTestId("arena-pre-pick-title")).toHaveTextContent(C["TKS-009"]);
    expect(empty.queryByTestId("arena-pre-pick-recent")).toBeNull();
    expect(empty.queryByTestId("arena-pre-pick-here-now")).toBeNull();
    expect(empty.queryByTestId("arena-pre-pick-friends")).toBeNull();
    expect(empty.queryByTestId("arena-pre-pick-footer")).toBeNull();
  });

  it("updates live: the candidates are read again on the poll", async () => {
    jest.useFakeTimers();
    render(<PrePickList challengeId="ch-1" opponentName="Daniel Okafor" />);
    await act(async () => {
      await Promise.resolve();
    });
    const before = mockCandidates.mock.calls.length;
    await act(async () => {
      jest.advanceTimersByTime(PRE_PICK_POLL_MS);
      await Promise.resolve();
    });
    expect(mockCandidates.mock.calls.length).toBeGreaterThan(before);
    jest.useRealTimers();
  });
});
