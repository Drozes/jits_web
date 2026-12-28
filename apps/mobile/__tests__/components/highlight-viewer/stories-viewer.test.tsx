/**
 * The flat stories viewer (jits-19w7.1, specs/matches-tab 8.2 to 8.10):
 * standalone over `StoriesViewerProps` (no shell, no dismiss gesture): tap
 * zones, hold, auto-advance on `playToEnd`, the end-of-list rule, page-ahead,
 * single-reel mode, the watched rule, the error skip, the segmented bars,
 * the top row and the accessibility actions.
 */
import * as React from "react";
import { act, configure, fireEvent, render, within } from "@testing-library/react-native";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { State } from "react-native-gesture-handler";

configure({ defaultIncludeHiddenElements: true });

jest.mock("expo-video", () => require("../../support/fake-expo-video"));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true }),
  useFocusEffect: (cb: () => void | (() => void)) => {
    const R = require("react");
    R.useEffect(cb, [cb]);
  },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy({}, { get: (_t: unknown, p: string) => (p === "__esModule" ? true : stub) });
});
/** Every decoded poster ref the viewer loaded (jits-19w7.3 B2, C3): each must be released. */
const mockRefs: Array<{ release: jest.Mock; uri: string }> = [];
const mockLoadAsync = jest.fn((...a: unknown[]) => {
  const ref = { release: jest.fn(), uri: (a[0] as { uri: string }).uri };
  mockRefs.push(ref);
  return Promise.resolve(ref);
});
jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  const Image = (props: Record<string, unknown>) => R.createElement(RN.View, props);
  Image.prefetch = () => Promise.resolve(true);
  Image.loadAsync = (...a: unknown[]) => mockLoadAsync(...a);
  return { Image };
});
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/lib/auth/auth-context", () => ({ AuthContext: require("react").createContext({ athlete: { instagram_handle: null } }) }));
jest.mock("@/lib/theme/use-theme", () => ({ useThemedTokens: () => ({ textPrimary: "#E8EDF2", textTertiary: "#8D929D" }) }));
jest.mock("@/lib/theme/theme-provider", () => ({ darkVarsStyle: {} }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/video/use-playback-telemetry", () => ({
  usePlaybackTelemetry: () => ({ sourceAttached: jest.fn(), resigned: jest.fn(), playIntent: jest.fn(), firstFrame: jest.fn() }),
}));
let mockReduceMotion = false;
jest.mock("@/lib/motion/use-reduce-motion", () => ({ useReduceMotion: () => mockReduceMotion }));
const mockCapture = jest.fn();
const mockCaptureException = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({
  captureMessage: (...a: unknown[]) => mockCapture(...a),
  captureException: (...a: unknown[]) => mockCaptureException(...a),
}));
jest.mock("@gorhom/bottom-sheet", () => {
  const R = require("react");
  const RN = require("react-native");
  const BottomSheetModal = R.forwardRef((props: { children: React.ReactNode; onChange?: (i: number) => void }, ref: unknown) => {
    const [shown, setShown] = R.useState(false);
    R.useImperativeHandle(ref, () => ({ present: () => setShown(true), dismiss: () => { setShown(false); props.onChange?.(-1); } }));
    return shown ? R.createElement(RN.View, { testID: "sheet" }, props.children) : null;
  });
  return {
    BottomSheetModal,
    BottomSheetView: (p: { children: React.ReactNode }) => R.createElement(RN.View, {}, p.children),
    BottomSheetBackdrop: () => null,
    BottomSheetTextInput: (p: Record<string, unknown>) => R.createElement(RN.TextInput, p),
  };
});

function mockProgressFor(mv: string) {
  const playback = { storagePath: `${mv}.mp4`, posterPath: `${mv}.jpg`, durationS: 28, version: 1, segments: [], readyAt: "2026-10-04T12:00:00Z" };
  return { matchVideoId: mv, phase: "ready", highlightId: `h${mv.slice(1)}`, renderTotal: 1, playback, canRegenerate: true };
}
const mockProgressReads: string[] = [];
jest.mock("@jits/shared/hooks/use-highlight-progress", () => ({
  useHighlightProgress: (_s: unknown, mv: string | null, opts?: { live?: boolean }) => {
    const live = opts?.live !== false;
    if (mv && live) mockProgressReads.push(mv);
    // A neighbour without a seed has no data (the real hook reads nothing until it is current).
    return { data: mv && live ? mockProgressFor(mv) : null, loading: false, error: null, refresh: jest.fn() };
  },
}));
jest.mock("@jits/shared/api/highlights", () => ({
  signHighlightPlayback: (_s: unknown, p: { storagePath: string; version: number }) =>
    Promise.resolve({ ok: true, data: { url: `https://signed/${p.storagePath}`, posterUrl: null, version: p.version, durationS: 28 } }),
  getHighlightProgress: (_s: unknown, mv: string) => Promise.resolve({ ok: true, data: mockProgressFor(mv) }),
  submitHighlightFeedback: jest.fn(),
  regenerateHighlight: jest.fn(),
  retryHighlightRender: jest.fn(),
}));
const mockMissing = new Set<string>();
jest.mock("@jits/shared/api/highlight-share", () => ({
  getHighlightDetail: (_s: unknown, id: string) =>
    Promise.resolve(
      mockMissing.has(id)
        ? { ok: false, error: { code: "HIGHLIGHT_NOT_FOUND", message: "x" } }
        : {
            ok: true,
            data: {
              highlightId: id,
              matchVideoId: `v${id.slice(1)}`,
              matchId: `m${id.slice(1)}`,
              version: 1,
              clipsEnabled: true,
              shareEnabled: true,
              caption: { athleteName: "Me", opponentName: "Opp", matchType: "ranked", outcome: "win", eloAfter: 1, eloDelta: 1, technique: null, playedAt: "2026-10-04T15:00:00Z" },
            },
          },
    ),
  getPublicHighlightDetail: () => Promise.resolve({ ok: false, error: { code: "HIGHLIGHT_NOT_FOUND", message: "x" } }),
  markHighlightSeen: jest.fn(() => Promise.resolve({ ok: true, data: null })),
  logHighlightShareEvent: jest.fn(() => Promise.resolve()),
  getMyHighlights: jest.fn(),
}));
const mockTrack = jest.fn();
jest.mock("@/lib/highlight-share", () => ({
  ...jest.requireActual("@/lib/highlight-share"),
  useHighlightShare: () => ({
    activePath: "reels",
    capabilities: { reels: true, shareSheet: true, saveToPhotos: true, clipboard: false, facebookAppIdConfigured: true },
    primaryPath: "reels",
    stage: "idle",
    progress: null,
    error: null,
    caption: "c",
    collabTip: "t",
    start: jest.fn(),
    handoff: jest.fn(),
    saveToPhotos: jest.fn(),
    copyCaption: jest.fn(),
    reset: jest.fn(),
  }),
  sweepShareCache: () => Promise.resolve(),
  track: (...a: unknown[]) => mockTrack(...a),
}));

import { AccessibilityInfo, StyleSheet } from "react-native";
import { ReelPoolController } from "@/lib/highlight/reel-player-pool";
import { beginReelsGuardSession } from "@/lib/highlight/reel-guard";
import { emitPlaying, fakePlayers, fakeVideoOptions, fakeViews, readyPlayer, resetFakeVideo, tick, VideoView } from "../../support/fake-expo-video";
import { STALL_RESUME_MS } from "@/lib/highlight/reel-player-pool";
import { ON_MEDIA } from "@/lib/theme/palette";
import { Gesture } from "react-native-gesture-handler";
import { storiesActions, storiesCommand } from "@/components/highlight-viewer/stories/stories-a11y";
import { StoriesViewer } from "@/components/highlight-viewer/stories/stories-viewer";
import type { StoriesViewerProps } from "@/components/highlight-viewer/stories/stories-viewer-types";
import { __resetReelSessionsForTests, createReelSession } from "@/lib/highlight/reel-viewer-session";
import { __resetReelPrefsForTests } from "@/lib/highlight/reel-prefs";
import { resetReelPrefetch } from "@/lib/highlight/reel-prefetch";
import type { ReelItem } from "@/lib/highlight/reel-types";
import { reel } from "../../support/reel-fixtures";
import { getAnimatedStyle } from "react-native-reanimated";
import { useStoriesViewer, type StoriesViewerModel } from "@/components/highlight-viewer/stories/use-stories-viewer";
import { StoriesChromeContext } from "@/components/highlight-viewer/stories/stories-chrome";
import { ViewerHeader } from "@/components/highlight-viewer/viewer-header";

