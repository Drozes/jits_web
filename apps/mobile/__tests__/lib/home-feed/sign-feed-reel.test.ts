/**
 * How a feed reel is signed (specs/home-feed 5.4): the reel caches, 900 s for
 * another athlete's reel, a fresh read and signature after a failure.
 */
import { getHighlightProgress } from "@jits/shared/api/highlights";
import { prefetchReel, rememberHighlightProgress, signPlaybackCached } from "@/lib/highlight/reel-prefetch";
import { signFeedReel } from "@/lib/home-feed/autoplay/sign-feed-reel";
import { feedPost } from "../../support/feed-autoplay-fakes";

jest.mock("@jits/shared/api/highlights", () => ({ getHighlightProgress: jest.fn() }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/lib/highlight/reel-prefetch", () => ({
  PUBLIC_SIGN_TTL_S: 900,
  prefetchReel: jest.fn(),
  rememberHighlightProgress: jest.fn(),
  signPlaybackCached: jest.fn(),
  signReuseMs: (ttlS: number) => ttlS * 500,
  toHighlightPlayback: (p: { highlightId: string }) => ({ highlightId: p.highlightId }),
}));

const prefetch = jest.mocked(prefetchReel);
const sign = jest.mocked(signPlaybackCached);
const progress = jest.mocked(getHighlightProgress);

const other = feedPost("a", { playback: { highlightId: "h-a" } as any }).reel;
const own = feedPost("b", { source: "own", isOwn: true }).reel;

beforeEach(() => {
  jest.clearAllMocks();
  sign.mockResolvedValue({ ok: true, data: { url: "https://signed" } as any, signedAt: 5 });
});

it("takes the shared prefetch for an ordinary pick", async () => {
  prefetch.mockResolvedValue({ source: { url: "https://hit" } as any, signedAt: 1, maxAgeMs: 2 });
  await expect(signFeedReel(other, { force: false })).resolves.toEqual({ url: "https://hit", signedAt: 1, maxAgeMs: 2 });
  expect(sign).not.toHaveBeenCalled();
});

it("is null when there is nothing to play", async () => {
  prefetch.mockResolvedValue(null);
  await expect(signFeedReel(other, { force: false })).resolves.toBeNull();
});

it("re-signs another athlete's reel for 900 seconds after a failure", async () => {
  await expect(signFeedReel(other, { force: true })).resolves.toEqual({
    url: "https://signed",
    signedAt: 5,
    maxAgeMs: 450_000,
  });
  expect(sign).toHaveBeenCalledWith({ highlightId: "h-a" }, { force: true, ttlS: 900 });
  expect(progress).not.toHaveBeenCalled();
});

it("re-reads an own reel and signs it like the own lane", async () => {
  progress.mockResolvedValue({ ok: true, data: { playback: { highlightId: "h-b" } } } as any);
  await signFeedReel(own, { force: true });
  expect(progress).toHaveBeenCalledWith({}, "v-b");
  expect(rememberHighlightProgress).toHaveBeenCalled();
  expect(sign).toHaveBeenCalledWith({ highlightId: "h-b" }, { force: true, ttlS: 3600 });
});

it.each([
  ["the progress read fails", own, () => progress.mockResolvedValue({ ok: false, error: {} } as any)],
  ["another reel has no render", feedPost("c").reel, () => undefined],
  ["signing fails", other, () => sign.mockResolvedValue({ ok: false, error: {} } as any)],
])("is null when %s", async (_name, reel, arrange) => {
  arrange();
  await expect(signFeedReel(reel, { force: true })).resolves.toBeNull();
});
