/**
 * A public reel's player error path (jits-19w7.5 review): `{ final: true }`
 * from the stories pool (its player is broken and no fresh one is left)
 * reports playback failed at once, with no detail read and no re-sign;
 * Try again (`reload`) re-signs.
 */
import { act, renderHook } from "@testing-library/react-native";

const mockSign = jest.fn();
const mockDetail = jest.fn();
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@jits/shared/api/highlight-share", () => ({ getPublicHighlightDetail: (...a: unknown[]) => mockDetail(...a) }));
jest.mock("@/lib/highlight/reel-prefetch", () => ({
  PUBLIC_SIGN_REUSE_MS: 600_000,
  PUBLIC_SIGN_TTL_S: 900,
  signPlaybackCached: (...a: unknown[]) => mockSign(...a),
  toHighlightPlayback: (p: unknown) => p,
}));

import { usePublicReelPlayback } from "@/lib/highlight/use-public-reel-playback";

const ITEM = {
  highlightId: "h1",
  playback: { storagePath: "m1/clip.mp4", posterPath: null, version: 1, durationS: 20, readyAt: null },
} as never;

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  mockSign.mockReset();
  mockDetail.mockReset();
  mockSign.mockResolvedValue({ ok: true, data: { url: "https://signed/1", posterUrl: null, version: 1, durationS: 20 }, signedAt: Date.now() });
  mockDetail.mockResolvedValue({ ok: false, error: { code: "UNKNOWN" } });
});

describe("usePublicReelPlayback onPlayerError", () => {
  it("a final error reports playback failed at once, without a detail read or a re-sign", async () => {
    const { result } = renderHook(() => usePublicReelPlayback(ITEM));
    await flush();
    expect(mockSign).toHaveBeenCalledTimes(1);
    act(() => result.current.onPlayerError({ final: true }));
    await flush();
    expect(result.current.playbackFailed).toBe(true);
    expect(mockDetail).not.toHaveBeenCalled();
    expect(mockSign).toHaveBeenCalledTimes(1);
    act(() => result.current.reload());
    await flush();
    expect(mockSign).toHaveBeenCalledTimes(2);
    expect(result.current.playbackFailed).toBe(false);
  });

  it("a plain error still re-reads the detail and re-signs once", async () => {
    const { result } = renderHook(() => usePublicReelPlayback(ITEM));
    await flush();
    act(() => result.current.onPlayerError());
    await flush();
    expect(mockDetail).toHaveBeenCalledTimes(1);
    expect(mockSign).toHaveBeenCalledTimes(2);
    expect(result.current.playbackFailed).toBe(false);
  });
});
