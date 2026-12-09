/**
 * The Rankings ladder (jits-022u): read through the jr_be `get_leaderboard`
 * RPC, which owns eligibility (Rating V9: active, at least one rated match),
 * hides athletes an admin hid from rankings, and computes each row's rank.
 * The client keeps the server rank (never renumbers). A backend without the
 * RPC falls back to the old direct select (status active, rated_match_count
 * > 0, best first, top 50), numbered by position.
 */
import { renderHook, waitFor } from "@testing-library/react-native";

type Call = { method: string; args: unknown[] };
const mockCalls: Call[] = [];
let mockRows: unknown[] = [];
let mockRpc: { data: unknown; error: unknown } = { data: [], error: null };

jest.mock("@/lib/supabase/client", () => {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "gt", "order"]) {
    builder[method] = (...args: unknown[]) => {
      mockCalls.push({ method, args });
      return builder;
    };
  }
  builder.limit = (...args: unknown[]) => {
    mockCalls.push({ method: "limit", args });
    return Promise.resolve({ data: mockRows, error: null });
  };
  return {
    supabase: {
      rpc: (...args: unknown[]) => {
        mockCalls.push({ method: "rpc", args });
        return Promise.resolve(mockRpc);
      },
      from: (...args: unknown[]) => {
        mockCalls.push({ method: "from", args });
        return builder;
      },
    },
  };
});
jest.mock("@jits/shared/api/queries", () => ({
  getAthletesStatsRpc: () => Promise.resolve(new Map([["a", { wins: 4, losses: 1, draws: 0 }]])),
}));
const mockToastError = jest.fn();
jest.mock("@/components/ui", () => ({ toast: { error: (...a: unknown[]) => mockToastError(...a) } }));

import { useLeaderboardData } from "@/lib/leaderboard/use-leaderboard-data";

beforeEach(() => {
  mockCalls.length = 0;
  mockRows = [];
  mockRpc = { data: [], error: null };
  mockToastError.mockClear();
});

it("reads get_leaderboard and uses the server rank, not the row position", async () => {
  mockRpc = {
    data: [
      { id: "a", rank: 1, display_name: "Ana", current_elo: 1700, primary_gym_id: "g1", gyms: { name: "Alliance" }, profile_photo_url: null, gender: "F" },
      // Fixture gap (no rank 2): proves the client keeps the server's rank verbatim instead of renumbering by position.
      { id: "viewer-1", rank: 3, display_name: "Me", current_elo: 1650, primary_gym_id: "g1", gyms: { name: "Alliance" }, profile_photo_url: null, gender: "M" },
    ],
    error: null,
  };
  const { result } = renderHook(() => useLeaderboardData("viewer-1"));
  await waitFor(() => expect(result.current.athletes).not.toBeNull());
  expect(mockCalls.find((c) => c.method === "rpc")?.args).toEqual(["get_leaderboard", { p_limit: 50 }]);
  expect(mockCalls.find((c) => c.method === "from")).toBeUndefined();
  expect(result.current.athletes?.map((a) => [a.id, a.rank, a.currentElo, a.gymName, a.isCurrentUser])).toEqual([
    ["a", 1, 1700, "Alliance", false],
    ["viewer-1", 3, 1650, "Alliance", true],
  ]);
  expect(result.current.athletes?.[0]).toMatchObject({ wins: 4, losses: 1, gender: "F" });
  // Gyms still aggregate from the same rows.
  expect(result.current.gyms).toEqual([
    { id: "g1", name: "Alliance", totalElo: 3350, memberCount: 2, averageElo: 1675, rank: 1 },
  ]);
});

// Each test uses its own viewer id: the payload is cached per viewer (module-level cache).
it("falls back to the old direct select when the RPC is not deployed yet (PGRST202)", async () => {
  mockRpc = { data: null, error: { code: "PGRST202", message: "Could not find the function", details: "", hint: "" } };
  mockRows = [
    { id: "a", display_name: "Ana", current_elo: 1662, primary_gym_id: null, profile_photo_url: null, gender: null, gyms: null },
    { id: "b", display_name: "Bo", current_elo: 1600, primary_gym_id: null, profile_photo_url: null, gender: null, gyms: null },
  ];
  const { result } = renderHook(() => useLeaderboardData("viewer-2"));
  await waitFor(() => expect(result.current.athletes).not.toBeNull());
  expect(mockCalls.find((c) => c.method === "from")?.args).toEqual(["athletes"]);
  expect(mockCalls.filter((c) => c.method === "gt").map((c) => c.args)).toEqual([["rated_match_count", 0]]);
  expect(mockCalls.filter((c) => c.method === "eq").map((c) => c.args)).toEqual([["status", "active"]]);
  expect(mockCalls.find((c) => c.method === "order")?.args).toEqual(["current_elo", { ascending: false }]);
  expect(mockCalls.find((c) => c.method === "limit")?.args).toEqual([50]);
  expect(result.current.athletes?.map((a) => [a.id, a.rank, a.currentElo])).toEqual([
    ["a", 1, 1662],
    ["b", 2, 1600],
  ]);
});

it("toasts on any other RPC error and does not fall back", async () => {
  mockRpc = { data: null, error: { code: "57014", message: "timeout", details: "", hint: "" } };
  renderHook(() => useLeaderboardData("viewer-3"));
  await waitFor(() => expect(mockToastError).toHaveBeenCalledWith("Failed to load leaderboard"));
  expect(mockCalls.find((c) => c.method === "from")).toBeUndefined();
});
