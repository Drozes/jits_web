/**
 * settleWithin: best-effort device writes never trap a signup step. It
 * resolves when the work settles either way, clears its timer when the work
 * wins, and resolves after the budget when the work hangs.
 *
 * Source: apps/mobile/lib/onboarding/settle-within.ts
 */
import { DEVICE_WRITE_BUDGET_MS, settleWithin } from "@/lib/onboarding/settle-within";

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

/** True once `p` has resolved (checked after flushing microtasks). */
function track(p: Promise<void>) {
  const state = { done: false, rejected: false };
  p.then(
    () => {
      state.done = true;
    },
    () => {
      state.rejected = true;
    },
  );
  return state;
}

const flush = () => Promise.resolve().then(() => undefined);

it("the budget is 1500 ms", () => {
  expect(DEVICE_WRITE_BUDGET_MS).toBe(1500);
});

it("resolves (never rejects) when the work rejects", async () => {
  const state = track(settleWithin(Promise.reject(new Error("storage down"))));
  await flush();
  await flush();
  expect(state).toEqual({ done: true, rejected: false });
  expect(jest.getTimerCount()).toBe(0);
});

it("resolves when the work resolves first, and clears its timer", async () => {
  const clear = jest.spyOn(global, "clearTimeout");
  const state = track(settleWithin(Promise.resolve("ok"), 1000));
  await flush();
  await flush();
  expect(state.done).toBe(true);
  expect(clear).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
  clear.mockRestore();
});

it("resolves after the budget when the work hangs, not before", async () => {
  const state = track(settleWithin(new Promise(() => undefined), 1000));
  jest.advanceTimersByTime(999);
  await flush();
  expect(state.done).toBe(false);
  jest.advanceTimersByTime(1);
  await flush();
  expect(state.done).toBe(true);
});

it("uses DEVICE_WRITE_BUDGET_MS by default", async () => {
  const state = track(settleWithin(new Promise(() => undefined)));
  jest.advanceTimersByTime(DEVICE_WRITE_BUDGET_MS - 1);
  await flush();
  expect(state.done).toBe(false);
  jest.advanceTimersByTime(1);
  await flush();
  expect(state.done).toBe(true);
});

it("a late settle after the budget changes nothing", async () => {
  let finish: (() => void) | undefined;
  const state = track(
    settleWithin(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
      500,
    ),
  );
  jest.advanceTimersByTime(500);
  await flush();
  expect(state.done).toBe(true);
  finish!();
  await flush();
  expect(state).toEqual({ done: true, rejected: false });
});
