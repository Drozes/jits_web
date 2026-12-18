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

type HostNode = ReturnType<typeof render>["UNSAFE_root"];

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
// When set, the layout RPC never answers (a slow or hung network).
let mockHang = false;
const mockGetSettings = jest.fn(() => (mockHang ? new Promise<never>(() => undefined) : Promise.resolve(mockServer)));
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
import {
  RANKINGS_LAYOUT_OVERRIDE_KEY,
  RANKINGS_LAYOUT_READ_CAP_MS,
  RANKINGS_LAYOUT_SERVER_KEY,
  resetRankingsLayoutCache,
} from "@/lib/leaderboard/use-rankings-layout";
import { PODIUM_LABEL, RankingsPodium } from "@/components/leaderboard/rankings-podium";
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
  mockHang = false;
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

/** Host nodes whose className carries `cls`. */
function withClass(utils: ReturnType<typeof render>, cls: string) {
  return utils.UNSAFE_root.findAll(
    (n: HostNode) => typeof n.type === "string" && typeof n.props.className === "string" && n.props.className.split(/\s+/).includes(cls),
  );
}
/** Host nodes drawn at `size` square (the Avatar root). */
function facesAt(utils: ReturnType<typeof render>, size: number) {
  return utils.UNSAFE_root.findAll((n: HostNode) => {
    if (typeof n.type !== "string") return false;
    // The Avatar root (podium faces are decorative, so it carries the hidden flag).
    const st = n.props.style as { width?: number; height?: number } | undefined;
    return n.props.accessibilityElementsHidden === true && !!st && !Array.isArray(st) && st.width === size && st.height === size;
  });
}

describe("RankingsPodium leader treatment keys on rank 1", () => {
  it("a filtered list starting at rank 4 has no leader rule, no lead face and no 'Top three' claim", () => {
    const top = [athlete("Cy", 4), athlete("Di", 5), athlete("Ed", 7)];
    for (const variant of ["compact", "tall"] as const) {
      const v = render(<RankingsPodium top={top} variant={variant} onOpen={jest.fn()} />);
      expect(v.getByTestId("rankings-podium").props.accessibilityLabel).toBe(PODIUM_LABEL.list);
      expect(withClass(v, "border-t-cta")).toHaveLength(0);
      expect(facesAt(v, variant === "tall" ? 80 : 56)).toHaveLength(0);
      // The first of the list still takes the middle, raised spot.
      expect(v.getByTestId("rankings-podium-1")).toBeTruthy();
      expect(v.getByLabelText("04 Cy Smith, 1996")).toBeTruthy();
      v.unmount();
    }
  });

  it("a tie at rank 1 gives every rank-1 athlete on the podium the leader treatment", () => {
    const top = [athlete("Ana", 1), athlete("Mia", 1), athlete("Bo", 3)];
    const v = render(<RankingsPodium top={top} variant="tall" onOpen={jest.fn()} />);
    expect(v.getByTestId("rankings-podium").props.accessibilityLabel).toBe(PODIUM_LABEL.top);
    expect(withClass(v, "border-t-cta")).toHaveLength(2);
    expect(facesAt(v, 80)).toHaveLength(2);
    expect(facesAt(v, 56)).toHaveLength(1);
  });

  it("the full list: one leader, labelled Top three", () => {
    const v = render(<RankingsPodium top={mockAthletes.slice(0, 3)} variant="compact" onOpen={jest.fn()} />);
    expect(v.getByTestId("rankings-podium").props.accessibilityLabel).toBe(PODIUM_LABEL.top);
    expect(withClass(v, "border-t-cta")).toHaveLength(1);
  });
});