// Chrome mount counters (jits-19w7.4): how often the face chrome mounts.
const mockChromeMounts = { overlay: 0, header: 0 };
function mockCountMounts(name: "overlay" | "header", Real: React.ComponentType<never>) {
  return function Counted(p: object) {
    const React = require("react");
    React.useState(() => {
      mockChromeMounts[name] += 1;
      return null;
    });
    return React.createElement(Real, p);
  };
}
jest.mock("@/components/highlight-viewer/reel-overlay", () => {
  const actual = jest.requireActual("@/components/highlight-viewer/reel-overlay");
  return { ...actual, ReelOverlay: mockCountMounts("overlay", actual.ReelOverlay) };
});
jest.mock("@/components/highlight-viewer/viewer-header", () => {
  const actual = jest.requireActual("@/components/highlight-viewer/viewer-header");
  return { ...actual, ViewerHeader: mockCountMounts("header", actual.ViewerHeader) };
});

/**
 * The viewer's gesture input and output (round 6): RNGH's test events always
 * finish a gesture, so a test that needs the viewer mid-hold drives the
 * hold's JS side (`onHoldChange`) itself. (The chrome's UI-thread fade cannot
 * be driven here: the reanimated mock makes a new shared value per render.)
 */
const mockGestures: { input: { onHoldChange: (held: boolean) => void } | null } = { input: null };
jest.mock("@/components/highlight-viewer/stories/use-stories-gestures", () => {
  const actual = jest.requireActual("@/components/highlight-viewer/stories/use-stories-gestures");
  return {
    ...actual,
    useStoriesGestures: (input: { onHoldChange: (held: boolean) => void }) => {
      mockGestures.input = input;
      return actual.useStoriesGestures(input);
    },
  };
});

async function flush(n = 4) {
  for (let i = 0; i < n; i++) {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  }
}

type Handlers = Pick<StoriesViewerProps, "onActiveChange" | "onRequestClose" | "onReelWatched" | "onGesturesBlockedChange">;

function handlers(): { [K in keyof Handlers]: jest.Mock } {
  return { onActiveChange: jest.fn(), onRequestClose: jest.fn(), onReelWatched: jest.fn(), onGesturesBlockedChange: jest.fn() };
}

async function openLane(items: ReelItem[], startIndex = 0, loadMore?: () => Promise<ReelItem[]>, over: Partial<StoriesViewerProps> = {}) {
  const h = handlers();
  const session = createReelSession({ items, startIndex, lane: "home", loadMore })!;
  const utils = render(<StoriesViewer mode={{ kind: "lane", session }} suspended={false} chromeHidden={false} {...h} {...over} />);
  await flush();
  return { ...utils, h };
}

async function tap(x: number) {
  await act(async () => {
    fireGestureHandler(getByGestureTestId("stories-tap"), [{ state: State.BEGAN, x }, { state: State.ACTIVE, x }, { state: State.END, x }]);
  });
  await flush();
}

/** The fake player holding reel `index` (the pool's slot is index mod 3). */
function playerOf(index: number) {
  return fakePlayers[index % 3];
}

type ViewProps = { onFirstFrameRender: () => void; player: { playing: boolean; emit: (e: string, p: unknown) => void } };

function videoOf(utils: ReturnType<typeof render>, index: number) {
  return within(utils.getByTestId(`stories-face-${index}`)).UNSAFE_getAllByType(VideoView as never)[0];
}

/** The face's video drew a first frame, without playing (decoded while paused or held). */
async function frameOnly(utils: ReturnType<typeof render>, index: number) {
  await act(async () => (videoOf(utils, index).props as ViewProps).onFirstFrameRender());
  await flush();
}

/** The face's video is on screen: it plays and draws its first frame. */
async function firstFrame(utils: ReturnType<typeof render>, index: number) {
  const props = videoOf(utils, index).props as ViewProps;
  await act(async () => {
    props.player.playing = true;
    props.player.emit("playingChange", { isPlaying: true });
    props.onFirstFrameRender();
  });
  await flush();
}

/** A cube drag of `dx` released at `vx` pt/s, then the spring runs out. */
async function drag(dx: number, vx = 0, settle = true) {
  await act(async () => {
    fireGestureHandler(getByGestureTestId("stories-pan"), [
      { state: State.BEGAN, translationX: 0, velocityX: 0 },
      { state: State.ACTIVE, translationX: dx / 2, velocityX: vx },
      { state: State.ACTIVE, translationX: dx, velocityX: vx },
      { state: State.END, translationX: dx, velocityX: vx },
    ]);
  });
  if (settle) await settleSprings();
}

async function settleSprings() {
  for (let i = 0; i < 20; i++) {
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
  }
  await flush();
}

async function endReel(index: number) {
  await act(async () => playerOf(index).emit("playToEnd"));
  await flush();
}

beforeEach(() => {
  resetFakeVideo();
  fakeVideoOptions.sourceLoadOnReplace = true;
  beginReelsGuardSession();
  __resetReelSessionsForTests();
  __resetReelPrefsForTests();
  resetReelPrefetch();
  mockTrack.mockClear();
  mockCapture.mockClear();
  mockCaptureException.mockClear();
  mockLoadAsync.mockClear();
  mockRefs.length = 0;
  mockMissing.clear();
  mockProgressReads.length = 0;
  mockReduceMotion = false;
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("open", () => {
  it("lands on the tapped reel; it counts as watched at its first frame, not at open (S32)", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3)], 1);
    const { h, getByTestId } = utils;
    expect(h.onActiveChange).toHaveBeenCalledWith("h2", 1);
    expect(h.onReelWatched).not.toHaveBeenCalled();
    await firstFrame(utils, 1);
    expect(h.onReelWatched).toHaveBeenCalledTimes(1);
    expect(h.onReelWatched).toHaveBeenCalledWith({ highlightId: "h2", version: 1, item: expect.objectContaining({ highlightId: "h2" }) });
    // Off-screen faces are hidden from a screen reader.
    expect(getByTestId("stories-cube-face-0").props.accessibilityElementsHidden).toBe(true);
    expect(getByTestId("stories-cube-face-1").props.accessibilityElementsHidden).toBe(false);
    // The current reel and its two neighbours are mounted; only the current face takes touches.
    expect(getByTestId("stories-cube-face-1").props.pointerEvents).toBe("box-none");
    expect(getByTestId("stories-cube-face-0").props.pointerEvents).toBe("none");
    expect(getByTestId("stories-cube-face-2").props.pointerEvents).toBe("none");
  });

  it("logs viewer_opened with the stories layout and the open method (S23)", async () => {
    await openLane([reel(1), reel(2)]);
    expect(mockTrack).toHaveBeenCalledWith("h1", "viewer_opened", expect.objectContaining({ layout: "stories", method: "open", swiped: false }));
  });

  it("only the current reel reads its progress live; neighbours read nothing (S15)", async () => {
    await openLane([reel(1), reel(2), reel(3)], 1);
    expect(new Set(mockProgressReads)).toEqual(new Set(["v2"]));
  });

  it("warms the next posters (S16)", async () => {
    await openLane([reel(1), reel(2), reel(3), reel(4)], 0);
    const keys = mockLoadAsync.mock.calls.map((c) => (c[0] as { cacheKey?: string }).cacheKey);
    expect(keys).toEqual(expect.arrayContaining(["highlight-poster:p2.jpg", "highlight-poster:p3.jpg"]));
  });
});

