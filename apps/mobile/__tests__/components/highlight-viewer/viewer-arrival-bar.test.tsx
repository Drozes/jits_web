/**
 * Slice E, P-TKS-08 (timekeeper mode, simplified): the arrival share bar
 * (LC-5), the one-time Instagram sheet (frame 3, PM-TKS-6, PM-TKS-13), the
 * `share_tapped` surface detail, and the loser's own reel keeping Share and
 * Save (C9, frame 7). Same harness as single-reel-viewer.test.tsx.
 * (original header follows) Full-screen highlight viewer (jits-s6mi.4, jr_be spec 015 section 16.6.2):
 * every state with its exact copy, the one-Signal-Red-CTA rule, share and
 * save completely absent with `highlight_share_enabled` off, the label by
 * share path, seen + telemetry once per version, Improve, Close, Save.
 * `useHighlightShare` is mocked (its own behaviour is F5's suite).
 */
import * as React from "react";
import { Linking } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

// ---- mocks ----

const mockRouter = { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: jest.fn(() => true) };
const mockFocus: (() => void)[] = [];
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  // Records each focus callback and runs the first focus on mount, like the real hook.
  useFocusEffect: (cb: () => void) => {
    const R = require("react");
    R.useEffect(() => {
      mockFocus.push(cb);
      cb();
    }, [cb]);
  },
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy({}, { get: (_t: unknown, p: string) => (p === "__esModule" ? true : stub) });
});
jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  const Image = (props: Record<string, unknown>) => R.createElement(RN.View, props);
  // The viewer holds its posters as decoded refs (jits-19w7.3 B2); none here, so it draws from the URL.
  Image.loadAsync = () => Promise.resolve(null);
  return { Image };
});
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
// The signed-in athlete: the single-reel viewer is always their own reel.
// The factory runs before this file's consts exist, so the value lives in the mock.
jest.mock("@/lib/auth/auth-context", () => {
  const value = {
    athlete: { id: "ath-1", instagram_handle: null } as { id: string; instagram_handle: string | null } | null,
    refreshAthleteSoft: jest.fn(() => Promise.resolve()),
  };
  return { AuthContext: require("react").createContext(value), __auth: value };
});
const mockAuth = () =>
  jest.requireMock("@/lib/auth/auth-context").__auth as {
    athlete: { id: string; instagram_handle: string | null } | null;
    refreshAthleteSoft: jest.Mock;
  };
const mockStore: Record<string, string> = {};
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((k: string) => Promise.resolve(mockStore[k] ?? null)),
    setItem: jest.fn((k: string, v: string) => {
      mockStore[k] = v;
      return Promise.resolve();
    }),
    removeItem: jest.fn(),
  },
}));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ bgSecondary: "#13151B", textPrimary: "#E8EDF2", textTertiary: "#8D929D" }),
}));
jest.mock("@/lib/theme/theme-provider", () => ({ darkVarsStyle: {} }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));

// Stateful gorhom stand-in (same as the phase-1 card suite).
jest.mock("@gorhom/bottom-sheet", () => {
  const R = require("react");
  const RN = require("react-native");
  const BottomSheetModal = R.forwardRef(
    (props: { children: React.ReactNode; onChange?: (i: number) => void; testID?: string }, ref: unknown) => {
      const [shown, setShown] = R.useState(false);
      const onChange = R.useRef(props.onChange);
      onChange.current = props.onChange;
      R.useImperativeHandle(ref, () => ({
        present: () => setShown(true),
        dismiss: () => {
          setShown(false);
          onChange.current?.(-1);
        },
      }));
      return shown
        ? R.createElement(
            RN.View,
            { testID: "sheet" },
            props.children,
            R.createElement(RN.Pressable, {
              testID: "sheet-swipe-close",
              onPress: () => {
                setShown(false);
                onChange.current?.(-1);
              },
            }),
          )
        : null;
    },
  );
  return {
    BottomSheetModal,
    BottomSheetView: (p: { children: React.ReactNode }) => R.createElement(RN.View, {}, p.children),
    BottomSheetBackdrop: () => null,
    BottomSheetTextInput: (p: Record<string, unknown>) => R.createElement(RN.TextInput, p),
  };
});

