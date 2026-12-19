/**
 * Another athlete's profile has no Challenge button (jits-qwn5).
 *
 * It rendered a big, disabled Signal Red "Challenge" that toasted "coming
 * soon", which read as broken. Challenges happen in the Arena.
 */
import * as React from "react";
import { act, render } from "@testing-library/react-native";

let mockId = "rival-1";
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: mockId }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));

jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});

jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ accentCta: "#E63946", textOnAccent: "#fff", textPrimary: "#fff", textSecondary: "#aaa" }),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@jits/shared/api/queries", () => ({
  getMatchHistory: jest.fn(() => Promise.resolve([])),
}));
jest.mock("@/components/ui", () => ({ toast: { info: jest.fn(), error: jest.fn() } }));
jest.mock("@/components/layout/app-header", () => ({
  AppHeader: ({ rightAction }: { rightAction?: React.ReactNode }) => rightAction ?? null,
}));
jest.mock("@/components/moderation/athlete-moderation-sheet", () => ({
  AthleteModerationSheet: ({ mode, photoReportable }: { mode: string | null; photoReportable?: boolean }) => {
    const RN = require("react-native");
    return mode ? (
      <RN.Text testID="moderation-sheet" accessibilityHint={photoReportable ? "photo" : "no-photo"}>
        {mode}
      </RN.Text>
    ) : null;
  },
}));
// PFA M-1: the wall and the friend button have their own tests; here they are stubs.
let mockWallPhase = "off";
const mockUseAthleteReels = jest.fn();
jest.mock("@/lib/athlete/use-athlete-reels", () => ({
  useAthleteReels: (...a: unknown[]) => {
    mockUseAthleteReels(...a);
    return { phase: mockWallPhase, total: 7, reels: [], items: [], hasMore: true, loadMore: mockLoadMore, viewerLoadMore: () => undefined, noteViewerOpened: jest.fn() };
  },
}));
const mockLoadMore = jest.fn();
const mockUseRelationship = jest.fn();
jest.mock("@/lib/athlete/use-relationship", () => ({
  useRelationship: (id: string | null) => {
    mockUseRelationship(id);
    return { relationship: null, busy: false, act: jest.fn() };
  },
}));
const mockReelWall = jest.fn();
jest.mock("@/components/athlete/reel-wall", () => ({
  ReelWall: (props: { showGrid: boolean; header: React.ReactNode; footer?: React.ReactNode }) => {
    mockReelWall(props);
    const RN = require("react-native");
    return (
      <RN.View testID="profile-list-stub">
        {props.header}
        {props.showGrid ? <RN.View testID="reel-wall-stub" /> : null}
        {props.footer}
      </RN.View>
    );
  },
}));
jest.mock("@/components/athlete/competitor-header", () => ({ CompetitorHeader: () => null }));
jest.mock("@/components/athlete/head-to-head-card", () => ({ HeadToHeadCard: () => null }));
jest.mock("@/components/compare-stats-modal", () => ({ CompareStatsModal: () => null }));

jest.mock("@/lib/auth/hooks", () => ({
  useRequireAthlete: () => ({
    athlete: { id: "me-1", display_name: "Me", current_elo: 1200, current_weight: 180 },
    isLoading: false,
  }),
}));

const STATS = { wins: 1, losses: 0, draws: 0 };
let mockPhoto: string | null = null;
jest.mock("@/lib/athlete/use-athlete-profile", () => ({
  useAthleteProfile: () => ({
    data: {
      competitor: { id: "rival-1", display_name: "Rival", current_elo: 1300, current_weight: 190, profile_photo_url: mockPhoto },
      competitorGymName: null,
      compStats: STATS,
      myStats: STATS,
      pendingChallengeId: null,
      headToHead: [],
    },
    isLoading: false,
    notFound: false,
  }),
}));

import AthleteProfileScreen from "@/app/(app)/athlete/[id]";
import { getMatchHistory } from "@jits/shared/api/queries";
import { fireEvent } from "@testing-library/react-native";
import { __resetBlocksForTests } from "@/lib/moderation/block-store";

beforeEach(() => {
  mockId = "rival-1";
  mockWallPhase = "off";
  mockPhoto = null;
  jest.clearAllMocks();
  __resetBlocksForTests({ athleteId: "me-1", loaded: true, settled: true });
});

