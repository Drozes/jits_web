/**
 * The held poster ref (jits-19w7.3 B2, review M1): a released ref is never
 * handed back to an Image.
 */
import { act, renderHook } from "@testing-library/react-native";

type Ref = { uri: string; release: jest.Mock; released: boolean };
const mockPending: { uri: string; resolve: (r: Ref) => void }[] = [];
jest.mock("expo-image", () => ({
  Image: Object.assign(() => null, {
    loadAsync: (source: { uri: string }) =>
      new Promise((resolve) => {
        mockPending.push({ uri: source.uri, resolve });
      }),
  }),
}));

jest.mock("@/lib/highlight/reel-prefetch", () => ({ posterLoadOptions: () => ({ maxWidth: 1179, maxHeight: 2556 }) }));

import { useReelPosterRef, type ReelPoster } from "@/components/highlight-viewer/reel-poster";

function makeRef(uri: string): Ref {
  const ref: Ref = { uri, released: false, release: jest.fn(() => (ref.released = true)) };
  return ref;
}

async function settle(uri: string): Promise<Ref> {
  const i = mockPending.findIndex((p) => p.uri === uri);
  const [p] = mockPending.splice(i, 1);
  const ref = makeRef(uri);
  await act(async () => p.resolve(ref));
  return ref;
}

const A: ReelPoster = { url: "https://signed/a.jpg", path: "a.jpg" };
const B: ReelPoster = { url: "https://signed/b.jpg", path: "b.jpg" };

beforeEach(() => (mockPending.length = 0));

it("A, then B still loading, then back to A never returns the released ref of A", async () => {
  const { result, rerender } = renderHook(({ p }: { p: ReelPoster | null }) => useReelPosterRef(p), { initialProps: { p: A } });
  const a1 = await settle(A.url!);
  expect(result.current).toBe(a1);
  rerender({ p: B });
  expect(a1.released).toBe(true);
  rerender({ p: A });
  expect(result.current).toBeNull();
  const a2 = await settle(A.url!);
  expect(result.current).toBe(a2);
  expect(a2.released).toBe(false);
});

it("A, then no poster, then back to A never returns the released ref of A", async () => {
  const { result, rerender } = renderHook(({ p }: { p: ReelPoster | null }) => useReelPosterRef(p), { initialProps: { p: A as ReelPoster | null } });
  const a1 = await settle(A.url!);
  rerender({ p: null });
  expect(a1.released).toBe(true);
  rerender({ p: A });
  expect(result.current).not.toBe(a1);
  const a2 = await settle(A.url!);
  expect(result.current).toBe(a2);
});
