import { describe, expect, it, vi } from "vitest";
import {
  ADMIN_GYM_ERROR_MESSAGE,
  adminDetachAthlete,
  adminGetUnlistedGymGroup,
  adminListGymMerges,
  adminListUnlistedGymGroups,
  adminMergeGyms,
  adminPublishGym,
  adminRenameUnlistedGym,
  adminUndoGymMerge,
  getGymCitySuggestions,
  getGymInstagramHandle,
  getMyInviterGym,
  logGymCityUnsupported,
  mapAdminGymError,
  mapGymRpcError,
  previewNewGym,
  searchGyms,
  setMyHomeGym,
} from "./gyms";

function client(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(result);
  return { supabase: { rpc } as never, rpc };
}
const ok = (data: unknown) => client({ data, error: null });
const refused = (hint: string, details = "") =>
  client({ data: null, error: { code: "P0001", message: "refused", details, hint } });
const MISSING = { code: "PGRST202", message: "Could not find the function", details: "", hint: "" };

const GYM = { id: "g1", name: "Ronin BJJ", city_label: "Toronto, ON, Canada", status: "unlisted" };

describe("spec 9.4 error mapping", () => {
  it.each([
    ["gym_name_invalid", "GYM_NAME_INVALID", "Enter a gym name (2 to 80 characters, no links)."],
    ["gym_name_blocked", "GYM_NAME_BLOCKED", "That name isn't allowed. Try the gym's real name."],
    ["city_required", "CITY_REQUIRED", "Pick a city from the list."],
    ["too_many_unlisted_gyms", "TOO_MANY_UNLISTED_GYMS", "You've added 3 gyms already. Pick one of them, or choose Free agent for now."],
    ["rate_limited", "RATE_LIMITED", "Too many new gyms today. Try again tomorrow."],
    ["gym_not_selectable", "GYM_NOT_SELECTABLE", "That gym isn't available. Pick another one."],
    ["invalid_instagram_handle", "INVALID_INSTAGRAM_HANDLE", "That Instagram handle isn't valid."],
    ["gym_changed_retry", "GYM_CHANGED_RETRY", "Couldn't save. Try again."],
    ["not_admin", "ADMIN_GYM_ACTION_FAILED", ADMIN_GYM_ERROR_MESSAGE],
    ["gym_not_public", "ADMIN_GYM_ACTION_FAILED", ADMIN_GYM_ERROR_MESSAGE],
    ["merge_not_found", "ADMIN_GYM_ACTION_FAILED", ADMIN_GYM_ERROR_MESSAGE],
    ["merge_not_current", "ADMIN_GYM_ACTION_FAILED", ADMIN_GYM_ERROR_MESSAGE],
    ["athlete_not_found", "ADMIN_GYM_ACTION_FAILED", ADMIN_GYM_ERROR_MESSAGE],
    ["target_not_public", "ADMIN_GYM_ACTION_FAILED", ADMIN_GYM_ERROR_MESSAGE],
    ["gym_not_unlisted", "ADMIN_GYM_ACTION_FAILED", ADMIN_GYM_ERROR_MESSAGE],
    ["gym_not_found", "ADMIN_GYM_ACTION_FAILED", ADMIN_GYM_ERROR_MESSAGE],
    ["already_undone", "ADMIN_GYM_ACTION_FAILED", ADMIN_GYM_ERROR_MESSAGE],
    ["athlete_not_on_gym", "ADMIN_GYM_ACTION_FAILED", ADMIN_GYM_ERROR_MESSAGE],
  ])("%s -> %s", (hint, code, message) => {
    const e = mapGymRpcError({ code: "P0001", message: "x", details: "", hint, name: "PostgrestError" } as never);
    expect(e).toMatchObject({ code, message, hint });
  });

  it("gym_changed_retry is flagged retryable; others are not", () => {
    expect(mapGymRpcError({ code: "P0001", message: "x", details: "", hint: "gym_changed_retry" } as never).retryable).toBe(true);
    expect(mapGymRpcError({ code: "P0001", message: "x", details: "", hint: "rate_limited" } as never).retryable).toBeUndefined();
  });

  it("admin mapping: every refusal is ADMIN_GYM_ACTION_FAILED with its hint, except gym_exists", () => {
    for (const hint of ["gym_name_invalid", "invalid_arguments", "not_admin", "merge_not_current", "athlete_not_found", "", "whatever"]) {
      const e = mapAdminGymError({ code: "P0001", message: "x", details: "", hint } as never);
      expect(e.code).toBe("ADMIN_GYM_ACTION_FAILED");
      expect(e.message).toBe(ADMIN_GYM_ERROR_MESSAGE);
      expect(e.hint).toBe(hint || undefined);
    }
    expect(mapAdminGymError({ code: "P0001", message: "x", details: "g3", hint: "gym_exists" } as never)).toMatchObject({
      code: "GYM_EXISTS",
      existingGymId: "g3",
    });
    expect(mapAdminGymError(MISSING as never).code).toBe("RPC_MISSING");
  });

  it("gym_exists carries the listed gym id from DETAIL", () => {
    const e = mapGymRpcError({ code: "P0001", message: "x", details: " g9 ", hint: "gym_exists" } as never);
    expect(e).toMatchObject({ code: "GYM_EXISTS", existingGymId: "g9" });
  });

  it("falls back to the shared hint table, then to the PostgREST mapping", () => {
    expect(mapGymRpcError({ code: "P0001", message: "x", details: "", hint: "blocked" } as never).code).toBe("BLOCKED");
    expect(mapGymRpcError({ code: "42501", message: "rls", details: "", hint: "" } as never).code).toBe("RLS_VIOLATION");
    expect(mapGymRpcError({ code: "P0001", message: "odd", details: "", hint: "constructor" } as never)).toMatchObject({
      code: "UNKNOWN",
      hint: "constructor",
    });
  });

  it("a missing RPC is RPC_MISSING", () => {
    expect(mapGymRpcError(MISSING as never).code).toBe("RPC_MISSING");
  });
});

