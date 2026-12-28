/**
 * The new Home's list keeps every post where it is, at every scroll position.
 * React Native's sticky wrapper made the list file each day heading at y = 0.
 * Its render window and its spacers are worked out from those places, so posts
 * on screen were left out, or jumped by several cards and kept jumping while
 * the scroll stood still.
 *
 * The test plays the native side: each view reports its layout against its
 * parent, so a heading's cell, which sits inside the sticky wrapper, says y = 0.
 */
import * as React from "react";
import { act, render } from "@testing-library/react-native";
import { HomeFeedScreen } from "@/components/home/feed/home-feed-screen";

// The preset's stand-in ScrollView has no sticky wrappers.
jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");

interface Shape {
  /** Posts in each day, newest day first. */
  days: number[];
  /** The list's own height, and the width it is laid out at. */
  viewport: number;
  width: number;
  /** Heights in points: the block above the feed, a day heading, the posts (in turn). */
  top: number;
  heading: number;
  posts: number[];
}

let mockShape: Shape;
let mockSections: { session: { key: string }; data: { id: string; reel: { posterPath: null } }[] }[] = [];

const mockFeed = {
  get posts() {
    return mockSections.flatMap((s) => s.data);
  },
  get sections() {
    return mockSections;
  },
  goneIds: new Set<string>(),
  posters: new Map<string, string>(),
  status: "ready",
  hasMore: false,
  loadingMore: false,
  loadMoreFailed: false,
  newCount: 0,
  scope: "for_you",
  hasGym: true,
  isUnseen: () => false,
  refresh: jest.fn(),
  pull: jest.fn(() => Promise.resolve()),
  loadMore: jest.fn(),
  setScope: jest.fn(),
  setAtTop: jest.fn(),
  showNew: jest.fn(),
  resignPoster: jest.fn(),
};
const mockCards = { refresh: jest.fn(), refreshActiveMatch: jest.fn() };
const mockViewer = { open: jest.fn(), registerNode: jest.fn(), hiddenPostId: null };
const mockAutoplay = {
  registerMedia: () => () => undefined,
  remeasure: jest.fn(),
  onScroll: jest.fn(),
  onScrollBeginDrag: jest.fn(),
  onScrollEndDrag: jest.fn(),
  onMomentumScrollEnd: jest.fn(),
};