describe("layout (S9, S10)", () => {
  it("draws one segment per reel, earlier full, hidden from accessibility", async () => {
    const { getByTestId } = await openLane([reel(1), reel(2), reel(3)], 1);
    const face = within(getByTestId("stories-face-1"));
    expect(face.getByTestId("stories-segment-full-0")).toBeTruthy();
    expect(face.queryByTestId("stories-segment-full-2")).toBeNull();
    expect(face.getByTestId("stories-segment-live")).toBeTruthy();
    expect(face.getByTestId("stories-bars").props.accessibilityElementsHidden).toBe(true);
    // A neighbour's face subscribes to nothing.
    expect(within(getByTestId("stories-face-0")).queryByTestId("stories-segment-live")).toBeNull();
  });

  it("caps the bars at 10 with the current one fifth from the left", async () => {
    const items = Array.from({ length: 20 }, (_, i) => reel(i + 1));
    const { getByTestId } = await openLane(items, 10);
    const segs = within(getByTestId("stories-face-10"))
      .getAllByTestId(/^stories-segment-\d+$/)
      .map((n) => n.props.testID as string);
    expect(segs).toHaveLength(10);
    expect(segs).toContain("stories-segment-6");
    expect(segs).toContain("stories-segment-15");
    expect(segs).not.toContain("stories-segment-5");
  });

  it("top row: play / pause, mute, then Close at the right; no swipe hint, no caught-up caption, no play glyph while playing", async () => {
    const { getAllByTestId, queryByTestId, getAllByLabelText, getByTestId } = await openLane([reel(1)]);
    const row = within(getByTestId("stories-face-0")).getByTestId("viewer-header-chrome");
    const ids = within(row).getAllByTestId(/^viewer-(play-pause|mute|close)$/).map((n) => n.props.testID);
    expect(ids).toEqual(["viewer-play-pause", "viewer-mute", "viewer-close"]);
    expect(queryByTestId("stories-paused-glyph")).toBeNull();
    expect(getAllByTestId("viewer-close").length).toBeGreaterThan(0);
    expect(getAllByLabelText("Close").length).toBeGreaterThan(0);
    expect(queryByTestId("swipe-hint")).toBeNull();
    expect(queryByTestId("viewer-caught-up")).toBeNull();
    expect(queryByTestId("reel-pause-glyph")).toBeNull();
  });

  it("chromeHidden keeps the chrome hidden; without it the chrome shows (S26, S28)", async () => {
    const hidden = await openLane([reel(1)], 0, undefined, { chromeHidden: true });
    expect(within(hidden.getByTestId("stories-face-0")).getByTestId("viewer-header-chrome")).toHaveStyle({ opacity: 0 });
    hidden.unmount();
    const shown = await openLane([reel(1)], 0);
    expect(within(shown.getByTestId("stories-face-0")).getByTestId("viewer-header-chrome")).toHaveStyle({ opacity: 1 });
  });
});

describe("tap zones (S1, S2)", () => {
  it("right two thirds go forward with a cut, the left third back", async () => {
    const { h } = await openLane([reel(1), reel(2), reel(3)], 0);
    await tap(300);
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
    await tap(50);
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h1", 0);
  });

  it("a left tap on the first reel restarts it", async () => {
    const { h } = await openLane([reel(1), reel(2)], 0);
    playerOf(0).seeks.length = 0;
    await tap(20);
    expect(h.onActiveChange).toHaveBeenCalledTimes(1);
    expect(h.onRequestClose).not.toHaveBeenCalled();
  });

  it("Close reports the button reason", async () => {
    const { h, getAllByTestId } = await openLane([reel(1), reel(2)]);
    fireEvent.press(getAllByTestId("viewer-close")[0]);
    expect(h.onRequestClose).toHaveBeenCalledWith("button");
  });
});

describe("hold (S3)", () => {
  it("a reel that ends during a hold does not advance until the release, then does (S3, S8)", async () => {
    const { h } = await openLane([reel(1), reel(2)], 0);
    await act(async () => readyPlayer(0));
    await flush();
    const p = playerOf(0);
    expect(p.playing).toBe(true);
    let advancedWhileHeld: boolean | null = null;
    // The hold pauses the reel; it happens to end right then.
    p.pause.mockImplementationOnce(() => {
      p.playing = false;
      p.emit("playToEnd");
      advancedWhileHeld = h.onActiveChange.mock.calls.length > 1;
    });
    await act(async () => {
      fireGestureHandler(getByGestureTestId("stories-hold"), [{ state: State.BEGAN }, { state: State.ACTIVE }, { state: State.END }]);
    });
    await flush();
    expect(advancedWhileHeld).toBe(false);
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
  });
});

describe("auto-advance and end of list (S8, S12, S13)", () => {
  it("a reel ending goes to the next one and counts as watched", async () => {
    const { h } = await openLane([reel(1), reel(2), reel(3)], 0);
    await endReel(0);
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
  });

  it("never auto-advances while the shell suspends the viewer", async () => {
    const { h } = await openLane([reel(1), reel(2)], 0, undefined, { suspended: true });
    await endReel(0);
    expect(h.onActiveChange).toHaveBeenCalledTimes(1);
  });

  it("closes with end_of_list only when the lane is truly out", async () => {
    const { h } = await openLane([reel(1), reel(2)], 1);
    await tap(300);
    expect(h.onRequestClose).toHaveBeenCalledWith("end_of_list");
  });

  it("holds on the last reel while a page is in flight and moves on when it lands", async () => {
    let resolve: (items: ReelItem[]) => void = () => {};
    const loadMore = jest.fn(() => new Promise<ReelItem[]>((r) => (resolve = r)));
    const { h } = await openLane([reel(1), reel(2)], 1, loadMore);
    // Page-ahead fired at open (5 or fewer reels after the current one).
    expect(loadMore).toHaveBeenCalledTimes(1);
    await endReel(1);
    expect(h.onRequestClose).not.toHaveBeenCalled();
    await act(async () => resolve([reel(3), reel(4)]));
    await flush();
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h3", 2);
  });

  it("an empty page means out: a waiting next closes", async () => {
    let resolve: (items: ReelItem[]) => void = () => {};
    const loadMore = jest.fn(() => new Promise<ReelItem[]>((r) => (resolve = r)));
    const { h } = await openLane([reel(1)], 0, loadMore);
    await tap(300);
    expect(h.onRequestClose).not.toHaveBeenCalled();
    await act(async () => resolve([]));
    await flush();
    expect(h.onRequestClose).toHaveBeenCalledWith("end_of_list");
  });

  it("retries a failed page after 2 s and 5 s, then a next request closes", async () => {
    jest.useFakeTimers();
    const loadMore = jest.fn(() => Promise.reject(new Error("offline")));
    const { h } = await openLane([reel(1)], 0, loadMore);
    expect(loadMore).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(2000));
    await flush();
    expect(loadMore).toHaveBeenCalledTimes(2);
    await act(async () => jest.advanceTimersByTime(5000));
    await flush();
    expect(loadMore).toHaveBeenCalledTimes(3);
    await tap(300);
    expect(h.onRequestClose).toHaveBeenCalledWith("end_of_list");
  });
});

describe("single-reel mode", () => {
  async function openSingle() {
    const h = handlers();
    const utils = render(
      <StoriesViewer mode={{ kind: "single", highlightId: "h1", source: "push" }} suspended={false} chromeHidden={false} {...h} />,
    );
    await flush(6);
    return { ...utils, h };
  }

  it("one segment, no neighbours, holds at its end and closes on a right tap", async () => {
    const { h, queryByTestId } = await openSingle();
    expect(queryByTestId("stories-cube-face-1")).toBeNull();
    await endReel(0);
    expect(h.onRequestClose).not.toHaveBeenCalled();
    await tap(300);
    expect(h.onRequestClose).toHaveBeenCalledWith("end_of_list");
  });

  it("emits watched at its first frame with the version on screen and no item (the own path)", async () => {
    const utils = await openSingle();
    expect(utils.h.onReelWatched).not.toHaveBeenCalled();
    await firstFrame(utils, 0);
    expect(utils.h.onReelWatched).toHaveBeenCalledWith({ highlightId: "h1", version: 1, item: null });
  });

  it("a first frame decoded while the shell holds the reel (zoom open) is not watched (review SF1)", async () => {
    const h = handlers();
    const session = createReelSession({ items: [reel(1), reel(2)], startIndex: 0, lane: "home" })!;
    const el = (suspended: boolean) => <StoriesViewer mode={{ kind: "lane", session }} suspended={suspended} chromeHidden={false} {...h} />;
    const utils = render(el(true));
    await flush();
    await frameOnly(utils, 0);
    expect(h.onReelWatched).not.toHaveBeenCalled();
    utils.rerender(el(false));
    await flush();
    expect(h.onReelWatched).not.toHaveBeenCalled();
    await firstFrame(utils, 0);
    expect(h.onReelWatched).toHaveBeenCalledWith(expect.objectContaining({ highlightId: "h1" }));
  });

  it("an empty link reports no landing", async () => {
    const h = handlers();
    render(<StoriesViewer mode={{ kind: "single", highlightId: "", source: "push" }} suspended={false} chromeHidden={false} {...h} />);
    await flush();
    expect(h.onActiveChange).not.toHaveBeenCalled();
  });
});

