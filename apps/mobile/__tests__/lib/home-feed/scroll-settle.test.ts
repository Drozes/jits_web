import { MOMENTUM_FALLBACK_MS, SETTLE_MS, ScrollSettle } from "@/lib/home-feed/autoplay/scroll-settle";

let onSettle: jest.Mock;
let settle: ScrollSettle;

beforeEach(() => {
  jest.useFakeTimers();
  onSettle = jest.fn();
  settle = new ScrollSettle(onSettle);
});
afterEach(() => {
  settle.cancel();
  jest.useRealTimers();
});

/** Scroll events every 16 ms, `step` points apart. Returns the last offset. */
function scroll(from: number, step: number, count: number): number {
  let y = from;
  for (let i = 0; i < count; i++) {
    y += step;
    settle.onScroll(y);
    jest.advanceTimersByTime(16);
  }
  return y;
}

it("a fast fling starts nothing, however long it lasts", () => {
  settle.onDragStart();
  scroll(0, 40, 200);
  expect(onSettle).not.toHaveBeenCalled();
});

it("settles about 250 ms after a fling stops", () => {
  scroll(0, 40, 30);
  jest.advanceTimersByTime(SETTLE_MS - 16 - 1);
  expect(onSettle).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(onSettle).toHaveBeenCalledTimes(1);
});

it("settles while still scrolling slowly, every 250 ms or so", () => {
  scroll(0, 2, 60); // 125 pt/s for about a second
  expect(onSettle.mock.calls.length).toBeGreaterThanOrEqual(3);
  expect(onSettle.mock.calls.length).toBeLessThanOrEqual(4);
});

it("settles once the deceleration crosses the threshold", () => {
  let y = scroll(0, 30, 20);
  for (let step = 30; step > 4; step -= 2) y = scroll(y, step, 1);
  expect(onSettle).not.toHaveBeenCalled();
  scroll(y, 2, 30);
  expect(onSettle).toHaveBeenCalled();
});

it("two events delivered in the same tick are not read as a fling", () => {
  settle.onScroll(0);
  settle.onScroll(3);
  jest.advanceTimersByTime(SETTLE_MS);
  expect(onSettle).toHaveBeenCalledTimes(1);
});

it("a finger going down cancels a pending look", () => {
  settle.poke();
  settle.onDragStart();
  jest.advanceTimersByTime(2000);
  expect(onSettle).not.toHaveBeenCalled();
});

it("a still release settles", () => {
  settle.onDragStart();
  settle.onDragEnd(0);
  jest.advanceTimersByTime(SETTLE_MS);
  expect(onSettle).toHaveBeenCalledTimes(1);
});

it("a release with momentum waits for the scroll to end", () => {
  settle.onDragStart();
  settle.onDragEnd(2.4);
  jest.advanceTimersByTime(SETTLE_MS * 2);
  expect(onSettle).not.toHaveBeenCalled();
  settle.onMomentumEnd();
  jest.advanceTimersByTime(SETTLE_MS);
  expect(onSettle).toHaveBeenCalledTimes(1);
});

it("a momentum release with no further events still settles", () => {
  settle.onDragEnd(-2);
  jest.advanceTimersByTime(MOMENTUM_FALLBACK_MS);
  expect(onSettle).toHaveBeenCalledTimes(1);
});

it("poke never pushes a pending look back", () => {
  settle.poke();
  jest.advanceTimersByTime(SETTLE_MS - 50);
  settle.poke();
  jest.advanceTimersByTime(50);
  expect(onSettle).toHaveBeenCalledTimes(1);
});

it("cancel stops everything", () => {
  scroll(0, 40, 3);
  settle.cancel();
  jest.advanceTimersByTime(5000);
  expect(onSettle).not.toHaveBeenCalled();
});
