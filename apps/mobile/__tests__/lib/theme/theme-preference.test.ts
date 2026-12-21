/**
 * Theme preference restore (specs/signup-gk 8.1): the stored choice is
 * applied before the first themed paint, Auto ("system") is the default,
 * stored values are honoured as is (no migration), and a slow read is
 * bounded by the 400 ms splash budget.
 */
import { Appearance } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { colorScheme } from "nativewind";
import {
  DEFAULT_THEME_PREFERENCE,
  THEME_RESTORE_TIMEOUT_MS,
  THEME_STORAGE_KEY,
  __resetThemePreferenceForTests,
  applyColorScheme,
  canPredictScheme,
  getThemePreference,
  notePhoneScheme,
  predictScheme,
  restoreThemePreference,
  storeThemePreference,
  useThemeRestored,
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

describe("a failed read", () => {
  it("restores Auto, marks the theme restored and never hangs (rejected read)", async () => {
    getItem.mockImplementationOnce(() => Promise.reject(new Error("storage unavailable")));
    const { result } = renderHook(() => useThemeRestored());
    expect(result.current).toBe(false);
    await act(async () => {
      await expect(restoreThemePreference()).resolves.toBe("system");
    });
    expect(result.current).toBe(true);
    expect(setScheme).toHaveBeenLastCalledWith("system");
  });

  it("restores Auto when the read throws synchronously", async () => {
    getItem.mockImplementationOnce(() => {
      throw new Error("storage unavailable");
    });
    await expect(restoreThemePreference()).resolves.toBe("system");
  });
});

/**
 * On a device NativeWind (react-native-css-interop) only moves its scheme on
 * the native appearance event, a frame or more after `colorScheme.set`; in
 * tests the set is immediate. These tests simulate the device: the set does
 * not move NativeWind, and `colorScheme.get` reports what NativeWind holds.
 */
describe("the gate waits for NativeWind (device behaviour)", () => {
  let nativeWind: "light" | "dark";
  let getScheme: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    nativeWind = "light";
    setScheme.mockImplementationOnce(() => {});
    getScheme = jest.spyOn(colorScheme, "get").mockImplementation(() => nativeWind);
  });

  afterEach(() => {
    getScheme.mockRestore();
    jest.useRealTimers();
  });

  it("stays closed after the scheme is applied, and opens once NativeWind reports it", async () => {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, "dark");
    const { result } = renderHook(() => useThemeRestored());
    let resolved = false;
    void restoreThemePreference().then(() => (resolved = true));

    // The read lands and the scheme is applied, but NativeWind has not
    // switched yet: several frames pass with the gate still closed.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
    });
    expect(setScheme).toHaveBeenCalledWith("dark");
    expect(getThemePreference()).toBe("dark");
    expect(result.current).toBe(false);
    expect(resolved).toBe(false);

    // The appearance event lands: the next frame opens the gate.
    nativeWind = "dark";
    await act(async () => {
      await jest.advanceTimersByTimeAsync(20);
    });
    expect(result.current).toBe(true);
    expect(resolved).toBe(true);
  });

  it("opens at the 400 ms cap if NativeWind never reports the scheme", async () => {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, "dark");
    const { result } = renderHook(() => useThemeRestored());
    const done = restoreThemePreference();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(THEME_RESTORE_TIMEOUT_MS - 1);
    });
    expect(result.current).toBe(false);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });
    expect(result.current).toBe(true);
    await expect(done).resolves.toBe("dark");
  });

  it("opens at once for Auto, which NativeWind already shows", async () => {
    const { result } = renderHook(() => useThemeRestored());
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    void restoreThemePreference();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toBe(true);
  });
});

describe("predicting Auto", () => {
  let phone: jest.SpyInstance;
  afterEach(() => phone.mockRestore());

  it("reads the phone fresh while following it, and cannot predict Auto under Light or Dark", () => {
    phone = jest.spyOn(Appearance, "getColorScheme").mockReturnValue("dark");
    // No override applied: the OS reports the phone, read fresh.
    expect(canPredictScheme("system")).toBe(true);
    expect(predictScheme("system")).toBe("dark");

    // Light applied: the OS now reports the override, not the phone.
    applyColorScheme("light");
    phone.mockReturnValue("light");
    expect(canPredictScheme("system")).toBe(false);
    expect(canPredictScheme("light")).toBe(true);
    expect(canPredictScheme("dark")).toBe(true);
    expect(predictScheme("dark")).toBe("dark");
    // The last known phone value, never the override.
    expect(predictScheme("system")).toBe("dark");

    // Back on Auto: on a device the override lifts asynchronously and the OS
    // keeps reporting it until the appearance event, so Auto is still not
    // predictable and the OS is neither read nor cached meanwhile.
    applyColorScheme("system");
    phone.mockClear();
    expect(canPredictScheme("system")).toBe(false);
    expect(predictScheme("system")).toBe("dark");
    expect(phone).not.toHaveBeenCalled();
    // A second Auto apply while lifting keeps it lifting.
    applyColorScheme("system");
    expect(canPredictScheme("system")).toBe(false);

    // The phone's scheme rendered under Auto ends the lift: predictable again.
    notePhoneScheme("light");
    phone.mockReturnValue("light");
    expect(canPredictScheme("system")).toBe(true);
    expect(predictScheme("system")).toBe("light");
    expect(phone).toHaveBeenCalled();
  });

  it("choosing Light or Dark ends a pending lift (it is an override again)", () => {
    phone = jest.spyOn(Appearance, "getColorScheme").mockReturnValue("dark");
    applyColorScheme("dark");
    applyColorScheme("system");
    expect(canPredictScheme("system")).toBe(false);
    applyColorScheme("light");
    expect(canPredictScheme("system")).toBe(false);
    expect(canPredictScheme("light")).toBe(true);
    // Auto on a fresh start (no override ever applied) reads the phone.
    __resetThemePreferenceForTests();
    applyColorScheme("system");
    expect(canPredictScheme("system")).toBe(true);
  });
});
