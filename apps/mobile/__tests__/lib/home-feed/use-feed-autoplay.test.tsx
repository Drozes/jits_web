/**
 * The hook's wiring (specs/home-feed 5.4): when the feed's one video plays,
 * pauses and stops, driven through the scroll handlers and fake media boxes.
 */
import { useLayoutEffect } from "react";
import { AppState, Dimensions } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { act, renderHook } from "@testing-library/react-native";
import { getFeedPlayback } from "@/lib/home-feed/autoplay/playback-store";
import { useFeedAutoplay } from "@/lib/home-feed/autoplay/use-feed-autoplay";
import type { AutoplayPost, FeedAutoplay } from "@/lib/home-feed/autoplay/types";
import { MAX_POST_ERRORS } from "@/lib/home-feed/autoplay/playback-controller";
import { runHighlightStoreResets } from "@/lib/highlight/reset-registry";
import { __resetAppActiveForTests, __setReduceMotionForTests } from "@/lib/motion";
import { resetFakeVideo } from "../../support/fake-expo-video";
import { createHarness, feedPost, urlFor, type Harness } from "../../support/feed-autoplay-fakes";

jest.mock("expo-video", () => require("../../support/fake-expo-video"));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
let mockHarness: Harness;
jest.mock("@/lib/home-feed/autoplay/create-feed-player", () => ({ createFeedPlayer: () => mockHarness.createPlayer() }));
jest.mock("@/lib/home-feed/autoplay/sign-feed-reel", () => ({
  signFeedReel: (...args: any[]) => (mockHarness.sign as any)(...args),
}));

/** The list's top edge (47 inset + 56 header) and the height a scroll reports. */
const LIST_TOP = 103;
const LIST_HEIGHT = 600;
const CARD = 500;
const MEDIA = 400;

const POSTS = ["a", "b", "c", "d"].map((id) => feedPost(id));

let offsetY = 0;
let appListener: (state: string) => void;
const netListeners = new Set<(state: unknown) => void>();
/** What NetInfo reports when the link drops or comes back. */
const network = (isConnected: boolean) =>
  act(() => netListeners.forEach((l) => l({ type: "wifi", isConnected, isInternetReachable: isConnected, details: null })));

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  jest.spyOn(AppState, "addEventListener").mockImplementation((_event, cb: any) => {
    appListener = cb;
    return { remove: jest.fn() } as any;
  });
  resetFakeVideo();
  netListeners.clear();
  (NetInfo.addEventListener as jest.Mock).mockImplementation((listener: (state: unknown) => void) => {
    netListeners.add(listener);
    return () => netListeners.delete(listener);
  });
  __resetAppActiveForTests();
  (AppState as { currentState: string }).currentState = "active";
  // A phone whose list is 600 pt tall (793 - 103 - 56 - 34) before any scroll.
  Dimensions.set({ window: { width: 390, height: 793, scale: 3, fontScale: 1 } });
  __setReduceMotionForTests(false);
  mockHarness = createHarness();
  offsetY = 0;
});

