import * as React from "react";
import { BackHandler, useWindowDimensions } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { useReduceMotion } from "@/lib/motion";
import { beginReelsGuardSession, guardReels } from "@/lib/highlight/reel-guard";
import { followReelRow, setReelRowHidden } from "@/lib/highlight/reel-row-registry";
import { createWatchedTracker, type WatchedReel } from "@/lib/highlight/reel-seen";
import { isUsableRect } from "@/lib/highlight/viewer-transition-math";
import type { StoriesCloseReason, StoriesViewerMode, StoriesViewerProps, StoriesWatched } from "../stories/stories-viewer-types";
import { useViewerClose } from "../use-viewer-close";
import { useDismissGesture } from "./use-dismiss-gesture";
import { useZoomTransition } from "./use-zoom-transition";
import { logViewerClosed, newViewerSessionStats, type ViewerCloseReason } from "./viewer-closed-telemetry";

/** `opening`: the zoom or fade in runs; `dragging`: a swipe-down drag or its spring back; `closing`: the close runs. */
export type ShellPhase = "opening" | "idle" | "dragging" | "closing";

/**
 * The viewer's watched report as the watched path takes it (8.9): the render
 * on screen, else the item's version; own or not from the item, and the own
 * path (null) when the page has no item (the athlete's own single reel).
 */
export function watchedReelOf({ highlightId, version, item }: StoriesWatched): WatchedReel {
  return { highlightId, version: version ?? item?.version ?? null, isOwn: item ? item.isOwn : null };
}

/** The reel the viewer opens on: the tapped lane reel, or the single reel. */
function startReelId(mode: StoriesViewerMode): string {
  return mode.kind === "lane" ? (mode.session.items[mode.session.startIndex]?.highlightId ?? "") : mode.highlightId;
}

/**
 * Everything the stories viewer's shell does around the viewer
 * (specs/matches-tab 8.1, 8.4, 8.9, 8.10; jits-19w7.2): the zoom open out of
 * the tapped tile, the swipe-down dismiss, every close (row follows, zoom
 * into the tile or fade), Android back, the watched path for every reel and
 * `reels.viewer_closed`. Returns the viewer's callback props and the styles
 * the shell draws with. The viewer never pops the route itself.
 */