let mockProgress: Record<string, unknown> | null = null;
let mockProgressError: Record<string, unknown> | null = null;
const mockRefresh = jest.fn();
jest.mock("@jits/shared/hooks/use-highlight-progress", () => ({
  useHighlightProgress: () => ({ data: mockProgress, loading: false, error: mockProgressError, refresh: mockRefresh }),
}));
const mockSign = jest.fn();
jest.mock("@jits/shared/api/highlights", () => ({
  signHighlightPlayback: (...a: unknown[]) => mockSign(...a),
  submitHighlightFeedback: jest.fn(() => Promise.resolve({ ok: true, data: { feedbackId: "fb" } })),
  regenerateHighlight: jest.fn(),
  retryHighlightRender: jest.fn(),
}));

const mockGetDetail = jest.fn();
const mockSetHandle = jest.fn();
const mockMarkSeen = jest.fn(() => Promise.resolve({ ok: true, data: null }));
const mockLog = jest.fn(() => Promise.resolve());
jest.mock("@jits/shared/api/highlight-share", () => ({
  getHighlightDetail: (...a: unknown[]) => mockGetDetail(...a),
  markHighlightSeen: (...a: unknown[]) => mockMarkSeen(...(a as [])),
  logHighlightShareEvent: (...a: unknown[]) => mockLog(...(a as [])),
  setOwnInstagramHandle: (...a: unknown[]) => mockSetHandle(...a),
}));

type Share = Record<string, unknown>;
let mockShare: Share;
const mockUseShare = jest.fn((_p: unknown) => mockShare);
const mockSweep = jest.fn(() => Promise.resolve());
const mockTrack = jest.fn();
// The real copy and constants; only the hook, telemetry and the cache sweep are faked.
jest.mock("@/lib/highlight-share", () => ({
  ...jest.requireActual("@/lib/highlight-share"),
  useHighlightShare: (p: unknown) => mockUseShare(p),
  sweepShareCache: () => mockSweep(),
  track: (...a: unknown[]) => mockTrack(...a),
}));

import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { StoriesViewer } from "@/components/highlight-viewer/stories/stories-viewer";
import type { StoriesWatched } from "@/components/highlight-viewer/stories/stories-viewer-types";
import { useViewerClose } from "@/components/highlight-viewer/use-viewer-close";
import { createWatchedTracker } from "@/lib/highlight/reel-seen";
import { watchedReelOf } from "@/components/highlight-viewer/transition/use-viewer-shell";

const NOOP = () => {};

/**
 * The route's single-reel mode without the shell's zoom (its open never
 * settles under jest, so its chrome would stay hidden): the stories viewer
 * with the shell's props, marking seen through the shell's watched path
 * (`createWatchedTracker` and the shell's own `watchedReelOf`). The shell itself
 * is covered by `transition/viewer-shell.test.tsx`.
 */
function ViewerScreen({ id, source, arrivalShare = false }: { id: string; source: HighlightShareSourceTag; arrivalShare?: boolean }) {
  const mode = React.useMemo(() => ({ kind: "single" as const, highlightId: id, source, arrivalShare }), [id, source, arrivalShare]);
  const close = useViewerClose();
  const [tracker] = React.useState(() => createWatchedTracker());
  const onReelWatched = React.useCallback((watched: StoriesWatched) => tracker.track(watchedReelOf(watched)), [tracker]);
  return (
    <StoriesViewer
      mode={mode}
      onActiveChange={NOOP}
      onRequestClose={close}
      onReelWatched={onReelWatched}
      onGesturesBlockedChange={NOOP}
      suspended={false}
      chromeHidden={false}
    />
  );
}

// ---- fixtures ----