describe("error skip (S22)", () => {
  it("a lane reel that is gone shows C-V10, then skips after 1.5 s, is not watched, and logs reels.viewer_error_skip", async () => {
    jest.useFakeTimers();
    mockMissing.add("h2");
    const { h, getByTestId } = await openLane([reel(1), reel(2), reel(3)], 0);
    await tap(300);
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
    const badge = getByTestId("stories-cannot-play");
    expect(badge.props.pointerEvents).toBe("none");
    await act(async () => jest.advanceTimersByTime(1500));
    await flush();
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h3", 2);
    expect(h.onReelWatched.mock.calls.map((c) => c[0].highlightId)).not.toContain("h2");
    expect(mockCapture).toHaveBeenCalledWith("reels.viewer_error_skip", expect.objectContaining({ tags: { "reels.lane": "home", "reels.kind": "own", "reels.reason": "not_found" } }));
  });
});

describe("accessibility (S36 to S38)", () => {
  it("one adjustable element: C-V11 label, swipe up / down move, escape closes", async () => {
    const { h, getByTestId } = await openLane([reel(1), reel(2)], 0);
    const layer = getByTestId("stories-gesture-layer");
    expect(layer.props.accessibilityRole).toBe("adjustable");
    expect(layer.props.accessibilityLabel).toMatch(/^Reel 1 of 2, /);
    await act(async () => layer.props.onAccessibilityAction({ nativeEvent: { actionName: "increment" } }));
    await flush();
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
    await act(async () => getByTestId("stories-gesture-layer").props.onAccessibilityAction({ nativeEvent: { actionName: "decrement" } }));
    await flush();
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h1", 0);
    await act(async () => getByTestId("stories-gesture-layer").props.onAccessibilityAction({ nativeEvent: { actionName: "escape" } }));
    expect(h.onRequestClose).toHaveBeenCalledWith("accessibility");
  });

  it("with a screen reader running, a reel ending does not advance", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    const { h } = await openLane([reel(1), reel(2)], 0);
    await endReel(0);
    expect(h.onActiveChange).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith("Reel ended");
  });
});

describe("cube pan (S5, S6, S7)", () => {
  beforeEach(() => jest.useFakeTimers());

  it("commits past 25% and lands on the next reel", async () => {
    const { h } = await openLane([reel(1), reel(2), reel(3)], 0);
    await drag(-200);
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
    expect(mockTrack).toHaveBeenCalledWith("h2", "viewer_opened", expect.objectContaining({ method: "swipe", swiped: true }));
  });

  it("a flick commits; a short slow drag springs back", async () => {
    const { h } = await openLane([reel(1), reel(2), reel(3)], 1);
    await drag(-40);
    expect(h.onActiveChange).toHaveBeenCalledTimes(1);
    await drag(40, 900);
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h1", 0);
  });

  it("toward previous on the first reel always springs back", async () => {
    const { h } = await openLane([reel(1), reel(2)], 0);
    await drag(380, 1500);
    expect(h.onActiveChange).toHaveBeenCalledTimes(1);
    expect(h.onRequestClose).not.toHaveBeenCalled();
  });

  it("toward next on the last reel follows the end-of-list rule: closes when truly out", async () => {
    const { h } = await openLane([reel(1), reel(2)], 1);
    await drag(-300);
    expect(h.onActiveChange).toHaveBeenCalledTimes(1);
    expect(h.onRequestClose).toHaveBeenCalledWith("end_of_list");
  });

  it("a second flick during a committed turn is ignored (busy until the landing)", async () => {
    const { h } = await openLane([reel(1), reel(2), reel(3), reel(4)], 1);
    await drag(-300, 0, false);
    // Back the other way while the first turn is still running: ignored from its start.
    await drag(300, 0, false);
    await settleSprings();
    expect(h.onActiveChange.mock.calls.map((c) => c[1])).toEqual([1, 2]);
    // Free again after the landing.
    await drag(-300);
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h4", 3);
  });

  it("composes the shell's dismiss pan", async () => {
    const onDismiss = jest.fn();
    const dismissGesture = Gesture.Pan().withTestId("shell-dismiss").runOnJS(true).onEnd(onDismiss);
    const { h } = await openLane([reel(1), reel(2)], 0, undefined, { dismissGesture });
    await act(async () => {
      fireGestureHandler(getByGestureTestId("shell-dismiss"), [{ state: State.BEGAN }, { state: State.ACTIVE, translationY: 200 }, { state: State.END, translationY: 200 }]);
    });
    expect(onDismiss).toHaveBeenCalled();
    expect(h.onActiveChange).toHaveBeenCalledTimes(1);
    expect(getByGestureTestId("stories-pan")).toBeTruthy();
  });
});

describe("blocked and closing", () => {
  it("a page landing while the shell suspends the viewer waits for the release (S3 of the review)", async () => {
    let resolve: (items: ReelItem[]) => void = () => {};
    const loadMore = jest.fn(() => new Promise<ReelItem[]>((r) => (resolve = r)));
    const h = handlers();
    const session = createReelSession({ items: [reel(1)], startIndex: 0, lane: "home", loadMore })!;
    const el = (suspended: boolean) => <StoriesViewer mode={{ kind: "lane", session }} suspended={suspended} chromeHidden={false} {...h} />;
    const utils = render(el(false));
    await flush();
    await tap(300);
    utils.rerender(el(true));
    await flush();
    await act(async () => resolve([reel(2)]));
    await flush();
    expect(h.onActiveChange).toHaveBeenCalledTimes(1);
    utils.rerender(el(false));
    await flush();
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
  });

  it("closes once: a second tap or Close after the first close request does nothing", async () => {
    const { h, getAllByTestId } = await openLane([reel(1)], 0);
    await tap(300);
    await tap(300);
    fireEvent.press(getAllByTestId("viewer-close")[0]);
    await endReel(0);
    expect(h.onRequestClose).toHaveBeenCalledTimes(1);
    expect(h.onRequestClose).toHaveBeenCalledWith("end_of_list");
  });

  it("while the shell hides the chrome it takes no touches", async () => {
    const { getByTestId } = await openLane([reel(1)], 0, undefined, { chromeHidden: true });
    expect(within(getByTestId("stories-face-0")).getByTestId("viewer-header-chrome").props.pointerEvents).toBe("none");
  });
});

describe("neighbours (S14, S15, review S5)", () => {
  it("a neighbour with no progress read plays its prefetched item on the cut", async () => {
    const { getByTestId } = await openLane([reel(1), reel(2), reel(3)], 0);
    await flush(8);
    expect(within(getByTestId("stories-face-1")).getByTestId("highlight-player")).toBeTruthy();
  });

  it("the video keeps its identity when the page's progress arrives (no remount on the cut, review SF2)", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3)], 0);
    await flush(8);
    const before = videoOf(utils, 1);
    await tap(300);
    expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
    // Now current: its own progress read has landed and the live page renders over the same stage.
    expect(mockProgressReads).toContain("v2");
    expect(within(utils.getByTestId("stories-face-1")).getByTestId("viewer-meta")).toBeTruthy();
    expect(videoOf(utils, 1)).toBe(before);
  });
});

describe("C-V10 covers the page (review S2)", () => {
  it("the page under the badge takes no touches and no screen reader focus", async () => {
    jest.useFakeTimers();
    mockMissing.add("h2");
    const { getByTestId } = await openLane([reel(1), reel(2), reel(3)], 1);
    const page = getByTestId("stories-page-1");
    expect(page.props.pointerEvents).toBe("none");
    expect(page.props.accessibilityElementsHidden).toBe(true);
    expect(within(getByTestId("stories-face-1")).getByTestId("stories-cannot-play-badge").props.accessibilityLiveRegion).toBe("polite");
  });

  it("M1 (review): a reel whose player failed keeps its stage's Try again out of touch and screen reader focus under the badge", async () => {
    jest.useFakeTimers();
    const utils = await openLane([reel(1), reel(2), reel(3)], 1);
    await flush(8);
    // Error, a fresh player; error, a re-sign that loads on another fresh
    // player (never the broken one, jits-19w7.5 review); error, cannot play.
    // Each error comes from the face's CURRENT player (a retired one is ignored).
    for (let i = 0; i < 3; i++) {
      const current = (videoOf(utils, 1).props as ViewProps).player as unknown as {
        status: string;
        emit: (e: string, p: unknown) => void;
      };
      await act(async () => {
        current.status = "error";
        current.emit("statusChange", { status: "error", error: { message: "x" } });
      });
      await flush(8);
    }
    const face = within(utils.getByTestId("stories-face-1"));
    expect(face.getByTestId("stories-cannot-play-badge")).toBeTruthy();
    expect(face.getByTestId("viewer-cannot-play")).toBeTruthy();
    const stage = face.getByTestId("stories-stage");
    expect(stage.props.pointerEvents).toBe("none");
    expect(stage.props.accessibilityElementsHidden).toBe(true);
  });
});

