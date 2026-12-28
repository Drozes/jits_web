/**
 * The new Home (specs/home-feed 5, 5.1, 5.3) through the Home route: the
 * flag switch, the feed list, paging, held-back posts, blocks, seen marks,
 * both scopes, sign-out and the two seams (strip, silent playback).
 */
import * as React from "react";
import { AccessibilityInfo, AppState, Platform, SectionList, StyleSheet, Text, View } from "react-native";
import RNToast from "react-native-toast-message";
import { NavigationContext } from "@react-navigation/native";
import { act, fireEvent, render, within } from "@testing-library/react-native";

const mockPush = jest.fn();
const mockFocusCallbacks: (() => undefined | (() => void))[] = [];
// One object, as the real router is: rows must not redraw because of it.
const mockRouter = { push: mockPush, replace: jest.fn(), navigate: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  router: { push: (...a: unknown[]) => mockPush(...a) },
  useFocusEffect: (cb: () => undefined | (() => void)) => {
    const R = require("react");
    R.useEffect(() => {
      mockFocusCallbacks.push(cb);
      return cb();
    }, [cb]);
  },
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy({}, { get: (_t, prop: string) => (prop === "__esModule" ? true : stub) });
});
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/components/notifications/notification-bell", () => ({ NotificationBell: () => null }));
jest.mock("@/components/dashboard/recent-activity-section", () => ({
  RecentActivitySection: () => {
    const R = require("react");
    const RN = require("react-native");
    return R.createElement(RN.Text, null, "RecentActivitySection");
  },
}));
const mockClearImageMemory = jest.fn(() => Promise.resolve(true));
jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  const Image = (props: Record<string, unknown>) => R.createElement(RN.View, props);
  Image.clearMemoryCache = () => mockClearImageMemory();
  return { Image };
});

// Counts how often each card draws its text block.
const mockInfoRender = jest.fn();
jest.mock("@/components/home/feed/post-info", () => {
  const actual = jest.requireActual("@/components/home/feed/post-info");
  return {
    PostInfo: (props: { post: { id: string } }) => {
      const R = require("react");
      mockInfoRender(props.post.id);
      return R.createElement(actual.PostInfo, props);
    },
  };
});

// Mount every row: the list's window would otherwise leave the last ones out.
// removeClippedSubviews is the value the real tuning has on Android: the Home
// list must override it (jits-c336.1).
jest.mock("@/lib/matches/feed-list-tuning", () => ({
  FEED_LIST_TUNING: { initialNumToRender: 50, removeClippedSubviews: true },
}));

// The two seams other slices fill.
const mockStripProps = jest.fn();
jest.mock("@/components/home/mat-strip/home-mat-strip", () => ({
  HomeMatStrip: (props: Record<string, unknown>) => {
    const R = require("react");
    const RN = require("react-native");
    mockStripProps(props);
    return R.createElement(RN.View, { testID: "home-mat-strip" });
  },
}));
const mockAutoplay = jest.fn();
const mockRegisterMedia = jest.fn(() => () => {});
const mockRemeasure = jest.fn();
jest.mock("@/lib/home-feed/autoplay/use-feed-autoplay", () => {
  const value = {
    onScroll: jest.fn(),
    onScrollBeginDrag: jest.fn(),
    onScrollEndDrag: jest.fn(),
    onMomentumScrollEnd: jest.fn(),
    registerMedia: () => mockRegisterMedia(),
    remeasure: () => mockRemeasure(),
  };
  return {
    useFeedAutoplay: (opts: unknown) => {
      mockAutoplay(opts);
      return value;
    },
  };
});
jest.mock("@/components/home/feed/feed-silent-video", () => ({
  FeedSilentVideo: ({ postId }: { postId: string }) => {
    const R = require("react");
    const RN = require("react-native");
    return R.createElement(RN.View, { testID: `silent-video-${postId}` });
  },
}));
const mockOpenReel = jest.fn();
jest.mock("@/components/reels/open-reel", () => ({
  ...jest.requireActual("@/components/reels/open-reel"),
  openReelFromLane: (...a: unknown[]) => mockOpenReel(...a),
}));

// ---- server ----
let mockFlags: unknown;
const mockFeed = jest.fn();
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    rpc: (name: string, args?: Record<string, unknown>) => {
      if (name === "get_home_flags") return mockFlags;
      if (name === "get_home_feed") return mockFeed(args);
      return Promise.resolve({ data: null, error: { code: "PGRST202", message: "missing" } });
    },
  },
}));
const mockSign = jest.fn(async (keys: string[]) => keys.map((k) => `https://signed/${k}`));
jest.mock("@jits/shared/api/poster-signing", () => ({
  signPosterKeys: (_c: unknown, keys: string[]) => mockSign(keys),
}));
const mockMarkOwn = jest.fn(async (..._a: unknown[]) => ({ ok: true, data: null }));
const mockMarkPublic = jest.fn(async (..._a: unknown[]) => ({ ok: true, data: null }));
const mockLogEvent = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock("@jits/shared/api/highlight-share", () => ({
  ...jest.requireActual("@jits/shared/api/highlight-share"),
  getHighlightFlags: async () => ({ ok: true, data: { clipsEnabled: true, shareEnabled: true, publicEnabled: false } }),
  getPublicHighlights: async () => ({ ok: true, data: { enabled: false, items: [], nextBefore: null, nextBeforeId: null } }),
  getMyHighlights: async () => ({
    ok: true,
    data: { clipsEnabled: true, shareEnabled: true, items: [], nextBefore: null, nextBeforeId: null, inFlight: [] },
  }),
  markHighlightSeen: (...a: unknown[]) => mockMarkOwn(...a),
  markPublicHighlightSeen: (...a: unknown[]) => mockMarkPublic(...a),
  logHighlightShareEvent: (...a: unknown[]) => mockLogEvent(...a),
}));
jest.mock("@jits/shared/api/queries", () => ({
  getDashboardSummary: jest.fn(async () => ({
    stats: { wins: 5, losses: 2, draws: 1, win_streak: 0, best_win_streak: 4 },
    rank: { current: 7, best: 3 },
    recent_matches: [],
    recent_activity: [],
  })),
  getMyActiveMatch: jest.fn(async () => ({ ok: true, data: null })),
  signPosterKey: jest.fn(async () => null),
}));
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  getMyTimekeeping: async () => ({ ok: true, data: { match: null, endedSeat: null } }),
}));
jest.mock("@/lib/match-flow/use-timekeeper-enabled", () => ({
  useTimekeeperEnabled: () => ({ enabled: false, known: true }),
}));
jest.mock("@/lib/practice/use-has-ever-played", () => ({ useHasEverPlayed: () => true }));
jest.mock("@/lib/invites/use-invites-enabled", () => ({
  ...jest.requireActual("@/lib/invites/use-invites-enabled"),
  useInvitesEnabled: () => false,
}));
jest.mock("@/lib/notifications/handlers", () => ({ markNotificationRouterReady: jest.fn() }));
jest.mock("@/lib/error-tracking/sentry", () => ({
  captureMessage: jest.fn(),
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
}));

const mockAthlete = {
  id: "me",
  display_name: "Alex Mora",
  first_name: "Alex",
  last_name: "Mora",
  current_elo: 1200,
  highest_elo: 1250,
  status: "active",
  profile_photo_url: "me/p.jpg",
  primary_gym_id: "g1",
  is_bot: false,
  practice_match_offered_at: null,
  practice_match_completed_at: null,
};
let mockSignedIn = mockAthlete;
jest.mock("@/lib/auth/hooks", () => ({
  useRequireAthlete: () => ({ user: { id: "u1" }, athlete: mockSignedIn, isLoading: false }),
  useAuth: () => ({ refreshAthleteSoft: jest.fn(), athlete: mockAthlete }),
}));
jest.mock("@/lib/auth/auth-context", () => {
  const { createContext } = require("react");
  return { AuthContext: createContext(null) };
});