const CAPTION = {
  athleteName: "Ana",
  opponentName: "Bea",
  matchType: "ranked",
  outcome: "win",
  eloAfter: 1234,
  eloDelta: 12,
  technique: "Armbar",
  playedAt: "2026-09-27T10:00:00Z",
};

function detail(over: Record<string, unknown> = {}) {
  return {
    highlightId: "h1",
    matchVideoId: "v1",
    matchId: "m1",
    version: 2,
    clipsEnabled: true,
    shareEnabled: true,
    caption: CAPTION,
    ...over,
  };
}

function progress(phase: string, over: Record<string, unknown> = {}) {
  return {
    matchVideoId: "v1",
    athleteId: "me",
    enabled: true,
    phase,
    highlightId: "h1",
    status: "ready",
    planStatus: "planned",
    renderTotal: 2,
    renderMax: 10,
    rendersRemaining: 8,
    canRegenerate: true,
    lastAttemptFailed: false,
    playback: {
      storagePath: "m/u/highlights/2.mp4",
      posterPath: "m/u/highlights/2.jpg",
      durationS: 31.2,
      version: 2,
      segments: [],
      readyAt: "2026-09-27T10:00:00Z",
    },
    errorMessage: null,
    identityDisputed: false,
    identitySide: null,
    lastChangeSummary: null,
    updatedAt: null,
    ...over,
  };
}

function makeShare(over: Share = {}): Share {
  const primaryPath = "primaryPath" in over ? over.primaryPath : "reels";
  return {
    activePath: primaryPath,
    capabilities: { reels: true, shareSheet: true, saveToPhotos: true, clipboard: false, facebookAppIdConfigured: true },
    primaryPath: "reels",
    stage: "idle",
    progress: null,
    error: null,
    caption: "Took the win against Bea.",
    collabTip: "Tag Bea as a collaborator: in Instagram tap Tag people, then Invite collaborator. One post shows on both profiles.",
    start: jest.fn(),
    handoff: jest.fn((path: string) => Promise.resolve({ ok: true, path, oversize: false })),
    saveToPhotos: jest.fn(() => Promise.resolve({ ok: true })),
    copyCaption: jest.fn(() => Promise.resolve(true)),
    reset: jest.fn(),
    ...over,
  };
}

type Utils = ReturnType<typeof render>;
type HostNode = Utils["root"];

function redCtas(utils: Utils, root?: HostNode) {
  return (root ?? utils.root).findAll(
    (n: HostNode) =>
      typeof n.type === "string" &&
      typeof n.props.className === "string" &&
      /(^|\s)bg-cta(\s|$)/.test(n.props.className) &&
      n.props.accessibilityRole === "button",
  );
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function renderViewer(source: "push" | "bell" | "home" | "profile" | "match_detail" = "home", arrivalShare = source === "push") {
  // The timekeeper-mode winner push links with arrival=share; renderViewer("push", false) is the shipped legacy push link.
  const utils = render(<ViewerScreen id="h1" source={source} arrivalShare={arrivalShare} />);
  await flush();
  const frame = utils.queryByTestId("viewer-frame");
  if (frame) {
    fireEvent(frame, "layout", { nativeEvent: { layout: { width: 390, height: 700 } } });
  }
  await flush();
  return utils;
}

function stepsLogged(): string[] {
  return mockTrack.mock.calls.map((c: unknown[]) => c[1] as string);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRouter.canGoBack.mockReturnValue(true);
  mockProgress = progress("ready");
  mockProgressError = null;
  mockShare = makeShare();
  mockGetDetail.mockResolvedValue({ ok: true, data: detail() });
  mockSign.mockResolvedValue({
    ok: true,
    data: { url: "https://signed/v2.mp4", posterUrl: "https://signed/v2.jpg", version: 2, durationS: 31.2 },
  });
});


function setAuthHandle(handle: string | null) {
  mockAuth().athlete = { id: "ath-1", instagram_handle: handle };
}

