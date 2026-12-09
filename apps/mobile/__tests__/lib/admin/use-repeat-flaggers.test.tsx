/**
 * `useRepeatFlaggers` (B-42, acceptance R4-03): the admin list of repeat
 * flaggers, read through `adminListRepeatFlaggers(supabase, 7)`. Each outcome
 * maps by `error.code` only (M-R4: never a DomainError's text).
 *
 * Source: apps/mobile/lib/admin/use-repeat-flaggers.ts
 */
import { act, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "app-client" } }));
const mockList = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  adminListRepeatFlaggers: (...a: unknown[]) => mockList(...a),
}));

import { REPEAT_FLAGGERS_DAYS, useRepeatFlaggers } from "@/lib/admin/use-repeat-flaggers";
import { REPEAT_FLAGGERS_COPY as C } from "@/lib/admin/repeat-flaggers-copy";

const ROW = { athleteId: "a-1", displayName: "Kai Reyes", cancels: 2, lastCancelAt: "2026-12-04T10:00:00Z", limitedUntil: null };

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => jest.clearAllMocks());

describe("useRepeatFlaggers", () => {
  it.each([
    ["rows", { ok: true, data: [ROW] }, { rows: [ROW], error: null, notAdmin: false }],
    ["empty", { ok: true, data: [] }, { rows: [], error: null, notAdmin: false }],
    ["NOT_ADMIN", { ok: false, error: { code: "NOT_ADMIN", message: "raw not admin" } }, { rows: [], error: C.loadFailed, notAdmin: true }],
    ["RPC_MISSING", { ok: false, error: { code: "RPC_MISSING", message: "Could not find the function" } }, { rows: [], error: C.outdated, notAdmin: false }],
    ["UNKNOWN", { ok: false, error: { code: "UNKNOWN", message: "relation does not exist" } }, { rows: [], error: C.loadFailed, notAdmin: false }],
    ["RLS_VIOLATION", { ok: false, error: { code: "RLS_VIOLATION", message: "permission denied" } }, { rows: [], error: C.loadFailed, notAdmin: false }],
  ])("%s", async (_name, res, expected) => {
    mockList.mockResolvedValue(res);
    const { result } = renderHook(() => useRepeatFlaggers(true));
    await settle();
    expect(mockList).toHaveBeenCalledWith({ tag: "app-client" }, REPEAT_FLAGGERS_DAYS);
    expect(REPEAT_FLAGGERS_DAYS).toBe(7);
    expect(result.current).toMatchObject({ ...expected, isLoading: false });
    // Never the server's own text.
    if (!res.ok) expect(result.current.error).not.toBe((res as { error: { message: string } }).error.message);
  });

  it("a network error (thrown read) is the plain load-failed line", async () => {
    mockList.mockRejectedValue(new Error("Network request failed"));
    const { result } = renderHook(() => useRepeatFlaggers(true));
    await settle();
    expect(result.current).toMatchObject({ rows: [], error: C.loadFailed, notAdmin: false, isLoading: false });
  });

  it("negative: not enabled (no admin yet) reads nothing", async () => {
    const { result } = renderHook(() => useRepeatFlaggers(false));
    await settle();
    expect(mockList).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });

  it("reload reads again and clears the error", async () => {
    mockList.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const { result } = renderHook(() => useRepeatFlaggers(true));
    await settle();
    expect(result.current.error).toBe(C.loadFailed);
    mockList.mockResolvedValueOnce({ ok: true, data: [ROW] });
    await act(async () => {
      result.current.reload();
    });
    await settle();
    expect(mockList).toHaveBeenCalledTimes(2);
    expect(result.current).toMatchObject({ rows: [ROW], error: null });
  });
});
