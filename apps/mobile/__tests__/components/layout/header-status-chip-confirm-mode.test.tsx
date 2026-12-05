/**
 * The header chip's `▪ CONFIRM` segment by match mode (D-8; CONTRACT.md part
 * 2 sections 4 and 5): a timekeeper-mode athlete has no confirm step
 * (`caps.canConfirm` false), so their open match never draws CONFIRM; a
 * two-athlete match (legacy, or own-weight) keeps the shipped CONFIRM. Also
 * the TIMEKEEPING chip's deck strings (TK-H6, KEPT) and its result-stall
 * case (BD-04), and the label rules (`Live status:` first, never `Go live` /
 * `Go offline`).
 *
 * Rendered against the REAL `useConfirmOwed` with the mode read mocked at
 * the wrapper, and the real arena store.
 *
 * Source: apps/mobile/components/layout/header-status-chip.tsx,
 * apps/mobile/components/layout/use-confirm-owed.ts
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: mockNavigate, push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "app-client" } }));
jest.mock("@/lib/arena/use-lobby-presence", () => ({ useOnMatCount: () => 12 }));
jest.mock("@/components/ui/toast", () => ({ toast: { error: jest.fn(), info: jest.fn(), success: jest.fn() } }));

let mockOpenMatch: { matchId: string; status: "in_progress"; opponentName: string | null } | null = null;
jest.mock("@/lib/match-flow/active-match-store", () => ({
  useMatchToConfirm: () => mockOpenMatch,
}));
let mockTimekeeping: Record<string, unknown> | null = null;
jest.mock("@/lib/match-flow/timekeeping-match-store", () => ({
  ...jest.requireActual("@/lib/match-flow/timekeeping-match-store"),
  useMyTimekeepingMatch: () => mockTimekeeping,
}));
const mockGetState = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  getTimekeeperMatchState: (...a: unknown[]) => mockGetState(...a),
}));

import { HeaderStatusChip } from "@/components/layout/header-status-chip";
import { __resetConfirmModesForTests, confirmAppliesTo } from "@/components/layout/use-confirm-owed";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { shortName } from "@/lib/match-flow/short-name";
import { arenaMatchHref } from "@/lib/arena/constants";
import {
  IDLE_ARENA_STATE,
  __resetArenaStoreForTests,
  publishArenaSelfId,
  publishArenaState,
  registerArenaController,
} from "@/lib/arena/arena-store";

const CONFIRM = "header-status-chip-confirm";

function legacyRead() {
  return { ok: true, data: null };
}
function stateRead(mode: "timekeeper" | "two_athlete") {
  return { ok: true, data: { mode } };
}

/** Lets the mode read and its state update land. */
async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function expectLabelRules(label: unknown) {
  expect(typeof label).toBe("string");
  expect((label as string).startsWith("Live status:")).toBe(true);
  expect((label as string).toLowerCase()).not.toBe("go live");
  expect((label as string).toLowerCase()).not.toBe("go offline");
}

beforeEach(() => {
  jest.clearAllMocks();
  __resetArenaStoreForTests();
  __resetConfirmModesForTests();
  mockOpenMatch = null;
  mockTimekeeping = null;
  publishArenaSelfId("me");
  registerArenaController({
    toggle: jest.fn(async () => {}),
    goOffline: jest.fn(async () => true),
    goLive: jest.fn(async () => true),
    sendChallenge: jest.fn(async () => {}),
    cancelOutgoing: jest.fn(async () => {}),
    clearCap: jest.fn(),
    tuckIncoming: jest.fn(),
    reopenIncoming: jest.fn(),
  });
  publishArenaState({ ...IDLE_ARENA_STATE, isLive: true });
});

describe("confirmAppliesTo (exhaustive)", () => {
  it.each([
    ["two_athlete", true],
    ["failed", true],
    ["timekeeper", false],
    [null, false],
  ] as const)("%s -> %s", (mode, expected) => {
    expect(confirmAppliesTo(mode)).toBe(expected);
  });
});

