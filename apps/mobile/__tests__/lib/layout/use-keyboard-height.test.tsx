/**
 * `useKeyboardHeight` (signup G·K kit, jits-643p.3): follows the keyboard on
 * BOTH platforms so `PinnedCtaBar` rides above it. iOS listens to the "will"
 * events and moves on the keyboard's own curve (not under Reduce Motion);
 * Android listens to the "did" events (edge-to-edge: the window is not
 * resized for the IME) and lifts by the keyboard's top to the PHYSICAL
 * bottom (`screen.height - screenY`), not by RN's `height`, which on API 30+
 * leaves out the nav bar under the keyboard.
 */
import { Dimensions, Keyboard, Platform } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import { androidKeyboardLift, useKeyboardHeight } from "@/lib/layout/use-keyboard-height";
import { __setReduceMotionForTests } from "@/lib/motion";

type KbListener = (e?: { endCoordinates: { height: number; screenY?: number } }) => void;
let kb: Record<string, KbListener[]> = {};
const ORIGINAL_OS = Platform.OS;
const setOS = (os: "ios" | "android") => Object.defineProperty(Platform, "OS", { value: os, configurable: true });
const emit = (event: string, height = 0, screenY?: number) =>
  (kb[event] ?? []).forEach((l) => l({ endCoordinates: { height, screenY } }));
const SCREEN_H = 915;
const mockScreen = () => {
  const realGet = Dimensions.get;
  jest.spyOn(Dimensions, "get").mockImplementation((dim) =>
    dim === "screen" ? { width: 412, height: SCREEN_H, scale: 2.625, fontScale: 1 } : realGet(dim),
  );
};

beforeEach(() => {
  kb = {};
  __setReduceMotionForTests(false);
  jest.spyOn(Keyboard, "addListener").mockImplementation(((event: string, fn: KbListener) => {
    (kb[event] ??= []).push(fn);
    return { remove: () => (kb[event] = kb[event].filter((l) => l !== fn)) };
  }) as never);
});

afterEach(() => {
  setOS(ORIGINAL_OS as "ios" | "android");
  jest.restoreAllMocks();
});

it("iOS: follows keyboardWillShow / WillHide on the keyboard's curve", () => {
  setOS("ios");
  const schedule = jest.spyOn(Keyboard, "scheduleLayoutAnimation").mockImplementation(() => {});
  const { result } = renderHook(() => useKeyboardHeight());
  expect(result.current).toBe(0);
  act(() => emit("keyboardWillShow", 336));
  expect(result.current).toBe(336);
  expect(schedule).toHaveBeenCalledTimes(1);
  act(() => emit("keyboardWillHide"));
  expect(result.current).toBe(0);
  expect(kb.keyboardDidShow).toBeUndefined();
});

it("iOS under Reduce Motion: jumps without scheduling an animation", () => {
  setOS("ios");
  __setReduceMotionForTests(true);
  const schedule = jest.spyOn(Keyboard, "scheduleLayoutAnimation").mockImplementation(() => {});
  const { result } = renderHook(() => useKeyboardHeight());
  act(() => emit("keyboardWillShow", 300));
  expect(result.current).toBe(300);
  expect(schedule).not.toHaveBeenCalled();
});

it("Android: follows keyboardDidShow / DidHide", () => {
  setOS("android");
  const { result } = renderHook(() => useKeyboardHeight());
  act(() => emit("keyboardDidShow", 280));
  expect(result.current).toBe(280);
  act(() => emit("keyboardDidHide"));
  expect(result.current).toBe(0);
  expect(kb.keyboardWillShow).toBeUndefined();
});

// RN on API 30+: height = ime.bottom - systemBars.bottom, screenY = the
// keyboard's top (bottom of the visible display frame).
describe("androidKeyboardLift", () => {
  beforeEach(mockScreen);

  it.each([
    ["3-button nav", 48],
    ["gesture nav", 24],
    ["no nav bar", 0],
  ])("%s: keyboard top to the physical bottom, nav bar included", (_n, nav) => {
    const ime = 336; // keyboard + the nav strip under it, from the physical bottom
    const lift = androidKeyboardLift({ endCoordinates: { height: ime - nav, screenY: SCREEN_H - ime } } as never);
    expect(lift).toBe(ime);
    // The bar's bottom edge is the keyboard's top.
    expect(SCREEN_H - lift).toBe(SCREEN_H - ime);
  });

  it("falls back to height without a usable screenY", () => {
    expect(androidKeyboardLift({ endCoordinates: { height: 280 } } as never)).toBe(280);
    expect(androidKeyboardLift({ endCoordinates: { height: 280, screenY: 0 } } as never)).toBe(280);
    expect(androidKeyboardLift({ endCoordinates: { height: 280, screenY: SCREEN_H } } as never)).toBe(280);
    expect(androidKeyboardLift(undefined)).toBe(0);
  });
});

it("Android: lifts by keyboard top to the physical bottom, re-measured on each DidShow", () => {
  setOS("android");
  mockScreen();
  const { result } = renderHook(() => useKeyboardHeight());
  act(() => emit("keyboardDidShow", 336 - 48, SCREEN_H - 336));
  expect(result.current).toBe(336);
  // The keyboard grew (suggestion strip): the pre-API-30 path sends DidShow again.
  act(() => emit("keyboardDidShow", 380 - 48, SCREEN_H - 380));
  expect(result.current).toBe(380);
  act(() => emit("keyboardDidHide"));
  expect(result.current).toBe(0);
});

it("removes its listeners on unmount", () => {
  setOS("ios");
  const { unmount } = renderHook(() => useKeyboardHeight());
  unmount();
  expect(kb.keyboardWillShow).toHaveLength(0);
  expect(kb.keyboardWillHide).toHaveLength(0);
});
