/**
 * useStoreVersionGate: the policy read, foreground re-checks, throttle,
 * fail-open behavior and the persisted Later. The shared read is mocked, and
 * AppState is driven through a spied listener like the OTA hook's suite.
 */
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { AppState, Linking } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getAppVersionPolicy } from "@jits/shared/api/app-version-policy";
import {
  STORE_GATE_CHECK_MIN_INTERVAL_MS,
  STORE_GATE_DISMISSED_KEY,
  STORE_GATE_READ_TIMEOUT_MS,
} from "@/lib/updates/store-version-policy";
import { openStorePage, useStoreVersionGate } from "@/lib/updates/use-store-version-gate";

jest.mock("@jits/shared/api/app-version-policy", () => ({ getAppVersionPolicy: jest.fn() }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));

const mockApp = { version: "1.0" as string | null };
jest.mock("expo-application", () => ({
  get nativeApplicationVersion() {
    return mockApp.version;
  },
}));

const mockConstants = { env: "standalone" };
jest.mock("expo-constants", () => ({
  __esModule: true,
  ExecutionEnvironment: { StoreClient: "storeClient", Standalone: "standalone" },
  default: {
    get executionEnvironment() {
      return mockConstants.env;
    },
  },
}));

const read = getAppVersionPolicy as jest.Mock;
const row = (min: string, rec: string | null = null, message: string | null = null) => ({
  ok: true,
  data: { min_supported_version: min, recommended_version: rec, message },
});
const FAIL = { ok: false, error: { code: "UNKNOWN", message: "offline" } };

let appStateCb: ((s: string) => void) | null = null;
const addListener = jest.spyOn(AppState, "addEventListener");

async function appState(next: string) {
  await act(async () => {
    appStateCb?.(next);
  });
}
async function foreground() {
  await appState("background");
  await appState("active");
}

const realDev = (global as unknown as { __DEV__: boolean }).__DEV__;
let now = 1_000_000;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  (global as unknown as { __DEV__: boolean }).__DEV__ = false;
  mockApp.version = "1.0";
  mockConstants.env = "standalone";
  appStateCb = null;
  addListener.mockImplementation((_e, cb) => {
    appStateCb = cb as (s: string) => void;
    return { remove: jest.fn() } as never;
  });
  now = 1_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => now);
  read.mockResolvedValue({ ok: true, data: null });
});

afterAll(() => {
  (global as unknown as { __DEV__: boolean }).__DEV__ = realDev;
});

async function mount() {
  const utils = renderHook(() => useStoreVersionGate());
  await act(async () => {});
  return utils;
}

