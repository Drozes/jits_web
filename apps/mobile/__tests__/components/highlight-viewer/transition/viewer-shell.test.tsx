/**
 * The stories viewer's shell (specs/matches-tab 8.1, 8.4, 8.9, 8.10;
 * jits-19w7.2; S20, S24 to S30, S32, S33, S36, S38): zoom open from the
 * session's tile rect, the lifted tile hidden, every close through the row
 * follow (zoom into the tile, or fade), Android back, the swipe-down
 * dismiss wiring, the watched path and `reels.viewer_closed`. The viewer
 * is a stub implementing `StoriesViewerProps` (slice 1 builds the real one);
 * the zoom and the pan are mocked to their callbacks (the math is unit tested).
 */
import * as React from "react";
import { act, render } from "@testing-library/react-native";
import { BackHandler } from "react-native";

let mockViewerProps: Record<string, any> = {};
jest.mock("@/components/highlight-viewer/stories/stories-viewer", () => ({
  StoriesViewer: (p: Record<string, unknown>) => {
    mockViewerProps = p;
    return null;
  },
}));
const mockOpen = jest.fn();
const mockClose = jest.fn();
const mockSpringBack = jest.fn();
let mockOpenDone: (() => void) | null = null;
// The zoom close's completion. With mockAutoClose it lands at once; otherwise
// a test lands it (or a springBack cancels it, as a real spring on the same values would).
let mockCloseDone: (() => void) | null = null;
let mockAutoClose = true;
jest.mock("@/components/highlight-viewer/transition/use-zoom-transition", () => ({
  useZoomTransition: () => ({
    card: {},
    cardStyle: {},
    pageStyle: {},
    backdropStyle: {},
    open: (origin: unknown, done: () => void) => {
      mockOpen(origin);
      mockOpenDone = done;
    },
    close: (target: unknown, done: () => void) => {
      mockClose(target);
      if (mockAutoClose) done();
      else mockCloseDone = done;
      return target ? "zoom" : "fade";
    },
    springBack: (done: () => void) => {
      mockSpringBack();
      mockCloseDone = null;
      done();
    },
  }),
}));
let mockDismissOpts: Record<string, any> = {};
jest.mock("@/components/highlight-viewer/transition/use-dismiss-gesture", () => ({
  useDismissGesture: (o: Record<string, unknown>) => {
    mockDismissOpts = o;
    return "pan";
  },
}));
const mockPop = jest.fn();
jest.mock("@/components/highlight-viewer/use-viewer-close", () => ({ useViewerClose: () => mockPop }));
const mockTrack = jest.fn();
const mockFlush = jest.fn();
jest.mock("@/lib/highlight/reel-seen", () => ({ createWatchedTracker: () => ({ track: mockTrack, flush: mockFlush }) }));
const mockCapture = jest.fn();
const mockCaptureException = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({
  captureMessage: (...a: unknown[]) => mockCapture(...a),
  captureException: (...a: unknown[]) => mockCaptureException(...a),
}));

import { ViewerShell } from "@/components/highlight-viewer/transition/viewer-shell";
import * as rowRegistry from "@/lib/highlight/reel-row-registry";
import { __resetReelRowsForTests, registerReelRow } from "@/lib/highlight/reel-row-registry";
import { __resetReelSessionsForTests, createReelSession } from "@/lib/highlight/reel-viewer-session";
import { reel } from "../../../support/reel-fixtures";

const TILE = { x: 12, y: 300, width: 104, height: 185 };
const flush = () => act(async () => {});

let row: { follow: jest.Mock; setHidden: jest.Mock };

beforeEach(() => {
  jest.clearAllMocks();
  __resetReelRowsForTests();
  __resetReelSessionsForTests();
  mockOpenDone = null;
  mockCloseDone = null;
  mockAutoClose = true;
  row = { follow: jest.fn(async () => TILE), setHidden: jest.fn() };
});

function laneMode(originRect: typeof TILE | null = TILE) {
  const items = [reel(1), reel(2, { isOwn: false, source: "public", version: 3 }), reel(3)];
  const session = createReelSession({ items, startIndex: 0, lane: "home", originRect })!;
  return { kind: "lane" as const, session };
}

