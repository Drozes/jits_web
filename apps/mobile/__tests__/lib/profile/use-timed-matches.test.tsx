/**
 * `useTimedMatches` (B-46, PM-TKS-11 item 2, acceptance F07.x-b): the signed-in
 * athlete's own "Timed N matches" count from `getMyTimekeepingStats`. Null
 * (the row hides) while unread, at 0, and on any failed or thrown read (a
 * backend without the RPC: quietly nothing); re-read on every match exit.
 *
 * Source: apps/mobile/lib/profile/use-timed-matches.ts
 */
import { act, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "app-client" } }));
let mockExits = 0;
jest.mock("@/lib/arena/arena-store", () => ({ useMatchExitCount: () => mockExits }));
const mockStats = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  getMyTimekeepingStats: (...a: unknown[]) => mockStats(...a),
}));

import { useTimedMatches } from "@/lib/profile/use-timed-matches";

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockExits = 0;
});

describe("useTimedMatches", () => {
  it.each([
    ["a positive count", { ok: true, data: { timedMatches: 5 } }, 5],
    ["one match", { ok: true, data: { timedMatches: 1 } }, 1],
    ["zero (hidden at 0)", { ok: true, data: { timedMatches: 0 } }, null],
    ["RPC_MISSING (an older backend)", { ok: false, error: { code: "RPC_MISSING", message: "x" } }, null],
    ["UNKNOWN", { ok: false, error: { code: "UNKNOWN", message: "x" } }, null],
    ["RLS_VIOLATION", { ok: false, error: { code: "RLS_VIOLATION", message: "x" } }, null],
  ])("%s", async (_name, res, expected) => {
    mockStats.mockResolvedValue(res);
    const { result } = renderHook(() => useTimedMatches());
    await settle();
    expect(mockStats).toHaveBeenCalledWith({ tag: "app-client" });
    expect(result.current).toBe(expected);
  });

  it("null while unread", async () => {
    mockStats.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useTimedMatches());
    await settle();
    expect(result.current).toBeNull();
  });

  it("a thrown read fails quietly to null", async () => {
    mockStats.mockRejectedValue(new Error("network"));
    const { result } = renderHook(() => useTimedMatches());
    await settle();
    expect(result.current).toBeNull();
  });

  it("re-reads on a match exit, and a failed re-read hides the row", async () => {
    mockStats.mockResolvedValue({ ok: true, data: { timedMatches: 4 } });
    const { result, rerender } = renderHook(() => useTimedMatches());
    await settle();
    expect(result.current).toBe(4);

    mockStats.mockResolvedValue({ ok: true, data: { timedMatches: 5 } });
    mockExits = 1;
    rerender({});
    await settle();
    expect(mockStats).toHaveBeenCalledTimes(2);
    expect(result.current).toBe(5);

    mockStats.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    mockExits = 2;
    rerender({});
    await settle();
    expect(result.current).toBeNull();
  });

  it("negative: no re-read without a match exit", async () => {
    mockStats.mockResolvedValue({ ok: true, data: { timedMatches: 2 } });
    const { rerender } = renderHook(() => useTimedMatches());
    await settle();
    rerender({});
    await settle();
    expect(mockStats).toHaveBeenCalledTimes(1);
  });

  it("an older read that lands after unmount writes nothing", async () => {
    let resolve: (v: unknown) => void = () => {};
    mockStats.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result, unmount } = renderHook(() => useTimedMatches());
    unmount();
    await act(async () => {
      resolve({ ok: true, data: { timedMatches: 9 } });
      await Promise.resolve();
    });
    expect(result.current).toBeNull();
  });
});
