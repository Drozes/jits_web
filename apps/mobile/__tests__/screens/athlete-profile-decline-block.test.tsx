/**
 * Decline and block on another athlete's profile (PFA M-1, board SHIP-FR-17):
 * once the server confirms the block, the profile shows the blocked state at
 * once, even when the block store's re-read fails. The real relationship hook
 * and the real block store run here; only the network wrappers are mocked.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "rival-1" }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: () => undefined,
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
jest.mock("@jits/shared/api/queries", () => ({ getMatchHistory: jest.fn(() => Promise.resolve([])) }));
jest.mock("@/components/ui", () => ({ toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() } }));
jest.mock("@/components/layout/app-header", () => ({
  AppHeader: ({ rightAction }: { rightAction?: React.ReactNode }) => rightAction ?? null,
}));
jest.mock("@/components/moderation/athlete-moderation-sheet", () => ({ AthleteModerationSheet: () => null }));
jest.mock("@/lib/athlete/use-athlete-reels", () => ({
  useAthleteReels: () => ({ phase: "off", total: 0, reels: [], items: [], hasMore: false, loadMore: jest.fn(), viewerLoadMore: () => undefined, noteViewerOpened: jest.fn() }),
}));
jest.mock("@/components/athlete/reel-wall", () => ({
  ReelWall: (props: { header: React.ReactNode; footer?: React.ReactNode }) => {
    const RN = require("react-native");
    return (
      <RN.View>
        {props.header}
        {props.footer}
      </RN.View>
    );
  },
}));
// The button itself has its own tests: here it only offers Decline and block.
jest.mock("@/components/athlete/relationship-button", () => ({
  RelationshipButton: ({ relationship, onAction }: { relationship: { status: string } | null; onAction: (a: string) => void }) => {
    const RN = require("react-native");
    return relationship?.status === "incoming" ? <RN.Pressable testID="decline-block" onPress={() => onAction("decline_block")} /> : null;
  },
}));
jest.mock("@/components/athlete/competitor-header", () => ({ CompetitorHeader: () => null }));
jest.mock("@/components/athlete/head-to-head-card", () => ({ HeadToHeadCard: () => null }));
jest.mock("@/components/compare-stats-modal", () => ({ CompareStatsModal: () => null }));
jest.mock("@/lib/highlight/highlight-store", () => ({ useForegroundEffect: () => undefined }));
jest.mock("@/lib/invites/use-friend-ids", () => ({ notifyFriendsChanged: jest.fn() }));
jest.mock("@/lib/auth/hooks", () => ({
  useRequireAthlete: () => ({ athlete: { id: "me-1", display_name: "Me", current_elo: 1200, current_weight: 180 }, isLoading: false }),
}));
const STATS = { wins: 1, losses: 0, draws: 0 };
jest.mock("@/lib/athlete/use-athlete-profile", () => ({
  useAthleteProfile: () => ({
    data: {
      competitor: { id: "rival-1", display_name: "Tristan Moreau", current_elo: 1300, current_weight: 190, profile_photo_url: null },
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

const mockApi = { get: jest.fn(), decline: jest.fn() };
jest.mock("@jits/shared/api/friend-requests", () => ({
  RELATIONSHIP_OFF: { enabled: false, status: "none", requestId: null, canRequest: false },
  getAthleteRelationship: (...a: unknown[]) => mockApi.get(...a),
  declineFriendRequest: (...a: unknown[]) => mockApi.decline(...a),
  sendFriendRequest: jest.fn(),
  cancelFriendRequest: jest.fn(),
  acceptFriendRequest: jest.fn(),
}));
jest.mock("@jits/shared/api/friends", () => ({ removeFriend: jest.fn() }));
const mockModeration = { getMyBlockIds: jest.fn(), getMyBlockedAthletes: jest.fn() };
jest.mock("@jits/shared/api/moderation", () => ({
  getMyBlockIds: (...a: unknown[]) => mockModeration.getMyBlockIds(...a),
  getMyBlockedAthletes: (...a: unknown[]) => mockModeration.getMyBlockedAthletes(...a),
  blockAthlete: jest.fn(),
  unblockAthlete: jest.fn(),
}));

import AthleteProfileScreen from "@/app/(app)/athlete/[id]";
import { __resetBlocksForTests } from "@/lib/moderation/block-store";

const FAIL = { ok: false, error: { hint: "unknown", message: "offline" } };

beforeEach(() => {
  jest.clearAllMocks();
  __resetBlocksForTests({ athleteId: "me-1", loaded: true, settled: true });
  mockApi.get.mockResolvedValue({ ok: true, data: { enabled: true, status: "incoming", requestId: "q1", canRequest: false } });
  mockApi.decline.mockResolvedValue({ ok: true, data: { declined: true, blocked: true } });
  // The block store's re-read fails: the profile must not depend on it.
  mockModeration.getMyBlockIds.mockResolvedValue(FAIL);
  mockModeration.getMyBlockedAthletes.mockResolvedValue(FAIL);
});

it("Decline and block with a failing block re-read: the profile shows the blocked state with Unblock", async () => {
  const s = render(<AthleteProfileScreen />);
  await act(async () => {});
  expect(s.queryByTestId("athlete-blocked-state")).toBeNull();
  await act(async () => {
    fireEvent.press(s.getByTestId("decline-block"));
  });
  await act(async () => {});
  expect(mockApi.decline).toHaveBeenCalledWith({}, "rival-1", { block: true });
  expect(mockModeration.getMyBlockIds).toHaveBeenCalled();
  expect(s.getByTestId("athlete-blocked-state")).toBeTruthy();
  expect(s.getByTestId("athlete-unblock")).toBeTruthy();
  expect(s.queryByText("Compare Stats")).toBeNull();
});

it("a decline the server did not turn into a block leaves the profile as it was", async () => {
  mockApi.decline.mockResolvedValue({ ok: true, data: { declined: true, blocked: false } });
  const s = render(<AthleteProfileScreen />);
  await act(async () => {});
  await act(async () => {
    fireEvent.press(s.getByTestId("decline-block"));
  });
  await act(async () => {});
  expect(s.queryByTestId("athlete-blocked-state")).toBeNull();
});
