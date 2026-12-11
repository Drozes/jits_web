/**
 * The real swipe-down dismiss pan (specs/matches-tab 8.4, S27, S28; review
 * S1 of jits-19w7.2): its handlers are called the way RNGH 2.28 calls them,
 * as plain functions (worklets run on the JS thread under jest). Covers the
 * 8 pt axis lock, the commit rule, a CANCELLED end (success false) never
 * committing, and the shell's closing flag making the pan inert.
 */
import { renderHook } from "@testing-library/react-native";

const mockCaptureException = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({ captureException: (...a: unknown[]) => mockCaptureException(...a) }));
import { useDismissGesture } from "@/components/highlight-viewer/transition/use-dismiss-gesture";

type Handlers = Record<string, (...a: any[]) => void>;

function sv<T>(value: T) {
  return { value } as { value: T };
}

function setup(closing = false) {
  const card = { x: sv(0), y: sv(0), w: sv(390), h: sv(844), radius: sv(0), opacity: sv(1), backdrop: sv(1) };
  const closingSV = sv(closing);
  const cb = { onDragStart: jest.fn(), onCommit: jest.fn(), onCancel: jest.fn() };
  const { result } = renderHook(() =>
    useDismissGesture({ enabled: true, reduceMotion: false, width: 390, height: 844, card: card as never, closing: closingSV as never, ...cb }),
  );
  const handlers = (result.current as unknown as { handlers: Handlers }).handlers;
  return { handlers, card, closingSV, cb };
}

const touch = (x: number, y: number) => ({ allTouches: [{ absoluteX: x, absoluteY: y }] });
const manager = () => ({ activate: jest.fn(), fail: jest.fn() });
// runOnJS hops to the JS thread asynchronously, even under jest.
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("useDismissGesture", () => {
  it("activates on a downward move past the 8 pt lock and fails on a sideways one", () => {
    const { handlers } = setup();
    handlers.onTouchesDown(touch(100, 100), manager());
    const m = manager();
    handlers.onTouchesMove(touch(101, 104), m);
    expect(m.activate).not.toHaveBeenCalled();
    expect(m.fail).not.toHaveBeenCalled();
    handlers.onTouchesMove(touch(101, 112), m);
    expect(m.activate).toHaveBeenCalled();
    const side = manager();
    handlers.onTouchesDown(touch(100, 100), manager());
    handlers.onTouchesMove(touch(120, 102), side);
    expect(side.fail).toHaveBeenCalled();
  });

  it("follows the finger, then commits past 130 pt and springs back short of it", async () => {
    const { handlers, card, cb } = setup();
    handlers.onStart({});
    await tick();
    expect(cb.onDragStart).toHaveBeenCalled();
    handlers.onUpdate({ translationX: 0, translationY: 350 });
    expect(card.y.value).toBeGreaterThan(0);
    expect(card.w.value).toBeLessThan(390);
    expect(card.backdrop.value).toBeLessThan(1);
    handlers.onEnd({ translationY: 140, velocityY: 0 }, true);
    await tick();
    expect(cb.onCommit).toHaveBeenCalledTimes(1);
    handlers.onEnd({ translationY: 60, velocityY: 0 }, true);
    await tick();
    expect(cb.onCancel).toHaveBeenCalledTimes(1);
  });

  it("a CANCELLED pan (success false) never commits, even past the threshold; it springs back", async () => {
    const { handlers, cb } = setup();
    handlers.onStart({});
    handlers.onEnd({ translationY: 400, velocityY: 2000 }, false);
    await tick();
    expect(cb.onCommit).not.toHaveBeenCalled();
    expect(cb.onCancel).toHaveBeenCalledTimes(1);
  });

  it("once the shell is closing the pan fails at the next move and ignores start, update and end", async () => {
    const { handlers, card, cb, closingSV } = setup();
    handlers.onTouchesDown(touch(100, 100), manager());
    closingSV.value = true;
    const m = manager();
    handlers.onTouchesMove(touch(100, 140), m);
    expect(m.fail).toHaveBeenCalled();
    expect(m.activate).not.toHaveBeenCalled();
    handlers.onStart({});
    handlers.onUpdate({ translationX: 0, translationY: 300 });
    handlers.onEnd({ translationY: 300, velocityY: 0 }, true);
    handlers.onEnd({ translationY: 10, velocityY: 0 }, false);
    await tick();
    expect(card.y.value).toBe(0);
    expect(cb.onDragStart).not.toHaveBeenCalled();
    expect(cb.onCommit).not.toHaveBeenCalled();
    expect(cb.onCancel).not.toHaveBeenCalled();
  });

  it("C4 (review M2): a throw from the drag start, commit or cancel callback is reported under reels.guard, never fatal", async () => {
    const { handlers, cb } = setup();
    cb.onDragStart.mockImplementation(() => {
      throw new Error("start");
    });
    cb.onCommit.mockImplementation(() => {
      throw new Error("commit");
    });
    cb.onCancel.mockImplementation(() => {
      throw new Error("cancel");
    });
    handlers.onStart({});
    handlers.onEnd({ translationY: 140, velocityY: 0 }, true);
    handlers.onEnd({ translationY: 10, velocityY: 0 }, true);
    await tick();
    const wheres = mockCaptureException.mock.calls.map((c) => c[2]["reels.guard"]).sort();
    expect(wheres).toEqual(["dismiss.cancel", "dismiss.commit", "dismiss.drag_start"]);
  });
});