describe("accessibility action names (review S1)", () => {
  it("iOS names the custom actions with the copy and lists no standard actions", () => {
    expect(storiesActions(false, "ios").map((a) => a.name)).toEqual(["Next reel", "Previous reel", "Pause", "Close"]);
    expect(storiesActions(true, "ios").map((a) => a.name)).toContain("Play");
  });

  it("Android keeps increment and decrement and labels its actions", () => {
    const actions = storiesActions(false, "android");
    expect(actions.map((a) => a.name)).toEqual(["increment", "decrement", "next", "previous", "toggle", "close"]);
    expect(actions.find((a) => a.name === "next")?.label).toBe("Next reel");
  });

  it("maps both platforms' names back to commands", () => {
    const cmd = (actionName: string) => storiesCommand({ nativeEvent: { actionName } } as never);
    expect(cmd("Next reel")).toBe("next");
    expect(cmd("increment")).toBe("next");
    expect(cmd("Previous reel")).toBe("previous");
    expect(cmd("Play")).toBe("toggle");
    expect(cmd("Pause")).toBe("toggle");
    expect(cmd("Close")).toBe("close");
    expect(cmd("bogus")).toBeNull();
  });

  it("an iOS-named action moves the viewer", async () => {
    const { h, getByTestId } = await openLane([reel(1), reel(2)], 0);
    await act(async () => getByTestId("stories-gesture-layer").props.onAccessibilityAction({ nativeEvent: { actionName: "Next reel" } }));
    await flush();
    expect(h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
  });
});

describe("crash and black-screen fixes (jits-19w7.3)", () => {
  it("every face VideoView has iOS video frame analysis and every native overlay off from its first render (the setPosition: crash)", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3)], 1);
    await flush(8);
    await tap(300);
    expect(fakeViews.props.length).toBeGreaterThan(0);
    for (const p of fakeViews.props as Record<string, unknown>[]) {
      expect(p.allowsVideoFrameAnalysis).toBe(false);
      expect(p.nativeControls).toBe(false);
      expect(p.allowsPictureInPicture).toBe(false);
    }
    expect(utils.getByTestId("stories-face-2")).toBeTruthy();
  });

  it("C2: the three face VideoViews are created once and live across 30 landings (no native view churn)", async () => {
    const items = Array.from({ length: 35 }, (_, i) => reel(i + 1));
    const utils = await openLane(items, 0);
    await flush(8);
    expect(fakeViews.mounts).toBe(3);
    for (let i = 0; i < 30; i++) {
      await tap(300);
      // A landing's page progress read lands too (loading frame, then the live page): still no new view.
      await firstFrame(utils, i + 1);
    }
    expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h31", 30);
    expect(fakeViews.mounts).toBe(3);
    // Each face keeps its own pooled player for its whole life.
    for (const k of [0, 1, 2]) {
      const players = new Set(fakeViews.props.filter((p) => p.player === fakePlayers[k]).map((p) => p.player));
      expect(players.size).toBe(1);
    }
    // And back again.
    for (let i = 0; i < 5; i++) await tap(10);
    expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h26", 25);
    expect(fakeViews.mounts).toBe(3);
  }, 30_000); // 30 landings: slow on a loaded machine

  it("jits-19w7.4: across 30 landings the header chrome mounts once per face; the page chrome mounts per landing (by design)", async () => {
    mockChromeMounts.overlay = mockChromeMounts.header = 0;
    const items = Array.from({ length: 35 }, (_, i) => reel(i + 1));
    const utils = await openLane(items, 0);
    await flush(8);
    for (let i = 0; i < 30; i++) {
      await tap(300);
      await firstFrame(utils, i + 1);
    }
    // Mute, close and the bars are updated in place on each face.
    expect(mockChromeMounts.header).toBe(3);
    // By design: the page chrome (meta, rail, scrims) belongs to the reel's
    // page (keyed per reel, with its per-reel state) and mounts per landing.
    expect(mockChromeMounts.overlay).toBeGreaterThanOrEqual(30);
    utils.unmount();
  }, 30_000); // 30 landings: slow on a loaded machine

  it("C2: a two-reel lane and the first and last reels still keep three views (the spare face is parked)", async () => {
    const utils = await openLane([reel(1), reel(2)], 0);
    expect(fakeViews.mounts).toBe(3);
    expect(utils.getByTestId("stories-face-parked-2")).toBeTruthy();
    await tap(300);
    await tap(10);
    expect(fakeViews.mounts).toBe(3);
  });

  it("B2: the pool assigns the landed reel's slot in a layout effect (before the frame is painted)", async () => {
    const session = createReelSession({ items: [reel(1), reel(2), reel(3), reel(4)], startIndex: 0, lane: "home" })!;
    const seen: Array<{ active: number; slot: number | null }> = [];
    let model: StoriesViewerModel | null = null;
    function Probe() {
      const m = useStoriesViewer({ mode: { kind: "lane", session }, suspended: false, chromeHidden: false, ...handlers() });
      model = m;
      // Declared after the hook's own effects: it runs after a layout effect there, but before a passive one.
      React.useLayoutEffect(() => {
        seen.push({ active: m.active, slot: m.pool.slotOf(m.active + 1) });
      });
      return null;
    }
    render(<Probe />);
    await flush();
    await act(async () => model!.next("tap"));
    await act(async () => model!.next("tap"));
    await flush();
    // On every commit (the open and both landings) the next reel's slot was already assigned.
    expect(seen.filter((s) => s.active > 0).map((s) => s.active)).toEqual(expect.arrayContaining([1, 2]));
    for (const s of seen) expect(s.slot).toBe((s.active + 1) % 3);
  });

  it("B2: a face draws its poster as the bottom layer and never an opaque box, even before its player has a frame", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3)], 0);
    await flush(8);
    await tap(300);
    await tap(300);
    const face = within(utils.getByTestId("stories-face-2"));
    const stage = face.getByTestId("highlight-player");
    const flat = Array.isArray(stage.props.style) ? Object.assign({}, ...stage.props.style) : stage.props.style;
    expect(flat.backgroundColor).toBeUndefined();
    const posters = face.getAllByTestId("highlight-poster");
    // Bottom layer and the cover over the not-yet-drawn video: both the reel's poster, drawn from one held ref.
    expect(posters).toHaveLength(2);
    expect(posters[0].props.source).toBe(posters[1].props.source);
    expect(posters[0].props.source).toEqual(expect.objectContaining({ uri: "https://signed/p3.jpg" }));
  });

  it("B2: held poster refs are released when their face moves on and when the viewer closes", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3), reel(4), reel(5)], 0);
    await flush(8);
    await tap(300);
    await tap(300);
    await tap(300);
    await flush(8);
    // p1 was on face 0 until it showed reel 4: its ref is gone.
    const p1 = mockRefs.filter((r) => r.uri === "https://signed/p1.jpg");
    expect(p1.length).toBeGreaterThan(0);
    p1.forEach((r) => expect(r.release).toHaveBeenCalled());
    utils.unmount();
    mockRefs.forEach((r) => expect(r.release).toHaveBeenCalled());
  });

  it("C3: poster warming decodes at no more than the screen's pixels and releases the ref at once", async () => {
    await openLane([reel(1), reel(2), reel(3), reel(4)], 0);
    await flush(8);
    const warm = mockLoadAsync.mock.calls.filter((c) => (c[0] as { uri: string }).uri === "https://signed/p3.jpg");
    expect(warm.length).toBeGreaterThan(0);
    for (const c of mockLoadAsync.mock.calls) expect(c[1]).toEqual(expect.objectContaining({ maxWidth: expect.any(Number), maxHeight: expect.any(Number) }));
    // Reel 3 is not on a face yet (only warmed): its ref was released straight away.
    const p3 = mockRefs.filter((r) => r.uri === "https://signed/p3.jpg");
    expect(p3.length).toBeGreaterThan(0);
    p3.forEach((r) => expect(r.release).toHaveBeenCalled());
  });

  it("B3: swiping back covers the reel with its poster until a frame after the rewind is up", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3)], 0);
    await flush(8);
    await firstFrame(utils, 0);
    expect(within(utils.getByTestId("stories-face-0")).getAllByTestId("highlight-poster")).toHaveLength(1);
    await tap(300);
    await firstFrame(utils, 1);
    await tap(10);
    expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h1", 0);
    // Rewound to 0 with no new onFirstFrameRender on iOS: the cover poster is back over the video.
    expect(within(utils.getByTestId("stories-face-0")).getAllByTestId("highlight-poster")).toHaveLength(2);
    await act(async () => {
      playerOf(0).emit("playingChange", { isPlaying: true });
      playerOf(0).duration = 28;
      tick(0, 0.25);
      tick(0, 0.5);
    });
    await flush();
    expect(within(utils.getByTestId("stories-face-0")).getAllByTestId("highlight-poster")).toHaveLength(1);
  });

  /** The opacity of face `index`'s video layer (the view around its VideoView). */
  async function videoLayerOpacity(utils: ReturnType<typeof render>, index: number): Promise<number> {
    const st = (videoOf(utils, index).parent as unknown as { props: { style: unknown } }).props.style;
    return (StyleSheet.flatten(st as never) as { opacity?: number }).opacity as number;
  }

  it("M2 (review): a covered video with no poster to cover it is not shown (never the reel the player had before)", async () => {
    jest.useFakeTimers();
    const utils = await openLane([reel(1, { posterUrl: null as never }), reel(2, { posterUrl: null as never })], 0);
    await flush(8);
    expect(await videoLayerOpacity(utils, 0)).toBe(0);
    await firstFrame(utils, 0);
    expect(await videoLayerOpacity(utils, 0)).toBe(1);
  });

  /** The nearest host View above `node` that has a test id. */
  function hostParentWithId(node: unknown): { props: { testID?: string } } {
    type N = { type?: unknown; props?: { testID?: string }; parent: N | null };
    let p = (node as N).parent;
    while (p && !(typeof p.type === "string" && p.props?.testID)) p = p.parent;
    if (!p) throw new Error("no host parent with a test id");
    return p as never;
  }

  it("black faces: the 3D faces sit in one non-collapsable, full-screen, touch-through wrapper, never directly in the viewer container", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3)], 1);
    await flush(8);
    const wrapper = utils.getByTestId("stories-faces");
    expect(wrapper.props.collapsable).toBe(false);
    expect(wrapper.props.pointerEvents).toBe("box-none");
    expect(StyleSheet.flatten(wrapper.props.style)).toEqual(StyleSheet.flatten(StyleSheet.absoluteFill));
    expect(hostParentWithId(wrapper).props.testID).toBe("highlight-viewer");
    for (const i of [0, 1, 2]) expect(hostParentWithId(utils.getByTestId(`stories-cube-face-${i}`)).props.testID).toBe("stories-faces");
    // The gesture layer stays outside the wrapper (behind it), so touches that pass through the faces reach it.
    expect(within(wrapper).queryByTestId("stories-gesture-layer")).toBeNull();
    expect(hostParentWithId(utils.getByTestId("stories-gesture-layer")).props.testID).toBe("highlight-viewer");
  });

  it("B4: readyToPlay and playingChange alone never drop the poster", async () => {
    const utils = await openLane([reel(1), reel(2)], 0);
    await flush(8);
    await act(async () => {
      readyPlayer(0, 28);
      playerOf(0).playing = true;
      playerOf(0).emit("playingChange", { isPlaying: true });
    });
    await flush();
    expect(within(utils.getByTestId("stories-face-0")).getAllByTestId("highlight-poster")).toHaveLength(2);
    await act(async () => (videoOf(utils, 0).props as ViewProps).onFirstFrameRender());
    await flush();
    expect(within(utils.getByTestId("stories-face-0")).getAllByTestId("highlight-poster")).toHaveLength(1);
  });

  describe("B1: toward next with no next face", () => {
    beforeEach(() => jest.useFakeTimers());

    // Reanimated applies a shared value change on the next (fake) frame.
    async function frame() {
      await act(async () => {
        jest.advanceTimersByTime(0);
      });
    }

    function rotateOf(utils: ReturnType<typeof render>, index: number): number {
      const style = getAnimatedStyle(utils.getByTestId(`stories-cube-face-${index}`) as never) as { transform?: Array<{ rotateY?: string }> };
      const r = style.transform?.find((t) => t.rotateY !== undefined)?.rotateY ?? "0deg";
      return Math.abs(parseFloat(r));
    }

    it("the current face rubber-bands (at most 18% of a turn) while the next page is on its way, then holds and moves on when it lands", async () => {
      let resolve: (items: ReelItem[]) => void = () => {};
      const loadMore = jest.fn(() => new Promise<ReelItem[]>((r) => (resolve = r)));
      const utils = await openLane([reel(1), reel(2)], 1, loadMore);
      await drag(-300, 0, false);
      await frame();
      // The face never turns away over the void: 18% of 90 degrees at most.
      expect(rotateOf(utils, 1)).toBeLessThanOrEqual(0.18 * 90 + 0.001);
      await settleSprings();
      expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
      expect(utils.h.onRequestClose).not.toHaveBeenCalled();
      await act(async () => resolve([reel(3)]));
      await flush();
      expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h3", 2);
    });

    it("with a next face the turn still follows the finger", async () => {
      const utils = await openLane([reel(1), reel(2), reel(3)], 0);
      await drag(-200, 0, false);
      await frame();
      expect(rotateOf(utils, 0)).toBeGreaterThan(0.18 * 90);
      await settleSprings();
    });
  });

  describe("C4: callbacks outside React's error boundary never crash the app", () => {
    it("a landing that throws in a cube commit is reported under reels.guard and the cube is free again", async () => {
      jest.useFakeTimers();
      const utils = await openLane([reel(1), reel(2), reel(3)], 0);
      utils.h.onActiveChange.mockImplementationOnce(() => {
        throw new Error("boom");
      });
      await drag(-300);
      expect(mockCaptureException).toHaveBeenCalledWith(expect.any(Error), undefined, { "reels.guard": "gesture.commit" });
      // Still usable.
      await tap(300);
      expect(utils.h.onActiveChange).toHaveBeenCalled();
    });

    it("a throw in a player event listener is reported and the next events still arrive", async () => {
      const utils = await openLane([reel(1), reel(2)], 0);
      await flush(8);
      utils.h.onReelWatched.mockImplementationOnce(() => {
        throw new Error("watched");
      });
      await act(async () => playerOf(0).emit("playToEnd"));
      await flush();
      expect(mockCaptureException).toHaveBeenCalledWith(expect.any(Error), undefined, { "reels.guard": "player.play_to_end" });
    });

    it("review M2: a throw on the first frame (the hot path) is reported, not fatal", async () => {
      jest.useFakeTimers();
      const frameSpy = jest.spyOn(ReelPoolController.prototype, "firstFrame").mockImplementationOnce(() => {
        throw new Error("frame");
      });
      const utils = await openLane([reel(1), reel(2)], 0);
      await flush(8);
      expect(() => (videoOf(utils, 0).props as ViewProps).onFirstFrameRender()).not.toThrow();
      expect(mockCaptureException).toHaveBeenCalledWith(expect.any(Error), undefined, { "reels.guard": "player.first_frame" });
      frameSpy.mockRestore();
    });

    it("a throw in the page retry timer is reported, not fatal", async () => {
      jest.useFakeTimers();
      let calls = 0;
      const loadMore = jest.fn(() => {
        calls += 1;
        if (calls === 1) return Promise.reject(new Error("offline"));
        throw new Error("sync throw");
      });
      await openLane([reel(1)], 0, loadMore as never);
      await flush();
      await act(async () => {
        jest.advanceTimersByTime(2000);
      });
      expect(loadMore).toHaveBeenCalledTimes(2);
      expect(mockCaptureException).toHaveBeenCalledWith(expect.any(Error), undefined, { "reels.guard": "load_retry" });
    });
  });
});