afterEach(() => {
  __setReduceMotionForTests(false);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

type Props = { enabled: boolean; active: boolean; posts: readonly AutoplayPost[] };

/** A media box in card `index`, 500 pt apart, the first one flush with the list's top. */
const box = (index: number) =>
  ({
    measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) =>
      cb(0, LIST_TOP + index * CARD - offsetY, 320, MEDIA),
  }) as any;

async function mount(props: Partial<Props> = {}) {
  const initialProps: Props = { enabled: true, active: true, posts: POSTS, ...props };
  const view = renderHook((p: Props) => useFeedAutoplay(p), { initialProps });
  act(() => initialProps.posts.forEach((post, i) => view.result.current.registerMedia(post.id)(box(i))));
  await advance(1000);
  return { ...view, props: initialProps };
}

/** Only the fields the engine reads. */
function scrollEvent(y: number, velocityY?: number) {
  const velocity = velocityY === undefined ? undefined : { x: 0, y: velocityY };
  return { nativeEvent: { contentOffset: { y }, layoutMeasurement: { height: LIST_HEIGHT }, velocity } } as any;
}

/** A drag at `speed` points per 16 ms, ending still. */
async function scrollTo(feed: FeedAutoplay, to: number, speed: number) {
  act(() => feed.onScrollBeginDrag(scrollEvent(offsetY)));
  while (offsetY !== to) {
    offsetY += Math.sign(to - offsetY) * Math.min(speed, Math.abs(to - offsetY));
    act(() => feed.onScroll(scrollEvent(offsetY)));
    await advance(16);
  }
  act(() => feed.onScrollEndDrag(scrollEvent(to, 0)));
}

const current = () => getFeedPlayback();
const playingUrls = () => mockHarness.players.filter((p) => p.playing && !p.released).map((p) => p.source?.uri);

it("plays the first post without a scroll, after the settle delay", async () => {
  const view = renderHook(() => useFeedAutoplay({ enabled: true, active: true, posts: POSTS }));
  act(() => POSTS.forEach((post, i) => view.result.current.registerMedia(post.id)(box(i))));
  await advance(200);
  expect(mockHarness.sign).not.toHaveBeenCalled();
  await advance(100);
  expect(playingUrls()).toEqual([urlFor("a")]);
});

it("hands out one ref callback per post, and stable handlers", async () => {
  const view = await mount();
  const first = view.result.current;
  expect(first.registerMedia("a")).toBe(first.registerMedia("a"));
  view.rerender({ ...view.props, posts: [...POSTS] });
  expect(view.result.current).toBe(first);
});

it("a fast fling starts nothing until the scroll stops", async () => {
  const view = await mount();
  mockHarness.sign.mockClear();
  act(() => view.result.current.onScrollBeginDrag(scrollEvent(offsetY)));
  for (let y = 40; y <= 1000; y += 40) {
    offsetY = y;
    act(() => view.result.current.onScroll(scrollEvent(y)));
    await advance(16);
    expect(playingUrls().filter((url) => url !== urlFor("a"))).toEqual([]);
  }
  await advance(1500);
  expect(playingUrls()).toEqual([urlFor("c")]);
});

it("leaving the 60 percent zone pauses at once, then the next post takes over", async () => {
  const view = await mount();
  expect(playingUrls()).toEqual([urlFor("a")]);
  // 40 percent of a's media is 160 pt: go past it, too fast to settle.
  act(() => view.result.current.onScrollBeginDrag(scrollEvent(offsetY)));
  offsetY = 30;
  act(() => view.result.current.onScroll(scrollEvent(30)));
  await advance(120);
  offsetY = 200;
  act(() => view.result.current.onScroll(scrollEvent(200)));
  expect(playingUrls()).toEqual([]);
  expect(current()).toMatchObject({ postId: "a", visible: false });
  await scrollTo(view.result.current, 500, 4);
  await advance(1000);
  expect(playingUrls()).toEqual([urlFor("b")]);
});

it("keeps one player across posts", async () => {
  const view = await mount();
  for (const y of [500, 1000, 500, 0]) {
    await scrollTo(view.result.current, y, 3);
    await advance(1000);
    expect(playingUrls()).toHaveLength(1);
  }
  expect(mockHarness.players).toHaveLength(1);
});

it("prefetches only the next post's URL", async () => {
  await mount();
  expect(mockHarness.sign.mock.calls.map(([reel]) => reel.highlightId).sort()).toEqual(["h-a", "h-b"]);
  expect(mockHarness.players[0].replaceAsync).toHaveBeenCalledTimes(1);
});

it.each([
  ["active turns false", (view: any) => view.rerender({ ...view.props, active: false }), (view: any) => view.rerender(view.props)],
  ["the flag turns off", (view: any) => view.rerender({ ...view.props, enabled: false }), (view: any) => view.rerender(view.props)],
  ["the app goes to the background", () => appListener("background"), () => appListener("active")],
  ["Reduce Motion turns on", () => __setReduceMotionForTests(true), () => __setReduceMotionForTests(false)],
])("stops at once when %s, and comes back", async (_name, stop, start) => {
  const view = await mount();
  expect(playingUrls()).toHaveLength(1);
  act(() => void stop(view));
  expect(playingUrls()).toEqual([]);
  expect(current()).toBeNull();
  await advance(0);
  // The item is dropped, so no decoder is held while something else is on screen.
  expect(mockHarness.players[0].replaceAsync).toHaveBeenLastCalledWith(null);
  act(() => view.result.current.onScroll(scrollEvent(0)));
  await advance(2000);
  expect(playingUrls()).toEqual([]);
  act(() => void start(view));
  await advance(1000);
  expect(playingUrls()).toEqual([urlFor("a")]);
});

it.each([
  ["inactive from the start", { active: false }],
  ["flag off", { enabled: false }],
])("does nothing at all when %s", async (_name, props) => {
  const view = await mount(props);
  await scrollTo(view.result.current, 500, 3);
  await advance(2000);
  expect(mockHarness.sign).not.toHaveBeenCalled();
  expect(mockHarness.players).toHaveLength(0);
});

it("sign-out stops and stays stopped until the posts are replaced", async () => {
  const view = await mount();
  act(() => runHighlightStoreResets());
  expect(playingUrls()).toEqual([]);
  expect(current()).toBeNull();
  view.rerender({ ...view.props, active: false });
  view.rerender(view.props);
  await advance(2000);
  expect(playingUrls()).toEqual([]);
  view.rerender({ ...view.props, posts: [...POSTS] });
  await advance(2000);
  expect(playingUrls()).toEqual([urlFor("a")]);
});

it("stops at once when the playing post is removed, then picks another", async () => {
  const view = await mount();
  const next = POSTS.slice(1);
  act(() => view.rerender({ ...view.props, posts: next }));
  expect(playingUrls()).toEqual([]);
  act(() => view.result.current.registerMedia("a")(null));
  offsetY = 500; // b now sits where a was
  await advance(1000);
  expect(playingUrls()).toEqual([urlFor("b")]);
});

it("pauses when the playing card unmounts", async () => {
  const view = await mount();
  act(() => view.result.current.registerMedia("a")(null));
  expect(playingUrls()).toEqual([]);
});

it("an empty feed plays nothing", async () => {
  const view = await mount({ posts: [] });
  await advance(2000);
  expect(mockHarness.players).toHaveLength(0);
  view.unmount();
});

it("unmount stops and releases the player", async () => {
  const view = await mount();
  view.unmount();
  expect(playingUrls()).toEqual([]);
  await advance(2000);
  expect(mockHarness.players[0].release).toHaveBeenCalledTimes(1);
  expect(current()).toBeNull();
});

it("unmount in the middle of a swap releases the player and plays nothing", async () => {
  const view = await mount();
  mockHarness.holdLoads = true;
  await scrollTo(view.result.current, 500, 3);
  await advance(1000);
  expect(mockHarness.loads).toHaveLength(1);
  view.unmount();
  mockHarness.loads[0].ok();
  await advance(2000);
  expect(playingUrls()).toEqual([]);
  expect(mockHarness.players[0].release).toHaveBeenCalledTimes(1);
});

it("measures that never answer or throw leave the posters", async () => {
  const view = renderHook(() => useFeedAutoplay({ enabled: true, active: true, posts: POSTS }));
  act(() => {
    view.result.current.registerMedia("a")({ measureInWindow: () => undefined } as any);
    view.result.current.registerMedia("b")({
      measureInWindow: () => {
        throw new Error("gone");
      },
    } as any);
  });
  await advance(2000);
  expect(mockHarness.players).toHaveLength(0);
});

it("a layout change with no scroll stops a post that left, and remeasure() picks the next", async () => {
  const view = await mount();
  expect(playingUrls()).toEqual([urlFor("a")]);
  offsetY = 500; // something above the list's posts grew or shrank
  act(() => view.result.current.remeasure());
  await advance(1000);
  expect(playingUrls()).toEqual([urlFor("b")]);
  expect(mockHarness.players).toHaveLength(1);
});

it("looks again every second, so a missed layout change cannot leave a post playing off screen", async () => {
  await mount();
  offsetY = 10_000; // nothing is on screen, and no scroll or remeasure says so
  await advance(1100);
  expect(playingUrls()).toEqual([]);
  offsetY = 500;
  await advance(2000);
  expect(mockHarness.players[0].play).toHaveBeenCalledTimes(1); // nothing is looked for without a target
});

it("the look every second also moves on to the post now in the middle", async () => {
  await mount();
  offsetY = 500;
  await advance(2000);
  expect(playingUrls()).toEqual([urlFor("b")]);
});

it("keeps remeasure stable across renders", async () => {
  const view = await mount();
  const { remeasure } = view.result.current;
  view.rerender({ ...view.props, active: false, posts: [...POSTS] });
  expect(view.result.current.remeasure).toBe(remeasure);
  act(() => remeasure()); // inactive: nothing to look for
  await advance(1000);
  expect(playingUrls()).toEqual([]);
});

it("does not wait for a card that never answers its measure", async () => {
  offsetY = 500; // b is at the top of the list
  let late: (() => void) | null = null;
  const view = renderHook(() => useFeedAutoplay({ enabled: true, active: true, posts: POSTS }));
  act(() => {
    view.result.current.registerMedia("a")({
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
        late ??= () => cb(0, LIST_TOP + 100, 320, MEDIA); // the first look's answer
      },
    } as any);
    view.result.current.registerMedia("b")(box(1));
  });
  await advance(2000);
  expect(playingUrls()).toEqual([urlFor("b")]);
  act(() => late!()); // long after that look was decided, and another made since
  await advance(100);
  expect(playingUrls()).toEqual([urlFor("b")]);
});

