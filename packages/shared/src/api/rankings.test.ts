import { describe, it, expect, vi } from "vitest";
import {
  adminListRankingHidden,
  adminSetRankingHidden,
  getLeaderboard,
  parseLeaderboardRows,
} from "./rankings";

const MISSING = { code: "PGRST202", message: "Could not find the function public.get_leaderboard", details: "", hint: "" };

/** rpc returns `rpcResult`; `.from()` builds the legacy select chain resolving to `legacyResult`. */
function client(rpcResult: { data: unknown; error: unknown }, legacyResult: { data: unknown; error: unknown } = { data: [], error: null }) {
  const calls: { method: string; args: unknown[] }[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "gt", "order"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }
  builder.limit = (...args: unknown[]) => {
    calls.push({ method: "limit", args });
    return Promise.resolve(legacyResult);
  };
  const rpc = vi.fn().mockResolvedValue(rpcResult);
  const from = vi.fn((...args: unknown[]) => {
    calls.push({ method: "from", args });
    return builder;
  });
  return { supabase: { rpc, from } as never, rpc, from, calls };
}

const SERVER_ROW = {
  id: "a",
  rank: 3,
  display_name: "Ana",
  current_elo: 1662,
  primary_gym_id: "g1",
  gyms: { name: "Alliance" },
  profile_photo_url: "https://x/a.jpg",
  gender: "F",
};

describe("getLeaderboard (jits-022u)", () => {
  it("calls get_leaderboard with p_limit 50 and keeps the server rank, never renumbering", async () => {
    const m = client({ data: [SERVER_ROW, { ...SERVER_ROW, id: "b", rank: 5, gyms: null, primary_gym_id: null, gender: "X" }], error: null });
    const r = await getLeaderboard(m.supabase);
    expect(m.rpc).toHaveBeenCalledWith("get_leaderboard", { p_limit: 50 });
    expect(m.from).not.toHaveBeenCalled();
    if (!r.ok) throw new Error("expected ok");
    expect(r.data).toEqual([
      { id: "a", rank: 3, display_name: "Ana", current_elo: 1662, primary_gym_id: "g1", gym_name: "Alliance", profile_photo_url: "https://x/a.jpg", gender: "F" },
      { id: "b", rank: 5, display_name: "Ana", current_elo: 1662, primary_gym_id: null, gym_name: null, profile_photo_url: "https://x/a.jpg", gender: null },
    ]);
  });

  it("passes a custom limit", async () => {
    const m = client({ data: [], error: null });
    await getLeaderboard(m.supabase, 10);
    expect(m.rpc).toHaveBeenCalledWith("get_leaderboard", { p_limit: 10 });
  });

  it("reads the gym name from gyms as an object, an array or null", () => {
    const rows = parseLeaderboardRows([
      { ...SERVER_ROW, gyms: { name: "Checkmat" } },
      { ...SERVER_ROW, id: "b", gyms: [{ name: "Gracie" }] },
      { ...SERVER_ROW, id: "c", gyms: null },
    ]);
    expect(rows.map((r) => r.gym_name)).toEqual(["Checkmat", "Gracie", null]);
  });

  it("drops rows without an id or a numeric rank, and accepts numeric strings", () => {
    const rows = parseLeaderboardRows([{ ...SERVER_ROW, id: null }, { ...SERVER_ROW, rank: null }, { ...SERVER_ROW, id: "c", rank: "7", current_elo: "1500" }]);
    expect(rows.map((r) => [r.id, r.rank, r.current_elo])).toEqual([["c", 7, 1500]]);
  });

  it.each(["PGRST202", "42883"])("falls back to the old direct select when the RPC is missing (%s), ranking by position", async (code) => {
    const legacy = [
      { id: "a", display_name: "Ana", current_elo: 1700, primary_gym_id: "g1", profile_photo_url: null, gender: "F", gyms: { name: "Alliance" } },
      { id: "b", display_name: "Bo", current_elo: 1600, primary_gym_id: null, profile_photo_url: null, gender: "M", gyms: null },
    ];
    const m = client({ data: null, error: { ...MISSING, code } }, { data: legacy, error: null });
    const r = await getLeaderboard(m.supabase);
    expect(m.calls.find((c) => c.method === "from")?.args).toEqual(["athletes"]);
    expect(m.calls.filter((c) => c.method === "eq").map((c) => c.args)).toEqual([["status", "active"]]);
    expect(m.calls.filter((c) => c.method === "gt").map((c) => c.args)).toEqual([["rated_match_count", 0]]);
    expect(m.calls.find((c) => c.method === "order")?.args).toEqual(["current_elo", { ascending: false }]);
    expect(m.calls.find((c) => c.method === "limit")?.args).toEqual([50]);
    if (!r.ok) throw new Error("expected ok");
    expect(r.data.map((a) => [a.id, a.rank, a.gym_name])).toEqual([["a", 1, "Alliance"], ["b", 2, null]]);
  });

  it("fallback numbering skips dropped malformed rows (no gap)", () => {
    const rows = parseLeaderboardRows([{ id: "a" }, { id: null }, { id: "c" }], true);
    expect(rows.map((r) => [r.id, r.rank])).toEqual([["a", 1], ["c", 2]]);
  });

  it("does not fall back on any other RPC error", async () => {
    const m = client({ data: null, error: { code: "57014", message: "timeout", details: "", hint: "" } });
    const r = await getLeaderboard(m.supabase);
    expect(m.from).not.toHaveBeenCalled();
    expect(r.ok).toBe(false);
  });

  it("returns an error when the fallback select fails", async () => {
    const m = client({ data: null, error: MISSING }, { data: null, error: { code: "08000", message: "offline", details: "", hint: "" } });
    expect((await getLeaderboard(m.supabase)).ok).toBe(false);
  });

  it("never throws when the client throws", async () => {
    const supabase = { rpc: vi.fn().mockRejectedValue(new Error("network")) } as never;
    const r = await getLeaderboard(supabase);
    if (r.ok) throw new Error("expected error");
    expect(r.error).toEqual({ code: "UNKNOWN", message: "network" });
  });
});