describe("useStoreVersionGate", () => {
  it("reads the ios row on mount and gates a binary below min", async () => {
    read.mockResolvedValue(row("1.1", "1.1", "Custom body."));
    const { result } = await mount();
    expect(read).toHaveBeenCalledWith({}, "ios");
    expect(result.current.gate).toBe("required");
    expect(result.current.message).toBe("Custom body.");
  });

  it("prod seed: 1.0 is recommended, with no message", async () => {
    read.mockResolvedValue(row("1.0", "1.1", "ignored"));
    const { result } = await mount();
    expect(result.current.gate).toBe("recommended");
    expect(result.current.message).toBeNull();
  });

  it("no row means no gate", async () => {
    const { result } = await mount();
    expect(result.current.gate).toBe("none");
  });

  it("fails open on a failed or throwing read", async () => {
    read.mockResolvedValue(FAIL);
    const a = await mount();
    expect(a.result.current.gate).toBe("none");
    a.unmount();
    read.mockRejectedValue(new Error("boom"));
    const b = await mount();
    expect(b.result.current.gate).toBe("none");
  });

  it("fails open for an unknown installed version", async () => {
    mockApp.version = null;
    read.mockResolvedValue(row("9.0"));
    const { result } = await mount();
    expect(result.current.gate).toBe("none");
  });

  it.each([
    ["dev", () => ((global as unknown as { __DEV__: boolean }).__DEV__ = true)],
    ["Expo Go", () => (mockConstants.env = "storeClient")],
  ])("is disabled in %s: no read, no listener", async (_label, setup) => {
    setup();
    read.mockResolvedValue(row("9.0"));
    const { result } = await mount();
    expect(read).not.toHaveBeenCalled();
    expect(addListener).not.toHaveBeenCalled();
    expect(result.current.gate).toBe("none");
  });

  it("re-checks on background to active, throttled, and ignores inactive", async () => {
    const { result } = await mount();
    expect(read).toHaveBeenCalledTimes(1);

    read.mockResolvedValue(row("1.1"));
    now += STORE_GATE_CHECK_MIN_INTERVAL_MS - 1;
    await foreground();
    expect(read).toHaveBeenCalledTimes(1);

    await appState("inactive");
    now += 2;
    await appState("active");
    expect(read).toHaveBeenCalledTimes(1);

    await foreground();
    expect(read).toHaveBeenCalledTimes(2);
    expect(result.current.gate).toBe("required");
  });

  it("keeps the last good policy when a later read fails, and retries next foreground", async () => {
    read.mockResolvedValue(row("1.1"));
    const { result } = await mount();
    expect(result.current.gate).toBe("required");

    read.mockResolvedValue(FAIL);
    now += STORE_GATE_CHECK_MIN_INTERVAL_MS;
    await foreground();
    expect(read).toHaveBeenCalledTimes(2);
    expect(result.current.gate).toBe("required");

    // A failure does not count against the throttle.
    read.mockResolvedValue({ ok: true, data: null });
    now += 1;
    await foreground();
    expect(read).toHaveBeenCalledTimes(3);
    expect(result.current.gate).toBe("none");
  });

  it("Later persists the dismissed recommended version and hides it", async () => {
    read.mockResolvedValue(row("1.0", "1.1"));
    const { result, unmount } = await mount();
    expect(result.current.gate).toBe("recommended");
    act(() => result.current.dismissRecommended());
    expect(result.current.gate).toBe("none");
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(STORE_GATE_DISMISSED_KEY)).toBe("1.1"),
    );
    unmount();

    // A fresh launch reads the dismissal back.
    const again = await mount();
    expect(again.result.current.gate).toBe("none");
  });

  it("a newer recommended version is offered after an older one was dismissed", async () => {
    await AsyncStorage.setItem(STORE_GATE_DISMISSED_KEY, "1.1");
    read.mockResolvedValue(row("1.0", "1.2"));
    const { result } = await mount();
    expect(result.current.gate).toBe("recommended");
  });

  it("holds recommended until the dismissal read settles; a failed read still lets it show", async () => {
    read.mockResolvedValue(row("1.0", "1.1"));
    let resolveGet: (v: string | null) => void = () => {};
    const get = AsyncStorage.getItem as jest.Mock;
    get.mockImplementationOnce(() => new Promise((r) => (resolveGet = r)));
    const { result } = await mount();
    expect(result.current.gate).toBe("none");
    await act(async () => resolveGet(null));
    expect(result.current.gate).toBe("recommended");

    get.mockRejectedValueOnce(new Error("disk"));
    const again = await mount();
    expect(again.result.current.gate).toBe("recommended");

    get.mockImplementationOnce(() => {
      throw new Error("sync");
    });
    const third = await mount();
    expect(third.result.current.gate).toBe("recommended");
  });

  it("while required, a re-read that lowers min clears the block on the very next foreground", async () => {
    read.mockResolvedValue(row("1.1"));
    const { result } = await mount();
    expect(result.current.gate).toBe("required");
    read.mockResolvedValue(row("1.0"));
    now += 1;
    await foreground();
    expect(read).toHaveBeenCalledTimes(2);
    expect(result.current.gate).toBe("none");
  });

  it("skips the throttle while required, and applies it again once not required", async () => {
    read.mockResolvedValue(row("1.1"));
    const { result } = await mount();
    expect(result.current.gate).toBe("required");

    // Still required: every foreground re-reads, no matter how soon.
    now += 1;
    await foreground();
    now += 1;
    await foreground();
    expect(read).toHaveBeenCalledTimes(3);
    expect(result.current.gate).toBe("required");

    // Cleared: the 5 min throttle is back.
    read.mockResolvedValue({ ok: true, data: null });
    now += 1;
    await foreground();
    expect(read).toHaveBeenCalledTimes(4);
    expect(result.current.gate).toBe("none");
    now += 1;
    await foreground();
    expect(read).toHaveBeenCalledTimes(4);
    now += STORE_GATE_CHECK_MIN_INTERVAL_MS;
    await foreground();
    expect(read).toHaveBeenCalledTimes(5);
  });

  it("while required, an in-flight read still blocks a second one", async () => {
    read.mockResolvedValue(row("1.1"));
    const { result } = await mount();
    expect(result.current.gate).toBe("required");
    read.mockImplementation(() => new Promise(() => {}));
    now += 1;
    await foreground();
    now += 1;
    await foreground();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("a row deleted on the server clears a required gate", async () => {
    read.mockResolvedValue(row("1.1"));
    const { result } = await mount();
    expect(result.current.gate).toBe("required");
    read.mockResolvedValue({ ok: true, data: null });
    now += STORE_GATE_CHECK_MIN_INTERVAL_MS;
    await foreground();
    expect(result.current.gate).toBe("none");
  });

  it("a hung read times out (fail open) and the next foreground tries again", async () => {
    jest.useFakeTimers();
    try {
      read.mockImplementation(() => new Promise(() => {}));
      const { result } = renderHook(() => useStoreVersionGate());
      await act(async () => {
        jest.advanceTimersByTime(STORE_GATE_READ_TIMEOUT_MS);
      });
      expect(result.current.gate).toBe("none");
      read.mockResolvedValue(row("1.1"));
      now += 1;
      await foreground();
      expect(read).toHaveBeenCalledTimes(2);
      expect(result.current.gate).toBe("required");
    } finally {
      jest.useRealTimers();
    }
  });

  it("unmounting mid-read is safe", async () => {
    let resolveRead: (v: unknown) => void = () => {};
    read.mockImplementation(() => new Promise((r) => (resolveRead = r)));
    const { unmount } = renderHook(() => useStoreVersionGate());
    unmount();
    await act(async () => resolveRead(row("1.1")));
  });

  it("is off on Android (no listing wired): no read", async () => {
    const { Platform } = require("react-native");
    const realOS = Platform.OS;
    Object.defineProperty(Platform, "OS", { get: () => "android", configurable: true });
    try {
      read.mockResolvedValue(row("9.0"));
      const { result } = await mount();
      expect(read).not.toHaveBeenCalled();
      expect(result.current.gate).toBe("none");
    } finally {
      Object.defineProperty(Platform, "OS", { get: () => realOS, configurable: true });
    }
  });

  it("a dismissal never hides required", async () => {
    await AsyncStorage.setItem(STORE_GATE_DISMISSED_KEY, "1.1");
    read.mockResolvedValue(row("1.1", "1.1"));
    const { result } = await mount();
    expect(result.current.gate).toBe("required");
  });
});

describe("openStorePage", () => {
  it("opens the App Store app", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    await openStorePage("ios");
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith("itms-apps://apps.apple.com/app/id6774629438");
  });

  it("falls back to the web page, and never throws", async () => {
    const open = jest
      .spyOn(Linking, "openURL")
      .mockRejectedValueOnce(new Error("no handler"))
      .mockRejectedValueOnce(new Error("no browser"));
    await expect(openStorePage("ios")).resolves.toBeUndefined();
    expect(open).toHaveBeenNthCalledWith(2, "https://apps.apple.com/app/id6774629438");
  });
});
