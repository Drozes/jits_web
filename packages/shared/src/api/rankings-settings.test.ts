import { describe, it, expect, vi } from "vitest";
import { getRankingsSettings, isRankingsLayout, parseRankingsSettings, RANKINGS_LAYOUTS } from "./rankings-settings";

function rpcClient(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as never, rpc };
}

describe("parseRankingsSettings", () => {
  it.each(RANKINGS_LAYOUTS)("keeps layout %s", (layout) => {
    expect(parseRankingsSettings({ layout })).toEqual({ layout });
  });
  it.each([[{ layout: "d" }], [{ layout: "A" }], [{}], [null], ["b"], [[{ layout: "b" }]], [{ layout: 1 }]])(
    "reads %j as classic",
    (data) => {
      expect(parseRankingsSettings(data)).toEqual({ layout: "classic" });
    },
  );
  it("isRankingsLayout", () => {
    expect(isRankingsLayout("b")).toBe(true);
    expect(isRankingsLayout("z")).toBe(false);
  });
});

describe("getRankingsSettings", () => {
  it("calls get_rankings_settings and returns the layout", async () => {
    const { client, rpc } = rpcClient({ data: { layout: "b" }, error: null });
    expect(await getRankingsSettings(client)).toEqual({ ok: true, data: { layout: "b" } });
    expect(rpc).toHaveBeenCalledWith("get_rankings_settings", {});
  });
  it("reads an unknown layout as classic", async () => {
    const { client } = rpcClient({ data: { layout: "zz" }, error: null });
    expect(await getRankingsSettings(client)).toEqual({ ok: true, data: { layout: "classic" } });
  });
  it("reads a backend without the RPC as classic, ok", async () => {
    const { client } = rpcClient({ data: null, error: { code: "PGRST202", message: "nf", details: "", hint: "" } });
    expect(await getRankingsSettings(client)).toEqual({ ok: true, data: { layout: "classic" } });
  });
  it("returns an error (caller shows classic) on any other failure, never throws", async () => {
    const { client } = rpcClient({ data: null, error: { code: "42501", message: "rls", details: "", hint: "" } });
    const res = await getRankingsSettings(client);
    expect(res.ok).toBe(false);
    const throwing = { rpc: vi.fn().mockRejectedValue(new Error("offline")) } as never;
    expect(await getRankingsSettings(throwing)).toEqual({ ok: false, error: { code: "UNKNOWN", message: "offline" } });
  });
});