describe("searchGyms", () => {
  it("calls search_gyms and parses rows in server order", async () => {
    const m = ok([
      { id: "a", name: "Ronin BJJ", city: "Toronto", region: "ON", country: "Canada", city_label: "Toronto, ON, Canada", instagram_handle: null, is_listed: true, is_mine: false, tier: "city", score: 0.5 },
      { id: "b", name: "Ronin Grappling", city: "Toronto", region: "ON", country: "Canada", city_label: "Toronto, ON, Canada", instagram_handle: "ronin", is_listed: false, is_mine: true, tier: "weird", score: "0.4" },
      { id: null, name: "bad row" },
    ]);
    const r = await searchGyms(m.supabase, { query: "ronin", city: "Toronto, ON, Canada", limit: 10, listedOnly: false });
    expect(m.rpc).toHaveBeenCalledWith("search_gyms", { p_query: "ronin", p_city: "Toronto, ON, Canada", p_limit: 10, p_listed_only: false });
    if (!r.ok) throw new Error("expected ok");
    expect(r.data.map((x) => x.id)).toEqual(["a", "b"]);
    expect(r.data[1]).toMatchObject({ is_listed: false, is_mine: true, tier: "other", score: 0.4, instagram_handle: "ronin" });
  });

  it("leaves optional arguments to the server defaults", async () => {
    const m = ok([]);
    await searchGyms(m.supabase, { query: "" });
    expect(m.rpc).toHaveBeenCalledWith("search_gyms", { p_query: "", p_city: undefined, p_limit: undefined, p_listed_only: undefined });
  });

  it("maps errors and rejects a non-array payload", async () => {
    const e = await searchGyms(client({ data: null, error: MISSING }).supabase, { query: "x" });
    expect(e).toMatchObject({ ok: false, error: { code: "RPC_MISSING" } });
    const u = await searchGyms(ok({}).supabase, { query: "x" });
    expect(u).toMatchObject({ ok: false, error: { code: "UNKNOWN" } });
  });
});