describe("CONFIRM by match mode (D-8)", () => {
  it("a legacy two-athlete match: CONFIRM as shipped once the mode read says so, and it opens the match", async () => {
    mockOpenMatch = { matchId: "m-legacy", status: "in_progress", opponentName: "Sam" };
    mockGetState.mockResolvedValue(legacyRead());
    const s = render(<HeaderStatusChip />);
    await settle();
    expect(mockGetState).toHaveBeenCalledWith({ tag: "app-client" }, "m-legacy");
    const seg = s.getByTestId(CONFIRM);
    expect(seg.props.accessibilityLabel).toBe("Confirm result");
    expect(s.getByTestId("header-status-chip-confirm-text").props.children).toMatch(/CONFIRM|▪/);
    expectLabelRules(s.getByTestId("header-status-chip").props.accessibilityLabel);
    fireEvent.press(seg);
    expect(mockNavigate).toHaveBeenCalled();
  });

  it("a two-athlete own-weight match (state mode two_athlete): CONFIRM stays", async () => {
    mockOpenMatch = { matchId: "m-own", status: "in_progress", opponentName: null };
    mockGetState.mockResolvedValue(stateRead("two_athlete"));
    const s = render(<HeaderStatusChip />);
    await settle();
    expect(s.getByTestId(CONFIRM)).toBeTruthy();
  });

  it("a timekeeper-mode match: never CONFIRM, not before the read and not after it; the status segment is unchanged", async () => {
    mockOpenMatch = { matchId: "m-tk", status: "in_progress", opponentName: "Sam" };
    let resolve: (v: unknown) => void = () => {};
    mockGetState.mockReturnValue(new Promise((r) => (resolve = r)));
    const s = render(<HeaderStatusChip />);
    await settle();
    expect(s.queryByTestId(CONFIRM)).toBeNull();
    await act(async () => {
      resolve(stateRead("timekeeper"));
      await Promise.resolve();
    });
    await settle();
    expect(s.queryByTestId(CONFIRM)).toBeNull();
    expect(s.queryByText(/CONFIRM/)).toBeNull();
    expect(s.queryByLabelText("Confirm result")).toBeNull();
    const chip = s.getByTestId("header-status-chip");
    expectLabelRules(chip.props.accessibilityLabel);
    expect(chip.props.accessibilityLabel).not.toMatch(/confirm/i);
    // The live chip itself is the shipped one (live, green fill).
    expect(s.getByTestId("header-status-chip-fill")).toBeTruthy();
  });

  it("unread: no CONFIRM yet for any match (no flash for a timekeeper-mode athlete)", async () => {
    mockOpenMatch = { matchId: "m-slow", status: "in_progress", opponentName: null };
    mockGetState.mockReturnValue(new Promise(() => {}));
    const s = render(<HeaderStatusChip />);
    await settle();
    expect(s.queryByTestId(CONFIRM)).toBeNull();
  });

  it("a failed or thrown mode read falls back to the shipped CONFIRM", async () => {
    mockOpenMatch = { matchId: "m-fail", status: "in_progress", opponentName: null };
    mockGetState.mockResolvedValue({ ok: false, error: { code: "RPC_MISSING", message: "x" } });
    const a = render(<HeaderStatusChip />);
    await settle();
    expect(a.getByTestId(CONFIRM)).toBeTruthy();
    a.unmount();

    mockOpenMatch = { matchId: "m-throw", status: "in_progress", opponentName: null };
    mockGetState.mockRejectedValue(new Error("network"));
    const b = render(<HeaderStatusChip />);
    await settle();
    expect(b.getByTestId(CONFIRM)).toBeTruthy();
  });

  it("a failed read is not cached: the next mount reads again", async () => {
    mockOpenMatch = { matchId: "m-retry", status: "in_progress", opponentName: null };
    mockGetState.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const a = render(<HeaderStatusChip />);
    await settle();
    a.unmount();
    mockGetState.mockResolvedValueOnce(stateRead("timekeeper"));
    const b = render(<HeaderStatusChip />);
    await settle();
    expect(mockGetState).toHaveBeenCalledTimes(2);
    expect(b.queryByTestId(CONFIRM)).toBeNull();
  });

  it("the mode is read once per match: a remount draws from the cache at once", async () => {
    mockOpenMatch = { matchId: "m-cache", status: "in_progress", opponentName: null };
    mockGetState.mockResolvedValue(legacyRead());
    const a = render(<HeaderStatusChip />);
    await settle();
    a.unmount();
    const b = render(<HeaderStatusChip />);
    // Synchronously, before any read could land.
    expect(b.getByTestId(CONFIRM)).toBeTruthy();
    expect(mockGetState).toHaveBeenCalledTimes(1);

    mockOpenMatch = { matchId: "m-cache-tk", status: "in_progress", opponentName: null };
    mockGetState.mockResolvedValue(stateRead("timekeeper"));
    const c = render(<HeaderStatusChip />);
    await settle();
    c.unmount();
    const d = render(<HeaderStatusChip />);
    expect(d.queryByTestId(CONFIRM)).toBeNull();
    expect(mockGetState).toHaveBeenCalledTimes(2);
  });

  it("no open match: no mode read and no CONFIRM", async () => {
    const s = render(<HeaderStatusChip />);
    await settle();
    expect(mockGetState).not.toHaveBeenCalled();
    expect(s.queryByTestId(CONFIRM)).toBeNull();
  });
});

