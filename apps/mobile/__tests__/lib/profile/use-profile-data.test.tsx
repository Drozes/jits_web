/**
 * useProfileData's error toast (release gate R1): the Matches tab reads the
 * stats quietly (`quiet: true`), so a failed background refetch (offline
 * refocus, match exit) never toasts there; the Profile tab keeps its toast.
 */
import { act, renderHook, waitFor } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { from: jest.fn() } }));
const mockStats = jest.fn();
const mockHistory = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  getAthleteStatsRpc: (...a: unknown[]) => mockStats(...a),
  getMatchHistory: (...a: unknown[]) => mockHistory(...a),
}));
const mockToastError = jest.fn();
jest.mock("@/components/ui/toast", () => ({ toast: { error: (...a: unknown[]) => mockToastError(...a), success: jest.fn() } }));

import { useProfileData } from "@/lib/profile/use-profile-data";

const STATS = { wins: 1, losses: 0, draws: 0, winRate: 1, winStreak: 1, bestWinStreak: 1, totalMatches: 1 };
let seq = 0;

beforeEach(() => {
  jest.clearAllMocks();
  seq += 1;
  mockStats.mockResolvedValue(STATS);
  mockHistory.mockResolvedValue([]);
});

describe("useProfileData error toast", () => {
  it("quiet (the Matches tab): a failed background refetch toasts nothing and keeps the stats", async () => {
    const { result } = renderHook(() => useProfileData(`quiet-${seq}`, null, { quiet: true }));
    await waitFor(() => expect(result.current.stats).toEqual(STATS));
    mockHistory.mockRejectedValue(new Error("offline"));
    await act(async () => {
      result.current.onRefresh();
    });
    await waitFor(() => expect(mockHistory).toHaveBeenCalledTimes(2));
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockToastError).not.toHaveBeenCalled();
    expect(result.current.stats).toEqual(STATS);
  });

  it("quiet: a failed first read toasts nothing either", async () => {
    mockHistory.mockRejectedValue(new Error("offline"));
    renderHook(() => useProfileData(`quiet-cold-${seq}`, null, { quiet: true }));
    await waitFor(() => expect(mockHistory).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it("default (the Profile tab): a failed refetch still toasts", async () => {
    const { result } = renderHook(() => useProfileData(`loud-${seq}`, null));
    await waitFor(() => expect(result.current.stats).toEqual(STATS));
    mockHistory.mockRejectedValue(new Error("offline"));
    await act(async () => {
      result.current.onRefresh();
    });
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith("Could not load profile"));
  });
});

describe("useProfileData gym (jits-6mk1.1, jits-6mk1.5)", () => {
  type Row = { data: unknown; error: unknown };
  /** Each `gyms` read resolves the next row; records the selected columns and ids. */
  function mockGyms(rows: Row[]) {
    const { supabase } = jest.requireMock("@/lib/supabase/client") as { supabase: { from: jest.Mock } };
    const select = jest.fn();
    const eq = jest.fn();
    const maybeSingle = jest.fn(() => Promise.resolve(rows.shift() ?? { data: null, error: null }));
    select.mockReturnValue({ eq });
    eq.mockReturnValue({ maybeSingle });
    supabase.from.mockReturnValue({ select });
    return { supabase, select, eq };
  }

  it("selects the gym's name and status, so an unlisted gym can show NOT LISTED YET", async () => {
    const { supabase, select } = mockGyms([
      { data: { id: "g1", name: "Ronin BJJ", status: "unlisted", merged_into_id: null }, error: null },
    ]);
    const { result } = renderHook(() => useProfileData(`gym-${seq}`, "g1"));
    await waitFor(() => expect(result.current.gymName).toBe("Ronin BJJ"));
    expect(supabase.from).toHaveBeenCalledWith("gyms");
    expect(select).toHaveBeenCalledWith("id, name, status, merged_into_id");
    expect(result.current.gymStatus).toBe("unlisted");
  });

  it("an active gym reads active (no tag)", async () => {
    mockGyms([{ data: { id: "g1", name: "Ronin BJJ", status: "active", merged_into_id: null }, error: null }]);
    const { result } = renderHook(() => useProfileData(`gym-active-${seq}`, "g1"));
    await waitFor(() => expect(result.current.gymName).toBe("Ronin BJJ"));
    expect(result.current.gymStatus).toBe("active");
  });

  it("a merged entry shows its target's name and status (gymDisplayName)", async () => {
    const { eq } = mockGyms([
      { data: { id: "m1", name: "ronin bjj", status: "merged", merged_into_id: "t1" }, error: null },
      { data: { id: "t1", name: "Ronin Grappling Academy", status: "active", merged_into_id: null }, error: null },
    ]);
    const { result } = renderHook(() => useProfileData(`gym-merged-${seq}`, "m1"));
    await waitFor(() => expect(result.current.gymName).toBe("Ronin Grappling Academy"));
    expect(result.current.gymStatus).toBe("active");
    expect(eq.mock.calls).toEqual([
      ["id", "m1"],
      ["id", "t1"],
    ]);
  });

  it("a merged entry whose target cannot be read keeps its own name, status merged (no tag)", async () => {
    mockGyms([
      { data: { id: "m1", name: "ronin bjj", status: "merged", merged_into_id: "t1" }, error: null },
      { data: null, error: { message: "network" } },
    ]);
    const { result } = renderHook(() => useProfileData(`gym-merged-miss-${seq}`, "m1"));
    await waitFor(() => expect(result.current.gymName).toBe("ronin bjj"));
    expect(result.current.gymStatus).toBe("merged");
  });

  it("no gym id: no read, no name", async () => {
    const { supabase } = mockGyms([]);
    const { result } = renderHook(() => useProfileData(`gym-none-${seq}`, null));
    await waitFor(() => expect(result.current.stats).toEqual(STATS));
    expect(supabase.from).not.toHaveBeenCalled();
    expect(result.current.gymName).toBeNull();
    expect(result.current.gymStatus).toBeNull();
  });
});