import AsyncStorage from "@react-native-async-storage/async-storage";
import DashboardScreen from "@/app/(app)/(tabs)/(home)/index";
import { markReelWatched } from "@/lib/highlight/reel-seen";
import { runHighlightStoreResets } from "@/lib/highlight/reset-registry";
import { HOME_FLAGS_WAIT_MS, homeFlagsStorageKey } from "@/lib/home-feed/use-home-flags";
import { FEED_EMPTY_PAGES, getFeedState } from "@/lib/home-feed/feed-store";
import { TOP_LATCH_MS } from "@/lib/home-feed/use-feed-scroll";
import { FEED_POLL_MS } from "@/lib/home-feed/use-home-feed";
import { PULL_SPINNER_MAX_MS } from "@/lib/cache/use-refocus-refetch";
import { OPEN_GUARD_MS } from "@/components/reels/use-reel-row";
import { useArenaMatchScreen } from "@/lib/arena/arena-store";
import { notifyHighlightsChanged } from "@/lib/highlight/highlight-store";
import { closeBell, openBell, registerBellHost } from "@/lib/notifications/bell-store";
import { __resetBlocksForTests } from "@/lib/moderation/block-store";
import { captureAppState } from "../support/app-state";
import { __resetToastTrackingForTests, toast, Toaster } from "@/components/ui/toast";
import { rawPage, type RawPageSpec, type RawPostSpec } from "../support/home-feed";

const page = (spec: RawPageSpec) => Promise.resolve({ data: rawPage(spec), error: null });
const flagsAnswer = (feed: boolean, autoplay = false) =>
  Promise.resolve({ data: { feed, autoplay, nearby_ask: true }, error: null });

const A: RawPostSpec = { id: "a", highlights: 3, relation: "friend" };
const B: RawPostSpec = { id: "b", athletes: ["me", "kit"], relation: "own", delta: 14, highlights: 3 };
const C: RawPostSpec = { id: "c", athletes: ["kit", "bram"], day: "2026-12-18", unseen: false };
const N: RawPostSpec = { id: "n", athletes: ["bram", "oz"], day: "2026-12-20" };

let mockNow = new Date("2026-12-21T12:00:00-05:00").getTime();
let app: ReturnType<typeof captureAppState>;

beforeEach(async () => {
  await AsyncStorage.clear();
  act(() => runHighlightStoreResets());
  __resetBlocksForTests({ athleteId: "me", loaded: true, settled: true });
  app = captureAppState();
  (AppState as { currentState: string }).currentState = "active";
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(Date, "now").mockImplementation(() => mockNow);
  mockPush.mockClear();
  mockFeed.mockReset();
  mockOpenReel.mockClear();
  mockAutoplay.mockClear();
  mockStripProps.mockClear();
  mockMarkOwn.mockClear();
  mockMarkPublic.mockClear();
  mockLogEvent.mockClear();
  mockFocusCallbacks.length = 0;
  mockSignedIn = mockAthlete;
  mockInfoRender.mockClear();
  mockSign.mockClear();
  mockClearImageMemory.mockClear();
  mockFlags = flagsAnswer(true);
});

afterEach(() => {
  app.restore();
  jest.restoreAllMocks();
});

const settle = () => act(async () => void (await new Promise((r) => setImmediate(r))));

async function renderHome() {
  const screen = render(<DashboardScreen />);
  await settle();
  await settle();
  return screen;
}

type Screen = Awaited<ReturnType<typeof renderHome>>;

/** Text the cover's label already says is hidden from VoiceOver, so also from queries. */
const HIDDEN = { includeHiddenElements: true };

const list = (s: Screen) => s.getByTestId("home-feed");
const postIds = (s: Screen) =>
  s.queryAllByTestId(/^home-post-media-/).filter((n) => typeof n.type === "string")
    .map((n) => String(n.props.testID).replace("home-post-media-", ""));

const atOffset = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y } } });

function scrollTo(s: Screen, y: number) {
  fireEvent.scroll(list(s), {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 390, height: 3000 },
      layoutMeasurement: { width: 390, height: 700 },
    },
  });
}

/** The tab regaining focus, past the re-read throttle. */
async function refocus() {
  mockNow += 5000;
  // Run the screen's focus effect again, and its cleanup so no timer outlives the test.
  await act(async () => void mockFocusCallbacks[mockFocusCallbacks.length - 1]()?.());
  await settle();
}

describe("Home with the feed flag off", () => {
  it("is today's Home and never reads the feed", async () => {
    mockFlags = flagsAnswer(false);
    const s = await renderHome();
    expect(s.getByText("RecentActivitySection")).toBeTruthy();
    expect(s.queryByTestId("home-feed")).toBeNull();
    expect(s.queryByTestId("home-mat-strip")).toBeNull();
    expect(mockFeed).not.toHaveBeenCalled();
  });

  it("is today's Home when the flags function does not exist yet", async () => {
    mockFlags = Promise.resolve({ data: null, error: { code: "PGRST202", message: "missing" } });
    const s = await renderHome();
    expect(s.getByText("RecentActivitySection")).toBeTruthy();
  });
});

