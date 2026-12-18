/**
 * `useKeyboardHeight` (signup G·K kit, jits-643p.3): follows the keyboard on
 * BOTH platforms so `PinnedCtaBar` rides above it. iOS listens to the "will"
 * events and moves on the keyboard's own curve (not under Reduce Motion);
 * Android listens to the "did" events (edge-to-edge: the window is not
 * resized for the IME).
 */
import { Keyboard, Platform } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import { useKeyboardHeight } from "@/lib/layout/use-keyboard-height";
import { __setReduceMotionForTests } from "@/lib/motion";

type KbListener = (e?: { endCoordinates: { height: number } }) => void;
let kb: Record<string, KbListener[]> = {};
const ORIGINAL_OS = Platform.OS;
const setOS = (os: "ios" | "android") => Object.defineProperty(Platform, "OS", { value: os, configurable: true });
const emit = (event: string, height = 0) => (kb[event] ?? []).forEach((l) => l({ endCoordinates: { height } }));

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

it("removes its listeners on unmount", () => {
  setOS("ios");
  const { unmount } = renderHook(() => useKeyboardHeight());
  unmount();
  expect(kb.keyboardWillShow).toHaveLength(0);
  expect(kb.keyboardWillHide).toHaveLength(0);
});
