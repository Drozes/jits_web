import { describe, it, expect, vi } from "vitest";
import { removePushDeviceByToken, setPushDeviceTimezone } from "./mutations";

function client(result: { error: unknown }) {
  const eq = vi.fn(() => Promise.resolve(result));
  const del = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ delete: del }));
  return { supabase: { from } as never, from, del, eq };
}

describe("removePushDeviceByToken", () => {
  it("deletes push_subscriptions rows with this token (RLS keeps it to the caller's own)", async () => {
    const { supabase, from, del, eq } = client({ error: null });
    const result = await removePushDeviceByToken(supabase, "ExponentPushToken[x]");
    expect(from).toHaveBeenCalledWith("push_subscriptions");
    expect(del).toHaveBeenCalledTimes(1);
    expect(eq).toHaveBeenCalledWith("token", "ExponentPushToken[x]");
    expect(result).toEqual({ ok: true, data: undefined });
  });

  it("maps an error to a Result", async () => {
    const { supabase } = client({ error: { code: "42501", message: "denied", details: "", hint: "" } });
    const result = await removePushDeviceByToken(supabase, "t");
    expect(result.ok).toBe(false);
  });
});

describe("setPushDeviceTimezone (jits-8pyo, jr_be-1m4s)", () => {
  function tzClient(result: { error: unknown }) {
    const eq2 = vi.fn(() => Promise.resolve(result));
    const eq1 = vi.fn(() => ({ eq: eq2 }));
    const update = vi.fn(() => ({ eq: eq1 }));
    const from = vi.fn(() => ({ update }));
    return { supabase: { from } as never, from, update, eq1, eq2 };
  }

  it("updates only this athlete's row for this token, writing only the zone", async () => {
    const { supabase, from, update, eq1, eq2 } = tzClient({ error: null });
    const res = await setPushDeviceTimezone(supabase, { athleteId: "A1", token: "tok", timezone: "America/Toronto" });
    expect(from).toHaveBeenCalledWith("push_subscriptions");
    expect(update).toHaveBeenCalledWith({ timezone: "America/Toronto" });
    expect(eq1).toHaveBeenCalledWith("athlete_id", "A1");
    expect(eq2).toHaveBeenCalledWith("token", "tok");
    expect(res).toEqual({ ok: true, data: undefined });
  });

  it("an older server without the column returns a failed Result, never throws", async () => {
    const { supabase } = tzClient({ error: { code: "PGRST204", message: "Could not find the 'timezone' column", details: "", hint: "" } });
    const res = await setPushDeviceTimezone(supabase, { athleteId: "A1", token: "tok", timezone: "UTC" });
    expect(res.ok).toBe(false);
  });
});
