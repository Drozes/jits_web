import { describe, it, expect, vi } from "vitest";
import { getUploadSettings } from "./upload-settings";

function rpcClient(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as never, rpc };
}

describe("getUploadSettings", () => {
  it("calls get_upload_settings with no args and returns the raw JSON", async () => {
    const body = { stall_timeout_ms: 120000, is_staff: false };
    const { client, rpc } = rpcClient({ data: body, error: null });
    await expect(getUploadSettings(client)).resolves.toEqual({ ok: true, data: body });
    expect(rpc).toHaveBeenCalledWith("get_upload_settings");
  });

  it("maps an RPC error (an older backend without the function) through mapPostgrestError", async () => {
    const { client } = rpcClient({ data: null, error: { code: "PGRST202", message: "not found", details: "", hint: "" } });
    const r = await getUploadSettings(client);
    expect(r.ok).toBe(false);
  });

  it("never throws: a rejecting or throwing client is ok:false", async () => {
    const rejecting = { rpc: vi.fn().mockRejectedValue(new Error("offline")) } as never;
    await expect(getUploadSettings(rejecting)).resolves.toEqual({ ok: false, error: { code: "UNKNOWN", message: "offline" } });
    const throwing = {
      rpc: () => {
        throw new Error("boom");
      },
    } as never;
    expect((await getUploadSettings(throwing)).ok).toBe(false);
    expect((await getUploadSettings({} as never)).ok).toBe(false);
  });

  it("passes a malformed body through untouched (the caller validates)", async () => {
    const { client } = rpcClient({ data: "nope", error: null });
    expect(await getUploadSettings(client)).toEqual({ ok: true, data: "nope" });
  });
});