/** A media box whose measure is answered only when the test says (the latest look's). */
function heldBox() {
  let answer: ((top: number) => void) | null = null;
  const node = {
    measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
      answer = (top) => cb(0, top, 320, MEDIA);
    },
  } as any;
  return { node, answer: (top: number) => act(() => answer!(top)) };
}

/** A media box in the middle of the list. */
const middleBox = {
  measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => cb(0, LIST_TOP + 100, 320, MEDIA),
} as any;

it("decides nothing against the playing post before its own card has answered", async () => {
  const view = await mount();
  expect(playingUrls()).toEqual([urlFor("a")]);
  const a = heldBox();
  act(() => {
    view.result.current.registerMedia("a")(a.node);
    view.result.current.registerMedia("b")(middleBox);
  });
  await advance(1500);
  expect(playingUrls()).toEqual([urlFor("a")]);
  a.answer(-1000); // it had left the screen
  await advance(1000);
  expect(playingUrls()).toEqual([urlFor("b")]);
});

it("stops the playing post when no card answers at all, until one does", async () => {
  const view = await mount();
  act(() => POSTS.forEach((post) => view.result.current.registerMedia(post.id)(heldBox().node)));
  await advance(1500);
  expect(playingUrls()).toEqual([]);
  act(() => view.result.current.registerMedia("a")(box(0)));
  await advance(1000);
  expect(playingUrls()).toEqual([urlFor("a")]);
});

