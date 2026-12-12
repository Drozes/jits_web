import * as React from "react";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { playsFromItem, type ReelItem } from "@/lib/highlight/reel-types";
import { laneSource } from "@/lib/highlight/reel-viewer-session";
import { clampIndex, mergeReelItems, prefetchTargets, shouldLoadMore } from "@/lib/highlight/reel-pager-math";
import { prefetchReel, warmReelPoster } from "@/lib/highlight/reel-prefetch";
import type { ReelPoolController } from "@/lib/highlight/reel-player-pool";
import { useReelPlayerPool } from "@/lib/highlight/use-reel-player-pool";
import { countsAsWatched } from "@/lib/highlight/reel-seen";
import { guardReels } from "@/lib/highlight/reel-guard";
import { ERROR_SKIP_MS, loadRetryDelay, nextDecision, type StoriesMethod } from "@/lib/highlight/stories-math";
import { useSwipeTelemetry, type LandingMethod } from "../use-swipe-telemetry";
import type { ReelUnplayableReason } from "../reel-binding";
import { VIEWER_COPY } from "../viewer-copy";
import { announce, storiesLabel, useScreenReaderEnabled } from "./stories-a11y";
import { logViewerErrorSkip } from "./stories-telemetry";
import type { StoriesCloseReason, StoriesViewerProps } from "./stories-viewer-types";

export interface StoriesViewerModel {
  single: boolean;
  source: HighlightShareSourceTag;
  pool: ReelPoolController;
  /** The lane (empty in single-reel mode). */
  items: ReelItem[];
  /** Reels in the viewer (1 in single-reel mode). */
  count: number;
  active: number;
  /** More reels may still load (C-V11 `+`). */
  more: boolean;
  /** Pages that cannot play, by index (lane mode skips them). */
  unplayable: Readonly<Record<number, ReelUnplayableReason>>;
  /** A sheet is open on the current page: gestures off, playback suspended. */
  sheetOpen: boolean;
  screenReader: boolean;
  /** The current reel is paused until the athlete resumes it (their pause or the OS's, round 5). */
  userPaused: boolean;
  /** A press is held on the reel (it pauses and hides the chrome; no play glyph meanwhile). */
  held: boolean;
  /**
   * The current reel played to its end and holds on its last frame (single-reel
   * mode, a screen reader, a lane waiting for its next page): the top row's
   * button reads Play and starts it again (jits-19w7.5 round 7).
   */
  ended: boolean;
  /** Single-reel mode's link. */
  singleId: string | null;
  arrivalShare: boolean;
  next: (method: LandingMethod) => void;
  prev: (method: LandingMethod) => void;
  /**
   * A tap zone (ignored while held, dragging, suspended or under a sheet).
   * On a paused reel that shows its video (the play glyph is up) with no
   * screen reader running, any tap plays it instead of moving (jits-19w7.5
   * round 6); a paused page with no playable video (loading, a message, a
   * failed player, C-V10) moves as a tap always did (round 7).
   */
  tap: (zone: "previous" | "next") => void;
  /** The accessibility Play / Pause action and the magic tap: the same as `togglePlayback` (round 8). */
  togglePause: () => void;
  /**
   * The top row's play / pause button: the same toggle; playing again also
   * runs what waited on the pause (an ended reel advances, a page that
   * arrived lands), and an ended reel that stays starts again (round 7).
   */
  togglePlayback: () => void;
  /** A face reports whether reel `index` shows a live playable video (the play glyph and the button may show). */
  onPlayable: (index: number, playable: boolean) => void;
  setHeld: (held: boolean) => void;
  setDragging: (dragging: boolean) => void;
  /**
   * A cube turn committed to reel `target` (the cube already shows it).
   * False when the landing is refused (out of range, closing): the cube
   * puts its current face back.
   */
  commit: (target: number) => boolean;
  close: (reason: StoriesCloseReason) => void;
  onModalChange: (index: number, open: boolean) => void;
  onVersion: (index: number, version: number, item?: ReelItem | null, durationS?: number | null) => void;
  /** Single-reel mode, once its page knows: the public reel it fell back to (null for the own reel) and its length (C-V11). */
  singleInfo: { item: ReelItem | null; durationS: number | null } | null;
  onUnplayable: (index: number, reason: ReelUnplayableReason | null) => void;
  firstOpen: (highlightId: string) => boolean;
  wasSwiped: (index: number) => boolean;
  methodOf: (index: number) => StoriesMethod;
}

