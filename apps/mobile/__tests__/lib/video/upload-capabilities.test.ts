/**
 * Background upload capability (plan section 6, slice N): the spike verdict,
 * the native check and the server switch `match_background_upload`, which
 * fails CLOSED (review ruling F6): on only when a read succeeded and said on;
 * a missing row, a read error or a timeout is off unless the last successful
 * (persisted) read said on.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const mockNative: { mod: Record<string, unknown> | null; throws: boolean } = { mod: null, throws: false };
jest.mock("expo-modules-core", () => ({
  ...jest.requireActual("expo-modules-core"),
  requireOptionalNativeModule: (name: string) => {
    if (mockNative.throws) throw new Error("boom");
    return name === "ExponentFileSystem" ? mockNative.mod : null;
  },
}));

import {
  __resetBackgroundUploadForTests,
  BACKGROUND_UPLOAD_FLAG,
  BACKGROUND_UPLOAD_FLAG_KEY,
  BACKGROUND_UPLOAD_FLAG_TIMEOUT_MS,
  BACKGROUND_UPLOAD_SPIKE_PASSED,
  backgroundUploadServerOn,
  hasNativeBackgroundUploadTask,
  isBackgroundUploadSupported,
  primeBackgroundUploadFlag,
  readBackgroundUploadFlag,
  resolveBackgroundUploadSupport,
} from "@/lib/video/upload-capabilities";

function flagClient(answer: () => Promise<{ data: unknown; error: unknown }>) {
  const calls: string[] = [];
  const client = {
    from: (table: string) => ({
      select: () => ({
        eq: (_col: string, key: string) => {
          calls.push(`${table}:${key}`);
          return { maybeSingle: answer };
        },
      }),
    }),
  };
  return { client: client as never, calls };
}
const row = (enabled: boolean) => flagClient(async () => ({ data: { enabled }, error: null })).client;
const missing = () => flagClient(async () => ({ data: null, error: null })).client;
const failing = () => flagClient(async () => ({ data: null, error: { message: "offline", code: "x" } })).client;
const throwing = () =>
  flagClient(async () => {
    throw new Error("network");
  }).client;
const flush = () => new Promise((r) => setImmediate(r));

beforeEach(async () => {
  __resetBackgroundUploadForTests();
  await AsyncStorage.clear();
  mockNative.mod = null;
  mockNative.throws = false;
});

describe("isBackgroundUploadSupported in this build", () => {
  it("is false: the spike has not passed, whatever the binary and the server say", async () => {
    mockNative.mod = { uploadTaskStartAsync: () => undefined };
    await readBackgroundUploadFlag(row(true));
    expect(backgroundUploadServerOn()).toBe(true);
    expect(BACKGROUND_UPLOAD_SPIKE_PASSED).toBe(false);
    expect(isBackgroundUploadSupported()).toBe(false);
  });
});

describe("resolveBackgroundUploadSupport", () => {
  const all = { spikePassed: true, os: "ios", nativeTask: true, serverOn: true };

  it("allows only when every part allows", () => {
    expect(resolveBackgroundUploadSupport(all)).toBe(true);
    expect(resolveBackgroundUploadSupport({ ...all, spikePassed: false })).toBe(false);
    expect(resolveBackgroundUploadSupport({ ...all, os: "android" })).toBe(false);
    expect(resolveBackgroundUploadSupport({ ...all, nativeTask: false })).toBe(false);
    expect(resolveBackgroundUploadSupport({ ...all, serverOn: false })).toBe(false);
  });
});

describe("hasNativeBackgroundUploadTask", () => {
  it("reads the native method, not the JS wrapper", () => {
    expect(hasNativeBackgroundUploadTask()).toBe(false);
    mockNative.mod = {};
    expect(hasNativeBackgroundUploadTask()).toBe(false);
    mockNative.mod = { uploadTaskStartAsync: () => undefined };
    expect(hasNativeBackgroundUploadTask()).toBe(true);
  });

  it("never throws", () => {
    mockNative.throws = true;
    expect(hasNativeBackgroundUploadTask()).toBe(false);
  });
});

describe("a fresh module starts off (R2-2)", () => {
  it("first load, no reset seam, nothing stored: off, and still off after the prime", async () => {
    let fresh: typeof import("@/lib/video/upload-capabilities") | null = null;
    jest.isolateModules(() => {
      fresh = require("@/lib/video/upload-capabilities");
    });
    const m = fresh as unknown as typeof import("@/lib/video/upload-capabilities");
    expect(m.backgroundUploadServerOn()).toBe(false);
    await m.primeBackgroundUploadFlag();
    expect(m.backgroundUploadServerOn()).toBe(false);
    expect(m.resolveBackgroundUploadSupport({ spikePassed: true, os: "ios", nativeTask: true, serverOn: m.backgroundUploadServerOn() })).toBe(false);
  });
});

describe("the server switch fails closed (F6)", () => {
  it("off before any read, with nothing persisted", async () => {
    expect(backgroundUploadServerOn()).toBe(false);
    await primeBackgroundUploadFlag();
    expect(backgroundUploadServerOn()).toBe(false);
  });

  it("reads the one row by key; a missing row is off", async () => {
    const { client, calls } = flagClient(async () => ({ data: null, error: null }));
    await expect(readBackgroundUploadFlag(client)).resolves.toBe(false);
    expect(calls).toEqual([`feature_flags:${BACKGROUND_UPLOAD_FLAG}`]);
    expect(BACKGROUND_UPLOAD_FLAG).toBe("match_background_upload");
  });

  it("a row set false is off; a row set true is on", async () => {
    await expect(readBackgroundUploadFlag(row(false))).resolves.toBe(false);
    await expect(readBackgroundUploadFlag(row(true))).resolves.toBe(true);
    expect(backgroundUploadServerOn()).toBe(true);
  });

  it("a read error or a throw with no earlier answer is off", async () => {
    await expect(readBackgroundUploadFlag(failing())).resolves.toBe(false);
    await expect(readBackgroundUploadFlag(throwing())).resolves.toBe(false);
  });

  it("a timeout with no earlier answer is off", async () => {
    jest.useFakeTimers();
    try {
      const p = readBackgroundUploadFlag(flagClient(() => new Promise(() => undefined)).client);
      jest.advanceTimersByTime(BACKGROUND_UPLOAD_FLAG_TIMEOUT_MS);
      await expect(p).resolves.toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it("a failed read keeps the last successful answer, on or off", async () => {
    await readBackgroundUploadFlag(row(true));
    await expect(readBackgroundUploadFlag(failing())).resolves.toBe(true);
    await readBackgroundUploadFlag(missing());
    await expect(readBackgroundUploadFlag(throwing())).resolves.toBe(false);
  });
});

describe("the last answer is persisted (cold start offline)", () => {
  it("a cold start offline after an ON read stays on", async () => {
    await readBackgroundUploadFlag(row(true));
    await flush();
    expect(JSON.parse((await AsyncStorage.getItem(BACKGROUND_UPLOAD_FLAG_KEY)) as string)).toEqual({ on: true });
    __resetBackgroundUploadForTests();
    await primeBackgroundUploadFlag();
    await expect(readBackgroundUploadFlag(failing())).resolves.toBe(true);
  });

  it("a cold start offline after an OFF read (or a missing row) stays off", async () => {
    await readBackgroundUploadFlag(row(true));
    await readBackgroundUploadFlag(missing());
    await flush();
    __resetBackgroundUploadForTests();
    await primeBackgroundUploadFlag();
    expect(backgroundUploadServerOn()).toBe(false);
    await expect(readBackgroundUploadFlag(failing())).resolves.toBe(false);
  });

  it("a corrupt or unreadable stored value is off", async () => {
    await AsyncStorage.setItem(BACKGROUND_UPLOAD_FLAG_KEY, "{not json");
    await primeBackgroundUploadFlag();
    expect(backgroundUploadServerOn()).toBe(false);
    await AsyncStorage.setItem(BACKGROUND_UPLOAD_FLAG_KEY, JSON.stringify({ on: "yes" }));
    await primeBackgroundUploadFlag();
    expect(backgroundUploadServerOn()).toBe(false);
  });

  it("a stored value never overrides an answer read in this process", async () => {
    await AsyncStorage.setItem(BACKGROUND_UPLOAD_FLAG_KEY, JSON.stringify({ on: true }));
    await readBackgroundUploadFlag(missing());
    await primeBackgroundUploadFlag();
    expect(backgroundUploadServerOn()).toBe(false);
  });
});
