/** The list's programmatic scrolls: posts not yet measured, and the way to the top. */
import { Dimensions } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import { TOP_LATCH_MS, useFeedScroll } from "@/lib/home-feed/use-feed-scroll";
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

describe("the way to the newest", () => {
  const away = () => {
    const ctx = setup();
    act(() => ctx.hook.result.current.onScroll(at(500)));
    ctx.feed.setAtTop.mockClear();
    return ctx;
  };

  it("adds what was held only once the top is reached", () => {
    const { hook, feed, scrollTo } = away();
    act(() => hook.result.current.showNewest());
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 0, animated: true });
    act(() => hook.result.current.onScroll(at(200)));
    expect(feed.showNew).not.toHaveBeenCalled();
    expect(feed.setAtTop).not.toHaveBeenCalledWith(true);
    act(() => hook.result.current.onScroll(at(0)));
    expect(feed.showNew).toHaveBeenCalledTimes(1);
    expect(feed.setAtTop).toHaveBeenLastCalledWith(true);
    // Done: nothing more when the time runs out.
    act(() => void jest.advanceTimersByTime(TOP_LATCH_MS));
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it("finishes without animation when the scroll never arrives", () => {
    const { hook, feed, scrollTo } = away();
    act(() => hook.result.current.showNewest());
    act(() => void jest.advanceTimersByTime(TOP_LATCH_MS));
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 0, animated: false });
    expect(feed.showNew).toHaveBeenCalledTimes(1);
  });

  it("leaves a finger that took over where it is", () => {
    const { hook, feed, scrollTo } = away();
    act(() => hook.result.current.showNewest());
    act(() => hook.result.current.onDragStart());
    act(() => void jest.advanceTimersByTime(TOP_LATCH_MS));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(feed.showNew).not.toHaveBeenCalled();
  });

  it("jumps, with nothing animated, from more than two screens down", () => {
    const { hook, scrollTo, feed } = setup();
    act(() => hook.result.current.onScroll(at(Dimensions.get("window").height * 2 + 1)));
    act(() => hook.result.current.showNewest());
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 0, animated: false });
    // Still nothing is added until the list says it is there.
    expect(feed.showNew).not.toHaveBeenCalled();
    act(() => hook.result.current.onScroll(at(0)));
    expect(feed.showNew).toHaveBeenCalledTimes(1);
  });

  it("animates from two screens down or less", () => {
    const { hook, scrollTo } = setup();
    act(() => hook.result.current.onScroll(at(Dimensions.get("window").height * 2)));
    act(() => hook.result.current.showNewest());
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 0, animated: true });
  });

  it("applies at once for a reader already at the top", () => {
    const { hook, feed, scrollTo } = setup();
    act(() => hook.result.current.showNewest());
    expect(feed.showNew).toHaveBeenCalledTimes(1);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe("the stuck day heading", () => {
  it("is not stuck until the reader is at or past the end of the list header", () => {
    const { hook } = setup();
    act(() => hook.result.current.onHeaderHeight(300));
    expect(hook.result.current.headingStuck).toBe(false);
    act(() => hook.result.current.onScroll(at(299)));
    expect(hook.result.current.headingStuck).toBe(false);
    act(() => hook.result.current.onScroll(at(300)));
    expect(hook.result.current.headingStuck).toBe(true);
    act(() => hook.result.current.onScroll(at(0)));
    expect(hook.result.current.headingStuck).toBe(false);
  });

  it("is judged again when the header's height changes", () => {
    const { hook } = setup();
    act(() => hook.result.current.onHeaderHeight(200));
    act(() => hook.result.current.onScroll(at(300)));
    expect(hook.result.current.headingStuck).toBe(true);
    act(() => hook.result.current.onHeaderHeight(400));
    expect(hook.result.current.headingStuck).toBe(false);
  });
});

it("holds the cards from when the reader passes them until the top", () => {
  const { hook } = setup();
  act(() => hook.result.current.cardsHold.onHeight(120));
  act(() => hook.result.current.onScroll(at(60)));
  expect(hook.result.current.cardsHold.held).toBe(false);
  act(() => hook.result.current.onScroll(at(130)));
  expect(hook.result.current.cardsHold.held).toBe(true);
  act(() => hook.result.current.onScroll(at(60)));
  expect(hook.result.current.cardsHold.held).toBe(true);
  act(() => hook.result.current.onScroll(at(0)));
  expect(hook.result.current.cardsHold.held).toBe(false);
});