it("coming back to the feed gives a failed post its tries again", async () => {
  let offline = true;
  const sign = mockHarness.sign.getMockImplementation()!;
  mockHarness.sign.mockImplementation((reel, options) => (offline ? Promise.resolve(null) : sign(reel, options)));
  const view = await mount();
  await advance(3000);
  expect(playingUrls()).toEqual([]);
  offline = false;
  act(() => view.rerender({ ...view.props, active: false }));
  act(() => view.rerender(view.props));
  await advance(1000);
  expect(playingUrls()).toEqual([urlFor("a")]);
});

it("a post that used up its errors offline plays again when the network returns", async () => {
  const view = await mount();
  network(false);
  for (let i = 0; i < MAX_POST_ERRORS; i++) {
    act(() => mockHarness.players[mockHarness.players.length - 1].emit("statusChange", { status: "error", error: { message: "offline" } }));
    await advance(31_000); // past the cooldown, so the next try is made
  }
  expect(mockHarness.players).toHaveLength(MAX_POST_ERRORS);
  await advance(120_000);
  expect(playingUrls()).toEqual([]);
  expect(mockHarness.players).toHaveLength(MAX_POST_ERRORS);
  network(true);
  await advance(1000);
  expect(playingUrls()).toEqual([urlFor("a")]);
  view.unmount();
});

it("pauses in the commit that blurs Home, ahead of anything that commit starts", async () => {
  const seen: number[] = [];
  const view = renderHook(
    (p: Props) => {
      const feed = useFeedAutoplay(p);
      // What a screen mounting in that commit would find (a camera setting up its audio).
      useLayoutEffect(() => void seen.push(playingUrls().length));
      return feed;
    },
    { initialProps: { enabled: true, active: true, posts: POSTS } as Props },
  );
  act(() => view.result.current.registerMedia("a")(box(0)));
  await advance(1000);
  expect(playingUrls()).toHaveLength(1);
  seen.length = 0;
  view.rerender({ enabled: true, active: false, posts: POSTS });
  expect(seen).toEqual([0]);
});

it("warns when a second feed becomes active", async () => {
  const warn = console.warn as jest.Mock;
  const first = await mount();
  expect(warn.mock.calls.filter(([text]) => String(text).includes("second"))).toHaveLength(0);
  const second = await mount();
  expect(warn.mock.calls.filter(([text]) => String(text).includes("second"))).toHaveLength(1);
  second.unmount();
  first.unmount();
  warn.mockClear();
  (await mount()).unmount();
  expect(warn.mock.calls.filter(([text]) => String(text).includes("second"))).toHaveLength(0);
});