beforeEach(() => {
  for (const k of Object.keys(mockStore)) delete mockStore[k];
  setAuthHandle("ana.bjj");
  mockSetHandle.mockResolvedValue({ ok: true, data: { handle: "mreyes.bjj" } });
});

function callsOf(step: string): Array<Record<string, unknown>> {
  return mockTrack.mock.calls.filter((c: unknown[]) => c[1] === step).map((c: unknown[]) => c[2] as Record<string, unknown>);
}

describe("F08.2-a: the arrival share bar (LC-5)", () => {
  it("push arrival on the athlete's winning reel: the full-width bar shows and the rail Share is hidden", async () => {
    const utils = await renderViewer("push");
    expect(utils.getByTestId("viewer-arrival-bar")).toBeTruthy();
    expect(utils.getByLabelText("Share to Instagram")).toBeTruthy();
    expect(utils.queryByTestId("viewer-share")).toBeNull();
    // Save and Improve stay on the rail; the page keeps exactly one Signal Red CTA.
    expect(utils.getByTestId("viewer-save")).toBeTruthy();
    expect(utils.getByTestId("viewer-improve")).toBeTruthy();
    expect(redCtas(utils)).toHaveLength(1);
  });

  it.each(["bell", "home", "profile", "match_detail"] as const)("negative: a %s arrival has no bar and keeps the rail Share", async (source) => {
    const utils = await renderViewer(source);
    expect(utils.queryByTestId("viewer-arrival-bar")).toBeNull();
    expect(utils.getByTestId("viewer-share")).toBeTruthy();
  });

  it("negative (PM-TKS-82): a legacy push link (source=push, no arrival=share) on a win shows no bar and the shipped rail Share", async () => {
    const utils = await renderViewer("push", false);
    expect(utils.queryByTestId("viewer-arrival-bar")).toBeNull();
    expect(utils.getByTestId("viewer-share")).toBeTruthy();
    expect(redCtas(utils)).toHaveLength(1);
  });

  it("negative: arrival=share without source=push (a bell or home link) shows no bar", async () => {
    const utils = await renderViewer("bell", true);
    expect(utils.queryByTestId("viewer-arrival-bar")).toBeNull();
    expect(utils.getByTestId("viewer-share")).toBeTruthy();
  });

  it("negative: sharing off removes the bar and every Share and Save", async () => {
    mockGetDetail.mockResolvedValue({ ok: true, data: detail({ shareEnabled: false }) });
    const utils = await renderViewer("push");
    expect(utils.queryByTestId("viewer-arrival-bar")).toBeNull();
    expect(utils.queryByTestId("viewer-share")).toBeNull();
    expect(utils.queryByTestId("viewer-save")).toBeNull();
  });

  it("negative: no share path on this build removes the bar and the rail Share", async () => {
    mockShare = makeShare({ primaryPath: null });
    const utils = await renderViewer("push");
    expect(utils.queryByTestId("viewer-arrival-bar")).toBeNull();
    expect(utils.queryByTestId("viewer-share")).toBeNull();
  });

  it("tapping the bar starts the share flow with surface arrival_bar; the rail logs surface rail", async () => {
    const utils = await renderViewer("push");
    fireEvent.press(utils.getByTestId("viewer-arrival-share"));
    await flush();
    expect(mockShare.start).toHaveBeenCalledWith({ surface: "arrival_bar" });
    expect(utils.getByTestId("sheet")).toBeTruthy();

    const home = await renderViewer("home");
    fireEvent.press(home.getAllByTestId("viewer-share").at(-1)!);
    await flush();
    expect(mockShare.start).toHaveBeenLastCalledWith({ surface: "rail" });
  });
});