describe("useRankingsLayout precedence", () => {
  it("defaults to classic (server classic)", async () => {
    const v = await renderScreen();
    expect(shownLayout(v)).toBe("classic");
    expect(v.queryByTestId("rankings-layout-switcher")).toBeNull();
  });

  it("classic paints at once without waiting on the layout RPC", async () => {
    mockHang = true;
    // The RPC never answers; only the local reads (last-seen rank) flush.
    const v = await renderScreen();
    expect(v.queryByTestId("skeleton-shimmer")).toBeNull();
    expect(v.getByText("Ana Smith")).toBeTruthy();
    expect(shownLayout(v)).toBe("classic");
    expect(mockGetSettings).toHaveBeenCalledTimes(1);
  });

  it("a non-admin draws the persisted server layout, and a new server value applies on the next mount", async () => {
    await AsyncStorage.setItem(RANKINGS_LAYOUT_SERVER_KEY, "a");
    mockServer = { ok: true, data: { layout: "b" } };
    const v = await renderScreen();
    expect(shownLayout(v)).toBe("a");
    // The fresh value is persisted, never swapped in mid-view.
    await waitFor(async () => expect(await AsyncStorage.getItem(RANKINGS_LAYOUT_SERVER_KEY)).toBe("b"));
    expect(shownLayout(v)).toBe("a");
    v.unmount();

    const next = await renderScreen();
    expect(shownLayout(next)).toBe("b");
    // Asked once per app session.
    expect(mockGetSettings).toHaveBeenCalledTimes(1);
  });

  it("a non-admin with nothing persisted sees classic first, then the server layout next mount", async () => {
    mockServer = { ok: true, data: { layout: "b" } };
    const v = await renderScreen();
    expect(shownLayout(v)).toBe("classic");
    v.unmount();
    const next = await renderScreen();
    expect(shownLayout(next)).toBe("b");
  });

  it("a non-admin never reads the override and never sees the switcher", async () => {
    await AsyncStorage.setItem(RANKINGS_LAYOUT_OVERRIDE_KEY, "c");
    await AsyncStorage.setItem(RANKINGS_LAYOUT_SERVER_KEY, "a");
    const getItem = AsyncStorage.getItem as jest.Mock;
    getItem.mockClear();
    const v = await renderScreen();
    await waitFor(() => expect(shownLayout(v)).toBe("a"));
    expect(getItem.mock.calls.some((c: unknown[]) => c[0] === RANKINGS_LAYOUT_OVERRIDE_KEY)).toBe(false);
    expect(v.queryByTestId("rankings-layout-switcher")).toBeNull();
  });

  it("a failed server read is no change: the persisted layout stays, and the session does not ask again", async () => {
    await AsyncStorage.setItem(RANKINGS_LAYOUT_SERVER_KEY, "c");
    mockServer = { ok: false, error: { code: "UNKNOWN", message: "x" } };
    const v = await renderScreen();
    expect(shownLayout(v)).toBe("c");
    v.unmount();
    const next = await renderScreen();
    expect(shownLayout(next)).toBe("c");
    expect(await AsyncStorage.getItem(RANKINGS_LAYOUT_SERVER_KEY)).toBe("c");
    expect(mockGetSettings).toHaveBeenCalledTimes(1);
  });

  it("a failed server read with nothing persisted shows classic", async () => {
    mockServer = { ok: false, error: { code: "UNKNOWN", message: "x" } };
    const v = await renderScreen();
    expect(shownLayout(v)).toBe("classic");
  });

  it("an admin's stored override beats the server", async () => {
    mockIsAdmin = true;
    await AsyncStorage.setItem(RANKINGS_LAYOUT_OVERRIDE_KEY, "c");
    await AsyncStorage.setItem(RANKINGS_LAYOUT_SERVER_KEY, "b");
    const v = await renderScreen();
    await waitFor(() => expect(shownLayout(v)).toBe("c"));
    expect(v.getByTestId("rankings-layout-option-c").props.accessibilityState).toEqual({ selected: true });
  });

  it("an admin switches layouts on this phone at once; Server clears the override and shows the latest server layout", async () => {
    mockIsAdmin = true;
    await AsyncStorage.setItem(RANKINGS_LAYOUT_SERVER_KEY, "c");
    mockServer = { ok: true, data: { layout: "b" } };
    const v = await renderScreen();
    await waitFor(() => expect(shownLayout(v)).toBe("c"));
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

  it("an override read that lands after the admin picked is ignored", async () => {
    mockIsAdmin = true;
    await AsyncStorage.setItem(RANKINGS_LAYOUT_OVERRIDE_KEY, "c");
    const getItem = AsyncStorage.getItem as jest.Mock;
    const real = getItem.getMockImplementation();
    let release: () => void = () => undefined;
    getItem.mockImplementation((key: string) => {
      if (key !== RANKINGS_LAYOUT_OVERRIDE_KEY) return real ? real(key) : Promise.resolve(null);
      return new Promise((resolve) => {
        release = () => resolve("c");
      });
    });
    try {
      const v = await renderScreen();
      expect(shownLayout(v)).toBe("classic");
      fireEvent.press(v.getByTestId("rankings-layout-option-a"));
      expect(shownLayout(v)).toBe("a");
      await act(async () => release());
      expect(shownLayout(v)).toBe("a");
      expect(v.getByTestId("rankings-layout-option-a").props.accessibilityState).toEqual({ selected: true });
    } finally {
      if (real) getItem.mockImplementation(real);
    }
  });

  it("an unknown stored override is ignored", async () => {
    mockIsAdmin = true;
    await AsyncStorage.setItem(RANKINGS_LAYOUT_OVERRIDE_KEY, "zeta");
    await AsyncStorage.setItem(RANKINGS_LAYOUT_SERVER_KEY, "a");
    const v = await renderScreen();
    await waitFor(() => expect(shownLayout(v)).toBe("a"));
  });

  /** Holds the persisted server layout read until `release` (or forever). */
  function holdServerRead(value: string | null) {
    const getItem = AsyncStorage.getItem as jest.Mock;
    const real = getItem.getMockImplementation();
    let release: () => void = () => undefined;
    getItem.mockImplementation((key: string) => {
      if (key !== RANKINGS_LAYOUT_SERVER_KEY) return real ? real(key) : Promise.resolve(null);
      return new Promise((resolve) => {
        release = () => resolve(value);
      });
    });
    return { release: () => release(), restore: () => real && getItem.mockImplementation(real) };
  }

  it("a persisted non-classic layout paints directly: the list holds its skeleton for the local read, never flashing classic", async () => {
    const hold = holdServerRead("b");
    try {
      const v = await renderScreen();
      // The rank read has landed; only the layout's local read is pending.
      expect(v.getByText("Loading · Live")).toBeTruthy();
      expect(v.queryByText("Ana Smith")).toBeNull();
      await act(async () => hold.release());
      await act(async () => undefined);
      expect(v.queryByText("Loading · Live")).toBeNull();
      expect(shownLayout(v)).toBe("b");
    } finally {
      hold.restore();
    }
  });

  it("a hung storage read resolves to classic at the cap, and a late read never swaps in mid-view", async () => {
    // No fresh server value, so the late stored "b" is what the next visit draws.
    mockServer = { ok: false, error: { code: "UNKNOWN", message: "x" } };
    const hold = holdServerRead("b");
    try {
      const v = await renderScreen();
      expect(v.getByText("Loading · Live")).toBeTruthy();
      await act(async () => {
        await new Promise((r) => setTimeout(r, RANKINGS_LAYOUT_READ_CAP_MS + 50));
      });
      expect(v.queryByText("Loading · Live")).toBeNull();
      expect(v.getByText("Ana Smith")).toBeTruthy();
      expect(shownLayout(v)).toBe("classic");
      await act(async () => hold.release());
      await act(async () => undefined);
      expect(shownLayout(v)).toBe("classic");
      v.unmount();
      // The late value is remembered for the next visit.
      const next = await renderScreen();
      expect(shownLayout(next)).toBe("b");
    } finally {
      hold.restore();
    }
  });

  it("an admin's list also waits for the override read (no server-layout flash before it)", async () => {
    mockIsAdmin = true;
    await AsyncStorage.setItem(RANKINGS_LAYOUT_SERVER_KEY, "b");
    const getItem = AsyncStorage.getItem as jest.Mock;
    const real = getItem.getMockImplementation();
    let release: () => void = () => undefined;
    getItem.mockImplementation((key: string) => {
      if (key !== RANKINGS_LAYOUT_OVERRIDE_KEY) return real ? real(key) : Promise.resolve(null);
      return new Promise((resolve) => {
        release = () => resolve("c");
      });
    });
    try {
      const v = await renderScreen();
      expect(v.getByText("Loading · Live")).toBeTruthy();
      await act(async () => release());
      await act(async () => undefined);
      expect(v.queryByText("Loading · Live")).toBeNull();
      expect(shownLayout(v)).toBe("c");
    } finally {
      if (real) getItem.mockImplementation(real);
    }
  });

  it("an admin role that arrives after the list painted never sends it back to the skeleton", async () => {
    await AsyncStorage.setItem(RANKINGS_LAYOUT_SERVER_KEY, "b");
    const getItem = AsyncStorage.getItem as jest.Mock;
    const real = getItem.getMockImplementation();
    let release: () => void = () => undefined;
    getItem.mockImplementation((key: string) => {
      if (key !== RANKINGS_LAYOUT_OVERRIDE_KEY) return real ? real(key) : Promise.resolve(null);
      return new Promise((resolve) => {
        release = () => resolve("c");
      });
    });
    try {
      const v = await renderScreen();
      expect(v.queryByText("Loading · Live")).toBeNull();
      expect(shownLayout(v)).toBe("b");
      // The admin role lands late; its override read is still pending.
      mockIsAdmin = true;
      v.rerender(<LeaderboardScreen />);
      await act(async () => undefined);
      expect(v.queryByText("Loading · Live")).toBeNull();
      expect(shownLayout(v)).toBe("b");
      await act(async () => release());
      await act(async () => undefined);
      expect(v.queryByText("Loading · Live")).toBeNull();
      expect(shownLayout(v)).toBe("c");
    } finally {
      if (real) getItem.mockImplementation(real);
    }
  });

  it("the Gyms tab never waits on the layout either", async () => {
    mockHang = true;
    const v = await renderScreen();
    fireEvent.press(v.getByText("Gyms"));
    expect(v.getByText("0 Gyms · Live")).toBeTruthy();
    expect(v.queryByTestId("skeleton-shimmer")).toBeNull();
  });
});
