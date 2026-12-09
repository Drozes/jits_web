/**
 * Background upload capability (plan section 6, slice N): the spike verdict,
 * the native check and the server kill switch `match_background_upload_off`.
 */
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
  BACKGROUND_UPLOAD_FLAG_TIMEOUT_MS,
  BACKGROUND_UPLOAD_OFF_FLAG,
  BACKGROUND_UPLOAD_SPIKE_PASSED,
  backgroundUploadKilled,
  hasNativeBackgroundUploadTask,
  isBackgroundUploadSupported,
  readBackgroundUploadOff,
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

beforeEach(() => {
  __resetBackgroundUploadForTests();
  mockNative.mod = null;
  mockNative.throws = false;
});

describe("isBackgroundUploadSupported in this build", () => {
  it("is false: the spike has not passed, whatever the binary and the server say", () => {
    mockNative.mod = { uploadTaskStartAsync: () => undefined };
    expect(BACKGROUND_UPLOAD_SPIKE_PASSED).toBe(false);
    expect(isBackgroundUploadSupported()).toBe(false);
  });
});

describe("resolveBackgroundUploadSupport", () => {
  const all = { spikePassed: true, os: "ios", nativeTask: true, killSwitchOff: false };

  it("allows only when every part allows", () => {
    expect(resolveBackgroundUploadSupport(all)).toBe(true);
    expect(resolveBackgroundUploadSupport({ ...all, spikePassed: false })).toBe(false);
    expect(resolveBackgroundUploadSupport({ ...all, os: "android" })).toBe(false);
    expect(resolveBackgroundUploadSupport({ ...all, nativeTask: false })).toBe(false);
    expect(resolveBackgroundUploadSupport({ ...all, killSwitchOff: true })).toBe(false);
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

describe("readBackgroundUploadOff (inverted kill switch, existing feature_flags read)", () => {
  it("reads the one row by key; a missing row allows", async () => {
    const { client, calls } = flagClient(async () => ({ data: null, error: null }));
    await expect(readBackgroundUploadOff(client)).resolves.toBe(false);
    expect(calls).toEqual([`feature_flags:${BACKGROUND_UPLOAD_OFF_FLAG}`]);
    expect(BACKGROUND_UPLOAD_OFF_FLAG).toBe("match_background_upload_off");
  });

  it("a true row turns it off, and the value is kept for the synchronous check", async () => {
    const { client } = flagClient(async () => ({ data: { enabled: true }, error: null }));
    await expect(readBackgroundUploadOff(client)).resolves.toBe(true);
    expect(backgroundUploadKilled()).toBe(true);
  });

  it("a failed read keeps the last value", async () => {
    await readBackgroundUploadOff(flagClient(async () => ({ data: { enabled: true }, error: null })).client);
    const failing = flagClient(async () => ({ data: null, error: { message: "offline", code: "x" } })).client;
    await expect(readBackgroundUploadOff(failing)).resolves.toBe(true);
    const throwing = flagClient(async () => {
      throw new Error("network");
    }).client;
    await expect(readBackgroundUploadOff(throwing)).resolves.toBe(true);
  });

  it("a slow read gives up after the timeout and keeps the last value", async () => {
    jest.useFakeTimers();
    try {
      const { client } = flagClient(() => new Promise(() => undefined));
      const p = readBackgroundUploadOff(client);
      jest.advanceTimersByTime(BACKGROUND_UPLOAD_FLAG_TIMEOUT_MS);
      await expect(p).resolves.toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