describe("previewNewGym", () => {
  it("parses listed_exact, join_match, did_you_mean and blocked", async () => {
    const m = ok({
      normalized_name: "ronin bjj",
      core_key: "ronin",
      listed_exact: null,
      join_match: { gym_id: "u1", name: "Ronin BJJ", city_label: "Toronto, ON, Canada", athlete_count: 3 },
      did_you_mean: [{ id: "d1", name: "Ronin Grappling Academy", city: "Toronto", region: "ON", country: "Canada", city_label: "Toronto, ON, Canada", instagram_handle: null, tier: "city", score: 0.36 }],
      blocked: null,
    });
    const r = await previewNewGym(m.supabase, { name: "ronin bjj", cityLabel: "Toronto, ON, Canada" });
    expect(m.rpc).toHaveBeenCalledWith("preview_new_gym", { p_name: "ronin bjj", p_city_label: "Toronto, ON, Canada" });
    if (!r.ok) throw new Error("expected ok");
    expect(r.data.join_match).toEqual({ gym_id: "u1", name: "Ronin BJJ", city_label: "Toronto, ON, Canada", athlete_count: 3 });
    expect(r.data.did_you_mean[0]).toMatchObject({ id: "d1", tier: "city", score: 0.36 });
    expect(r.data.blocked).toBeNull();
  });

  it("passes a blank label for no city and keeps a known blocked hint", async () => {
    const m = ok({ normalized_name: "x", core_key: "x", listed_exact: { id: "l1", name: "X" }, join_match: null, did_you_mean: [], blocked: "city_required" });
    const r = await previewNewGym(m.supabase, { name: "X", cityLabel: null });
    expect(m.rpc).toHaveBeenCalledWith("preview_new_gym", { p_name: "X", p_city_label: "" });
    expect(r).toMatchObject({ ok: true, data: { blocked: "city_required", listed_exact: { id: "l1", name: "X" } } });
  });

  it("maps an error", async () => {
    const r = await previewNewGym(refused("not_authorized").supabase, { name: "x", cityLabel: "" });
    expect(r).toMatchObject({ ok: false, error: { code: "NOT_AUTHORIZED" } });
  });
});