describe("ViewerShell: open", () => {
  it("zooms out of the session's tile rect, lifts the tapped tile, and holds the viewer suspended until the open settles (S26)", () => {
    registerReelRow("home", row);
    render(<ViewerShell mode={laneMode()} />);
    expect(mockOpen).toHaveBeenCalledWith(TILE);
    expect(row.setHidden).toHaveBeenCalledWith("h1");
    expect(mockViewerProps.suspended).toBe(true);
    expect(mockViewerProps.chromeHidden).toBe(true);
    expect(mockViewerProps.dismissGesture).toBe("pan");
    expect(mockDismissOpts.enabled).toBe(false);
    act(() => mockOpenDone?.());
    expect(mockViewerProps.suspended).toBe(false);
    expect(mockViewerProps.chromeHidden).toBe(false);
    expect(mockDismissOpts.enabled).toBe(true);
  });

  it("no usable rect (none, or off screen) and single-reel mode open with a fade", () => {
    render(<ViewerShell mode={laneMode(null)} />);
    expect(mockOpen).toHaveBeenLastCalledWith(null);
    render(<ViewerShell mode={laneMode({ x: -900, y: 300, width: 104, height: 185 })} />);
    expect(mockOpen).toHaveBeenLastCalledWith(null);
    render(<ViewerShell mode={{ kind: "single", highlightId: "s1", source: "push" }} />);
    expect(mockOpen).toHaveBeenLastCalledWith(null);
  });
});

describe("ViewerShell: close (S24, S29, S30)", () => {
  it("follows the reel current at close in the row, flies into its tile, shows the tiles again, pops, and logs reels.viewer_closed once", async () => {
    registerReelRow("home", row);
    render(<ViewerShell mode={laneMode()} />);
    act(() => mockOpenDone?.());
    act(() => {
      mockViewerProps.onActiveChange("h1", 0);
      mockViewerProps.onActiveChange("h2", 1);
      mockViewerProps.onActiveChange("h3", 2);
      mockViewerProps.onReelWatched({ highlightId: "h1", version: 1, item: reel(1) });
      mockViewerProps.onReelWatched({ highlightId: "h2", version: 3, item: reel(2, { isOwn: false, version: 3 }) });
      mockViewerProps.onActiveChange("h2", 1);
    });
    act(() => mockViewerProps.onRequestClose("button"));
    expect(mockViewerProps.chromeHidden).toBe(true);
    act(() => mockViewerProps.onRequestClose("button"));
    await flush();
    expect(row.follow).toHaveBeenCalledTimes(1);
    expect(row.follow).toHaveBeenCalledWith("h2");
    expect(mockClose).toHaveBeenCalledWith(TILE);
    expect(row.setHidden).toHaveBeenLastCalledWith(null);
    expect(mockPop).toHaveBeenCalledTimes(1);
    expect(mockCapture).toHaveBeenCalledTimes(1);
    expect(mockCapture).toHaveBeenCalledWith("reels.viewer_closed", {
      level: "info",
      tags: { "reels.lane": "home", "reels.reason": "button", "reels.transition": "zoom" },
      extra: { reels_viewed: 3, reels_watched: 2, public_viewed: 1, max_index: 2 },
    });
  });

  it("with no tile to fly into (the row reports none) it fades", async () => {
    row.follow.mockResolvedValue(null);
    registerReelRow("home", row);
    render(<ViewerShell mode={laneMode()} />);
    act(() => mockViewerProps.onRequestClose("end_of_list"));
    await flush();
    expect(mockClose).toHaveBeenCalledWith(null);
    expect(mockCapture.mock.calls[0][1].tags).toEqual({ "reels.lane": "home", "reels.reason": "end_of_list", "reels.transition": "fade" });
    expect(mockPop).toHaveBeenCalled();
  });

  it("single-reel mode never asks a row and fades, tagged lane single", async () => {
    registerReelRow("home", row);
    render(<ViewerShell mode={{ kind: "single", highlightId: "s1", source: "push" }} />);
    act(() => mockViewerProps.onRequestClose("accessibility"));
    await flush();
    expect(row.follow).not.toHaveBeenCalled();
    expect(mockClose).toHaveBeenCalledWith(null);
    expect(mockCapture.mock.calls[0][1].tags).toEqual({ "reels.lane": "single", "reels.reason": "accessibility", "reels.transition": "fade" });
  });

  it("Android back runs the same close (system_back) and is consumed (S25)", async () => {
    const handlers: (() => boolean)[] = [];
    const spy = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_e, h) => {
      handlers.push(h as () => boolean);
      return { remove: jest.fn() };
    });
    render(<ViewerShell mode={laneMode()} />);
    let consumed = false;
    act(() => {
      consumed = handlers[handlers.length - 1]();
    });
    await flush();
    expect(consumed).toBe(true);
    expect(mockCapture.mock.calls[0][1].tags["reels.reason"]).toBe("system_back");
    spy.mockRestore();
  });
});

