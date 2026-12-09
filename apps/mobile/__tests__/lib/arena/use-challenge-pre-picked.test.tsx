/**
 * Whether the challenger pre-picked (P-TKS-02 frame 5): read once per
 * challenge id, only while enabled, a failure reads as no pick.
 *
 * Source: apps/mobile/lib/arena/use-challenge-pre-picked.ts
 */
import { act, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
const mockPicks = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  getChallengeTimekeeperPicks: (...a: unknown[]) => mockPicks(...a),
}));

import { __resetChallengePrePickedForTests, useChallengePrePicked } from "@/lib/arena/use-challenge-pre-picked";

async function flush() {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

beforeEach(() => {
  __resetChallengePrePickedForTests();
  mockPicks.mockReset();
});

it("disabled (the flag off or unknown): no read, null", async () => {
  const h = renderHook(() => useChallengePrePicked("ch-1", false));
  await flush();
  expect(mockPicks).not.toHaveBeenCalled();
  expect(h.result.current).toBeNull();
});

it.each([
  ["a pick", { ok: true, data: [{ position: 1, athleteId: "x", displayName: "X" }] }, true],
  ["no pick", { ok: true, data: [] }, false],
  ["a refused read", { ok: false, error: { code: "RLS_VIOLATION", message: "" } }, false],
])("%s reads %s", async (_l, reply, expected) => {
  mockPicks.mockResolvedValue(reply);
  const h = renderHook(() => useChallengePrePicked("ch-1", true));
  expect(h.result.current).toBeNull();
  await flush();
  expect(h.result.current).toBe(expected);
});

it("a thrown read reads as no pick", async () => {
  mockPicks.mockRejectedValue(new Error("network"));
  const h = renderHook(() => useChallengePrePicked("ch-1", true));
  await flush();
  expect(h.result.current).toBe(false);
});

it("a found pick is read once per challenge id, across remounts (Later and reopen keep the line)", async () => {
  mockPicks.mockResolvedValue({ ok: true, data: [{ position: 1, athleteId: "tk-1", displayName: "Jorge Cruz" }] });
  const a = renderHook(() => useChallengePrePicked("ch-1", true));
  await flush();
  a.unmount();
  const b = renderHook(() => useChallengePrePicked("ch-1", true));
  await flush();
  expect(b.result.current).toBe(true);
  expect(mockPicks).toHaveBeenCalledTimes(1);
  expect(mockPicks).toHaveBeenCalledWith({ tag: "client" }, "ch-1");
});

it("'no pick' is read again on the next present: a pick made after the prompt opened shows on reopen (review m-4)", async () => {
  mockPicks.mockResolvedValueOnce({ ok: true, data: [] });
  const a = renderHook(() => useChallengePrePicked("ch-1", true));
  await flush();
  expect(a.result.current).toBe(false);
  a.unmount();
  mockPicks.mockResolvedValueOnce({ ok: true, data: [{ position: 1, athleteId: "tk-1", displayName: "Jorge Cruz" }] });
  const b = renderHook(() => useChallengePrePicked("ch-1", true));
  expect(b.result.current).toBeNull();
  await flush();
  expect(b.result.current).toBe(true);
  expect(mockPicks).toHaveBeenCalledTimes(2);
});

it("the same mounted prompt re-reads 'no pick' when it is presented again after a Later (review m-4)", async () => {
  mockPicks.mockResolvedValueOnce({ ok: true, data: [] });
  const h = renderHook(({ id }: { id: string | null }) => useChallengePrePicked(id, true), { initialProps: { id: "ch-1" as string | null } });
  await flush();
  expect(h.result.current).toBe(false);
  h.rerender({ id: null });
  mockPicks.mockResolvedValueOnce({ ok: true, data: [{ position: 1, athleteId: "tk-1", displayName: "Jorge Cruz" }] });
  h.rerender({ id: "ch-1" });
  await flush();
  expect(h.result.current).toBe(true);
  expect(mockPicks).toHaveBeenCalledTimes(2);
});