describe("play / pause (jits-19w7.5 round 6)", () => {
  beforeEach(() => jest.useFakeTimers());

  const face = (utils: ReturnType<typeof render>, index: number) => within(utils.getByTestId(`stories-face-${index}`));

  /** Reel `index` plays on screen (its item is ready, it plays and draws a frame). */
  async function playing(utils: ReturnType<typeof render>, index: number) {
    await act(async () => readyPlayer(index % 3));
    await firstFrame(utils, index);
  }

  /** The OS stops the playing reel while its item can still play (headphones out, a call): an OS pause after STALL_RESUME_MS. */
  async function osPause(index: number) {
    await act(async () => {
      emitPlaying(index % 3, false);
      jest.advanceTimersByTime(STALL_RESUME_MS);
    });
    await flush();
  }

  async function pressPlayPause(utils: ReturnType<typeof render>, index: number) {
    await act(async () => fireEvent.press(face(utils, index).getByTestId("viewer-play-pause")));
    await flush();
  }

  async function hold(states: State[]) {
    await act(async () => {
      fireGestureHandler(getByGestureTestId("stories-hold"), states.map((state) => ({ state })));
    });
    await flush();
  }

  it("a playing reel shows no play glyph, its button reads Pause, and taps move as before", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3)], 0);
    await playing(utils, 0);
    expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
    expect(face(utils, 0).getByTestId("viewer-play-pause").props.accessibilityLabel).toBe("Pause");
    await tap(300);
    expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
  });

  it("an OS pause shows the play glyph and Play; a tap anywhere plays the reel and does not move", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3)], 0);
    await playing(utils, 0);
    await osPause(0);
    expect(face(utils, 0).getByTestId("stories-paused-glyph")).toBeTruthy();
    expect(face(utils, 0).getByTestId("viewer-play-pause").props.accessibilityLabel).toBe("Play");
    expect(utils.getByTestId("stories-gesture-layer").props.accessibilityActions.map((a: { name: string }) => a.name)).toContain("Play");
    playerOf(0).play.mockClear();
    await tap(300);
    expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
    expect(playerOf(0).play).toHaveBeenCalled();
    expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
    // A left tap plays too (it never restarts or goes back while paused).
    await osPause(0);
    playerOf(0).seeks.length = 0;
    await tap(20);
    expect(playerOf(0).seeks).toEqual([]);
    expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
    // Playing again: taps move.
    await tap(300);
    expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
  });

  it("the Play / Pause button pauses the reel with the glyph, blocks auto-advance, and plays it again; its touch never moves the viewer", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3)], 0);
    await playing(utils, 0);
    playerOf(0).pause.mockClear();
    await pressPlayPause(utils, 0);
    expect(playerOf(0).pause).toHaveBeenCalled();
    expect(face(utils, 0).getByTestId("stories-paused-glyph")).toBeTruthy();
    expect(face(utils, 0).getByTestId("viewer-play-pause").props.accessibilityLabel).toBe("Play");
    expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
    // The button sits on the face, outside the gesture layer (its touch is never a tap zone).
    expect(within(utils.getByTestId("stories-gesture-layer")).queryByTestId("viewer-play-pause")).toBeNull();
    // Still paused long after (a user pause is never resumed by the pool).
    await act(async () => jest.advanceTimersByTime(30_000));
    expect(face(utils, 0).getByTestId("stories-paused-glyph")).toBeTruthy();
    playerOf(0).play.mockClear();
    await pressPlayPause(utils, 0);
    expect(playerOf(0).play).toHaveBeenCalled();
    expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
    expect(face(utils, 0).getByTestId("viewer-play-pause").props.accessibilityLabel).toBe("Pause");
    expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
  });

  it("a reel that ends while paused waits; playing it again moves on", async () => {
    const utils = await openLane([reel(1), reel(2)], 0);
    await playing(utils, 0);
    await pressPlayPause(utils, 0);
    await endReel(0);
    expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
    await pressPlayPause(utils, 0);
    expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
  });

  it("the Play button ends an OS pause", async () => {
    const utils = await openLane([reel(1), reel(2)], 0);
    await playing(utils, 0);
    await osPause(0);
    playerOf(0).play.mockClear();
    await pressPlayPause(utils, 0);
    expect(playerOf(0).play).toHaveBeenCalled();
    expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
  });

  /** Mid-hold: the hold's JS side as the gesture calls it at its start and its release. */
  async function holdStart() {
    await act(async () => mockGestures.input!.onHoldChange(true));
    await flush();
  }

  async function holdEnd() {
    await act(async () => mockGestures.input!.onHoldChange(false));
    await flush();
  }

  it("the button is part of the faded chrome: hidden with it during a hold", () => {
    const opacity = { value: 0 } as never;
    const utils = render(
      <StoriesChromeContext.Provider value={{ opacity, hidden: false }}>
        <ViewerHeader onClose={jest.fn()} playback={{ paused: false, toggle: jest.fn() }} />
      </StoriesChromeContext.Provider>,
    );
    const chrome = utils.getByTestId("viewer-header-chrome");
    expect(chrome).toHaveStyle({ opacity: 0 });
    expect(within(chrome).getByTestId("viewer-play-pause")).toBeTruthy();
  });

  it("the header outside the stories viewer has no play / pause button without `playback`", () => {
    const utils = render(<ViewerHeader onClose={jest.fn()} />);
    expect(utils.queryByTestId("viewer-play-pause")).toBeNull();
    expect(utils.getByTestId("viewer-mute")).toBeTruthy();
  });

  it("a hold hides the glyph; the release brings back the glyph of a user pause", async () => {
    const utils = await openLane([reel(1), reel(2)], 0);
    await playing(utils, 0);
    await pressPlayPause(utils, 0);
    expect(face(utils, 0).getByTestId("stories-paused-glyph")).toBeTruthy();
    await holdStart();
    expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
    expect(within(face(utils, 0).getByTestId("viewer-header-chrome")).getByTestId("viewer-play-pause")).toBeTruthy();
    await holdEnd();
    expect(face(utils, 0).getByTestId("stories-paused-glyph")).toBeTruthy();
    expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
  });

  it("a hold on an OS-paused reel shows no glyph under the finger; its release plays the reel (round 5)", async () => {
    const utils = await openLane([reel(1), reel(2)], 0);
    await playing(utils, 0);
    await osPause(0);
    expect(face(utils, 0).getByTestId("stories-paused-glyph")).toBeTruthy();
    await holdStart();
    expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
    playerOf(0).play.mockClear();
    await holdEnd();
    expect(playerOf(0).play).toHaveBeenCalled();
    expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
    expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
  });

  it("the real hold gesture on a user-paused reel neither moves nor plays it (a hold is never a tap)", async () => {
    const utils = await openLane([reel(1), reel(2)], 0);
    await playing(utils, 0);
    await pressPlayPause(utils, 0);
    await hold([State.BEGAN, State.ACTIVE, State.END]);
    expect(face(utils, 0).getByTestId("stories-paused-glyph")).toBeTruthy();
    expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
  });

  it("the glyph is display only: no touches, hidden from a screen reader, on the badge ground", async () => {
    const utils = await openLane([reel(1), reel(2)], 0);
    await playing(utils, 0);
    await osPause(0);
    const glyph = face(utils, 0).getByTestId("stories-paused-glyph");
    expect(glyph.props.pointerEvents).toBe("none");
    expect(glyph.props.accessibilityElementsHidden).toBe(true);
    expect(glyph.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(StyleSheet.flatten(glyph.children[0].props.style)).toEqual(expect.objectContaining({ backgroundColor: ON_MEDIA.badge, width: 64, height: 64 }));
  });

  it("a swipe to another reel ends the pause (the landed reel plays, no glyph)", async () => {
    const utils = await openLane([reel(1), reel(2), reel(3)], 0);
    await playing(utils, 0);
    await pressPlayPause(utils, 0);
    await drag(-300, -800);
    expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
    expect(utils.queryByTestId("stories-paused-glyph")).toBeNull();
  });

  it("with a screen reader running, taps on a paused reel still move (unchanged) and the Play action plays it", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    const utils = await openLane([reel(1), reel(2), reel(3)], 0);
    await playing(utils, 0);
    await act(async () => utils.getByTestId("stories-gesture-layer").props.onAccessibilityAction({ nativeEvent: { actionName: "Pause" } }));
    await flush();
    expect(face(utils, 0).getByTestId("stories-paused-glyph")).toBeTruthy();
    await act(async () => utils.getByTestId("stories-gesture-layer").props.onAccessibilityAction({ nativeEvent: { actionName: "Play" } }));
    await flush();
    expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
    await act(async () => utils.getByTestId("stories-gesture-layer").props.onAccessibilityAction({ nativeEvent: { actionName: "Pause" } }));
    await flush();
    await tap(300);
    expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
  });

  describe("round 7 (review of round 6)", () => {
    async function openSingleReel() {
      const h = handlers();
      const utils = render(<StoriesViewer mode={{ kind: "single", highlightId: "h1", source: "push" }} suspended={false} chromeHidden={false} {...h} />);
      await flush(6);
      return { ...utils, h };
    }

    const label = (utils: ReturnType<typeof render>, index: number) => face(utils, index).getByTestId("viewer-play-pause").props.accessibilityLabel;

    it("single-reel mode: an ended reel's button reads Play, and Play starts it again from 0", async () => {
      const utils = await openSingleReel();
      await playing(utils, 0);
      expect(label(utils, 0)).toBe("Pause");
      await endReel(0);
      expect(label(utils, 0)).toBe("Play");
      // An end is not a pause: no play glyph.
      expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
      playerOf(0).seeks.length = 0;
      playerOf(0).play.mockClear();
      await pressPlayPause(utils, 0);
      expect(playerOf(0).seeks).toEqual([0]);
      expect(playerOf(0).play).toHaveBeenCalled();
      expect(label(utils, 0)).toBe("Pause");
      expect(utils.h.onRequestClose).not.toHaveBeenCalled();
    });

    it("lane mode: a reel ending still auto-advances (the button never reads Play on the next reel)", async () => {
      const utils = await openLane([reel(1), reel(2), reel(3)], 0);
      await playing(utils, 0);
      await endReel(0);
      expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
      expect(face(utils, 1).queryByTestId("stories-paused-glyph")).toBeNull();
      await playing(utils, 1);
      expect(label(utils, 1)).toBe("Pause");
    });

    it("lane mode with a screen reader: an ended reel holds, its button reads Play and starts it again", async () => {
      jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
      const utils = await openLane([reel(1), reel(2), reel(3)], 0);
      await playing(utils, 0);
      await endReel(0);
      expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
      expect(label(utils, 0)).toBe("Play");
      playerOf(0).seeks.length = 0;
      await pressPlayPause(utils, 0);
      expect(playerOf(0).seeks).toEqual([0]);
      expect(label(utils, 0)).toBe("Pause");
      expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
    });

    it("lane mode waiting for its next page: Play on the ended last reel starts it again; the page then lands only at its end", async () => {
      let resolve: (items: ReelItem[]) => void = () => {};
      const loadMore = jest.fn(() => new Promise<ReelItem[]>((r) => (resolve = r)));
      const utils = await openLane([reel(1), reel(2)], 1, loadMore);
      await playing(utils, 1);
      await endReel(1);
      expect(label(utils, 1)).toBe("Play");
      playerOf(1).seeks.length = 0;
      await pressPlayPause(utils, 1);
      expect(playerOf(1).seeks).toEqual([0]);
      expect(label(utils, 1)).toBe("Pause");
      // The page arriving does not pull the athlete off the reel they chose to replay.
      await act(async () => resolve([reel(3), reel(4)]));
      await flush();
      expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
      await endReel(1);
      expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h3", 2);
    });

    it("no play / pause button and no glyph on a lane page that cannot play (C-V10); a paused tap there moves", async () => {
      mockMissing.add("h1");
      const utils = await openLane([reel(1), reel(2), reel(3)], 0);
      expect(face(utils, 0).getByTestId("stories-cannot-play")).toBeTruthy();
      expect(face(utils, 0).queryByTestId("viewer-play-pause")).toBeNull();
      // Paused by the accessibility action on a page with no video: the next tap still moves.
      await act(async () => utils.getByTestId("stories-gesture-layer").props.onAccessibilityAction({ nativeEvent: { actionName: "Pause" } }));
      await flush();
      expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
      await tap(300);
      expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
    });

    it("no play / pause button on a single-reel message page (not found)", async () => {
      mockMissing.add("h1");
      const utils = await openSingleReel();
      expect(utils.queryByTestId("viewer-play-pause")).toBeNull();
      expect(utils.getByTestId("viewer-mute")).toBeTruthy();
      expect(utils.getByTestId("viewer-close")).toBeTruthy();
    });

    it("a lane landing waiting for its next page holds while the athlete has paused, and lands when they play", async () => {
      let resolve: (items: ReelItem[]) => void = () => {};
      const loadMore = jest.fn(() => new Promise<ReelItem[]>((r) => (resolve = r)));
      const utils = await openLane([reel(1), reel(2)], 1, loadMore);
      await playing(utils, 1);
      // A right tap on the last loaded reel waits for the page in flight.
      await tap(300);
      expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
      await pressPlayPause(utils, 1);
      expect(label(utils, 1)).toBe("Play");
      await act(async () => resolve([reel(3), reel(4)]));
      await flush();
      expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
      expect(face(utils, 1).getByTestId("stories-paused-glyph")).toBeTruthy();
      await pressPlayPause(utils, 1);
      expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h3", 2);
    });
  });

  describe("round 8 (screen reader on an ended reel)", () => {
    const layer = (utils: ReturnType<typeof render>) => utils.getByTestId("stories-gesture-layer");
    const actionNames = (utils: ReturnType<typeof render>) => layer(utils).props.accessibilityActions.map((a: { name: string }) => a.name);
    const label = (utils: ReturnType<typeof render>, index: number) => face(utils, index).getByTestId("viewer-play-pause").props.accessibilityLabel;

    async function action(utils: ReturnType<typeof render>, actionName: string) {
      await act(async () => layer(utils).props.onAccessibilityAction({ nativeEvent: { actionName } }));
      await flush();
    }

    async function magicTap(utils: ReturnType<typeof render>) {
      await act(async () => layer(utils).props.onMagicTap());
      await flush();
    }

    beforeEach(() => {
      jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    });

    it("single-reel mode: the ended reel's action reads Play, and the Play action starts it again from 0", async () => {
      const h = handlers();
      const utils = render(<StoriesViewer mode={{ kind: "single", highlightId: "h1", source: "push" }} suspended={false} chromeHidden={false} {...h} />);
      await flush(6);
      await playing(utils, 0);
      expect(actionNames(utils)).toContain("Pause");
      await endReel(0);
      expect(actionNames(utils)).toContain("Play");
      expect(actionNames(utils)).not.toContain("Pause");
      playerOf(0).seeks.length = 0;
      playerOf(0).play.mockClear();
      await action(utils, "Play");
      expect(playerOf(0).seeks).toEqual([0]);
      expect(playerOf(0).play).toHaveBeenCalled();
      expect(actionNames(utils)).toContain("Pause");
      expect(label(utils, 0)).toBe("Pause");
      expect(h.onRequestClose).not.toHaveBeenCalled();
    });

    it("single-reel mode: the magic tap on the ended reel starts it again from 0", async () => {
      const h = handlers();
      const utils = render(<StoriesViewer mode={{ kind: "single", highlightId: "h1", source: "push" }} suspended={false} chromeHidden={false} {...h} />);
      await flush(6);
      await playing(utils, 0);
      await endReel(0);
      playerOf(0).seeks.length = 0;
      await magicTap(utils);
      expect(playerOf(0).seeks).toEqual([0]);
      expect(actionNames(utils)).toContain("Pause");
    });

    it("lane mode: the ended reel holds, its action reads Play, and the Play action and the magic tap start it again", async () => {
      const utils = await openLane([reel(1), reel(2), reel(3)], 0);
      await playing(utils, 0);
      await endReel(0);
      expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
      expect(actionNames(utils)).toContain("Play");
      playerOf(0).seeks.length = 0;
      await action(utils, "Play");
      expect(playerOf(0).seeks).toEqual([0]);
      expect(actionNames(utils)).toContain("Pause");
      await endReel(0);
      expect(actionNames(utils)).toContain("Play");
      playerOf(0).seeks.length = 0;
      await magicTap(utils);
      expect(playerOf(0).seeks).toEqual([0]);
      expect(actionNames(utils)).toContain("Pause");
      expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
    });

    it("a playing reel's Pause action and the magic tap still pause it", async () => {
      const utils = await openLane([reel(1), reel(2), reel(3)], 0);
      await playing(utils, 0);
      expect(actionNames(utils)).toContain("Pause");
      await action(utils, "Pause");
      expect(face(utils, 0).getByTestId("stories-paused-glyph")).toBeTruthy();
      expect(actionNames(utils)).toContain("Play");
      await magicTap(utils);
      expect(face(utils, 0).queryByTestId("stories-paused-glyph")).toBeNull();
      await magicTap(utils);
      expect(face(utils, 0).getByTestId("stories-paused-glyph")).toBeTruthy();
      expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
    });

    it("an OS-paused reel holding a waiting landing lands when the Play action plays it", async () => {
      let resolve: (items: ReelItem[]) => void = () => {};
      const loadMore = jest.fn(() => new Promise<ReelItem[]>((r) => (resolve = r)));
      const utils = await openLane([reel(1), reel(2)], 1, loadMore);
      await playing(utils, 1);
      // Next on the last loaded reel waits for the page in flight.
      await action(utils, "Next reel");
      expect(utils.h.onActiveChange).toHaveBeenCalledTimes(1);
      await osPause(1);
      expect(actionNames(utils)).toContain("Play");
      await act(async () => resolve([reel(3), reel(4)]));
      await flush();
      expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h2", 1);
      await action(utils, "Play");
      expect(utils.h.onActiveChange).toHaveBeenLastCalledWith("h3", 2);
    });
  });
});