/**
 * The stories viewer's state (specs/matches-tab 8.3, 8.7, 8.9 and 8.10;
 * jits-19w7.1). One reel is current; it plays on the pool's slot while the
 * previous and next reels sit loaded beside it. A landing (tap, cube,
 * auto-advance) is a cut: only React's `active` changes and the pool
 * re-points one slot. Owns:
 *
 * - the lane, grown by `loadMore` 5 reels ahead (also at open), without
 *   duplicates; a failed read retried after 2 s and 5 s;
 * - the end-of-list rule: a next request with no next reel holds on the
 *   last frame while a page is on its way and moves on when it lands, and
 *   asks the shell to close (`end_of_list`) only when the lane is truly out
 *   (or every read failed and the athlete asks again); single-reel mode
 *   holds at its end and closes on a right tap;
 * - prefetch: the next reel's signed source (the pool loads it into its
 *   slot) and the one after it signed, both posters warmed;
 * - auto-advance on `playToEnd`, never while held, dragging, suspended by
 *   the shell or a sheet, paused, or with a screen reader (then C-V15);
 * - the watched rule (the tapped reel once its first frame shows, any
 *   reel after 1 s of playback or at its end; never a reel that cannot
 *   play; once per reel and render, with the version on screen);
 * - one close: the first close request latches, every later close, tap,
 *   auto-advance and skip is ignored;
 * - a landing or an auto-advance that came due while the viewer was held,
 *   dragged, suspended or under a sheet runs when it is released;
 * - the error skip (C-V10 for 1.5 s, then on as a right tap would);
 * - landing telemetry (`viewer_swiped` per own landing with its method).
 */