describe("F08.7-a: the loser's own reel keeps Share and Save (C9)", () => {
  it.each(["loss", "draw", null])("outcome %s from the push: no bar, the rail Share, Save and Improve all show", async (outcome) => {
    mockGetDetail.mockResolvedValue({ ok: true, data: detail({ caption: { ...CAPTION, outcome } }) });
    const utils = await renderViewer("push");
    expect(utils.queryByTestId("viewer-arrival-bar")).toBeNull();
    expect(utils.getByTestId("viewer-share")).toBeTruthy();
    expect(utils.getByLabelText("Share to Instagram")).toBeTruthy();
    expect(utils.getByTestId("viewer-save")).toBeTruthy();
    expect(utils.getByTestId("viewer-improve")).toBeTruthy();
    fireEvent.press(utils.getByTestId("viewer-share"));
    await flush();
    expect(mockShare.start).toHaveBeenCalledWith({ surface: "rail" });
  });
});

describe("F08.3-a, F08.3-b: the one-time Instagram sheet (frame 3)", () => {
  async function tapBar(utils: Utils) {
    fireEvent.press(utils.getByTestId("viewer-arrival-share"));
    await flush();
  }

  it("empty handle, never asked: the sheet shows before the share, with the board's strings and no tag promise (C7)", async () => {
    setAuthHandle(null);
    const utils = await renderViewer("push");
    await tapBar(utils);
    expect(mockShare.start).not.toHaveBeenCalled();
    expect(utils.getByText("Add your Instagram to your reels")).toBeTruthy();
    expect(utils.getByText("We show it under your reels and put it in your caption. Asked once; change it in Profile.")).toBeTruthy();
    expect(utils.getByText("YOUR INSTAGRAM")).toBeTruthy();
    expect(utils.getByLabelText("Your Instagram handle")).toBeTruthy();
    expect(utils.getByText("Save and share")).toBeTruthy();
    expect(utils.getByText("Share without it")).toBeTruthy();
    expect(utils.queryAllByText(/\btag\b/i).map((n) => n.props.children)).toEqual([]);
    expect(callsOf("ig_handle_prompt_shown")).toEqual([{ source: "push", surface: "arrival_bar" }]);
  });

  it("Share without it: stores asked, logs ig_handle_skipped, then the share starts (and the sheet never returns)", async () => {
    setAuthHandle(null);
    const utils = await renderViewer("push");
    await tapBar(utils);
    fireEvent.press(utils.getByTestId("ig-handle-skip"));
    await flush();
    expect(mockStore["ig-handle-asked.ath-1"]).toBe("1");
    expect(callsOf("ig_handle_skipped")).toEqual([{ source: "push", surface: "arrival_bar" }]);
    expect(mockSetHandle).not.toHaveBeenCalled();
    expect(mockShare.start).toHaveBeenCalledWith({ surface: "arrival_bar" });
    // Asked once: the next tap goes straight to the share.
    (mockShare.start as jest.Mock).mockClear();
    await tapBar(utils);
    expect(callsOf("ig_handle_prompt_shown")).toHaveLength(1);
    expect(mockShare.start).toHaveBeenCalledTimes(1);
  });

  it("Save and share: the button is disabled until the field holds a valid handle", async () => {
    setAuthHandle(null);
    const utils = await renderViewer("push");
    await tapBar(utils);
    expect(utils.getByTestId("ig-handle-save").props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.changeText(utils.getByTestId("ig-handle-input"), "no spaces allowed");
    expect(utils.getByTestId("ig-handle-save").props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.changeText(utils.getByTestId("ig-handle-input"), "@MReyes.bjj");
    expect(utils.getByTestId("ig-handle-save").props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("Save and share: saves the handle, stores asked, logs ig_handle_saved, refreshes the athlete, then shares", async () => {
    setAuthHandle(null);
    const utils = await renderViewer("push");
    await tapBar(utils);
    fireEvent.changeText(utils.getByTestId("ig-handle-input"), "@MReyes.bjj");
    fireEvent.press(utils.getByTestId("ig-handle-save"));
    await flush();
    await flush();
    expect(mockSetHandle).toHaveBeenCalledWith(expect.anything(), "ath-1", "@MReyes.bjj");
    expect(mockStore["ig-handle-asked.ath-1"]).toBe("1");
    expect(callsOf("ig_handle_saved")).toEqual([{ source: "push", surface: "arrival_bar" }]);
    expect(mockAuth().refreshAthleteSoft).toHaveBeenCalled();
    expect(mockShare.start).toHaveBeenCalledWith({ surface: "arrival_bar" });
  });

  it("a failed save keeps the sheet open, stores nothing, logs no answer and starts no share", async () => {
    setAuthHandle(null);
    mockSetHandle.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const utils = await renderViewer("push");
    await tapBar(utils);
    fireEvent.changeText(utils.getByTestId("ig-handle-input"), "mreyes.bjj");
    fireEvent.press(utils.getByTestId("ig-handle-save"));
    await flush();
    await flush();
    expect(utils.getByTestId("ig-handle-sheet")).toBeTruthy();
    expect(mockStore["ig-handle-asked.ath-1"]).toBeUndefined();
    expect(callsOf("ig_handle_saved")).toHaveLength(0);
    expect(mockShare.start).not.toHaveBeenCalled();
    expect(mockToast.error).toHaveBeenCalledWith("Check your connection and try again.");
  });

  it("swiping the sheet away is no answer: nothing stored, no skip logged, no share, and it asks again next time", async () => {
    setAuthHandle(null);
    const utils = await renderViewer("push");
    await tapBar(utils);
    fireEvent.press(utils.getByTestId("sheet-swipe-close"));
    await flush();
    expect(mockStore["ig-handle-asked.ath-1"]).toBeUndefined();
    expect(callsOf("ig_handle_skipped")).toHaveLength(0);
    expect(mockShare.start).not.toHaveBeenCalled();
    await tapBar(utils);
    expect(callsOf("ig_handle_prompt_shown")).toHaveLength(2);
  });

  it("negative: an athlete who already has a handle never sees the sheet", async () => {
    setAuthHandle("ana.bjj");
    const utils = await renderViewer("push");
    await tapBar(utils);
    expect(callsOf("ig_handle_prompt_shown")).toHaveLength(0);
    expect(utils.queryByTestId("ig-handle-sheet")).toBeNull();
    expect(mockShare.start).toHaveBeenCalledWith({ surface: "arrival_bar" });
  });

  it("negative: an empty handle that was already asked on this device never sees the sheet", async () => {
    setAuthHandle(null);
    mockStore["ig-handle-asked.ath-1"] = "1";
    const utils = await renderViewer("push");
    await tapBar(utils);
    expect(callsOf("ig_handle_prompt_shown")).toHaveLength(0);
    expect(mockShare.start).toHaveBeenCalledWith({ surface: "arrival_bar" });
  });

  it("negative (PM-TKS-83 M1): a legacy reel's rail Share opens the shipped share sheet directly, whatever the handle", async () => {
    setAuthHandle(null);
    const utils = await renderViewer("home");
    fireEvent.press(utils.getByTestId("viewer-share"));
    await flush();
    expect(callsOf("ig_handle_prompt_shown")).toHaveLength(0);
    expect(utils.queryByTestId("ig-handle-sheet")).toBeNull();
    expect(mockShare.start).toHaveBeenCalledWith({ surface: "rail" });
    expect(utils.getByTestId("sheet")).toBeTruthy();
  });

  it("negative (PM-TKS-83 M1): a legacy push link (no arrival=share) with an empty handle shows the shipped rail Share and no sheet", async () => {
    setAuthHandle(null);
    const utils = await renderViewer("push", false);
    fireEvent.press(utils.getByTestId("viewer-share"));
    await flush();
    expect(callsOf("ig_handle_prompt_shown")).toHaveLength(0);
    expect(utils.queryByTestId("ig-handle-sheet")).toBeNull();
    expect(mockShare.start).toHaveBeenCalledWith({ surface: "rail" });
  });
});