jest.mock("@/lib/home-feed/use-home-feed", () => ({ AT_TOP_OFFSET: 4, useHomeFeed: () => mockFeed }));
jest.mock("@/lib/dashboard/use-home-cards", () => ({ useHomeCards: () => mockCards }));
jest.mock("@/lib/home-feed/use-open-feed-reel", () => ({ useOpenFeedReel: () => mockViewer }));
jest.mock("@/lib/home-feed/autoplay/use-feed-autoplay", () => ({ useFeedAutoplay: () => mockAutoplay }));
jest.mock("@/lib/home-feed/use-overlay-open", () => ({ useOverlayOpen: () => false }));
jest.mock("@/lib/home-feed/use-image-memory-bound", () => ({ useImageMemoryBound: () => () => undefined }));
jest.mock("@/lib/home-feed/feed-model", () => ({ toReelItem: () => ({}) }));
jest.mock("@/lib/cache/use-refocus-refetch", () => ({ PULL_SPINNER_MAX_MS: 1000 }));
jest.mock("@/lib/highlight/highlight-store", () => ({ requestBellRefresh: jest.fn() }));
jest.mock("@/lib/navigation/use-screen-focused", () => ({ useScreenFocused: () => true }));
jest.mock("@/lib/motion", () => ({ useAppActive: () => true, useReduceMotion: () => false }));
jest.mock("@/lib/theme/use-theme", () => ({ useThemedTokens: () => ({ textTertiary: "#888888" }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockView = (testID: string) => {
  const R = require("react");
  const { View } = require("react-native");
  return R.createElement(View, { testID });
};
jest.mock("@/components/home/feed/home-top", () => ({ HomeTop: () => mockView("top") }));
jest.mock("@/components/home/feed/day-heading", () => ({
  DayHeading: ({ session }: { session: { key: string } }) => mockView(`heading-${session.key}`),
}));
jest.mock("@/components/home/feed/feed-post-card", () => ({
  FeedPostCard: ({ post }: { post: { id: string } }) => mockView(`post-${post.id}`),
  FeedPostGone: () => null,
}));
jest.mock("@/components/home/feed/feed-skeleton", () => ({ FeedSkeleton: () => null }));
jest.mock("@/components/home/feed/feed-states", () => ({ FeedEmpty: () => null, FeedFooter: () => null }));
jest.mock("@/components/home/feed/new-highlights-button", () => ({ NewHighlightsButton: () => null }));

const postHeight = (index: number) => mockShape.posts[index % mockShape.posts.length];

/** Where every post really is, in list content points. */
function placesOf(shape: Shape) {
  const posts: { id: string; y: number; height: number }[] = [];
  let y = shape.top;
  let index = 0;
  for (const section of mockSections) {
    y += shape.heading;
    for (const post of section.data) {
      const height = postHeight(index++);
      posts.push({ id: post.id, y, height });
      y += height;
    }
  }
  return { posts, length: y };
}

/** The parts of a rendered node read here (react-test-renderer ships no types). */
interface Node {
  type: unknown;
  props: any;
  children: (Node | string)[];
  find: (match: (n: Node) => boolean) => Node;
  findAll: (match: (n: Node) => boolean) => Node[];
}

const hostChildren = (node: Node): Node[] =>
  node.children.flatMap((child) =>
    typeof child === "string" ? [] : typeof child.type === "string" ? [child] : hostChildren(child),
  );

const ids = (node: Node) =>
  node.findAll((n) => typeof n.type === "string" && !!n.props.testID).map((n) => n.props.testID as string);

const layout = (y: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y, width: mockShape.width, height } },
});

function mount(shape: Shape) {
  mockShape = shape;
  let next = 0;
  mockSections = shape.days.map((count, day) => ({
    session: { key: `s${day}` },
    data: Array.from({ length: count }, () => ({ id: `p${next++}`, reel: { posterPath: null } })),
  }));
  const places = placesOf(shape);
  const screen = render(<HomeFeedScreen athlete={{ id: "a1" } as never} flags={{ autoplay: false } as never} />);
  const scrollView = () => (screen.UNSAFE_root as unknown as Node).find((n) => typeof n.type === "string" && !!n.props.onScroll);
  const content = () => hostChildren(scrollView()).find((n) => n.props.onLayout)!;

  /** The height the phone would give a child of the list content. */
  const heightOf = (node: Node): number => {
    const inside = [node.props.testID as string | undefined, ...ids(node)];
    if (inside.includes("top")) return shape.top;
    if (inside.some((id) => id?.startsWith("heading-"))) return shape.heading;
    const post = inside.find((id) => id?.startsWith("post-"));
    if (post) return postHeight(Number(post.slice("post-p".length)));
    const style = [node.props.style].flat(3).find((s) => s && typeof s.height === "number");
    // A spacer. The phone ignores a negative height.
    return style ? Math.max(0, style.height) : 0;
  };

  /** One native layout pass. Returns where each mounted post ended up. */
  const layoutPass = () => {
    // Read the whole tree first: a layout event can unmount what comes after it.
    let y = 0;
    const drawn = new Map<string, number>();
    const events: (() => void)[] = [];
    for (const child of hostChildren(content())) {
      const height = heightOf(child);
      const at = y;
      const post = [child.props.testID as string | undefined, ...ids(child)].find((id) => id?.startsWith("post-"));
      if (post) drawn.set(post.slice("post-".length), at);
      const outer = child.props.onLayout;
      // Anything nested is measured against its parent, which is `child`.
      const inner = hostChildren(child).map((n) => n.props.onLayout);
      events.push(() => {
        outer?.(layout(at, height));
        inner.forEach((report) => report?.(layout(0, height)));
      });
      y += height;
    }
    act(() => {
      events.forEach((report) => report());
      content().props.onLayout(layout(0, y));
      jest.advanceTimersByTime(100);
    });
    return drawn;
  };
  const passes = (count: number) => Array.from({ length: count }, layoutPass);

  const scrollTo = (offset: number) => {
    act(() => {
      scrollView().props.onScroll({
        timeStamp: Date.now(),
        persist: () => undefined,
        nativeEvent: {
          contentOffset: { x: 0, y: offset },
          contentSize: { width: shape.width, height: places.length },
          layoutMeasurement: { width: shape.width, height: shape.viewport },
          zoomScale: 1,
        },
      });
      jest.advanceTimersByTime(600);
    });
  };

  act(() => scrollView().props.onLayout?.(layout(0, shape.viewport)));
  passes(4);
  return { screen, places, scrollTo, passes };
}

/**
 * Scrolls to the end and back in steps of `step`, and at each still offset lays
 * the list out several times. Every post on screen must be drawn, at its own
 * place, on every pass.
 */
function faults(shape: Shape, step: number): string[] {
  const { screen, places, scrollTo, passes } = mount(shape);
  const out: string[] = [];
  const end = places.length - shape.viewport;
  const down = Array.from({ length: Math.ceil(end / step) + 1 }, (_, i) => Math.min(i * step, end));
  for (const offset of [...down, ...[...down].reverse()]) {
    scrollTo(offset);
    passes(3);
    for (const drawn of passes(3)) {
      for (const post of places.posts) {
        if (post.y >= offset + shape.viewport || post.y + post.height <= offset) continue;
        const at = drawn.get(post.id);
        if (at !== post.y) out.push(`${post.id}@${offset} ${at === undefined ? "missing" : `moved ${at - post.y}`}`);
      }
    }
    if (out.length > 8) break; // enough to say where
  }
  screen.unmount();
  return out;
}

/** The days of the feed where the post blinked and jumped: 13 posts, one page. */
const BETA_DAYS = [2, 2, 5, 2, 1, 1];
/** A 402 pt wide phone; titles of one and two lines. */
const PHONE = { viewport: 662, width: 402, heading: 76, posts: [551, 568] };

const LONG_DAYS = Array.from({ length: 36 }, (_, day) => [2, 5, 1, 3, 4, 2][day % 6]); // 102 posts

describe("the Home feed list", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each<[string, Shape, number]>([
    ["13 posts, under the empty strip", { ...PHONE, days: BETA_DAYS, top: 180 }, 20],
    ["13 posts, under the invite card and the strip", { ...PHONE, days: BETA_DAYS, top: 330 }, 20],
    ["13 posts, small phone", { viewport: 520, width: 375, heading: 76, posts: [518, 535], days: BETA_DAYS, top: 180 }, 20],
    ["13 posts, large phone, large text", { viewport: 760, width: 440, heading: 112, posts: [640, 690], days: BETA_DAYS, top: 230 }, 20],
    ["102 posts", { ...PHONE, days: LONG_DAYS, top: 180 }, 200],
    ["102 posts, small phone, large text", { viewport: 520, width: 375, heading: 112, posts: [590, 640], days: LONG_DAYS, top: 230 }, 200],
  ])("keeps every post on screen in place, down and back up: %s", (_, shape, step) => {
    expect(faults(shape, step)).toEqual([]);
  });

  it("still draws only a window of a long feed", () => {
    const { screen, scrollTo, passes } = mount({ ...PHONE, days: LONG_DAYS, top: 180 });
    let most = 0;
    for (let offset = 0; offset < 40_000; offset += 400) {
      scrollTo(offset);
      passes(3);
      most = Math.max(most, screen.queryAllByTestId(/^post-/).length);
    }
    // Seven screens of posts, and the first four the list always keeps.
    expect(most).toBeGreaterThan(4);
    expect(most).toBeLessThanOrEqual(16);
  });
});
