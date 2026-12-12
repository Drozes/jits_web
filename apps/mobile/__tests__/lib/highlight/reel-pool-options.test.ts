/**
 * The pool's buffer options (jits-19w7.5 review): the visible reel keeps the
 * platform's start buffer (Android: expo-video's 1 s default, never slower
 * than before the fix); neighbours buffer only 2 s ahead.
 */
jest.mock("expo-video", () => ({ createVideoPlayer: jest.fn(), useVideoPlayer: jest.fn() }));
jest.mock("expo-router", () => ({ useFocusEffect: jest.fn() }));
jest.mock("@/lib/error-tracking/sentry", () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));
jest.mock("@/lib/video/use-playback-telemetry", () => ({ usePlaybackTelemetry: jest.fn() }));

function optionsOn(os: "ios" | "android") {
  let options: unknown;
  jest.isolateModules(() => {
    const { Platform } = require("react-native");
    const original = Platform.OS;
    Object.defineProperty(Platform, "OS", { configurable: true, get: () => os });
    try {
      options = require("@/lib/highlight/use-reel-player-pool").REEL_POOL_OPTIONS;
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, get: () => original });
    }
  });
  return options as { visibleFirst: boolean; buffer: { visible: Record<string, unknown>; neighbour: Record<string, unknown> } };
}

describe("REEL_POOL_OPTIONS", () => {
  it("Android: the visible reel starts on the default 1 s buffer with no forward cap; neighbours 2 s ahead", () => {
    const o = optionsOn("android");
    expect(o.visibleFirst).toBe(true);
    expect(o.buffer.visible).toEqual({ minBufferForPlayback: 1 });
    expect(o.buffer.neighbour).toEqual({ preferredForwardBufferDuration: 2, minBufferForPlayback: 1 });
  });

  it("iOS: no player waits to minimize stalling (round 4); the visible reel's forward buffer stays automatic, neighbours 2 s ahead", () => {
    const o = optionsOn("ios");
    expect(o.buffer.visible).toEqual({ preferredForwardBufferDuration: 0, waitsToMinimizeStalling: false });
    expect(o.buffer.neighbour).toEqual({ preferredForwardBufferDuration: 2, waitsToMinimizeStalling: false });
  });

  it("every option set is complete (expo-video's native record defaults a missing waitsToMinimizeStalling to true)", () => {
    const o = optionsOn("ios");
    for (const set of [o.buffer.visible, o.buffer.neighbour]) expect(set).toHaveProperty("waitsToMinimizeStalling", false);
  });
});
