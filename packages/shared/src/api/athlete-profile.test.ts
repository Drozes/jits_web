import { describe, expect, it, vi } from "vitest";
import { updateMyAthleteProfile } from "./athlete-profile";
import { ATHLETE_GUARD_SELECT } from "./queries";

function client(result: { data: unknown; error: unknown }) {
  const single = vi.fn().mockResolvedValue(result);
  const select = vi.fn(() => ({ single }));
  const eq = vi.fn(() => ({ select }));
  const update = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ update }));
  return { supabase: { from } as never, from, update, eq, select };
}

describe("updateMyAthleteProfile", () => {
  it("updates only the given fields on the athlete's own row and returns the guard row", async () => {
    const row = { id: "a1", status: "pending", first_name: "Ana" };
    const c = client({ data: row, error: null });
    const res = await updateMyAthleteProfile(c.supabase, "a1", { first_name: "Ana", last_name: "Silva" });
    expect(c.from).toHaveBeenCalledWith("athletes");
    expect(c.update).toHaveBeenCalledWith({ first_name: "Ana", last_name: "Silva" });
    expect(c.eq).toHaveBeenCalledWith("id", "a1");
    expect(c.select).toHaveBeenCalledWith(ATHLETE_GUARD_SELECT);
    expect(res).toEqual({ ok: true, data: row });
  });

  it("maps a Postgrest error to a Result error", async () => {
    const c = client({
      data: null,
      error: { code: "42501", message: "denied", details: "", hint: "", name: "PostgrestError" },
    });
    const res = await updateMyAthleteProfile(c.supabase, "a1", { gender: "M" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("RLS_VIOLATION");
  });
});