describe("Home while the flags are unknown", () => {
  it("draws the new Home at once from the remembered answer", async () => {
    await AsyncStorage.setItem(homeFlagsStorageKey("me"), JSON.stringify({ feed: true, autoplay: false, nearbyAsk: false }));
    mockFlags = new Promise(() => {});
    mockFeed.mockImplementation(() => page({ posts: [A] }));
    const s = await renderHome();
    expect(s.getByTestId("home-feed")).toBeTruthy();
    expect(s.getByTestId("home-post-a")).toBeTruthy();
    // The strip's height depends on this flag: its first draw has the answer.
    expect(mockStripProps.mock.calls[0][0]).toEqual(expect.objectContaining({ nearbyAsk: false }));
  });

  it("shows the header and a skeleton, then today's Home, with nothing remembered", async () => {
    jest.useFakeTimers({ doNotFake: ["Date", "setImmediate"] });
    try {
      mockFlags = new Promise(() => {});
      const s = render(<DashboardScreen />);
      expect(s.getByTestId("header-elo-value")).toBeTruthy();
      expect(s.getByTestId("home-feed-skeleton")).toBeTruthy();
      expect(s.getByLabelText("Loading")).toBeTruthy();
      expect(mockStripProps).not.toHaveBeenCalled();
      await act(async () => void jest.advanceTimersByTime(HOME_FLAGS_WAIT_MS));
      expect(s.queryByTestId("home-feed-skeleton")).toBeNull();
      expect(s.queryByTestId("home-feed")).toBeNull();
      s.unmount();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("Android subview clipping on the Home list", () => {
  it("is off while the list is empty and once posts arrive, whatever the shared tuning says", async () => {
    let answer!: (value: unknown) => void;
    mockFeed.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const s = await renderHome();
    // Explicitly false, not unset: it has to reach the native view both times.
    expect(postIds(s)).toEqual([]);
    expect(list(s).props.removeClippedSubviews).toBe(false);
    await act(async () => void answer({ data: rawPage({ posts: [A] }), error: null }));
    await settle();
    expect(postIds(s)).toEqual(["a"]);
    expect(list(s).props.removeClippedSubviews).toBe(false);
  });
});

describe("silent playback by platform, with the server's autoplay flag on", () => {
  beforeEach(() => {
    mockFlags = flagsAnswer(true, true);
    mockFeed.mockImplementation(() => page({ posts: [A] }));
  });

  it.each([
    ["ios", true],
    ["android", false],
  ] as const)("on %s is enabled: %s (jits-c336.2)", async (os, enabled) => {
    jest.replaceProperty(Platform, "OS", os);
    await renderHome();
    expect(mockAutoplay).toHaveBeenLastCalledWith(expect.objectContaining({ enabled }));
  });
});

describe("the new Home", () => {
  beforeEach(() => {
    mockFeed.mockImplementation(() => page({ posts: [B, A, C] }));
  });

  it("draws the strip, the switch and the posts in the server's order under day headings", async () => {
    const s = await renderHome();
    expect(s.getByTestId("header-elo-value")).toBeTruthy();
    expect(s.getByTestId("home-mat-strip")).toBeTruthy();
    expect(mockStripProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ athlete: mockAthlete, focused: true, nearbyAsk: true }),
    );
    expect(s.getByRole("radio", { name: "For you" })).toBeTruthy();
    expect(s.getByRole("radio", { name: "My gym" })).toBeTruthy();
    expect(postIds(s)).toEqual(["b", "a", "c"]);
    expect(s.getByLabelText("Saturday, December 19. 10th Lantern Marrowby, 3 highlights")).toBeTruthy();
    expect(s.getByLabelText("Friday, December 18. 10th Lantern Marrowby, 1 highlight")).toBeTruthy();
    expect(s.queryByText("RecentActivitySection")).toBeNull();
    expect(s.queryByTestId("home-highlights")).toBeNull();
    expect(s.getByTestId("home-feed-end")).toBeTruthy();
  });

  it("shows each post's title, method, tag, NEW and the viewer's own rating change", async () => {
    const s = await renderHome();
    const own = within(s.getByTestId("home-post-b"));
    expect(own.getByText("You", HIDDEN)).toBeTruthy();
    expect(own.getByText("beat", HIDDEN)).toBeTruthy();
    expect(own.getByRole("link", { name: "Kit Vale, athlete profile" })).toBeTruthy();
    expect(own.getByText("Rear naked choke at 3:51", HIDDEN)).toBeTruthy();
    expect(within(own.getByTestId("home-post-delta-b", HIDDEN)).getByText(/14/, HIDDEN)).toBeTruthy();
    expect(own.getByText("24s")).toBeTruthy();
    expect(own.getByTestId("home-post-new-b")).toBeTruthy();
    const friend = within(s.getByTestId("home-post-a"));
    expect(friend.getByText("FRIEND")).toBeTruthy();
    expect(friend.queryByTestId("home-post-delta-a", HIDDEN)).toBeNull();
    expect(s.queryByTestId("home-post-new-c")).toBeNull();
    expect(
      s.getByLabelText(
        "Watch Nico Ferrowick beat Oz Quillfeather, Rear naked choke at 3:51, 24 seconds. Friend. New",
      ),
    ).toBeTruthy();
    expect(s.getByTestId("silent-video-a")).toBeTruthy();
    expect(s.getByTestId("home-post-poster-a")).toBeTruthy();
  });

  it("gives VoiceOver the cover's label and the names, and no repeat of either", async () => {
    const s = await renderHome();
    const own = within(s.getByTestId("home-post-b"));
    expect(own.getByRole("button", { name: /^Watch your reel: .*Rear naked choke.*up 14/ })).toBeTruthy();
    expect(own.getByRole("link", { name: "Kit Vale, athlete profile" })).toBeTruthy();
    expect(own.queryByText("beat")).toBeNull();
    expect(own.queryByText("Rear naked choke at 3:51")).toBeNull();
    expect(own.queryByTestId("home-post-delta-b")).toBeNull();
  });

  it("keeps the day on one line, so a new date cannot push the reader", async () => {
    const s = await renderHome();
    const heading = s.getByLabelText("Saturday, December 19. 10th Lantern Marrowby, 3 highlights");
    const lines = within(heading).UNSAFE_getAllByType(Text).map((t) => t.props.numberOfLines);
    // The date, its unseen measured copy, the gym name, the dot and the count.
    expect(lines).toEqual([1, 1, 1, 1, 1]);
  });

  it("holds the cards' slot at its height while the reader is past it", async () => {
    const s = await renderHome();
    const cards = () => s.getByTestId("home-cards");
    const block = { nativeEvent: { layout: { height: 104, width: 390, x: 0, y: 0 } } };
    fireEvent(s.getByTestId("home-cards-block"), "layout", block);
    expect(cards().props.style).toBeUndefined();
    scrollTo(s, 600);
    expect(cards().props.style).toEqual({ height: 120, overflow: "hidden" });
    scrollTo(s, 0);
    expect(cards().props.style).toBeUndefined();
  });

  it("opens an athlete's profile from their name", async () => {
    const s = await renderHome();
    fireEvent.press(s.getByLabelText("Oz Quillfeather, athlete profile"));
    expect(mockPush).toHaveBeenCalledWith("/athlete/oz");
    expect(mockOpenReel).not.toHaveBeenCalled();
  });

  it("opens the viewer on the feed's reels in feed order, alternates behind their post", async () => {
    mockFeed.mockImplementation(() => page({ posts: [B, { ...A, relation: "timed_by_you", alternates: ["h-a2"] }, C] }));
    const s = await renderHome();
    await act(async () => void fireEvent.press(s.getByTestId("home-post-media-a")));
    await act(async () => void (await new Promise((r) => setTimeout(r, 120))));
    expect(mockOpenReel).toHaveBeenCalledTimes(1);
    const opts = mockOpenReel.mock.calls[0][1];
    expect(opts.lane).toBe("home");
    expect(opts.items.map((i: { highlightId: string }) => i.highlightId)).toEqual(["h-b", "h-a", "h-a2", "h-c"]);
    expect(opts.startIndex).toBe(1);
    expect(opts.items[0]).toMatchObject({ isOwn: true, source: "own" });
    expect(opts.items[1]).toMatchObject({ isOwn: false });
    // Another athlete's reel is never logged to the own-only funnel.
    expect(mockLogEvent).not.toHaveBeenCalled();
  });

  const openTarget = { cover: "home-post-media-a", text: "home-post-info-a" } as const;
  const passTime = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

  it.each([
    ["text", "text"],
    ["cover", "cover"],
    ["cover", "text"],
  ] as const)("opens one viewer from a double tap, %s then %s", async (first, second) => {
    const s = await renderHome();
    // Neither press is awaited: the second lands while the first still measures.
    await act(async () => {
      void fireEvent.press(s.getByTestId(openTarget[first]));
      void fireEvent.press(s.getByTestId(openTarget[second]));
    });
    await passTime(120);
    expect(mockOpenReel).toHaveBeenCalledTimes(1);
  });

  it("holds the guard for OPEN_GUARD_MS after an open, then opens again", async () => {
    const s = await renderHome();
    const tap = () => act(async () => void fireEvent.press(s.getByTestId(openTarget.cover)));
    await tap();
    await passTime(120);
    await tap();
    await passTime(120);
    expect(mockOpenReel).toHaveBeenCalledTimes(1);
    await passTime(OPEN_GUARD_MS);
    await tap();
    await passTime(120);
    expect(mockOpenReel).toHaveBeenCalledTimes(2);
  });

  it("lets the next tap through after an open that failed", async () => {
    const s = await renderHome();
    mockOpenReel.mockImplementationOnce(() => {
      throw new Error("no viewer");
    });
    await act(async () => {
      // The row's press returns the open's promise, so its failure is caught here.
      await expect(fireEvent.press(s.getByTestId(openTarget.text)) as unknown as Promise<void>).rejects.toThrow(
        "no viewer",
      );
    });
    await passTime(OPEN_GUARD_MS + 20);
    await act(async () => void fireEvent.press(s.getByTestId(openTarget.cover)));
    await passTime(120);
    expect(mockOpenReel).toHaveBeenCalledTimes(2);
  });

  it("logs a tap on the viewer's own reel", async () => {
    const s = await renderHome();
    await act(async () => void fireEvent.press(s.getByTestId("home-post-media-b")));
    await act(async () => void (await new Promise((r) => setTimeout(r, 120))));
    expect(mockLogEvent).toHaveBeenCalledWith(
      expect.anything(),
      "h-b",
      "home_card_tapped",
      expect.objectContaining({ source: "home", surface: "feed", position: 0 }),
    );
  });

  it("clears NEW when a reel is watched, own or not, with the same server marks", async () => {
    const s = await renderHome();
    await act(async () => void (await markReelWatched({ highlightId: "h-b", version: 1, isOwn: true }, { notify: false })));
    await act(async () => void (await markReelWatched({ highlightId: "h-a", version: 1, isOwn: false })));
    expect(s.queryByTestId("home-post-new-b")).toBeNull();
    expect(s.queryByTestId("home-post-new-a")).toBeNull();
    expect(mockMarkOwn).toHaveBeenCalledTimes(1);
    expect(mockMarkPublic).toHaveBeenCalledTimes(1);
  });

  it("removes a blocked athlete's posts at once and brings them back on unblock", async () => {
    const s = await renderHome();
    mockFeed.mockImplementation(() => page({ posts: [B, C] }));
    await act(async () => __resetBlocksForTests({ athleteId: "me", ids: new Set(["nico"]) }));
    expect(postIds(s)).toEqual(["b", "c"]);
    await settle();
    // Unblock shows at once, before any read answers.
    mockFeed.mockImplementation(() => new Promise(() => {}));
    await act(async () => __resetBlocksForTests({ athleteId: "me" }));
    expect(postIds(s)).toEqual(["b", "a", "c"]);
  });

  it("hands playback the posts, and stops it under a sheet", async () => {
    mockFlags = flagsAnswer(true, true);
    await renderHome();
    expect(mockAutoplay).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, active: true }));
    const last = mockAutoplay.mock.calls[mockAutoplay.mock.calls.length - 1][0];
    expect(last.posts.map((p: { id: string }) => p.id)).toEqual(["b", "a", "c"]);
    expect(mockRegisterMedia).toHaveBeenCalled();
    const unregister = registerBellHost(() => {});
    act(() => openBell());
    expect(mockAutoplay).toHaveBeenLastCalledWith(expect.objectContaining({ active: false }));
    act(() => closeBell());
    expect(mockAutoplay).toHaveBeenLastCalledWith(expect.objectContaining({ active: true }));
    act(() => unregister());
  });

  it("has playback look again when the list is laid out or its content grows, with no scroll", async () => {
    const s = await renderHome();
    mockRemeasure.mockClear();
    fireEvent(list(s), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });
    expect(mockRemeasure).toHaveBeenCalledTimes(1);
    fireEvent(list(s), "contentSizeChange", 390, 3200);
    expect(mockRemeasure).toHaveBeenCalledTimes(2);
  });
});