describe("ViewerShell: swipe-down dismiss wiring (S20, S27, S28)", () => {
  it("a drag suspends the viewer; a cancel springs back and resumes; a commit closes with swipe_down", async () => {
    registerReelRow("home", row);
    render(<ViewerShell mode={laneMode()} />);
    act(() => mockOpenDone?.());
    act(() => mockDismissOpts.onDragStart());
    expect(mockViewerProps.suspended).toBe(true);
    // The chrome stays visible while dragging (8.4).
    expect(mockViewerProps.chromeHidden).toBe(false);
    expect(mockDismissOpts.enabled).toBe(true);
    act(() => mockDismissOpts.onCancel());
    expect(mockSpringBack).toHaveBeenCalled();
    expect(mockViewerProps.suspended).toBe(false);
    act(() => mockDismissOpts.onDragStart());
    // A slow row keeps the close pending so the chrome state at the commit is observable.
    row.follow.mockImplementation(() => new Promise((r) => setTimeout(() => r(TILE), 20)));
    act(() => mockDismissOpts.onCommit());
    expect(mockViewerProps.chromeHidden).toBe(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });
    await flush();
    expect(mockCapture.mock.calls[0][1].tags["reels.reason"]).toBe("swipe_down");
    expect(mockPop).toHaveBeenCalled();
  });

  it("an open sheet turns the dismiss pan off until it closes", () => {
    render(<ViewerShell mode={laneMode()} />);
    act(() => mockOpenDone?.());
    act(() => mockViewerProps.onGesturesBlockedChange(true));
    expect(mockDismissOpts.enabled).toBe(false);
    act(() => mockViewerProps.onGesturesBlockedChange(false));
    expect(mockDismissOpts.enabled).toBe(true);
  });
});

describe("ViewerShell: watched path (S32, S33)", () => {
  it("hands each watched reel to the session tracker with its owner and version", () => {
    render(<ViewerShell mode={laneMode()} />);
    act(() => {
      mockViewerProps.onReelWatched({ highlightId: "h1", version: 1, item: reel(1) });
      mockViewerProps.onReelWatched({ highlightId: "h2", version: null, item: reel(2, { isOwn: false, version: 3 }) });
    });
    expect(mockTrack).toHaveBeenNthCalledWith(1, { highlightId: "h1", version: 1, isOwn: true });
    expect(mockTrack).toHaveBeenNthCalledWith(2, { highlightId: "h2", version: 3, isOwn: false });
  });

  it("single-reel mode (no item) reports an unknown owner", () => {
    render(<ViewerShell mode={{ kind: "single", highlightId: "s1", source: "push" }} />);
    act(() => mockViewerProps.onReelWatched({ highlightId: "s1", version: 2, item: null }));
    expect(mockTrack).toHaveBeenCalledWith({ highlightId: "s1", version: 2, isOwn: null });
  });
});

describe("ViewerShell: closing is final (review S1)", () => {
  function backHandlers() {
    const handlers: (() => boolean)[] = [];
    const spy = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_e, h) => {
      handlers.push(h as () => boolean);
      return { remove: jest.fn() };
    });
    return { press: () => handlers[handlers.length - 1](), spy };
  }

  it("Android back during a drag closes; the pan's late cancel cannot spring the card back over the close", async () => {
    mockAutoClose = false;
    const back = backHandlers();
    registerReelRow("home", row);
    render(<ViewerShell mode={laneMode()} />);
    act(() => mockOpenDone?.());
    act(() => mockDismissOpts.onDragStart());
    act(() => {
      back.press();
    });
    expect(mockDismissOpts.closing.value).toBe(true);
    expect(mockDismissOpts.enabled).toBe(false);
    await flush();
    // The finger lifts after the close started: RNGH ends (or cancels) the pan.
    act(() => mockDismissOpts.onCancel());
    act(() => mockDismissOpts.onCommit());
    act(() => mockDismissOpts.onDragStart());
    expect(mockSpringBack).not.toHaveBeenCalled();
    expect(mockViewerProps.chromeHidden).toBe(true);
    expect(mockViewerProps.suspended).toBe(true);
    act(() => mockCloseDone?.());
    expect(mockPop).toHaveBeenCalledTimes(1);
    expect(mockCapture).toHaveBeenCalledTimes(1);
    expect(mockCapture.mock.calls[0][1].tags["reels.reason"]).toBe("system_back");
    back.spy.mockRestore();
  });

  it("a close during the open stays a close: the open settling never returns the viewer to idle", async () => {
    mockAutoClose = false;
    registerReelRow("home", row);
    render(<ViewerShell mode={laneMode()} />);
    act(() => mockViewerProps.onRequestClose("end_of_list"));
    await flush();
    act(() => mockOpenDone?.());
    expect(mockViewerProps.suspended).toBe(true);
    expect(mockViewerProps.chromeHidden).toBe(true);
    expect(mockDismissOpts.enabled).toBe(false);
    act(() => mockCloseDone?.());
    expect(mockPop).toHaveBeenCalledTimes(1);
    expect(mockCapture).toHaveBeenCalledTimes(1);
  });

  it("a cancel, drag or second commit after a committed dismiss does nothing; the close is logged once", async () => {
    mockAutoClose = false;
    registerReelRow("home", row);
    render(<ViewerShell mode={laneMode()} />);
    act(() => mockOpenDone?.());
    act(() => mockDismissOpts.onDragStart());
    act(() => mockDismissOpts.onCommit());
    await flush();
    act(() => {
      mockDismissOpts.onCancel();
      mockDismissOpts.onDragStart();
      mockDismissOpts.onCommit();
      mockViewerProps.onRequestClose("button");
    });
    await flush();
    expect(mockSpringBack).not.toHaveBeenCalled();
    expect(row.follow).toHaveBeenCalledTimes(1);
    act(() => mockCloseDone?.());
    expect(mockPop).toHaveBeenCalledTimes(1);
    expect(mockCapture).toHaveBeenCalledTimes(1);
    expect(mockCapture.mock.calls[0][1].tags["reels.reason"]).toBe("swipe_down");
  });

  it("while a sheet is open, Android back is consumed and does nothing (N5): no pop by React Navigation, no close", async () => {
    const back = backHandlers();
    render(<ViewerShell mode={laneMode()} />);
    act(() => mockOpenDone?.());
    act(() => mockViewerProps.onGesturesBlockedChange(true));
    let consumed = false;
    act(() => {
      consumed = back.press();
    });
    await flush();
    expect(consumed).toBe(true);
    expect(mockClose).not.toHaveBeenCalled();
    expect(mockPop).not.toHaveBeenCalled();
    expect(mockCapture).not.toHaveBeenCalled();
    act(() => mockViewerProps.onGesturesBlockedChange(false));
    act(() => {
      consumed = back.press();
    });
    await flush();
    expect(consumed).toBe(true);
    expect(mockPop).toHaveBeenCalledTimes(1);
    back.spy.mockRestore();
  });
});

