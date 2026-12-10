/**
 * `useListedGymSearch` (jits-6mk1.7, spec 5.5 item 5): debounced
 * `search_gyms` with `listedOnly`, listed rows only, short queries skipped,
 * and only the newest answer kept.
 */
import { act, renderHook } from "@testing-library/react-native";

const mockSearch = jest.fn();
jest.mock("@jits/shared/api/gyms", () => ({ searchGyms: (...a: unknown[]) => mockSearch(...a) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));

import { LISTED_SEARCH_DEBOUNCE_MS, useListedGymSearch } from "@/lib/admin/use-listed-gym-search";

const row = (id: string, listed = true) => ({ id, name: id, is_listed: listed });

beforeEach(() => {
  jest.useFakeTimers();
  mockSearch.mockReset();
});
afterEach(() => jest.useRealTimers());

async function flush() {
  await act(async () => {
    jest.advanceTimersByTime(LISTED_SEARCH_DEBOUNCE_MS);
    for (let i = 0; i < 4; i++) await Promise.resolve();
  });
}

it("debounces and searches listed gyms around the group's city", async () => {
  mockSearch.mockResolvedValue({ ok: true, data: [row("l1"), row("mine", false)] });
  const hook = renderHook(({ q }: { q: string }) => useListedGymSearch(q, "Toronto, ON, Canada"), { initialProps: { q: "ro" } });
  hook.rerender({ q: "ron" });
  await flush();
  expect(mockSearch).toHaveBeenCalledTimes(1);
  expect(mockSearch).toHaveBeenCalledWith({ tag: "client" }, { query: "ron", city: "Toronto, ON, Canada", listedOnly: true, limit: 20 });
  expect(hook.result.current.results.map((r) => r.id)).toEqual(["l1"]);
  expect(hook.result.current.loading).toBe(false);
});

it("skips queries under 2 characters", async () => {
  const hook = renderHook(() => useListedGymSearch(" r ", null));
  await flush();
  expect(mockSearch).not.toHaveBeenCalled();
  expect(hook.result.current.results).toEqual([]);
});

it("a failed search sets failed", async () => {
  mockSearch.mockResolvedValue({ ok: false, error: { code: "UNKNOWN" } });
  const hook = renderHook(() => useListedGymSearch("ronin", null));
  await flush();
  expect(hook.result.current.failed).toBe(true);
});

it("drops a stale answer when the query changed", async () => {
  let resolveOld: (v: unknown) => void = () => {};
  mockSearch.mockReturnValueOnce(new Promise((r) => (resolveOld = r))).mockResolvedValueOnce({ ok: true, data: [row("new")] });
  const hook = renderHook(({ q }: { q: string }) => useListedGymSearch(q, null), { initialProps: { q: "old" } });
  await flush();
  hook.rerender({ q: "new" });
  await flush();
  await act(async () => {
    resolveOld({ ok: true, data: [row("old")] });
  });
  expect(hook.result.current.results.map((r) => r.id)).toEqual(["new"]);
});