describe("TIMEKEEPING chip strings by deck id (TK-H6, KEPT)", () => {
  const athletes = [
    { athleteId: "c-1", displayName: "Mina Reyes" },
    { athleteId: "o-1", displayName: "Dan Okafor" },
  ];
  const pair = { a: shortName("Mina Reyes"), b: shortName("Dan Okafor") };

  it.each([
    ["seated (pending)", { status: "pending", endedAt: null, reviewPending: false }],
    ["live (in_progress)", { status: "in_progress", endedAt: null, reviewPending: false }],
    // BD-04: a result stall keeps the timekeeper's way back in the header too.
    ["result stall (clock ended, review pending)", { status: "in_progress", endedAt: "2026-12-05T10:10:00Z", reviewPending: true }],
  ])("%s: TK-H6 text and label; a tap opens the match", (_name, over) => {
    mockTimekeeping = {
      matchId: "tk-1",
      startedAt: "2026-12-05T09:00:00Z",
      athletes,
      editOpen: false,
      editClosesAt: null,
      ...over,
    };
    mockOpenMatch = null;
    const s = render(<HeaderStatusChip />);
    expect(s.getByTestId("header-status-chip-lead").props.children).toBe(TIMEKEEPER_COPY["TK-H6"].text);
    const label = s.getByTestId("header-status-chip").props.accessibilityLabel;
    expect(label).toBe(TIMEKEEPER_COPY["TK-H6"].a11y(pair));
    expectLabelRules(label);
    expect(s.queryByTestId(CONFIRM)).toBeNull();
    fireEvent.press(s.getByTestId("header-status-chip"));
    expect(mockNavigate).toHaveBeenCalledWith(arenaMatchHref("tk-1"));
  });

  it("negative: a completed match in its edit window is not TIMEKEEPING (PM20)", () => {
    mockTimekeeping = {
      matchId: "tk-1",
      status: "completed",
      startedAt: "2026-12-05T09:00:00Z",
      endedAt: "2026-12-05T09:10:00Z",
      athletes,
      reviewPending: false,
      editOpen: true,
      editClosesAt: "2099-01-01T00:00:00Z",
    };
    const s = render(<HeaderStatusChip />);
    expect(s.queryByText(TIMEKEEPER_COPY["TK-H6"].text)).toBeNull();
    expectLabelRules(s.getByTestId("header-status-chip").props.accessibilityLabel);
  });
});
