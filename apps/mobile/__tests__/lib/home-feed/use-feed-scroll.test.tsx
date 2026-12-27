/** The list's programmatic scrolls: posts not yet measured, and the way to the top. */
import { act, renderHook } from "@testing-library/react-native";
import { KEEP_POSITION, TOP_LATCH_MS, useFeedScroll } from "@/lib/home-feed/use-feed-scroll";
import { groupSessions } from "@/lib/home-feed/feed-model";
import type { HomeFeed } from "@/lib/home-feed/use-home-feed";
import { homePost } from "../../support/home-feed";

jest.mock("@/lib/motion", () => ({ useReduceMotion: () => false }));
jest.mock("@/lib/home-feed/use-home-feed", () => ({ AT_TOP_OFFSET: 8 }));

const posts = [homePost({ id: "a" }), homePost({ id: "b" }), homePost({ id: "c", day: "2026-12-18" })];

function setup() {
  const feed = { posts, sections: groupSessions(posts), setAtTop: jest.fn(), showNew: jest.fn() };
  const hook = renderHook(() => useFeedScroll(feed as unknown as HomeFeed));
  const scrollTo = jest.fn();
  const scrollToLocation = jest.fn();
  hook.result.current.listRef.current = {
    scrollToLocation,
    getScrollResponder: () => ({ scrollTo }),
  } as never;
  return { feed, hook, scrollTo, scrollToLocation };
}

const at = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y } } }) as never;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const run = async (promise: Promise<boolean>) => {
  for (let i = 0; i < 40; i++) await act(async () => void jest.advanceTimersByTime(20));
  return promise;
};

it("keeps the position all the time, at the threshold the reader counts as at the top", () => {
  expect(KEEP_POSITION).toEqual({ minIndexForVisible: 1, autoscrollToTopThreshold: 8 });
});

it("puts a post under its heading, which the list already leaves room for", async () => {
  const { hook, scrollToLocation } = setup();
  await expect(hook.result.current.scrollToPost("c")).resolves.toBe(true);
  expect(scrollToLocation).toHaveBeenCalledWith({ sectionIndex: 1, itemIndex: 1, viewOffset: 0, animated: false });
});

it("approaches a post never measured, then asks again", async () => {
  const { hook, scrollTo, scrollToLocation } = setup();
  scrollToLocation.mockImplementationOnce(() =>
    hook.result.current.onScrollToIndexFailed({ index: 4, averageItemLength: 300 }),
  );
  await expect(run(hook.result.current.scrollToPost("c"))).resolves.toBe(true);
  expect(scrollTo).toHaveBeenCalledWith({ x: 0, y: 1200, animated: false });
  expect(scrollToLocation).toHaveBeenCalledTimes(2);
});

it("says so when the post cannot be reached", async () => {
  const { hook, scrollToLocation } = setup();
  scrollToLocation.mockImplementation(() =>
    hook.result.current.onScrollToIndexFailed({ index: 4, averageItemLength: 300 }),
  );
  await expect(run(hook.result.current.scrollToPost("c"))).resolves.toBe(false);
  await expect(hook.result.current.scrollToPost("nope")).resolves.toBe(false);
});

it("gives up its hold on the top when the scroll never gets there", () => {
  const { hook, feed } = setup();
  act(() => hook.result.current.showNewest());
  act(() => hook.result.current.onScroll(at(500)));
  expect(feed.setAtTop).not.toHaveBeenCalledWith(false);
  act(() => void jest.advanceTimersByTime(TOP_LATCH_MS));
  expect(feed.setAtTop).toHaveBeenLastCalledWith(false);
});
