/** Viewer preferences: mute (`reels:muted:v1`) (the swipe hint key is gone, spec 8.2). */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, renderHook } from "@testing-library/react-native";
import {
  __resetReelPrefsForTests,
  getReelMuted,
  primeReelMuted,
  REEL_MUTED_KEY,
  setReelMuted,
  useReelMuted,
} from "@/lib/highlight/reel-prefs";

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(async () => {
  __resetReelPrefsForTests();
  await AsyncStorage.clear();
});

describe("mute", () => {
  it("starts with sound when nothing is stored (deck rule)", async () => {
    await primeReelMuted();
    expect(getReelMuted()).toBe(false);
  });

  it("restores the last choice and persists a toggle", async () => {
    await AsyncStorage.setItem(REEL_MUTED_KEY, "1");
    const { result } = renderHook(() => useReelMuted());
    await flush();
    expect(result.current).toBe(true);
    act(() => setReelMuted(false));
    expect(result.current).toBe(false);
    await flush();
    expect(await AsyncStorage.getItem(REEL_MUTED_KEY)).toBe("0");
  });

  it("a storage failure falls back to sound on", async () => {
    jest.spyOn(AsyncStorage, "getItem").mockRejectedValueOnce(new Error("disk"));
    await primeReelMuted();
    expect(getReelMuted()).toBe(false);
  });
});

describe("swipe hint retired (S10)", () => {
  it("never reads or writes reels:swipe-hint:v1", async () => {
    const get = jest.spyOn(AsyncStorage, "getItem");
    const set = jest.spyOn(AsyncStorage, "setItem");
    await primeReelMuted();
    setReelMuted(true);
    await flush();
    const keys = [...get.mock.calls, ...set.mock.calls].map((c) => c[0]);
    expect(keys).not.toContain("reels:swipe-hint:v1");
  });
});
