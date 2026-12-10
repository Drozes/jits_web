/**
 * jits-6mk1.3 (J3 review): a preview_new_gym request that never returns must
 * not leave "Use {name}" disabled: after NEW_GYM_PREVIEW_TIMEOUT_MS it counts
 * as failed, and a late reply for that input is ignored.
 */
import { act, renderHook } from "@testing-library/react-native";

type Rpc = { data: unknown; error: unknown };
let mockReplies: Array<{ promise: Promise<Rpc>; resolve: (v: Rpc) => void }> = [];
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    rpc: () => {
      let resolve!: (v: Rpc) => void;
      const promise = new Promise<Rpc>((r) => {
        resolve = r;
      });
      mockReplies.push({ promise, resolve });
      return promise;
    },
  },
}));

import {
  NEW_GYM_PREVIEW_DEBOUNCE_MS,
  NEW_GYM_PREVIEW_TIMEOUT_MS,
  useNewGymPreview,
} from "@/lib/profile-setup/use-new-gym-preview";

const CITY = "Toronto, ON, Canada";
const PREVIEW = {
  normalized_name: "ronin bjj",
  core_key: "ronin",
  listed_exact: null,
  join_match: { gym_id: "u1", name: "Ronin BJJ", city_label: CITY, athlete_count: 2 },
  did_you_mean: [],
  blocked: null,
};

beforeEach(() => {
  jest.useFakeTimers();
  mockReplies = [];
});
afterEach(() => {
  jest.useRealTimers();
});

const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
    await Promise.resolve();
  });

it("treats no reply within the timeout as a failed preview, and ignores a late reply", async () => {
  const { result } = renderHook(() => useNewGymPreview("Ronin BJJ", CITY));
  expect(result.current).toEqual({ preview: null, loading: true, failed: false });
  await advance(NEW_GYM_PREVIEW_DEBOUNCE_MS);
  expect(mockReplies).toHaveLength(1);
  await advance(NEW_GYM_PREVIEW_TIMEOUT_MS - 1);
  expect(result.current.loading).toBe(true);
  await advance(1);
  expect(result.current).toEqual({ preview: null, loading: false, failed: true });

  await act(async () => {
    mockReplies[0].resolve({ data: PREVIEW, error: null });
    await Promise.resolve();
  });
  expect(result.current).toEqual({ preview: null, loading: false, failed: true });
});

it("a reply inside the timeout settles normally and the timer never fires after it", async () => {
  const { result } = renderHook(() => useNewGymPreview("Ronin BJJ", CITY));
  await advance(NEW_GYM_PREVIEW_DEBOUNCE_MS);
  await act(async () => {
    mockReplies[0].resolve({ data: PREVIEW, error: null });
    await Promise.resolve();
  });
  expect(result.current.loading).toBe(false);
  expect(result.current.failed).toBe(false);
  expect(result.current.preview?.join_match?.name).toBe("Ronin BJJ");
  await advance(NEW_GYM_PREVIEW_TIMEOUT_MS);
  expect(result.current.failed).toBe(false);
  expect(result.current.preview?.join_match?.name).toBe("Ronin BJJ");
});

it("a new name restarts the clock: the old request's timeout does not fail the new input", async () => {
  const { result, rerender } = renderHook(({ name }: { name: string }) => useNewGymPreview(name, CITY), {
    initialProps: { name: "Ronin BJJ" },
  });
  await advance(NEW_GYM_PREVIEW_DEBOUNCE_MS + NEW_GYM_PREVIEW_TIMEOUT_MS - 100);
  rerender({ name: "Ronin BJJ Downtown" });
  await advance(200);
  expect(result.current.loading).toBe(true);
  expect(result.current.failed).toBe(false);
  await advance(NEW_GYM_PREVIEW_DEBOUNCE_MS + NEW_GYM_PREVIEW_TIMEOUT_MS);
  expect(result.current).toEqual({ preview: null, loading: false, failed: true });
});
