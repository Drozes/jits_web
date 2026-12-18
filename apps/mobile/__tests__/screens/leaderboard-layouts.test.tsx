/**
 * Rankings layouts (PFA M-2, CONTRACT 6 and 7): all four layouts render;
 * the layout is an admin's local override, else the server's, else classic;
 * a non-admin never reads the override nor sees the switcher; classic is
 * exactly today's FightersList.
 *
 * Sources: app/(app)/(tabs)/leaderboard/index.tsx, lib/leaderboard/use-rankings-layout.ts,
 * components/leaderboard/layout-*.tsx, components/leaderboard/admin-layout-switcher.tsx
 */
import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { RankedAthlete } from "@/lib/leaderboard/use-leaderboard-data";

jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : stub) });
});
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ accentCta: "#E63946", textTertiary: "#8D929D" }),
}));
jest.mock("@/components/layout/brand-header", () => ({ BrandHeader: () => null }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/lib/env", () => ({ env: { supabaseUrl: "https://example.supabase.co" } }));
let mockIsAdmin = false;
jest.mock("@/lib/auth/hooks", () => ({
  useRequireAthlete: () => ({ athlete: { id: "me", gender: "M" }, isLoading: false }),
  useIsAdmin: () => mockIsAdmin,
}));
let mockServer: { ok: true; data: { layout: string } } | { ok: false; error: unknown } = { ok: true, data: { layout: "classic" } };
const mockGetSettings = jest.fn(async () => mockServer);
jest.mock("@jits/shared/api/rankings-settings", () => ({
  ...jest.requireActual("@jits/shared/api/rankings-settings"),
  getRankingsSettings: () => mockGetSettings(),
}));

function athlete(id: string, rank: number, me = false): RankedAthlete {
  return {
    id,
    rank,
    displayName: `${id} Smith`,
    currentElo: 2000 - rank,
    gymName: rank % 2 ? "Northside BJJ" : undefined,
    profilePhotoUrl: rank === 1 ? `${id}/profile.jpg` : null,
    wins: 10 - rank,
    losses: rank,
    isCurrentUser: me,
    gender: "M",
  };
}
const mockAthletes = [athlete("Ana", 1), athlete("Mia", 2), athlete("Bo", 3), athlete("Cy", 4, true), athlete("Di", 5)];
jest.mock("@/lib/leaderboard/use-leaderboard-data", () => ({
  useLeaderboardData: () => ({ athletes: mockAthletes, gyms: [], isLoading: false, isRefreshing: false, refresh: jest.fn() }),
}));

import LeaderboardScreen from "@/app/(app)/(tabs)/leaderboard/index";
import { RANKINGS_LAYOUT_OVERRIDE_KEY, resetRankingsLayoutCache } from "@/lib/leaderboard/use-rankings-layout";
import { LayoutClassic } from "@/components/leaderboard/layout-classic";
import { LayoutA } from "@/components/leaderboard/layout-a";
import { LayoutB } from "@/components/leaderboard/layout-b";
import { LayoutC } from "@/components/leaderboard/layout-c";
import { FightersList } from "@/components/leaderboard/fighters-list";

/** A stable text form of a rendered tree: functions and React internals drop out, cycles cut. */
function serialize(tree: unknown): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(tree, (key, value: unknown) => {
    if (key.startsWith("_")) return undefined;
    if (typeof value === "function") return "[fn]";
    if (value && typeof value === "object") {
      if (seen.has(value)) return "[seen]";
      seen.add(value);
    }
    return value;
  });
}

const LAYOUT_IDS = ["rankings-layout-a", "rankings-layout-b", "rankings-layout-c"];

async function renderScreen() {
  const utils = render(<LeaderboardScreen />);
  await act(async () => undefined);
  await act(async () => undefined);
  return utils;
}

function shownLayout(utils: ReturnType<typeof render>): string {
  const id = LAYOUT_IDS.find((t) => utils.queryByTestId(t));
  return id ? id.replace("rankings-layout-", "") : "classic";
}

beforeEach(async () => {
  mockIsAdmin = false;
  mockServer = { ok: true, data: { layout: "classic" } };
  mockGetSettings.mockClear();
  mockPush.mockClear();
  resetRankingsLayoutCache();
  await AsyncStorage.clear();
});

describe("the four layouts", () => {
  const props = {
    athletes: mockAthletes,
    isRefreshing: false,
    onRefresh: jest.fn(),
    currentUser: mockAthletes[3],
  };

  it("classic is exactly today's FightersList", () => {
    const classic = render(<LayoutClassic {...props} />).toJSON();
    const today = render(<FightersList {...props} />).toJSON();
    expect(serialize(classic)).toEqual(serialize(today));
  });

  it("A: compact podium for the top three, then 40px-face rows with the flat delta mark and the you-row", () => {
    const v = render(<LayoutA {...props} />);
    expect(v.getByTestId("rankings-podium")).toBeTruthy();
    expect(v.getByLabelText("01 Ana Smith, 1999")).toBeTruthy();
    expect(v.getByTestId("rankings-a-row-Cy")).toBeTruthy();
    expect(v.queryByTestId("rankings-a-row-Ana")).toBeNull();
    expect(v.getAllByTestId("rank-flat-delta", { includeHiddenElements: true }).length).toBeGreaterThan(0);
    expect(v.getByTestId("rankings-a-you")).toBeTruthy();
    expect(v.getByText("Cy Smith · You")).toBeTruthy();
    fireEvent.press(v.getByTestId("rankings-a-row-Di"));
    expect(mockPush).toHaveBeenCalledWith("/(app)/athlete/Di");
  });

  it("B: one card per athlete with the W-L record and its spoken label", () => {
    const v = render(<LayoutB {...props} />);
    expect(v.queryByTestId("rankings-podium")).toBeNull();
    expect(v.getByLabelText("01, Ana Smith, 1999, 9 wins 1 losses")).toBeTruthy();
    expect(v.getByText("9-1")).toBeTruthy();
    expect(v.getByTestId("rankings-b-card-Ana")).toBeTruthy();
    expect(v.getByTestId("rankings-b-you")).toBeTruthy();
  });

  it("C: tall podium plus dense rows with the flat delta mark", () => {
    const v = render(<LayoutC {...props} />);
    expect(v.getByTestId("rankings-podium")).toBeTruthy();
    expect(v.getByTestId("rankings-podium-1")).toBeTruthy();
    expect(v.getByTestId("rankings-c-row-Di")).toBeTruthy();
    expect(v.getAllByTestId("rank-flat-delta", { includeHiddenElements: true }).length).toBeGreaterThan(0);
    expect(v.getByTestId("rankings-c-you")).toBeTruthy();
  });

  it("A and C skip the podium with fewer than three athletes", () => {
    const two = { ...props, athletes: mockAthletes.slice(0, 2), currentUser: null };
    expect(render(<LayoutA {...two} />).queryByTestId("rankings-podium")).toBeNull();
    expect(render(<LayoutC {...two} />).getByTestId("rankings-c-row-Mia")).toBeTruthy();
  });

  it("the empty list keeps today's copy", () => {
    const v = render(<LayoutB {...props} athletes={[]} currentUser={null} />);
    expect(v.getByText("No athletes found")).toBeTruthy();
  });
});

describe("useRankingsLayout precedence", () => {
  it("defaults to classic (server classic)", async () => {
    const v = await renderScreen();
    expect(shownLayout(v)).toBe("classic");
    expect(v.queryByTestId("rankings-layout-switcher")).toBeNull();
  });

  it("a non-admin follows the server's layout", async () => {
    mockServer = { ok: true, data: { layout: "b" } };
    const v = await renderScreen();
    await waitFor(() => expect(shownLayout(v)).toBe("b"));
  });

  it("a non-admin never reads the override and never sees the switcher", async () => {
    await AsyncStorage.setItem(RANKINGS_LAYOUT_OVERRIDE_KEY, "c");
    mockServer = { ok: true, data: { layout: "a" } };
    const getItem = AsyncStorage.getItem as jest.Mock;
    getItem.mockClear();
    const v = await renderScreen();
    await waitFor(() => expect(shownLayout(v)).toBe("a"));
    expect(getItem.mock.calls.some((c: unknown[]) => c[0] === RANKINGS_LAYOUT_OVERRIDE_KEY)).toBe(false);
    expect(v.queryByTestId("rankings-layout-switcher")).toBeNull();
  });

  it("a failed server read shows classic", async () => {
    mockServer = { ok: false, error: { code: "UNKNOWN", message: "x" } };
    const v = await renderScreen();
    expect(shownLayout(v)).toBe("classic");
  });

  it("an admin's stored override beats the server", async () => {
    mockIsAdmin = true;
    await AsyncStorage.setItem(RANKINGS_LAYOUT_OVERRIDE_KEY, "c");
    mockServer = { ok: true, data: { layout: "b" } };
    const v = await renderScreen();
    await waitFor(() => expect(shownLayout(v)).toBe("c"));
    expect(v.getByTestId("rankings-layout-option-c").props.accessibilityState).toEqual({ selected: true });
  });

  it("an admin switches layouts on this phone; Server clears the override", async () => {
    mockIsAdmin = true;
    mockServer = { ok: true, data: { layout: "b" } };
    const v = await renderScreen();
    await waitFor(() => expect(shownLayout(v)).toBe("b"));
    expect(v.getByTestId("rankings-layout-option-server").props.accessibilityState).toEqual({ selected: true });

    fireEvent.press(v.getByTestId("rankings-layout-option-a"));
    expect(shownLayout(v)).toBe("a");
    await waitFor(async () => expect(await AsyncStorage.getItem(RANKINGS_LAYOUT_OVERRIDE_KEY)).toBe("a"));

    fireEvent.press(v.getByTestId("rankings-layout-option-classic"));
    expect(shownLayout(v)).toBe("classic");

    fireEvent.press(v.getByTestId("rankings-layout-option-server"));
    expect(shownLayout(v)).toBe("b");
    await waitFor(async () => expect(await AsyncStorage.getItem(RANKINGS_LAYOUT_OVERRIDE_KEY)).toBeNull());
  });

  it("an unknown stored override is ignored", async () => {
    mockIsAdmin = true;
    await AsyncStorage.setItem(RANKINGS_LAYOUT_OVERRIDE_KEY, "zeta");
    mockServer = { ok: true, data: { layout: "a" } };
    const v = await renderScreen();
    await waitFor(() => expect(shownLayout(v)).toBe("a"));
  });
});