describe("setMyHomeGym (pending B4)", () => {
  it("free agent", async () => {
    const m = ok({ outcome: "free_agent", gym: null });
    const r = await setMyHomeGym(m.supabase, { mode: "free_agent" });
    expect(m.rpc).toHaveBeenCalledWith("set_my_home_gym", { p_mode: "free_agent" });
    expect(r).toEqual({ ok: true, data: { outcome: "free_agent", gym: null } });
  });

  it("existing with a staff claim", async () => {
    const m = ok({ outcome: "set", gym: { ...GYM, status: "active" } });
    const r = await setMyHomeGym(m.supabase, { mode: "existing", gymId: "g1", staffClaim: true });
    expect(m.rpc).toHaveBeenCalledWith("set_my_home_gym", { p_mode: "existing", p_gym_id: "g1", p_staff_claim: true });
    expect(r).toMatchObject({ ok: true, data: { outcome: "set", gym: { id: "g1", status: "active" } } });
  });

  it("new, joined", async () => {
    const m = ok({ outcome: "joined", gym: GYM });
    const r = await setMyHomeGym(m.supabase, { mode: "new", name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada", instagram: "ronin" });
    expect(m.rpc).toHaveBeenCalledWith("set_my_home_gym", {
      p_mode: "new",
      p_name: "Ronin BJJ",
      p_city_label: "Toronto, ON, Canada",
      p_instagram: "ronin",
    });
    expect(r).toMatchObject({ ok: true, data: { outcome: "joined", gym: { status: "unlisted" } } });
  });

  it("gym_exists refusal carries the id; unknown outcome is UNKNOWN", async () => {
    const e = await setMyHomeGym(refused("gym_exists", "g7").supabase, { mode: "new", name: "a", cityLabel: "b" });
    expect(e).toMatchObject({ ok: false, error: { code: "GYM_EXISTS", existingGymId: "g7" } });
    const u = await setMyHomeGym(ok({ outcome: "nope" }).supabase, { mode: "free_agent" });
    expect(u).toMatchObject({ ok: false, error: { code: "UNKNOWN" } });
  });
});

describe("setMyHomeGym gym_changed_retry", () => {
  const RETRY = { data: null, error: { code: "P0001", message: "changed", details: "", hint: "gym_changed_retry" } };
  const args = { mode: "new" as const, name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada" };
  it("repeats the call once and returns the repeat's result", async () => {
    const rpc = vi.fn().mockResolvedValueOnce(RETRY).mockResolvedValueOnce({ data: { outcome: "joined", gym: GYM }, error: null });
    const r = await setMyHomeGym({ rpc } as never, args);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
    expect(r).toMatchObject({ ok: true, data: { outcome: "joined" } });
  });
  it("surfaces GYM_CHANGED_RETRY (retryable) when the repeat fails the same way", async () => {
    const rpc = vi.fn().mockResolvedValue(RETRY);
    const r = await setMyHomeGym({ rpc } as never, args);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(r).toMatchObject({ ok: false, error: { code: "GYM_CHANGED_RETRY", retryable: true, message: "Couldn't save. Try again." } });
  });
  it("does not repeat other refusals", async () => {
    const m = refused("rate_limited");
    await setMyHomeGym(m.supabase, args);
    expect(m.rpc).toHaveBeenCalledTimes(1);
  });
});

describe("getMyInviterGym and logGymCityUnsupported (pending B4)", () => {
  it("returns the inviter's gym, or null", async () => {
    const m = ok({ inviter_athlete_id: "i1", inviter_first_name: "Jordan", gym: GYM });
    const r = await getMyInviterGym(m.supabase);
    expect(m.rpc).toHaveBeenCalledWith("get_my_inviter_gym", {});
    expect(r).toEqual({ ok: true, data: { inviter_athlete_id: "i1", inviter_first_name: "Jordan", gym: GYM } });
    expect(await getMyInviterGym(ok(null).supabase)).toEqual({ ok: true, data: null });
    expect(await getMyInviterGym(ok({ inviter_athlete_id: "i1" }).supabase)).toMatchObject({ ok: false, error: { code: "UNKNOWN" } });
    expect(await getMyInviterGym(client({ data: null, error: MISSING }).supabase)).toMatchObject({ ok: false, error: { code: "RPC_MISSING" } });
  });

  it("logs the city (and the gym name when given)", async () => {
    const m = ok(null);
    expect(await logGymCityUnsupported(m.supabase, { cityText: "Paris", gymName: "Ronin" })).toEqual({ ok: true, data: null });
    expect(m.rpc).toHaveBeenCalledWith("log_gym_city_unsupported", { p_city_text: "Paris", p_gym_name: "Ronin" });
    const m2 = ok(null);
    await logGymCityUnsupported(m2.supabase, { cityText: "Paris" });
    expect(m2.rpc).toHaveBeenCalledWith("log_gym_city_unsupported", { p_city_text: "Paris" });
    expect(await logGymCityUnsupported(refused("rate_limited").supabase, { cityText: "x" })).toMatchObject({ ok: false, error: { code: "RATE_LIMITED" } });
  });
});

describe("getGymCitySuggestions (jits-n1f3)", () => {
  it("calls gym_city_suggestions with the limit (default 20) and keeps server order", async () => {
    const m = ok([
      { city_label: "Toronto, ON, Canada", city: "Toronto", region: "ON", country: "Canada", gym_count: 12 },
      { city_label: " Austin, TX, USA ", city: "Austin", region: "TX", country: "USA", gym_count: "3" },
    ]);
    const r = await getGymCitySuggestions(m.supabase);
    expect(m.rpc).toHaveBeenCalledWith("gym_city_suggestions", { p_limit: 20 });
    expect(r).toEqual({
      ok: true,
      data: [
        { city_label: "Toronto, ON, Canada", city: "Toronto", region: "ON", country: "Canada", gym_count: 12 },
        { city_label: "Austin, TX, USA", city: "Austin", region: "TX", country: "USA", gym_count: 3 },
      ],
    });
    const m2 = ok([]);
    await getGymCitySuggestions(m2.supabase, 5);
    expect(m2.rpc).toHaveBeenCalledWith("gym_city_suggestions", { p_limit: 5 });
  });

  it("drops rows without a label, and maps a missing function or bad payload to an error", async () => {
    const r = await getGymCitySuggestions(ok([{ city_label: "" }, { city: "X" }, "junk", { city_label: "Lyon, ARA, France" }]).supabase);
    expect(r).toEqual({ ok: true, data: [{ city_label: "Lyon, ARA, France", city: null, region: null, country: null, gym_count: 0 }] });
    expect(await getGymCitySuggestions(client({ data: null, error: MISSING }).supabase)).toMatchObject({ ok: false, error: { code: "RPC_MISSING" } });
    expect(await getGymCitySuggestions(ok({ not: "a list" }).supabase)).toMatchObject({ ok: false, error: { code: "UNKNOWN" } });
  });
});

describe("admin queue (pending B6, contract 7aa8212)", () => {
  const GROUP = {
    group_id: "u1",
    entries: [
      { gym_id: "u1", name: "Ronin BJJ", city_label: "Toronto, ON, Canada", instagram_handle: "roninbjj", athlete_count: 3, waiting_days: 2, created_at: "2026-12-08T00:00:00Z", staff_claim: { id: "a1", display_name: "Kai" } },
      { gym_id: "u2", name: "Ronin", city_label: "Etobicoke, ON, Canada", instagram_handle: null, athlete_count: 1, waiting_days: 0, created_at: "2026-12-10T00:00:00Z", staff_claim: null },
    ],
    athlete_count: 4,
    entry_count: 2,
    waiting_days: 2,
    has_staff_claim: true,
    city_label: "Toronto, ON, Canada",
    likely_match: { gym_id: "l1", name: "Ronin Grappling Academy", city_label: "Toronto, ON, Canada", similarity: 0.62, same_city: true },
  };

  it("adminListUnlistedGymGroups keeps every field J7 needs", async () => {
    const m = ok([GROUP, { nope: 1 }]);
    const r = await adminListUnlistedGymGroups(m.supabase, { limit: 50 });
    expect(m.rpc).toHaveBeenCalledWith("admin_list_unlisted_gym_groups", { p_limit: 50 });
    if (!r.ok) throw new Error("expected ok");
    expect(r.data).toHaveLength(1);
    expect(r.data[0].entries[0]).toEqual(GROUP.entries[0]);
    expect(r.data[0].entries[1]).toEqual(GROUP.entries[1]);
    expect(r.data[0].likely_match).toEqual(GROUP.likely_match);
    expect(await adminListUnlistedGymGroups(refused("not_admin").supabase)).toMatchObject({ ok: false, error: { code: "ADMIN_GYM_ACTION_FAILED", hint: "not_admin" } });
  });

  it("adminGetUnlistedGymGroup", async () => {
    const withAthletes = { ...GROUP, entries: [{ ...GROUP.entries[0], athletes: [{ id: "a1", display_name: "Kai", status: "pending" }] }] };
    const m = ok(withAthletes);
    const r = await adminGetUnlistedGymGroup(m.supabase, "u1");
    expect(m.rpc).toHaveBeenCalledWith("admin_get_unlisted_gym_group", { p_gym_id: "u1" });
    expect(r).toMatchObject({ ok: true, data: { entries: [{ athletes: [{ id: "a1", status: "pending" }] }] } });
    expect(await adminGetUnlistedGymGroup(refused("gym_not_unlisted").supabase, "u1")).toMatchObject({
      ok: false,
      error: { code: "ADMIN_GYM_ACTION_FAILED", hint: "gym_not_unlisted" },
    });
  });

  it("adminPublishGym passes grantManager and keeps every result field", async () => {
    const out = { gym_id: "u1", merged_gym_ids: ["u2"], merge_log_ids: [7], athletes_notified: 4, staff_claim_athlete_id: "a1", manager_granted: true, already_published: false };
    const m = ok(out);
    const r = await adminPublishGym(m.supabase, { gymId: "u1", name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada", mergeEntryIds: ["u2"], instagram: "ronin", grantManager: true });
    expect(m.rpc).toHaveBeenCalledWith("admin_publish_gym", {
      p_gym_id: "u1",
      p_name: "Ronin BJJ",
      p_city_label: "Toronto, ON, Canada",
      p_merge_entry_ids: ["u2"],
      p_instagram: "ronin",
      p_grant_manager: true,
    });
    expect(r).toEqual({ ok: true, data: out });
    const m2 = ok({ gym_id: "u1", already_published: true });
    const r2 = await adminPublishGym(m2.supabase, { gymId: "u1", name: "R", cityLabel: "c" });
    expect(m2.rpc).toHaveBeenCalledWith("admin_publish_gym", { p_gym_id: "u1", p_name: "R", p_city_label: "c", p_merge_entry_ids: [] });
    expect(r2).toMatchObject({ ok: true, data: { already_published: true, manager_granted: false } });
    expect(await adminPublishGym(ok({}).supabase, { gymId: "u1", name: "R", cityLabel: "c" })).toMatchObject({ ok: false, error: { code: "UNKNOWN" } });
    expect(await adminPublishGym(refused("gym_exists", "l9").supabase, { gymId: "u1", name: "R", cityLabel: "c" })).toMatchObject({
      ok: false,
      error: { code: "GYM_EXISTS", existingGymId: "l9" },
    });
    expect(await adminPublishGym(refused("gym_name_blocked").supabase, { gymId: "u1", name: "R", cityLabel: "c" })).toMatchObject({
      ok: false,
      error: { code: "ADMIN_GYM_ACTION_FAILED", hint: "gym_name_blocked" },
    });
  });

  it("adminMergeGyms", async () => {
    const m = ok({ target_gym_id: "l1", merged_gym_ids: ["u1", "u2"], athletes_moved: 4, merge_log_ids: [7, "8"], athletes_notified: 3 });
    const r = await adminMergeGyms(m.supabase, { entryIds: ["u1", "u2"], targetGymId: "l1" });
    expect(m.rpc).toHaveBeenCalledWith("admin_merge_gyms", { p_entry_ids: ["u1", "u2"], p_target_gym_id: "l1" });
    expect(r).toEqual({ ok: true, data: { target_gym_id: "l1", merged_gym_ids: ["u1", "u2"], athletes_moved: 4, merge_log_ids: [7, 8], athletes_notified: 3 } });
    expect(await adminMergeGyms(refused("target_not_public").supabase, { entryIds: [], targetGymId: "x" })).toMatchObject({
      ok: false,
      error: { code: "ADMIN_GYM_ACTION_FAILED", hint: "target_not_public" },
    });
  });

  it("adminRenameUnlistedGym returns the renamed entry", async () => {
    const out = { gym_id: "u1", name: "Ronin BJJ", city_label: "Toronto, ON, Canada", status: "unlisted", normalized_name: "ronin bjj", core_key: "ronin" };
    const m = ok(out);
    expect(await adminRenameUnlistedGym(m.supabase, { gymId: "u1", name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada" })).toEqual({ ok: true, data: out });
    expect(m.rpc).toHaveBeenCalledWith("admin_rename_unlisted_gym", { p_gym_id: "u1", p_name: "Ronin BJJ", p_city_label: "Toronto, ON, Canada" });
    expect(await adminRenameUnlistedGym(refused("gym_name_invalid").supabase, { gymId: "u1", name: "" })).toMatchObject({
      ok: false,
      error: { code: "ADMIN_GYM_ACTION_FAILED", hint: "gym_name_invalid" },
    });
  });

  it("adminListGymMerges reads B6's 13 columns (merge_log_id, not id)", async () => {
    const row = {
      merge_log_id: 7,
      merged_gym_id: "u1",
      merged_gym_name: "Ronin",
      merged_city_label: "Etobicoke, ON, Canada",
      target_gym_id: "l1",
      target_gym_name: "Ronin GA",
      via: "publish",
      athlete_count: 2,
      actor_athlete_id: "ad",
      actor_display_name: "Admin",
      created_at: "2026-12-10T00:00:00Z",
      undone_at: null,
      can_undo: true,
    };
    const m = ok([row, { id: 8, merged_gym_id: "u2", target_gym_id: "l1" }]);
    const r = await adminListGymMerges(m.supabase, { limit: 5 });
    expect(m.rpc).toHaveBeenCalledWith("admin_list_gym_merges", { p_limit: 5 });
    expect(r).toEqual({ ok: true, data: [row] });
  });

  it("adminUndoGymMerge returns the undo result", async () => {
    const out = { merge_log_id: 7, gym_id: "u1", target_gym_id: "l1", status: "unlisted", athletes_moved_back: 2 };
    const m = ok(out);
    expect(await adminUndoGymMerge(m.supabase, 7)).toEqual({
      ok: true,
      data: { ...out, cleared_staff_claim_athlete_id: null, claimant_manager_kept: false },
    });
    const kept = { ...out, cleared_staff_claim_athlete_id: "a9", claimant_manager_kept: true };
    expect(await adminUndoGymMerge(ok(kept).supabase, 7)).toEqual({ ok: true, data: kept });
    expect(m.rpc).toHaveBeenCalledWith("admin_undo_gym_merge", { p_merge_log_id: 7 });
    for (const hint of ["already_undone", "merge_not_found", "merge_not_current"]) {
      expect(await adminUndoGymMerge(refused(hint).supabase, 7)).toMatchObject({ ok: false, error: { code: "ADMIN_GYM_ACTION_FAILED", hint } });
    }
  });

  it("adminDetachAthlete returns already_detached", async () => {
    const m = ok({ athlete_id: "a1", gym_id: "u1", already_detached: true });
    expect(await adminDetachAthlete(m.supabase, { gymId: "u1", athleteId: "a1" })).toEqual({
      ok: true,
      data: { athlete_id: "a1", gym_id: "u1", already_detached: true },
    });
    expect(m.rpc).toHaveBeenCalledWith("admin_detach_athlete", { p_gym_id: "u1", p_athlete_id: "a1" });
    for (const hint of ["athlete_not_on_gym", "athlete_not_found", "gym_not_unlisted"]) {
      expect(await adminDetachAthlete(refused(hint).supabase, { gymId: "u1", athleteId: "a1" })).toMatchObject({
        ok: false,
        error: { code: "ADMIN_GYM_ACTION_FAILED", hint },
      });
    }
  });
});

describe("getGymInstagramHandle (jits-jtqh)", () => {
  function table(result: { data: unknown; error: unknown } | "throw") {
    const calls: [string, unknown[]][] = [];
    const builder: Record<string, unknown> = {};
    for (const m of ["select", "eq"]) {
      builder[m] = (...a: unknown[]) => {
        calls.push([m, a]);
        return builder;
      };
    }
    builder.maybeSingle = () => (result === "throw" ? Promise.reject(new Error("net")) : Promise.resolve(result));
    const from = vi.fn(() => builder);
    return { supabase: { from } as never, from, calls };
  }

  it("reads one gym's handle by id (a single-row read, never a list)", async () => {
    const t = table({ data: { instagram_handle: "lotus.club" }, error: null });
    expect(await getGymInstagramHandle(t.supabase, "u7")).toBe("lotus.club");
    expect(t.from).toHaveBeenCalledWith("gyms");
    expect(t.calls).toEqual([
      ["select", ["instagram_handle"]],
      ["eq", ["id", "u7"]],
    ]);
  });

  it("is null without a handle, without a row, on an error or a throw", async () => {
    expect(await getGymInstagramHandle(table({ data: { instagram_handle: null }, error: null }).supabase, "g")).toBeNull();
    expect(await getGymInstagramHandle(table({ data: null, error: null }).supabase, "g")).toBeNull();
    expect(await getGymInstagramHandle(table({ data: null, error: { code: "PGRST000", message: "x" } }).supabase, "g")).toBeNull();
    expect(await getGymInstagramHandle(table("throw").supabase, "g")).toBeNull();
  });
});