export function useViewerShell(mode: StoriesViewerMode) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const zoom = useZoomTransition(width, height, reduceMotion);
  const { close: zoomClose, springBack } = zoom;
  const pop = useViewerClose();
  const lane = mode.kind === "lane" ? mode.session.lane : null;
  const [phase, setPhaseState] = React.useState<ShellPhase>("opening");
  const phaseRef = React.useRef<ShellPhase>("opening");
  // Closing is final (S1 of the review): mirrored to the UI thread so the
  // dismiss pan fails or ignores every event once a close has started.
  const closingSV = useSharedValue(false);
  const setPhase = React.useCallback(
    (next: ShellPhase) => {
      if (phaseRef.current === "closing") return;
      phaseRef.current = next;
      if (next === "closing") closingSV.value = true;
      setPhaseState(next);
    },
    [closingSV],
  );
  const [blocked, setBlockedState] = React.useState(false);
  const blockedRef = React.useRef(false);
  const setBlocked = React.useCallback((b: boolean) => {
    blockedRef.current = b;
    setBlockedState(b);
  }, []);
  const activeId = React.useRef(startReelId(mode));
  const stats = React.useRef(newViewerSessionStats());
  const [tracker] = React.useState(() => createWatchedTracker());

  // Own marks re-read the lanes and the bell once, when the viewer is gone
  // (8.9), not per reel; an unmount without our close still flushes.
  React.useEffect(() => () => tracker.flush(), [tracker]);

  // Open once: lift the tapped tile out of the row and zoom (or fade) in.
  React.useEffect(() => {
    // A new viewer session: each guarded callback may report once again.
    beginReelsGuardSession();
    if (lane) setReelRowHidden(lane, activeId.current);
    const origin = mode.kind === "lane" && isUsableRect(mode.session.originRect, width, height) ? mode.session.originRect : null;
    zoom.open(origin, () => {
      if (phaseRef.current === "opening") setPhase("idle");
    });
    // A route that unmounts without our close (a reset, sign-out) still shows the tile again.
    return () => setReelRowHidden(lane, null);
    // Mount only: the open runs once per viewer session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = React.useCallback(
    (reason: ViewerCloseReason) => {
      if (phaseRef.current === "closing") return;
      setPhase("closing");
      void followReelRow(lane, activeId.current).then((rect) => {
        const target = isUsableRect(rect, width, height) ? rect : null;
        const transition = zoomClose(target, () => {
          setReelRowHidden(lane, null);
          pop();
          tracker.flush();
        });
        logViewerClosed({ lane: lane ?? "single", reason, transition, stats: stats.current });
      });
    },
    [lane, width, height, zoomClose, pop, setPhase, tracker],
  );

  // Registered ONCE, on mount: re-registering when `close` changes identity
  // would make the shell the newest handler while a sheet's own handler is
  // registered, and the shell would then swallow the back meant for the sheet.
  const closeRef = React.useRef(close);
  closeRef.current = close;
  React.useEffect(() => {
    // Guarded (jits-19w7.3 C4); a throw still consumes back.
    const sub = BackHandler.addEventListener("hardwareBackPress", guardReels("shell.back", (): boolean => {
      // While a sheet or alert is open (N5) back is consumed and does nothing:
      // returning false would hand it to React Navigation, which pops this
      // modal with no zoom and no log. Every gorhom sheet (Sheet, FormSheet,
      // the pre-share sheet) registers its own handler while open
      // (useSheetBackHandler, jits-mafl.2 M7); BackHandler runs newest
      // first, so the sheet wins.
      if (blockedRef.current) return true;
      closeRef.current("system_back");
      return true;
    }, true));
    return () => sub.remove();
  }, []);

  const dismissGesture = useDismissGesture({
    enabled: !blocked && (phase === "idle" || phase === "dragging"),
    reduceMotion,
    width,
    height,
    card: zoom.card,
    closing: closingSV,
    // Every drag callback is a no-op once a close has started: a late cancel
    // would spring the card back over the close and the screen would never pop.
    onDragStart: () => {
      if (phaseRef.current !== "closing") setPhase("dragging");
    },
    onCommit: () => {
      if (phaseRef.current !== "closing") close("swipe_down");
    },
    onCancel: () => {
      if (phaseRef.current === "closing") return;
      springBack(() => {
        if (phaseRef.current === "dragging") setPhase("idle");
      });
    },
  });

  const onActiveChange = React.useCallback(
    (highlightId: string, index: number) => {
      activeId.current = highlightId;
      const s = stats.current;
      s.viewed.add(highlightId);
      s.maxIndex = Math.max(s.maxIndex, index);
      if (mode.kind === "lane" && mode.session.items.find((i) => i.highlightId === highlightId)?.isOwn === false) s.publicViewed.add(highlightId);
    },
    [mode],
  );

  const onReelWatched = React.useCallback(
    (watched: StoriesWatched) => {
      const { highlightId, item } = watched;
      stats.current.watched.add(highlightId);
      if (item && !item.isOwn) stats.current.publicViewed.add(highlightId);
      tracker.track(watchedReelOf(watched));
    },
    [tracker],
  );

  const viewerProps: Omit<StoriesViewerProps, "mode"> = {
    onActiveChange,
    onRequestClose: close as (reason: StoriesCloseReason) => void,
    onReelWatched,
    onGesturesBlockedChange: setBlocked,
    dismissGesture,
    suspended: phase !== "idle",
    // Hidden for the whole open (the card flies as a bare poster) and from the start of every
    // close, the dismiss commit included; visible while dragging and after a cancelled drag (8.4).
    chromeHidden: phase === "opening" || phase === "closing",
  };
  return { viewerProps, phase, width, height, cardStyle: zoom.cardStyle, pageStyle: zoom.pageStyle, backdropStyle: zoom.backdropStyle };
}