describe("new posts while reading", () => {
  beforeEach(() => {
    mockFeed.mockImplementation(() => page({ posts: [A, C] }));
  });

  it("appear at once when the reader is at the top", async () => {
    const s = await renderHome();
    mockFeed.mockImplementation(() => page({ posts: [N, A, C] }));
    await refocus();
    expect(postIds(s)).toEqual(["n", "a", "c"]);
    expect(s.queryByTestId("home-new-highlights")).toBeNull();
  });

  it("are held back further down, and go in once the button has brought the reader up", async () => {
    const s = await renderHome();
    // The native anchor is gone for good: it moved the list on its own.
    expect(list(s).props.maintainVisibleContentPosition).toBeUndefined();
    scrollTo(s, 600);
    mockFeed.mockImplementation(() => page({ posts: [N, A, C] }));
    await refocus();
    expect(postIds(s)).toEqual(["a", "c"]);
    expect(s.getByLabelText("1 new highlight")).toBeTruthy();
    await act(async () => void fireEvent.press(s.getByTestId("home-new-highlights")));
    await act(async () => void (await new Promise((r) => setTimeout(r, 30))));
    expect(postIds(s)).toEqual(["a", "c"]);
    scrollTo(s, 0);
    expect(postIds(s)).toEqual(["n", "a", "c"]);
    expect(s.queryByTestId("home-new-highlights")).toBeNull();
  });

  it("offer no button until the day heading is stuck, so it never covers the strip or the switch", async () => {
    const s = await renderHome();
    fireEvent(s.getByTestId("home-top"), "layout", { nativeEvent: { layout: { height: 300, width: 390, x: 0, y: 0 } } });
    scrollTo(s, 200);
    mockFeed.mockImplementation(() => page({ posts: [N, A, C] }));
    await refocus();
    // Held all the same: only the button waits.
    expect(postIds(s)).toEqual(["a", "c"]);
    expect(s.queryByTestId("home-new-highlights")).toBeNull();
    scrollTo(s, 300);
    expect(s.getByLabelText("1 new highlight")).toBeTruthy();
    scrollTo(s, 100);
    expect(s.queryByTestId("home-new-highlights")).toBeNull();
  });

  it("are not jumped to under a finger that rests on the list during the scroll up", async () => {
    const s = await renderHome();
    scrollTo(s, 600);
    mockFeed.mockImplementation(() => page({ posts: [N, A, C] }));
    await refocus();
    jest.useFakeTimers({ doNotFake: ["Date", "setImmediate"] });
    try {
      await act(async () => void fireEvent.press(s.getByTestId("home-new-highlights")));
      // A touch with no drag: it stops the native scroll and must end ours.
      fireEvent(list(s), "touchStart");
      await act(async () => void jest.advanceTimersByTime(TOP_LATCH_MS + 100));
      expect(postIds(s)).toEqual(["a", "c"]);
      expect(s.getByLabelText("1 new highlight")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it("appear when the reader scrolls back to the top themselves", async () => {
    const s = await renderHome();
    scrollTo(s, 600);
    mockFeed.mockImplementation(() => page({ posts: [N, A, C] }));
    await refocus();
    scrollTo(s, 0);
    act(() => {
      fireEvent(list(s), "momentumScrollEnd", { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    });
    expect(postIds(s)).toEqual(["n", "a", "c"]);
  });

  it("are shown by a pull to refresh at the top", async () => {
    const s = await renderHome();
    mockFeed.mockImplementation(() => page({ posts: [N, C] }));
    await act(async () => void list(s).props.refreshControl.props.onRefresh());
    await settle();
    expect(postIds(s)).toEqual(["n", "c"]);
  });

  it("are held when the reader has moved on before the pull is answered", async () => {
    const s = await renderHome();
    let answer: (v: unknown) => void = () => {};
    mockFeed.mockImplementation(() => new Promise((r) => (answer = r)));
    await act(async () => void list(s).props.refreshControl.props.onRefresh());
    scrollTo(s, 600);
    await act(async () => answer({ data: rawPage({ posts: [N, A, C] }), error: null }));
    await settle();
    expect(postIds(s)).toEqual(["a", "c"]);
    expect(s.getByLabelText("1 new highlight")).toBeTruthy();
  });
});

describe("paging", () => {
  const cursor = { at: "x", id: "c" };

  it("adds the next page with the server's cursor, never a post twice", async () => {
    mockFeed.mockImplementation((args: { p_cursor?: unknown }) =>
      args.p_cursor ? page({ posts: [C, N] }) : page({ posts: [A, C], cursor }),
    );
    const s = await renderHome();
    expect(s.queryByTestId("home-feed-end")).toBeNull();
    await act(async () => void fireEvent(list(s), "onEndReached"));
    await settle();
    expect(mockFeed).toHaveBeenLastCalledWith(expect.objectContaining({ p_cursor: cursor }));
    expect(getFeedState("me", "for_you").posts.map((p) => p.id)).toEqual(["a", "c", "n"]);
    expect(s.getByTestId("home-feed-end")).toBeTruthy();
  });

  it("offers Try again when a later page fails", async () => {
    let fail = true;
    mockFeed.mockImplementation((args: { p_cursor?: unknown }) => {
      if (!args.p_cursor) return page({ posts: [A], cursor });
      return fail ? Promise.resolve({ data: null, error: { message: "boom" } }) : page({ posts: [C] });
    });
    const s = await renderHome();
    await act(async () => void fireEvent(list(s), "onEndReached"));
    await settle();
    expect(s.getByTestId("home-feed-more-failed")).toBeTruthy();
    fail = false;
    await act(async () => void fireEvent.press(s.getByTestId("home-feed-more-failed-action")));
    await settle();
    expect(postIds(s)).toEqual(["a", "c"]);
  });
});

describe("the viewer paging the feed", () => {
  const cursor = { at: "x", id: "a" };
  const openViewer = async (s: Screen) => {
    await act(async () => void fireEvent.press(s.getByTestId("home-post-media-a")));
    await act(async () => void (await new Promise((r) => setTimeout(r, 120))));
    return mockOpenReel.mock.calls[0][1].loadMore as () => Promise<{ highlightId: string }[]>;
  };

  it("reads the next page and hands over what follows", async () => {
    mockFeed.mockImplementation((args: { p_cursor?: unknown }) =>
      args.p_cursor ? page({ posts: [A, C] }) : page({ posts: [A], cursor }),
    );
    const s = await renderHome();
    const loadMore = await openViewer(s);
    let next: { highlightId: string }[] = [];
    await act(async () => void (next = await loadMore()));
    expect(next.map((i) => i.highlightId)).toEqual(["h-c"]);
    await act(async () => void (next = await loadMore()));
    expect(next).toEqual([]);
    expect(postIds(s)).toEqual(["a", "c"]);
  });

  it("reads past pages it already has when the list came back shorter", async () => {
    const pages: Record<string, () => ReturnType<typeof page>> = {
      x: () => page({ posts: [C], cursor: { at: "x2", id: "c" } }),
      y: () => page({ posts: [C], cursor: { at: "y2", id: "c" } }),
      y2: () => page({ posts: [{ id: "older" }] }),
    };
    let head: RawPageSpec = { posts: [A], cursor };
    mockFeed.mockImplementation((args: { p_cursor?: { at: string } }) =>
      args.p_cursor ? pages[args.p_cursor.at]() : page(head),
    );
    const s = await renderHome();
    const loadMore = await openViewer(s);
    await act(async () => void (await loadMore()));
    head = { posts: [N, A], cursor: { at: "y", id: "a" } };
    await act(async () => void list(s).props.refreshControl.props.onRefresh());
    await settle();
    let next: { highlightId: string }[] = [];
    await act(async () => void (next = await loadMore()));
    expect(next.map((i) => i.highlightId)).toEqual(["h-older"]);
  });

  it("rejects when the page fails, so the viewer can try again", async () => {
    mockFeed.mockImplementation((args: { p_cursor?: unknown }) =>
      args.p_cursor
        ? Promise.resolve({ data: null, error: { message: "boom" } })
        : page({ posts: [A], cursor }),
    );
    const s = await renderHome();
    const loadMore = await openViewer(s);
    await act(async () => void (await expect(loadMore()).rejects.toThrow()));
  });
});

describe("empty and failed states", () => {
  it("offers one way into the Arena when there is nothing at all", async () => {
    mockFeed.mockImplementation(() => page({ posts: [] }));
    const s = await renderHome();
    expect(s.getByText("No highlights yet.")).toBeTruthy();
    fireEvent.press(s.getByTestId("home-feed-empty-action"));
    expect(mockPush).toHaveBeenCalledWith("/arena");
  });

  it("switches scope, and says when the gym has nothing yet", async () => {
    mockFeed.mockImplementation((args: { p_scope: string }) =>
      args.p_scope === "my_gym" ? page({ posts: [], scope: "my_gym" }) : page({ posts: [A] }),
    );
    const s = await renderHome();
    await act(async () => void fireEvent.press(s.getByRole("radio", { name: "My gym" })));
    await settle();
    expect(mockFeed).toHaveBeenLastCalledWith(expect.objectContaining({ p_scope: "my_gym" }));
    expect(s.getByText("Nothing from your gym yet.")).toBeTruthy();
    await act(async () => void fireEvent.press(s.getByTestId("home-feed-empty-gym-action")));
    await settle();
    expect(postIds(s)).toEqual(["a"]);
  });

  it("remembers the chosen scope for the app session", async () => {
    mockFeed.mockImplementation((args: { p_scope: string }) =>
      args.p_scope === "my_gym" ? page({ posts: [C], scope: "my_gym" }) : page({ posts: [A] }),
    );
    const first = await renderHome();
    await act(async () => void fireEvent.press(first.getByRole("radio", { name: "My gym" })));
    await settle();
    first.unmount();
    const again = await renderHome();
    expect(again.getByRole("radio", { name: "My gym" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(postIds(again)).toEqual(["c"]);
  });

  it("asks for a home gym when there is none, and opens profile setup", async () => {
    mockFeed.mockImplementation((args: { p_scope: string }) =>
      page({ posts: [], hasGym: false, scope: args.p_scope as "my_gym" }),
    );
    const s = await renderHome();
    await act(async () => void fireEvent.press(s.getByRole("radio", { name: "My gym" })));
    await settle();
    expect(s.getByText("No home gym yet.")).toBeTruthy();
    fireEvent.press(s.getByTestId("home-feed-no-gym-action"));
    expect(mockPush).toHaveBeenCalledWith("/profile-setup");
  });

  it("says the read failed and recovers on Try again, keeping the strip", async () => {
    mockFeed.mockImplementation(() => Promise.resolve({ data: null, error: { message: "boom" } }));
    const s = await renderHome();
    expect(s.getByText("Could not load highlights.")).toBeTruthy();
    expect(s.getByTestId("home-mat-strip")).toBeTruthy();
    mockFeed.mockImplementation(() => page({ posts: [A] }));
    await act(async () => void fireEvent.press(s.getByTestId("home-feed-error-action")));
    await settle();
    expect(postIds(s)).toEqual(["a"]);
  });

  it("shows the skeleton while the first page is on its way", async () => {
    mockFeed.mockImplementation(() => new Promise(() => {}));
    const s = await renderHome();
    expect(s.getByTestId("home-feed-skeleton")).toBeTruthy();
    expect(s.getByTestId("home-mat-strip")).toBeTruthy();
  });

  it("drops the lists on sign-out", async () => {
    mockFeed.mockImplementation(() => page({ posts: [A] }));
    const s = await renderHome();
    s.unmount();
    act(() => runHighlightStoreResets());
    expect(getFeedState("me", "for_you")).toMatchObject({ status: "loading", posts: [] });
  });

  it("drops a read that was in flight across a sign-out", async () => {
    let answer: (v: unknown) => void = () => {};
    mockFeed.mockImplementation(() => new Promise((r) => (answer = r)));
    const s = await renderHome();
    s.unmount();
    act(() => runHighlightStoreResets());
    await act(async () => answer({ data: rawPage({ posts: [A] }), error: null }));
    await settle();
    expect(getFeedState("me", "for_you").posts).toEqual([]);
  });
});

const frame = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
const pressNew = async (s: Screen) => {
  await act(async () => void fireEvent.press(s.getByTestId("home-new-highlights")));
  await frame();
};
const layout = (s: Screen, id: string, height: number) =>
  fireEvent(s.getByTestId(`home-post-${id}`), "layout", { nativeEvent: { layout: { height, width: 358, x: 0, y: 0 } } });
const autoplayIds = () =>
  (mockAutoplay.mock.calls[mockAutoplay.mock.calls.length - 1][0].posts as { id: string }[]).map((p) => p.id);

describe("decoded cover memory", () => {
  // Each post id gets its own poster path.
  const many = Array.from({ length: 12 }, (_, i) => ({ ...A, id: `m${i}` }));
  const load = (s: Screen, i: number) => fireEvent(s.getByTestId(`home-post-poster-m${i}`, HIDDEN), "load");

  it("is dropped on every tenth new cover, never for a repeat, a render or a poll", async () => {
    mockFeed.mockImplementation(() => page({ posts: many }));
    const s = await renderHome();
    for (let i = 0; i < 9; i += 1) load(s, i);
    load(s, 0);
    await refocus();
    scrollTo(s, 400);
    expect(mockClearImageMemory).not.toHaveBeenCalled();
    load(s, 9);
    expect(mockClearImageMemory).toHaveBeenCalledTimes(1);
    load(s, 10);
    load(s, 11);
    expect(mockClearImageMemory).toHaveBeenCalledTimes(1);
  });

  it("is dropped when the app goes to the background", async () => {
    mockFeed.mockImplementation(() => page({ posts: many }));
    await renderHome();
    expect(mockClearImageMemory).not.toHaveBeenCalled();
    await act(async () => app.returnToApp());
    expect(mockClearImageMemory).toHaveBeenCalledTimes(1);
  });

  it("is left alone with the feed flag off", async () => {
    mockFlags = flagsAnswer(false);
    await renderHome();
    await act(async () => app.returnToApp());
    expect(mockClearImageMemory).not.toHaveBeenCalled();
  });
});

describe("a poll with no news", () => {
  it("redraws no card, and a change redraws only its own", async () => {
    mockFeed.mockImplementation(() => page({ posts: [B, A, C] }));
    const s = await renderHome();
    mockInfoRender.mockClear();
    await refocus();
    expect(mockFeed).toHaveBeenCalledTimes(2);
    expect(mockInfoRender).not.toHaveBeenCalled();
    mockFeed.mockImplementation(() => page({ posts: [B, { ...A, method: "Armbar" }, C] }));
    await refocus();
    expect(s.getByText("Armbar at 3:51", HIDDEN)).toBeTruthy();
    expect([...new Set(mockInfoRender.mock.calls.map((c) => c[0]))]).toEqual(["a"]);
  });
});

describe("what triggers a re-read on the screen", () => {
  beforeEach(() => {
    mockFeed.mockImplementation(() => page({ posts: [A] }));
  });

  it("the 60 s timer while Home is focused", async () => {
    jest.useFakeTimers({ doNotFake: ["Date", "setImmediate"] });
    try {
      const s = await renderHome();
      const before = mockFeed.mock.calls.length;
      mockNow += FEED_POLL_MS;
      await act(async () => void jest.advanceTimersByTime(FEED_POLL_MS));
      await settle();
      expect(mockFeed).toHaveBeenCalledTimes(before + 1);
      s.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it("a return to the foreground", async () => {
    await renderHome();
    const before = mockFeed.mock.calls.length;
    await act(async () => app.returnToApp());
    await settle();
    expect(mockFeed).toHaveBeenCalledTimes(before + 1);
  });

  it("leaving a match", async () => {
    await renderHome();
    const before = mockFeed.mock.calls.length;
    function MatchScreen() {
      useArenaMatchScreen();
      return null;
    }
    const match = render(<MatchScreen />);
    await act(async () => match.unmount());
    await settle();
    expect(mockFeed).toHaveBeenCalledTimes(before + 1);
  });

  it("a highlight becoming ready", async () => {
    await renderHome();
    const before = mockFeed.mock.calls.length;
    await act(async () => notifyHighlightsChanged());
    await settle();
    expect(mockFeed).toHaveBeenCalledTimes(before + 1);
  });
});

describe("another account on the mounted screen", () => {
  it("drops the first athlete's posts and reads the new one's", async () => {
    mockFeed.mockImplementation(() => page({ posts: [A] }));
    const s = await renderHome();
    expect(postIds(s)).toEqual(["a"]);
    mockFeed.mockImplementation(() => page({ posts: [C] }));
    mockSignedIn = { ...mockAthlete, id: "other" };
    act(() => runHighlightStoreResets());
    s.rerender(<DashboardScreen />);
    await settle();
    await settle();
    expect(postIds(s)).toEqual(["c"]);
    expect(getFeedState("me", "for_you").posts).toEqual([]);
  });
});

describe("the reader's way back to the top", () => {
  const N2: RawPostSpec = { id: "n2", athletes: ["kit", "nico"], day: "2026-12-21" };

  it("adds nothing until the list is there, then everything newest", async () => {
    mockFeed.mockImplementation(() => page({ posts: [A, C] }));
    const s = await renderHome();
    scrollTo(s, 600);
    mockFeed.mockImplementation(() => page({ posts: [N, A, C] }));
    await refocus();
    await pressNew(s);
    mockFeed.mockImplementation(() => page({ posts: [N2, N, A, C] }));
    scrollTo(s, 400);
    await refocus();
    expect(postIds(s)).toEqual(["a", "c"]);
    expect(s.getByLabelText("2 new highlights")).toBeTruthy();
    scrollTo(s, 0);
    expect(postIds(s)).toEqual(["n2", "n", "a", "c"]);
  });

  it("keeps a session's old count while its new posts are held", async () => {
    const later: RawPostSpec = { id: "n3", athletes: ["bram", "oz"], highlights: 4 };
    mockFeed.mockImplementation(() => page({ posts: [A, C] }));
    const s = await renderHome();
    scrollTo(s, 600);
    mockFeed.mockImplementation(() => page({ posts: [later, { ...A, highlights: 4 }, C] }));
    await refocus();
    expect(s.getByLabelText("1 new highlight")).toBeTruthy();
    expect(s.getByLabelText("Saturday, December 19. 10th Lantern Marrowby, 3 highlights")).toBeTruthy();
    scrollTo(s, 0);
    await act(async () => void fireEvent(list(s), "momentumScrollEnd", atOffset(0)));
    expect(s.getByLabelText("Saturday, December 19. 10th Lantern Marrowby, 4 highlights")).toBeTruthy();
  });

  it("shows what was held after a status bar tap", async () => {
    mockFeed.mockImplementation(() => page({ posts: [A, C] }));
    const s = await renderHome();
    scrollTo(s, 600);
    mockFeed.mockImplementation(() => page({ posts: [N, A, C] }));
    await refocus();
    await act(async () => void fireEvent(list(s), "scrollToTop"));
    expect(postIds(s)).toEqual(["n", "a", "c"]);
  });
});

describe("a post that goes while the reader is further down", () => {
  const D: RawPostSpec = { id: "d", athletes: ["bram", "kit"], day: "2026-12-18" };

  async function reading() {
    mockFeed.mockImplementation(() => page({ posts: [B, A, C] }));
    const s = await renderHome();
    layout(s, "a", 517);
    scrollTo(s, 900);
    return s;
  }

  const expectGone = (s: Screen) => {
    const gone = s.getByTestId("home-post-gone-a");
    expect(StyleSheet.flatten(gone.props.style)).toMatchObject({ height: 517 });
    expect(within(gone).getByText("Highlight removed")).toBeTruthy();
    expect(within(gone).queryByText(/Nico|Quillfeather/)).toBeNull();
    expect(s.queryByTestId("home-post-a")).toBeNull();
    expect(s.queryByTestId("home-post-media-a")).toBeNull();
    expect(autoplayIds()).not.toContain("a");
  };

  it("keeps its place, at its height, when the server drops it", async () => {
    const s = await reading();
    mockFeed.mockImplementation(() => page({ posts: [B, C] }));
    await refocus();
    expectGone(s);
    await act(async () => void fireEvent.press(s.getByTestId("home-post-media-b")));
    await act(async () => void (await new Promise((r) => setTimeout(r, 120))));
    const items = mockOpenReel.mock.calls[0][1].items as { highlightId: string }[];
    expect(items.map((i) => i.highlightId)).toEqual(["h-b", "h-c"]);
    // The list is replaced by a pull from the top: the place goes.
    scrollTo(s, 0);
    await act(async () => void list(s).props.refreshControl.props.onRefresh());
    await settle();
    expect(s.queryByTestId("home-post-gone-a")).toBeNull();
    expect(postIds(s)).toEqual(["b", "c"]);
  });

  it("keeps its place when its athlete is blocked, and returns on unblock", async () => {
    const s = await reading();
    mockFeed.mockImplementation(() => page({ posts: [B, C] }));
    await act(async () => __resetBlocksForTests({ athleteId: "me", ids: new Set(["nico"]) }));
    await settle();
    expectGone(s);
    // Unblock shows at once, before any read answers.
    mockFeed.mockImplementation(() => new Promise(() => {}));
    await act(async () => __resetBlocksForTests({ athleteId: "me" }));
    expect(postIds(s)).toEqual(["b", "a", "c"]);
  });

  it("loses its kept place on arriving at the top, with nothing held", async () => {
    const s = await reading();
    mockFeed.mockImplementation(() => page({ posts: [B, C] }));
    await refocus();
    expectGone(s);
    scrollTo(s, 0);
    await act(async () => void fireEvent(list(s), "momentumScrollEnd", atOffset(0)));
    expect(s.queryByTestId("home-post-gone-a")).toBeNull();
    expect(postIds(s)).toEqual(["b", "c"]);
  });

  it("just leaves when the reader is at the top", async () => {
    mockFeed.mockImplementation(() => page({ posts: [B, A, C] }));
    const s = await renderHome();
    mockFeed.mockImplementation(() => page({ posts: [B, C] }));
    await refocus();
    expect(postIds(s)).toEqual(["b", "c"]);
    expect(s.queryByTestId("home-post-gone-a")).toBeNull();
  });

  it("drops the kept places on a scope switch", async () => {
    const s = await reading();
    mockFeed.mockImplementation((args: { p_scope: string }) =>
      args.p_scope === "my_gym" ? page({ posts: [D], scope: "my_gym" }) : page({ posts: [B, C] }),
    );
    await refocus();
    expectGone(s);
    await act(async () => void fireEvent.press(s.getByRole("radio", { name: "My gym" })));
    await settle();
    mockFeed.mockImplementation(() => new Promise(() => {}));
    await act(async () => void fireEvent.press(s.getByRole("radio", { name: "For you" })));
    expect(s.queryByTestId("home-post-gone-a")).toBeNull();
    expect(postIds(s)).toEqual(["b", "c"]);
  });

  it("refreshes the session's count where it stands", async () => {
    const s = await reading();
    mockFeed.mockImplementation(() => page({ posts: [{ ...B, highlights: 2 }, C] }));
    await refocus();
    expect(s.getByLabelText("Saturday, December 19. 10th Lantern Marrowby, 2 highlights")).toBeTruthy();
  });
});

describe("pages with nothing this build can draw", () => {
  const cursor = { at: "x", id: "z" };
  const unknown = (next: unknown) =>
    Promise.resolve({
      data: { ...rawPage({ cursor: next as Record<string, unknown> }), items: [{ kind: "gym_news", id: "g" }] },
      error: null,
    });

  it("reads on to the posts behind them", async () => {
    mockFeed.mockImplementation((args: { p_cursor?: unknown }) => (args.p_cursor ? page({ posts: [A] }) : unknown(cursor)));
    const s = await renderHome();
    expect(postIds(s)).toEqual(["a"]);
  });

  it("gives up after a few pages with a retry, not an empty feed", async () => {
    mockFeed.mockImplementation(() => unknown(cursor));
    const s = await renderHome();
    expect(mockFeed).toHaveBeenCalledTimes(FEED_EMPTY_PAGES);
    expect(s.queryByText("No highlights yet.")).toBeNull();
    expect(s.getByTestId("home-feed-more-failed")).toBeTruthy();
    mockFeed.mockImplementation(() => page({ posts: [A] }));
    await act(async () => void fireEvent.press(s.getByTestId("home-feed-more-failed-action")));
    await settle();
    expect(postIds(s)).toEqual(["a"]);
  });
});

describe("the viewer when the list is replaced under its page", () => {
  it("asks again of the new list instead of failing", async () => {
    const cursor = { at: "x", id: "a" };
    let answer: (v: unknown) => void = () => {};
    mockFeed.mockImplementation((args: { p_cursor?: unknown }) =>
      args.p_cursor ? new Promise((r) => (answer = r)) : page({ posts: [A], cursor }),
    );
    const s = await renderHome();
    await act(async () => void fireEvent.press(s.getByTestId("home-post-media-a")));
    await act(async () => void (await new Promise((r) => setTimeout(r, 120))));
    const loadMore = mockOpenReel.mock.calls[0][1].loadMore as () => Promise<{ highlightId: string }[]>;
    let pending!: Promise<{ highlightId: string }[]>;
    await act(async () => void (pending = loadMore()));
    mockFeed.mockImplementation((args: { p_cursor?: unknown }) =>
      args.p_cursor ? page({ posts: [C] }) : page({ posts: [B, A], cursor }),
    );
    await act(async () => void list(s).props.refreshControl.props.onRefresh());
    await settle();
    let next: { highlightId: string }[] = [];
    await act(async () => {
      answer({ data: rawPage({ posts: [N] }), error: null });
      next = await pending;
    });
    expect(next.map((i) => i.highlightId)).toEqual(["h-c"]);
  });
});

describe("large text, touch targets and covers", () => {
  beforeEach(() => {
    mockFeed.mockImplementation(() => page({ posts: [A] }));
  });

  const slopOf = (s: Screen, name: string) =>
    s.getByRole("link", { name: `${name}, athlete profile` }).props.hitSlop as { top: number; bottom: number };

  it("gives each name a 44 pt target that stays off the other's line", async () => {
    const s = await renderHome();
    const first = slopOf(s, "Nico Ferrowick");
    const second = slopOf(s, "Oz Quillfeather");
    for (const slop of [first, second]) expect(slop.top + slop.bottom + 21).toBeGreaterThanOrEqual(44);
    // When the title wraps, the second name sits under the first.
    expect(first.bottom).toBe(0);
    expect(second.top).toBe(0);
    // The room for that slop is inside the row, so a parent does not clip it.
    expect(StyleSheet.flatten(s.getByTestId("home-post-title-a").props.style)).toMatchObject({
      paddingVertical: 23,
      marginVertical: -23,
    });
  });

  it("gives a lone name its target on both sides", async () => {
    mockFeed.mockImplementation(() => page({ posts: [B] }));
    const s = await renderHome();
    // "You beat Kit Vale": "You" is not a link.
    expect(slopOf(s, "Kit Vale")).toMatchObject({ top: 12, bottom: 12 });
  });

  it("lets a media chip grow with the text", async () => {
    const s = await renderHome();
    const chip = within(s.getByTestId("home-post-new-a"))
      .UNSAFE_getAllByType(View)
      .map((v) => StyleSheet.flatten(v.props.style))
      .find((style) => style?.minHeight === 20);
    expect(chip).toBeTruthy();
    expect(chip).not.toHaveProperty("height");
  });

  it("signs a cover that failed to load once more", async () => {
    const s = await renderHome();
    mockSign.mockClear();
    mockSign.mockImplementation(async (keys) => keys.map((k) => `https://again/${k}`));
    await act(async () => void fireEvent(s.getByTestId("home-post-poster-a"), "error", { error: "403" }));
    await settle();
    expect(s.getByTestId("home-post-poster-a").props.source.uri).toContain("https://again/");
    await act(async () => void fireEvent(s.getByTestId("home-post-poster-a"), "error", { error: "403" }));
    await settle();
    expect(mockSign).toHaveBeenCalledTimes(1);
    mockSign.mockImplementation(async (keys) => keys.map((k) => `https://signed/${k}`));
  });
});

describe("a slow pull to refresh", () => {
  const spinning = (s: Screen) => list(s).props.refreshControl.props.refreshing as boolean;
  const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

  beforeEach(() => {
    mockFeed.mockImplementation(() => page({ posts: [A, C] }));
    jest.useFakeTimers({ doNotFake: ["Date", "setImmediate"] });
  });
  afterEach(() => jest.useRealTimers());

  async function slowPull(s: Screen) {
    let answer: (v: unknown) => void = () => {};
    mockFeed.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    await act(async () => void list(s).props.refreshControl.props.onRefresh());
    return async (posts: RawPostSpec[]) => {
      await act(async () => answer({ data: rawPage({ posts }), error: null }));
      await settle();
    };
  }

  it("stops spinning after 10 s, and the late answer still shows at the top", async () => {
    const s = await renderHome();
    const answer = await slowPull(s);
    await wait(PULL_SPINNER_MAX_MS - 1);
    expect(spinning(s)).toBe(true);
    await wait(1);
    expect(spinning(s)).toBe(false);
    await answer([N, A, C]);
    expect(postIds(s)).toEqual(["n", "a", "c"]);
    s.unmount();
  });

  it("leaves a reader further down where they are, and holds the late answer", async () => {
    const s = await renderHome();
    const answer = await slowPull(s);
    scrollTo(s, 600);
    // The test list has no scroll view behind it: stand one in to hear scrolls.
    const moved = jest.fn();
    jest.spyOn(SectionList.prototype, "getScrollResponder").mockReturnValue({ scrollTo: moved } as never);
    const movedTo = jest.spyOn(SectionList.prototype, "scrollToLocation");
    await wait(PULL_SPINNER_MAX_MS);
    expect(spinning(s)).toBe(false);
    await answer([N, A, C]);
    expect(postIds(s)).toEqual(["a", "c"]);
    expect(s.getByLabelText("1 new highlight")).toBeTruthy();
    expect(moved).not.toHaveBeenCalled();
    expect(movedTo).not.toHaveBeenCalled();
    // The same spy does see the reader's own jump to the newest.
    await act(async () => void fireEvent.press(s.getByTestId("home-new-highlights")));
    expect(moved).toHaveBeenCalled();
    s.unmount();
  });

  it("is not stopped by an earlier pull's late answer", async () => {
    const s = await renderHome();
    const first = await slowPull(s);
    await wait(PULL_SPINNER_MAX_MS);
    await act(async () => void fireEvent.press(s.getByRole("radio", { name: "My gym" })));
    await settle();
    const second = await slowPull(s);
    await first([A, C]);
    expect(spinning(s)).toBe(true);
    await second([A, C]);
    expect(spinning(s)).toBe(false);
    s.unmount();
  });

  it("is not cut short by the cap of an earlier pull that was answered", async () => {
    const s = await renderHome();
    const first = await slowPull(s);
    await wait(1000);
    await first([A, C]);
    expect(spinning(s)).toBe(false);
    await wait(4000);
    const second = await slowPull(s);
    // 10 s after the first pull began, 5 s after the second.
    await wait(PULL_SPINNER_MAX_MS - 5000);
    expect(spinning(s)).toBe(true);
    await wait(5000);
    expect(spinning(s)).toBe(false);
    await second([A, C]);
    s.unmount();
  });
});

describe("a failed pull to refresh", () => {
  const SAID = "Could not refresh. Check your connection and try again.";
  const refused = () => Promise.resolve({ data: null, error: { message: "boom" } });
  const offline = () => Promise.reject(new TypeError("Network request failed"));
  const summary = () => jest.requireMock("@jits/shared/api/queries").getDashboardSummary as jest.Mock;
  let show: jest.SpyInstance;
  let hide: jest.SpyInstance;
  let said: jest.SpyInstance;

  beforeEach(() => {
    __resetToastTrackingForTests();
    show = jest.spyOn(RNToast, "show").mockImplementation(() => {});
    hide = jest.spyOn(RNToast, "hide").mockImplementation(() => {});
    said = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    // Already a mock in React Native's setup: its calls outlive a restore.
    said.mockClear();
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockFeed.mockImplementation(() => page({ posts: [B, A, C] }));
  });

  const shown = () => show.mock.calls.map(([params]) => params.text1 as string);
  async function pull(s: Screen) {
    await act(async () => void list(s).props.refreshControl.props.onRefresh());
    await settle();
  }

  it.each([
    ["the server refuses", refused],
    ["there is no network", offline],
  ])("is said once, seen and heard, when %s; the posts stay as they were", async (_name, answer) => {
    const s = await renderHome();
    // Every drawn node's place in the tree, its style and its words.
    type Node = string | { type: string; props: { style?: unknown }; children: Node[] | null };
    const drawn = (n: Node): unknown => (typeof n === "string" ? n : [n.type, n.props.style, n.children?.map(drawn)]);
    const before = drawn(s.toJSON() as unknown as Node);
    mockFeed.mockImplementation(answer);
    await pull(s);
    expect(show).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error", text1: "Could not refresh", text2: "Check your connection and try again." }),
    );
    expect(said.mock.calls).toEqual([[SAID]]);
    expect(postIds(s)).toEqual(["b", "a", "c"]);
    // Nothing in the list changed, so nothing above the reader changed height.
    expect(drawn(s.toJSON() as unknown as Node)).toEqual(before);
    expect(list(s).props.refreshControl.props.refreshing).toBe(false);
  });

  it("is said when the pull joins a background read already on its way", async () => {
    const s = await renderHome();
    let answer: (v: unknown) => void = () => {};
    mockFeed.mockImplementation(() => new Promise((r) => (answer = r)));
    await act(async () => app.returnToApp());
    await act(async () => void list(s).props.refreshControl.props.onRefresh());
    await act(async () => answer({ data: null, error: { message: "boom" } }));
    // The read the pull asked for, after the one it joined.
    await act(async () => answer({ data: null, error: { message: "boom" } }));
    await settle();
    expect(shown()).toEqual(["Could not refresh"]);
  });

  it("says nothing when a background read fails: focus, the timer, the foreground", async () => {
    jest.useFakeTimers({ doNotFake: ["Date", "setImmediate"] });
    try {
      const s = await renderHome();
      mockFeed.mockImplementation(refused);
      const before = mockFeed.mock.calls.length;
      await refocus();
      mockNow += FEED_POLL_MS;
      await act(async () => void jest.advanceTimersByTime(FEED_POLL_MS));
      await settle();
      await act(async () => app.returnToApp());
      await act(async () => notifyHighlightsChanged());
      await settle();
      expect(mockFeed.mock.calls.length).toBeGreaterThanOrEqual(before + 4);
      expect(show).not.toHaveBeenCalled();
      s.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it("says nothing when the pull works", async () => {
    const s = await renderHome();
    await pull(s);
    expect(show).not.toHaveBeenCalled();
  });

  it("leaves it to the error panel when there are no posts", async () => {
    mockFeed.mockImplementation(refused);
    const s = await renderHome();
    await pull(s);
    expect(s.getByText("Could not load highlights.")).toBeTruthy();
    expect(show).not.toHaveBeenCalled();
  });

  it("goes away on the next read that works", async () => {
    const s = await renderHome();
    mockFeed.mockImplementation(refused);
    await pull(s);
    // Another failure leaves it up.
    await act(async () => app.returnToApp());
    await settle();
    expect(hide).not.toHaveBeenCalled();
    mockFeed.mockImplementation(() => page({ posts: [B, A, C] }));
    await act(async () => app.returnToApp());
    await settle();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it("never takes another toast with it, and a skipped read is not a success", async () => {
    const s = await renderHome();
    mockFeed.mockImplementation(refused);
    await pull(s);
    // Inside the throttle: nothing is read.
    await act(async () => void mockFocusCallbacks[mockFocusCallbacks.length - 1]()?.());
    await settle();
    expect(hide).not.toHaveBeenCalled();
    act(() => toast.info("Something else"));
    mockFeed.mockImplementation(() => page({ posts: [B, A, C] }));
    await act(async () => app.returnToApp());
    await settle();
    expect(hide).not.toHaveBeenCalled();
  });

  it("does not stack over repeated pulls", async () => {
    show.mockRestore();
    const s = await renderHome();
    const host = render(<Toaster />);
    mockFeed.mockImplementation(refused);
    await pull(s);
    await pull(s);
    await pull(s);
    expect(host.getAllByTestId("toast-error").filter((n) => typeof n.type === "string")).toHaveLength(1);
    host.unmount();
  });

  it("is said once when a second pull joins a read hung past the spinner", async () => {
    jest.useFakeTimers({ doNotFake: ["Date", "setImmediate"] });
    try {
      const s = await renderHome();
      const fail = await slowPull(s);
      mockFeed.mockImplementation(refused);
      await act(async () => void jest.advanceTimersByTime(PULL_SPINNER_MAX_MS));
      await pull(s);
      await fail();
      expect(shown()).toEqual(["Could not refresh"]);
      expect(said.mock.calls).toEqual([[SAID]]);
      s.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  // The pull re-reads the cards' summary too, which has a message of its own.
  it("is the one message when the summary fails on the same pull, after the feed", async () => {
    const s = await renderHome();
    let fail: (e: Error) => void = () => {};
    summary().mockImplementationOnce(() => new Promise((_r, reject) => (fail = reject)));
    mockFeed.mockImplementation(refused);
    await pull(s);
    await act(async () => fail(new Error("Failed to load dashboard")));
    await settle();
    expect(shown()).toEqual(["Could not refresh"]);
  });

  it("takes the summary's place when the summary failed first", async () => {
    const s = await renderHome();
    let answer: (v: unknown) => void = () => {};
    summary().mockImplementationOnce(() => Promise.reject(new Error("Failed to load dashboard")));
    mockFeed.mockImplementation(() => new Promise((r) => (answer = r)));
    await act(async () => void list(s).props.refreshControl.props.onRefresh());
    await settle();
    await act(async () => answer({ data: null, error: { message: "boom" } }));
    await settle();
    expect(shown()).toEqual(["Could not load dashboard", "Could not refresh"]);
  });

  it("leaves the summary's message alone when the feed read works", async () => {
    const s = await renderHome();
    summary().mockImplementationOnce(() => Promise.reject(new Error("Failed to load dashboard")));
    await pull(s);
    expect(shown()).toEqual(["Could not load dashboard"]);
  });

  /** Pulls with the read left unanswered; the returned call fails it. */
  async function slowPull(s: Screen) {
    let answer: (v: unknown) => void = () => {};
    mockFeed.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    await act(async () => void list(s).props.refreshControl.props.onRefresh());
    return async () => {
      await act(async () => answer({ data: null, error: { message: "boom" } }));
      await settle();
    };
  }

  const toScope = async (s: Screen, name: "For you" | "My gym") => {
    await act(async () => void fireEvent.press(s.getByRole("radio", { name })));
    await settle();
  };

  it("is not said over the other scope's list when the reader switched during the pull", async () => {
    const s = await renderHome();
    const fail = await slowPull(s);
    await toScope(s, "My gym");
    expect(postIds(s)).toEqual(["b", "a", "c"]);
    await fail();
    expect(show).not.toHaveBeenCalled();
  });

  it("is said when the reader is back on the pulled scope by the time it fails", async () => {
    const s = await renderHome();
    const fail = await slowPull(s);
    await toScope(s, "My gym");
    await toScope(s, "For you");
    await fail();
    expect(shown()).toEqual(["Could not refresh"]);
  });

  it("is not said once the reader has left Home", async () => {
    const listeners: Record<string, (() => void)[]> = { focus: [], blur: [] };
    let focused = true;
    const navigation = {
      isFocused: () => focused,
      addListener: (name: string, cb: () => void) => {
        (listeners[name] ??= []).push(cb);
        return () => {};
      },
    };
    const s = render(
      <NavigationContext.Provider value={navigation as never}>
        <DashboardScreen />
      </NavigationContext.Provider>,
    );
    await settle();
    await settle();
    const fail = await slowPull(s);
    act(() => {
      focused = false;
      listeners.blur.forEach((cb) => cb());
    });
    await fail();
    expect(show).not.toHaveBeenCalled();
    s.unmount();
  });

  it("is not said once Home has gone from the screen", async () => {
    const s = await renderHome();
    const fail = await slowPull(s);
    s.unmount();
    await fail();
    expect(show).not.toHaveBeenCalled();
    expect(said).not.toHaveBeenCalled();
  });

  it("is not said for a pull that was in flight across a sign-out, over the lists read since", async () => {
    const first = await renderHome();
    const fail = await slowPull(first);
    act(() => runHighlightStoreResets());
    first.unmount();
    const again = await renderHome();
    expect(postIds(again)).toEqual(["b", "a", "c"]);
    await fail();
    expect(show).not.toHaveBeenCalled();
  });

  it("is not said when the pull is answered with the feed turned off", async () => {
    const s = await renderHome();
    mockFeed.mockImplementation(() => page({ posts: [], enabled: false }));
    await pull(s);
    expect(show).not.toHaveBeenCalled();
    expect(postIds(s)).toEqual(["b", "a", "c"]);
  });

  it("is said when the read throws", async () => {
    const s = await renderHome();
    // A new post has a cover to sign, and the signer throws.
    mockFeed.mockImplementation(() => page({ posts: [N, B, A, C] }));
    mockSign.mockImplementationOnce(() => Promise.reject(new TypeError("Network request failed")));
    await pull(s);
    expect(shown()).toEqual(["Could not refresh"]);
    expect(postIds(s)).toEqual(["b", "a", "c"]);
  });
});
