import { describe, it, expect, vi } from "vitest";
import { getAppVersionPolicy } from "./app-version-policy";

function tableClient(result: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { client: { from } as never, from, select, eq };
}

describe("getAppVersionPolicy", () => {
  it("reads the platform's row with the contract's columns", async () => {
    const row = { min_supported_version: "1.0", recommended_version: "1.1", message: null };
    const { client, from, select, eq } = tableClient({ data: row, error: null });
    await expect(getAppVersionPolicy(client, "ios")).resolves.toEqual({ ok: true, data: row });
    expect(from).toHaveBeenCalledWith("app_version_policy");
    expect(select).toHaveBeenCalledWith("min_supported_version,recommended_version,message");
    expect(eq).toHaveBeenCalledWith("platform", "ios");
  });

  it("no row is ok with null data (no gate)", async () => {
    const { client } = tableClient({ data: null, error: null });
    await expect(getAppVersionPolicy(client, "ios")).resolves.toEqual({ ok: true, data: null });
  });

  it("maps a PostgREST error", async () => {
    const { client } = tableClient({ data: null, error: { code: "42P01", message: "missing", details: "", hint: "" } });
    expect((await getAppVersionPolicy(client, "ios")).ok).toBe(false);
  });

  it("never throws: a rejecting or broken client is ok:false", async () => {
    const rejecting = {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.reject(new Error("offline")) }) }) }),
    } as never;
    await expect(getAppVersionPolicy(rejecting, "ios")).resolves.toEqual({
      ok: false,
      error: { code: "UNKNOWN", message: "offline" },
    });
    expect((await getAppVersionPolicy({} as never, "ios")).ok).toBe(false);
  });
});