describe("adminListRankingHidden (jits-022u)", () => {
  it("calls the RPC with no args and maps rows, dropping ones without an id", async () => {
    const m = client({
      data: [
        { id: "a", display_name: "Review One", current_elo: 1500, rated_match_count: 0, status: "active", platform_role: "member" },
        { display_name: "no id" },
        { id: "b", display_name: "Review Two", avatar_url: "https://x/b.jpg", current_elo: "1512", rated_match_count: 2, status: "active" },
      ],
      error: null,
    });
    const r = await adminListRankingHidden(m.supabase);
    expect(m.rpc).toHaveBeenCalledWith("admin_list_ranking_hidden", {});
    if (!r.ok) throw new Error("expected ok");
    expect(r.data).toEqual([
      { id: "a", display_name: "Review One", profile_photo_url: null, current_elo: 1500, rated_match_count: 0, status: "active" },
      { id: "b", display_name: "Review Two", profile_photo_url: "https://x/b.jpg", current_elo: 1512, rated_match_count: 2, status: "active" },
    ]);
  });

  it("reads the final contract row: photo before avatar, legal name only without a display name", async () => {
    const m = client({
      data: [
        { id: "a", display_name: "Rev", first_name: "Ada", last_name: "Lo", profile_photo_url: "https://x/p.jpg", avatar_url: "https://x/a.jpg", current_elo: 1500, rated_match_count: 0, status: "active" },
        { id: "b", display_name: null, first_name: "Ada", last_name: "Lo", profile_photo_url: null, avatar_url: null, current_elo: 1500, rated_match_count: 0, status: "pending" },
      ],
      error: null,
    });
    const r = await adminListRankingHidden(m.supabase);
    if (!r.ok) throw new Error("expected ok");
    expect(r.data.map((a) => [a.display_name, a.profile_photo_url, a.status])).toEqual([
      ["Rev", "https://x/p.jpg", "active"],
      ["Ada Lo", null, "pending"],
    ]);
  });

  it.each(["PGRST202", "42883"])("maps a missing RPC (%s) to RPC_MISSING", async (code) => {
    const m = client({ data: null, error: { ...MISSING, code } });
    const r = await adminListRankingHidden(m.supabase);
    if (r.ok) throw new Error("expected error");
    expect(r.error.code).toBe("RPC_MISSING");
  });

  it("maps a not_admin hint to NOT_ADMIN", async () => {
    const m = client({ data: null, error: { code: "P0001", message: "Admin only", details: "", hint: "not_admin" } });
    const r = await adminListRankingHidden(m.supabase);
    if (r.ok) throw new Error("expected error");
    expect(r.error.code).toBe("NOT_ADMIN");
  });
});

describe("adminSetRankingHidden (jits-022u)", () => {
  it.each([true, false])("sends p_athlete_id and p_hidden=%s", async (hidden) => {
    const m = client({ data: null, error: null });
    const r = await adminSetRankingHidden(m.supabase, { athleteId: "a", hidden });
    expect(m.rpc).toHaveBeenCalledWith("admin_set_ranking_hidden", { p_athlete_id: "a", p_hidden: hidden });
    expect(r).toEqual({ ok: true, data: null });
  });

  it("maps athlete_not_found to ATHLETE_NOT_FOUND and invalid_argument to UNKNOWN (never PostgREST text in the UI)", async () => {
    const notFound = client({ data: null, error: { code: "P0001", message: "Athlete not found", details: "", hint: "athlete_not_found" } });
    const r1 = await adminSetRankingHidden(notFound.supabase, { athleteId: "a", hidden: true });
    if (r1.ok) throw new Error("expected error");
    expect(r1.error.code).toBe("ATHLETE_NOT_FOUND");
    const invalid = client({ data: null, error: { code: "P0001", message: "p_hidden is required", details: "", hint: "invalid_argument" } });
    const r2 = await adminSetRankingHidden(invalid.supabase, { athleteId: "a", hidden: true });
    if (r2.ok) throw new Error("expected error");
    expect(r2.error.code).toBe("UNKNOWN");
  });

  it("maps a missing RPC to RPC_MISSING", async () => {
    const m = client({ data: null, error: MISSING });
    const r = await adminSetRankingHidden(m.supabase, { athleteId: "a", hidden: true });
    if (r.ok) throw new Error("expected error");
    expect(r.error.code).toBe("RPC_MISSING");
  });
});