describe("ViewerShell: Android back handler registration (slice 1 review N5)", () => {
  it("registers once on mount and never again when close changes identity, so a sheet's newer handler stays first", async () => {
    const remove = jest.fn();
    const handlers: (() => boolean)[] = [];
    const spy = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_e, h) => {
      handlers.push(h as () => boolean);
      return { remove };
    });
    // The zoom mock returns a new close function every render, so every re-render changes the shell's close.
    const { rerender } = render(<ViewerShell mode={laneMode()} />);
    act(() => mockOpenDone?.());
    act(() => mockViewerProps.onGesturesBlockedChange(true));
    act(() => mockViewerProps.onGesturesBlockedChange(false));
    rerender(<ViewerShell mode={laneMode()} />);
    expect(handlers).toHaveLength(1);
    expect(remove).not.toHaveBeenCalled();
    // The one handler still runs the latest close.
    let consumed = false;
    act(() => {
      consumed = handlers[0]();
    });
    await flush();
    expect(consumed).toBe(true);
    expect(mockPop).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

describe("ViewerShell: one re-read at close (8.9, review S3)", () => {
  it("flushes the session's own marks when the close lands, not per reel", async () => {
    mockAutoClose = false;
    registerReelRow("home", row);
    render(<ViewerShell mode={laneMode()} />);
    act(() => mockViewerProps.onReelWatched({ highlightId: "h1", version: 1, item: reel(1) }));
    expect(mockFlush).not.toHaveBeenCalled();
    act(() => mockViewerProps.onRequestClose("button"));
    await flush();
    expect(mockFlush).not.toHaveBeenCalled();
    act(() => mockCloseDone?.());
    expect(mockFlush).toHaveBeenCalled();
  });

  it("an unmount without a close still flushes", () => {
    const { unmount } = render(<ViewerShell mode={laneMode()} />);
    unmount();
    expect(mockFlush).toHaveBeenCalled();
  });
});

describe("ViewerShell: callbacks outside React's error boundary (jits-19w7.3 C4, review M2)", () => {
  it("a throw while Android back closes is reported under reels.guard and back is still consumed", async () => {
    const handlers: (() => boolean)[] = [];
    const spy = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_e, h) => {
      handlers.push(h as () => boolean);
      return { remove: jest.fn() };
    });
    const follow = jest.spyOn(rowRegistry, "followReelRow").mockImplementation(() => {
      throw new Error("boom");
    });
    render(<ViewerShell mode={laneMode()} />);
    let consumed = false;
    expect(() =>
      act(() => {
        consumed = handlers[handlers.length - 1]();
      }),
    ).not.toThrow();
    await flush();
    expect(consumed).toBe(true);
    expect(mockCaptureException).toHaveBeenCalledWith(expect.any(Error), undefined, { "reels.guard": "shell.back" });
    follow.mockRestore();
    spy.mockRestore();
  });
});