export function useStoriesViewer(props: StoriesViewerProps): StoriesViewerModel {
  const { mode } = props;
  const session = mode.kind === "lane" ? mode.session : null;
  const single = session === null;
  const singleId = mode.kind === "single" ? mode.highlightId : null;
  const source = session ? laneSource(session.lane) : mode.kind === "single" ? mode.source : "home";
  const pool = useReelPlayerPool();
  const startIndex = session ? clampIndex(session.startIndex, session.items.length) : 0;
  const [items, setItems] = React.useState<ReelItem[]>(() => (session ? session.items : []));
  const [active, setActive] = React.useState(startIndex);
  const [unplayable, setUnplayable] = React.useState<Record<number, ReelUnplayableReason>>({});
  const [modals, setModals] = React.useState<readonly number[]>([]);
  const [held, setHeldState] = React.useState(false);
  const [dragging, setDraggingState] = React.useState(false);
  const [exhausted, setExhausted] = React.useState(!session?.loadMore);
  const [userPaused, setUserPaused] = React.useState(false);
  const [ended, setEnded] = React.useState(false);
  const [skipDue, setSkipDue] = React.useState<number | null>(null);
  const [singleInfo, setSingleInfo] = React.useState<StoriesViewerModel["singleInfo"]>(null);
  const screenReader = useScreenReaderEnabled();
  const swipe = useSwipeTelemetry(pool, source);
  const count = single ? 1 : items.length;
  const sheetOpen = modals.length > 0;

  // Latest props for the stable callbacks below.
  const cb = React.useRef(props);
  cb.current = props;
  const s = React.useRef({
    alive: true,
    active: startIndex,
    items,
    methods: new Map<number, StoriesMethod>(),
    swiped: new Set<number>(),
    opened: new Set<string>(),
    watched: new Set<string>(),
    skipLogged: new Set<string>(),
    unplayable: {} as Record<number, ReelUnplayableReason>,
    loading: false,
    exhausted: !session?.loadMore,
    failures: 0,
    failedFinal: false,
    retry: null as ReturnType<typeof setTimeout> | null,
    /** A next request waiting for the next page (its method), or null. */
    waiting: null as LandingMethod | null,
    singleVersion: null as number | null,
    /** Single-reel mode: the public reel the page fell back to (null for the own reel). */
    singleItem: null as ReelItem | null,
    held: false,
    dragging: false,
    /** The first close request went out; nothing else moves the viewer. */
    closing: false,
    /** The reel the viewer opened on (it counts once its first frame shows). */
    tapped: startIndex,
    suspended: props.suspended,
    sheetOpen: false,
    screenReader: false,
    /** Reels whose face shows a live playable video, by index (round 7). */
    playable: new Set<number>(),
  }).current;
  s.items = items;
  s.suspended = props.suspended;
  s.sheetOpen = sheetOpen;
  s.screenReader = screenReader;

  const idOf = (index: number): string => (single ? (singleId ?? "") : (s.items[index]?.highlightId ?? ""));

  const emitWatched = (index: number) => {
    if (s.unplayable[index]) return;
    const id = idOf(index);
    if (!id) return;
    const item = single ? s.singleItem : (s.items[index] ?? null);
    // The render on screen (a regeneration may have replaced the lane item's version).
    const version = pool.loadedVersion(index) ?? (single ? s.singleVersion : (item?.version ?? null));
    // Single-reel mode waits until the page has reported its render (`onVersion`): only then is it
    // known whether this is the athlete's own reel (no item) or another athlete's (the public item),
    // so a first frame decoded earlier never sends another athlete's reel down the own path.
    // `onVersion` re-runs `checkWatched`, so a held reel is reported then.
    if (single && (s.singleVersion == null || version == null)) return;
    // Once per reel and render: a regeneration landing while watched is a new reel to the ring (8.8).
    const key = `${id}:${version ?? ""}`;
    if (s.watched.has(key)) return;
    s.watched.add(key);
    cb.current.onReelWatched({ highlightId: id, version, item });
  };

  const land = (index: number, method: LandingMethod): boolean => {
    const from = s.active;
    if (s.closing || single || index === from || index < 0 || index >= s.items.length) return false;
    s.active = index;
    s.methods.set(index, method);
    s.swiped.add(index);
    s.waiting = null;
    // A failed read may be tried again once the athlete is somewhere else.
    if (s.failedFinal) {
      s.failedFinal = false;
      s.failures = 0;
    }
    const item = s.items[index];
    // A public reel is never logged to the own-only funnel: the landing only ends the pending record.
    if (playsFromItem(item)) swipe.left();
    else swipe.landed({ highlightId: item.highlightId, index, direction: index > from ? "next" : "previous", method });
    setActive(index);
    setSkipDue(null);
    setUserPaused(false);
    setEnded(false);
    cb.current.onActiveChange(item.highlightId, index);
    return true;
  };

  const close = (reason: StoriesCloseReason) => {
    if (s.closing) return;
    s.closing = true;
    s.waiting = null;
    cb.current.onRequestClose(reason);
  };

  const load = () => {
    const more = session?.loadMore;
    if (!more || s.loading || s.exhausted || s.retry) return;
    s.loading = true;
    more()
      .then((page) => {
        s.loading = false;
        if (!s.alive) return;
        s.failures = 0;
        s.failedFinal = false;
        const merged = mergeReelItems(s.items, page);
        if (merged.length === s.items.length) {
          s.exhausted = true;
          setExhausted(true);
          // Truly out: a waiting next closes (once the viewer is free to move).
          if (s.waiting && !blockedNow()) close("end_of_list");
          return;
        }
        if (session) session.items = merged;
        s.items = merged;
        setItems(merged);
        const waiting = s.waiting;
        // A held, dragged, suspended or sheet-covered viewer lands when released (`resume`);
        // a reel the athlete paused lands when they play it (`play` runs the waiting next, round 7).
        if (waiting && !blockedNow() && !pausedOnReel()) land(s.active + 1, waiting);
      })
      .catch(() => {
        s.loading = false;
        if (!s.alive) return;
        s.failures += 1;
        const delay = loadRetryDelay(s.failures);
        if (delay == null) {
          s.failedFinal = true;
          return;
        }
        // A timer runs outside React's error boundary: a throw is reported, never fatal (C4).
        s.retry = setTimeout(
          guardReels("load_retry", () => {
            s.retry = null;
            load();
          }),
          delay,
        );
      });
  };

  const next = (method: LandingMethod) => {
    if (s.closing) return;
    const decision = nextDecision({
      hasNext: !single && s.active + 1 < s.items.length,
      single,
      method,
      exhausted: s.exhausted,
      failedFinal: s.failedFinal,
    });
    if (decision === "advance") land(s.active + 1, method);
    else if (decision === "close") close("end_of_list");
    else if (decision === "wait") {
      // Hold on the last frame (no spinner, no message) and move on when the page lands.
      s.waiting = method;
      load();
    }
  };

  const prev = (method: LandingMethod) => {
    if (s.closing) return;
    if (!single && s.active > 0) land(s.active - 1, method);
    else pool.restart(s.active);
  };

  function blockedNow(): boolean {
    return s.held || s.dragging || s.suspended || s.sheetOpen;
  }

  /**
   * The current reel is paused over its own video (the play glyph's rule, less
   * the hold): a tap plays it and a waiting landing holds. A pause on a page
   * with no playable video never traps the athlete there (round 7).
   */
  function pausedOnReel(): boolean {
    return pool.isUserPaused() && s.playable.has(s.active);
  }

  /** Released: a landing that waited for the next page, or a reel that ended meanwhile, goes now. */
  const resume = () => {
    if (s.closing || blockedNow()) return;
    if (s.waiting) {
      const waiting = s.waiting;
      s.waiting = null;
      next(waiting);
      return;
    }
    if (pool.hasEnded(s.active) && !s.screenReader && !pool.isUserPaused()) next("auto");
  };

  /** The current reel counts as watched (S32): the tapped one at its first frame, any after 1 s or at its end. */
  const checkWatched = () => {
    const i = s.active;
    const watched = countsAsWatched({
      tapped: i === s.tapped,
      firstFrameShown: pool.hasShownFrame(i),
      playedMs: pool.playedSeconds(i) * 1000,
      reachedEnd: pool.hasEnded(i),
      failed: Boolean(s.unplayable[i]),
    });
    if (watched) emitWatched(i);
  };

  /**
   * The athlete plays the paused or ended reel (a tap or the Play button): a
   * reel that ended meanwhile moves on, a waiting landing lands; an ended reel
   * that stays (single-reel mode, a screen reader, a lane still waiting for
   * its next page) starts again from 0 (round 7).
   */
  const play = () => {
    const from = s.active;
    pool.setUserPaused(false);
    setUserPaused(pool.isUserPaused());
    resume();
    if (s.closing || s.active !== from || !pool.hasEnded(from)) return;
    // Playing it again is the athlete's choice: a page that lands meanwhile no longer pulls them on.
    s.waiting = null;
    pool.restart(from);
  };

  /** Play a paused or ended reel (`play`), else pause the playing one. */
  const togglePlayback = () => {
    if (s.closing) return;
    if (pool.isUserPaused() || pool.hasEnded(s.active)) play();
    else {
      pool.toggle(s.active);
      setUserPaused(pool.isUserPaused());
    }
  };

  // Every callback handed out is stable; they read the latest state from `s`.
  const api = React.useRef({ land, next, prev, load, emitWatched, close, blockedNow, pausedOnReel, resume, checkWatched, play, togglePlayback });
  api.current = { land, next, prev, load, emitWatched, close, blockedNow, pausedOnReel, resume, checkWatched, play, togglePlayback };

  const [stable] = React.useState(() => ({
    next: (method: LandingMethod) => api.current.next(method),
    prev: (method: LandingMethod) => api.current.prev(method),
    tap: (zone: "previous" | "next") => {
      if (s.closing || api.current.blockedNow()) return;
      // Paused (by the athlete or the OS): a tap plays the reel, it never moves (owner request 2026-12-11).
      // A screen reader keeps its taps as they were (it plays with the Play action or the magic tap).
      // Only over the reel's own video (the glyph shows): elsewhere a tap moves (round 7).
      if (!s.screenReader && api.current.pausedOnReel()) {
        api.current.play();
        return;
      }
      if (zone === "previous") api.current.prev("tap");
      else api.current.next("tap");
    },
    // The screen reader's Play / Pause and the magic tap act as the button does: an ended reel plays again (round 8).
    togglePause: () => api.current.togglePlayback(),
    togglePlayback: () => api.current.togglePlayback(),
    // The pool hears a hold or a drag at once (not after a render), so a quick hold still pauses.
    setHeld: (next: boolean) => {
      s.held = next;
      pool.setHeld(s.held || s.dragging || s.suspended);
      setHeldState(next);
      if (!next) api.current.resume();
    },
    setDragging: (next: boolean) => {
      s.dragging = next;
      pool.setHeld(s.held || s.dragging || s.suspended);
      setDraggingState(next);
      if (!next) api.current.resume();
    },
    commit: (target: number): boolean => {
      s.dragging = false;
      pool.setHeld(s.held || s.suspended);
      setDraggingState(false);
      return api.current.land(target, "swipe");
    },
    close: (reason: StoriesCloseReason) => api.current.close(reason),
    onModalChange: (index: number, open: boolean) =>
      setModals((prev) => {
        const has = prev.includes(index);
        if (open === has) return prev;
        return open ? [...prev, index] : prev.filter((i) => i !== index);
      }),
    onVersion: (index: number, version: number, item?: ReelItem | null, durationS?: number | null) => {
      if (!single || index !== 0 || (s.singleVersion != null && version <= s.singleVersion)) return;
      s.singleVersion = version;
      s.singleItem = item ?? null;
      setSingleInfo({ item: item ?? null, durationS: durationS ?? null });
      // A newer render that is already on screen counts again.
      api.current.checkWatched();
    },
    onUnplayable: (index: number, reason: ReelUnplayableReason | null) => {
      if ((s.unplayable[index] ?? null) === reason) return;
      const nextMap = { ...s.unplayable };
      if (reason) nextMap[index] = reason;
      else delete nextMap[index];
      s.unplayable = nextMap;
      setUnplayable(nextMap);
    },
    firstOpen: (id: string) => {
      if (s.opened.has(id)) return false;
      s.opened.add(id);
      return true;
    },
    onPlayable: (index: number, playable: boolean) => {
      if (playable) s.playable.add(index);
      else s.playable.delete(index);
    },
    wasSwiped: (index: number) => s.swiped.has(index),
    methodOf: (index: number): StoriesMethod => s.methods.get(index) ?? "open",
  }));

  // The pool may pause the reel itself (an OS pause, round 5) or resume it (a hold released), and the
  // current reel may end or start again: the Play / Pause action and the top row's button follow it.
  React.useEffect(() => {
    const sync = () => {
      setUserPaused(pool.isUserPaused());
      setEnded(pool.hasEnded(s.active));
    };
    const off = pool.subscribe(sync);
    return () => {
      off();
    };
  }, [pool, s]);

  // The pool follows the current reel (it preloads the next and keeps the previous). In a
  // layout effect (jits-19w7.3 B2): a face re-bound by a landing has its player assigned before
  // the frame is painted, so a fast second flick never lands on a face with no slot yet.
  React.useLayoutEffect(() => pool.setActive(active, count), [pool, active, count]);
  // A hold, a drag or the shell's open / close / dismiss pause the reel and its timer.
  React.useEffect(() => pool.setHeld(held || dragging || props.suspended), [pool, held, dragging, props.suspended]);
  // The shell turns its dismiss pan off while a sheet is open (S20).
  const blockedCb = React.useRef(false);
  React.useEffect(() => {
    if (blockedCb.current === sheetOpen) return;
    blockedCb.current = sheetOpen;
    cb.current.onGesturesBlockedChange(sheetOpen);
  }, [sheetOpen]);

  // A shell suspension or a sheet ending releases the viewer too.
  const blocked = held || dragging || props.suspended || sheetOpen;
  React.useEffect(() => {
    if (!blocked) api.current.resume();
  }, [blocked]);

  // The first landing (never an empty id: an empty lane or a missing link reports nothing).
  React.useEffect(() => {
    s.alive = true;
    const id = idOf(startIndex);
    if (id) cb.current.onActiveChange(id, startIndex);
    return () => {
      s.alive = false;
      if (s.retry) clearTimeout(s.retry);
      s.retry = null;
    };
    // Mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The watched rule follows playback (1 s, the end) and the pool's state (the first frame).
  React.useEffect(() => {
    const check = () => api.current.checkWatched();
    const offProgress = pool.subscribeProgress(check);
    const offState = pool.subscribe(check);
    return () => {
      offProgress();
      offState();
    };
  }, [pool]);

  // Auto-advance: the current reel ended.
  React.useEffect(() => {
    pool.onEnded((index) => {
      if (index !== s.active || s.closing) return;
      api.current.emitWatched(index);
      if (s.screenReader) {
        announce(VIEWER_COPY.reelEnded);
        return;
      }
      // A held or covered viewer advances when released (`resume`).
      if (api.current.blockedNow() || pool.isUserPaused()) return;
      api.current.next("auto");
    });
    return () => pool.onEnded(null);
  }, [pool, s]);

  // Page-ahead: 5 or fewer loaded reels after the current one (and at open).
  React.useEffect(() => {
    if (!single && shouldLoadMore(active, items.length) && !s.failedFinal) api.current.load();
  }, [single, active, items.length, s]);

  // Preload: the next reel's source (into its pool slot) and the one after it signed; both posters warmed.
  const targets = single ? [] : prefetchTargets(active, items.length);
  const targetKey = targets.map((i) => items[i].highlightId).join(",");
  React.useEffect(() => {
    if (single) return;
    for (const i of prefetchTargets(s.active, s.items.length)) {
      const item = s.items[i];
      warmReelPoster(item);
      if (pool.isLoaded(i) || pool.hasFreshOffer(i)) continue;
      void prefetchReel(item).then((hit) => {
        // Dropped when the athlete has moved on.
        if (hit && s.items[i] === item && prefetchTargets(s.active, s.items.length).includes(i)) {
          pool.offer(i, `${item.highlightId}:${hit.source.version}`, hit.source, hit.signedAt, hit.maxAgeMs);
        }
      });
    }
  }, [single, targetKey, pool, s]);

  // Error skip (lane mode): C-V10 shows for 1.5 s on a current reel that cannot play...
  const currentReason = unplayable[active] ?? null;
  React.useEffect(() => {
    if (single || !currentReason) return;
    const t = setTimeout(() => setSkipDue(active), ERROR_SKIP_MS);
    return () => clearTimeout(t);
  }, [single, currentReason, active]);
  // ... then it moves on as a right tap would; a held or sheet-suspended viewer waits.
  React.useEffect(() => {
    if (skipDue === null || skipDue !== s.active || blocked || s.closing) return;
    setSkipDue(null);
    const item = s.items[skipDue];
    const reason = s.unplayable[skipDue];
    if (item && reason && !s.skipLogged.has(item.highlightId)) {
      s.skipLogged.add(item.highlightId);
      logViewerErrorSkip({ lane: session ? session.lane : "single", kind: item.isOwn ? "own" : "public", reason });
    }
    api.current.next("auto");
  }, [skipDue, blocked, s, session]);

  // A screen reader hears every landing (C-V11).
  const more = !single && !exhausted;
  React.useEffect(() => {
    if (!screenReader) return;
    announce(storiesLabel(active, count, more, single ? (s.singleItem ?? null) : (s.items[active] ?? null)));
    // Only on a landing (and when the screen reader starts).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, screenReader]);

  return {
    single,
    source,
    pool,
    items,
    count,
    active,
    more,
    unplayable,
    sheetOpen,
    screenReader,
    userPaused,
    held,
    ended,
    singleId,
    singleInfo,
    arrivalShare: mode.kind === "single" && mode.arrivalShare === true,
    ...stable,
  };
}