describe("AthleteProfileScreen", () => {
  it("renders no Challenge button, and keeps Compare Stats", async () => {
    const { queryByText, getByText } = render(<AthleteProfileScreen />);
    await act(async () => {}); // settle the recent-matches read
    expect(queryByText(/^Challenge$/i)).toBeNull();
    expect(getByText("Compare Stats")).toBeTruthy();
  });

  it("offers More (report and block) on another athlete's profile", async () => {
    const s = render(<AthleteProfileScreen />);
    await act(async () => {});
    fireEvent.press(s.getByTestId("athlete-more"));
    expect(s.getByTestId("moderation-sheet").props.children).toBe("menu");
  });

  it("never offers report or block on your own profile", async () => {
    mockId = "me-1";
    const s = render(<AthleteProfileScreen />);
    await act(async () => {});
    expect(s.queryByTestId("athlete-more")).toBeNull();
  });

  it("someone I blocked (a deep link too): the blocked state with Unblock, no stats or compare", async () => {
    __resetBlocksForTests({ athleteId: "me-1", loaded: true, settled: true, ids: new Set(["rival-1"]), mine: new Set(["rival-1"]) });
    const s = render(<AthleteProfileScreen />);
    await act(async () => {});
    expect(s.getByTestId("athlete-blocked-state")).toBeTruthy();
    expect(s.getByTestId("athlete-unblock")).toBeTruthy();
    expect(s.queryByText("Compare Stats")).toBeNull();
  });

  it("someone who blocked me: not available, no Unblock", async () => {
    __resetBlocksForTests({ athleteId: "me-1", loaded: true, settled: true, ids: new Set(["rival-1"]) });
    const s = render(<AthleteProfileScreen />);
    await act(async () => {});
    expect(s.getByText("You can't see this athlete's profile.")).toBeTruthy();
    expect(s.queryByTestId("athlete-unblock")).toBeNull();
    expect(s.queryByText("Compare Stats")).toBeNull();
  });

  it("holds the profile back until the block sets are read, so a blocked one never flashes", async () => {
    __resetBlocksForTests({ athleteId: "me-1" });
    const s = render(<AthleteProfileScreen />);
    await act(async () => {});
    expect(s.queryByText("Compare Stats")).toBeNull();
    expect(s.queryByTestId("athlete-more")).toBeNull();
  });

  it("no Share on a blocked profile", async () => {
    __resetBlocksForTests({ athleteId: "me-1", loaded: true, settled: true, ids: new Set(["rival-1"]), mine: new Set(["rival-1"]) });
    const s = render(<AthleteProfileScreen />);
    await act(async () => {});
    expect(s.queryByLabelText("Share")).toBeNull();
    expect(s.getByTestId("athlete-more")).toBeTruthy();
  });

  it("recent rows pass the outcome to HistoryRowAction: a draw's negative delta is amber, a loss's stays red", async () => {
    const base = { opponent_id: "rival-1", opponent_display_name: "Rival", completed_at: new Date().toISOString() };
    (getMatchHistory as jest.Mock).mockResolvedValueOnce([
      { ...base, match_id: "m-draw", athlete_outcome: "draw", elo_delta: -3, elo_after: 1197 },
      { ...base, match_id: "m-loss", athlete_outcome: "loss", elo_delta: -9, elo_after: 1188 },
    ]);
    const s = render(<AthleteProfileScreen />);
    await act(async () => {});
    const draw = String(s.getByText("-3").props.className);
    expect(draw).toMatch(/\btext-attention\b/);
    expect(draw).not.toMatch(/\btext-negative\b/);
    const loss = String(s.getByText("-9").props.className);
    expect(loss).toMatch(/\btext-negative\b/);
    expect(loss).not.toMatch(/\btext-attention\b/);
  });

  describe("Highlights | Head to head (PFA M-1)", () => {
    it("wall ready: the tabs show with Highlights first and selected, the wall shown, Compare Stats on the other tab", async () => {
      mockWallPhase = "ready";
      const s = render(<AthleteProfileScreen />);
      await act(async () => {});
      expect(s.getByTestId("athlete-tabs")).toBeTruthy();
      expect(s.getByTestId("athlete-tab-highlights").props.accessibilityState.selected).toBe(true);
      expect(s.getByTestId("reel-wall-stub")).toBeTruthy();
      expect(s.queryByText("Compare Stats")).toBeNull();
      fireEvent.press(s.getByTestId("athlete-tab-h2h"));
      expect(s.getByText("Compare Stats")).toBeTruthy();
      expect(s.queryByTestId("reel-wall-stub")).toBeNull();
      expect(s.getByTestId("athlete-tab-h2h").props.accessibilityState.selected).toBe(true);
    });

    it.each(["off", "error"])("wall %s (flag off, RPC enabled:false, failed read): no tabs, today's screen", async (phase) => {
      mockWallPhase = phase;
      const s = render(<AthleteProfileScreen />);
      await act(async () => {});
      expect(s.queryByTestId("athlete-tabs")).toBeNull();
      expect(s.queryByTestId("reel-wall-stub")).toBeNull();
      expect(s.getByText("Compare Stats")).toBeTruthy();
    });

    it("wall loading: a loader, no tabs and no flash of either tab", async () => {
      mockWallPhase = "loading";
      const s = render(<AthleteProfileScreen />);
      await act(async () => {});
      expect(s.getByTestId("athlete-tabs-loading")).toBeTruthy();
      expect(s.queryByTestId("athlete-tabs")).toBeNull();
      expect(s.queryByText("Compare Stats")).toBeNull();
    });

    it("your own profile: the wall and the friend button are switched off", async () => {
      mockId = "me-1";
      render(<AthleteProfileScreen />);
      await act(async () => {});
      expect(mockUseAthleteReels).toHaveBeenLastCalledWith("me-1", "me-1", false);
      expect(mockUseRelationship).toHaveBeenLastCalledWith(null);
    });

    it("a blocked profile: the wall and the friend button are switched off", async () => {
      __resetBlocksForTests({ athleteId: "me-1", loaded: true, settled: true, ids: new Set(["rival-1"]) });
      render(<AthleteProfileScreen />);
      await act(async () => {});
      expect(mockUseAthleteReels).toHaveBeenLastCalledWith("rival-1", "me-1", false);
      expect(mockUseRelationship).toHaveBeenLastCalledWith(null);
    });

    it("another athlete: the wall and the friend button read for them", async () => {
      render(<AthleteProfileScreen />);
      await act(async () => {});
      expect(mockUseAthleteReels).toHaveBeenLastCalledWith("rival-1", "me-1", true);
      expect(mockUseRelationship).toHaveBeenLastCalledWith("rival-1");
    });

    it("one virtualized scroll: the wall's grid only on the Highlights tab, Head to head under the header otherwise", async () => {
      mockWallPhase = "ready";
      const s = render(<AthleteProfileScreen />);
      await act(async () => {});
      expect(s.getByTestId("profile-list-stub")).toBeTruthy();
      expect(mockReelWall).toHaveBeenLastCalledWith(expect.objectContaining({ showGrid: true }));
      fireEvent.press(s.getByTestId("athlete-tab-h2h"));
      expect(mockReelWall).toHaveBeenLastCalledWith(expect.objectContaining({ showGrid: false }));
    });

    it("a blocked profile is a plain scroll with the blocked state, no wall", async () => {
      __resetBlocksForTests({ athleteId: "me-1", loaded: true, settled: true, ids: new Set(["rival-1"]) });
      const s = render(<AthleteProfileScreen />);
      await act(async () => {});
      expect(s.queryByTestId("profile-list-stub")).toBeNull();
    });

    it("Report photo is offered only when the athlete has a photo", async () => {
      const s = render(<AthleteProfileScreen />);
      await act(async () => {});
      fireEvent.press(s.getByTestId("athlete-more"));
      expect(s.getByTestId("moderation-sheet").props.accessibilityHint).toBe("no-photo");
      s.unmount();
      mockPhoto = "athletes/rival-1/photo.jpg";
      const t = render(<AthleteProfileScreen />);
      await act(async () => {});
      fireEvent.press(t.getByTestId("athlete-more"));
      expect(t.getByTestId("moderation-sheet").props.accessibilityHint).toBe("photo");
    });
  });
});
