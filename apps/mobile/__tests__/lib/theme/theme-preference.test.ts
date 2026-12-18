/**
 * Theme preference restore (specs/signup-gk 8.1): the stored choice is
 * applied before the first themed paint, Auto ("system") is the default,
 * stored values are honoured as is (no migration), and a slow read is
 * bounded by the 400 ms splash budget.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { colorScheme } from "nativewind";
import {
  DEFAULT_THEME_PREFERENCE,
  THEME_RESTORE_TIMEOUT_MS,
  THEME_STORAGE_KEY,
  __resetThemePreferenceForTests,
  getThemePreference,
  restoreThemePreference,
  storeThemePreference,
} from "@/lib/theme/theme-preference";

const setScheme = jest.spyOn(colorScheme, "set");

beforeEach(async () => {
  jest.useRealTimers();
  await AsyncStorage.clear();
  __resetThemePreferenceForTests();
  setScheme.mockClear();
});

// The library's AsyncStorage mock functions are already jest.fn: override
// one call at a time (a spy's mockRestore would wipe their implementation).
const getItem = AsyncStorage.getItem as jest.Mock;

it("defaults to Auto (system)", () => {
  expect(DEFAULT_THEME_PREFERENCE).toBe("system");
  expect(THEME_STORAGE_KEY).toBe("elo-rated-theme-preference");
  expect(THEME_RESTORE_TIMEOUT_MS).toBe(400);
});

it.each(["light", "dark", "system"] as const)("restores a stored %s as is", async (stored) => {
  await AsyncStorage.setItem(THEME_STORAGE_KEY, stored);
  await expect(restoreThemePreference()).resolves.toBe(stored);
  expect(getThemePreference()).toBe(stored);
  expect(setScheme).toHaveBeenLastCalledWith(stored);
});

it("follows the phone when nothing is stored", async () => {
  await expect(restoreThemePreference()).resolves.toBe("system");
  expect(setScheme).toHaveBeenLastCalledWith("system");
});

it("ignores a value that is not a preference", async () => {
  await AsyncStorage.setItem(THEME_STORAGE_KEY, "sepia");
  await expect(restoreThemePreference()).resolves.toBe("system");
});

it("is idempotent: a second call is the same restore", async () => {
  await AsyncStorage.setItem(THEME_STORAGE_KEY, "dark");
  const first = restoreThemePreference();
  expect(restoreThemePreference()).toBe(first);
  await first;
  expect(setScheme).toHaveBeenCalledTimes(1);
});

describe("slow read", () => {
  function slowRead(value: string | null) {
    let land!: () => void;
    getItem.mockImplementationOnce(() => new Promise((resolve) => (land = () => resolve(value))));
    return () => land();
  }

  it("falls back to Auto at the timeout, then applies the saved choice when it lands", async () => {
    jest.useFakeTimers();
    const land = slowRead("dark");
    const done = restoreThemePreference();
    jest.advanceTimersByTime(THEME_RESTORE_TIMEOUT_MS);
    await expect(done).resolves.toBe("system");
    expect(setScheme).toHaveBeenLastCalledWith("system");

    land();
    await Promise.resolve();
    await Promise.resolve();
    expect(getThemePreference()).toBe("dark");
    expect(setScheme).toHaveBeenLastCalledWith("dark");
  });

  it("a choice made before the late read lands wins", async () => {
    jest.useFakeTimers();
    const land = slowRead("dark");
    const done = restoreThemePreference();
    jest.advanceTimersByTime(THEME_RESTORE_TIMEOUT_MS);
    await done;
    await storeThemePreference("light");

    land();
    await Promise.resolve();
    await Promise.resolve();
    expect(getThemePreference()).toBe("light");
    expect(setScheme).not.toHaveBeenCalledWith("dark");
  });
});

it("storeThemePreference writes the one key and updates the cache at once", async () => {
  const write = storeThemePreference("light");
  expect(getThemePreference()).toBe("light");
  await write;
  await expect(AsyncStorage.getItem(THEME_STORAGE_KEY)).resolves.toBe("light");
});
