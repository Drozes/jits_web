import * as React from "react";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { playsFromItem, type ReelItem } from "@/lib/highlight/reel-types";
import { laneSource } from "@/lib/highlight/reel-viewer-session";
import { clampIndex, mergeReelItems, prefetchTargets, shouldLoadMore } from "@/lib/highlight/reel-pager-math";
import { prefetchReel, warmReelPoster } from "@/lib/highlight/reel-prefetch";
import type { ReelPoolController } from "@/lib/highlight/reel-player-pool";
import { useReelPlayerPool } from "@/lib/highlight/use-reel-player-pool";
import { ERROR_SKIP_MS, isWatched, loadRetryDelay, nextDecision, type StoriesMethod } from "@/lib/highlight/stories-math";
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
  userPaused: boolean;
  /** Single-reel mode's link. */
  singleId: string | null;
  arrivalShare: boolean;
  next: (method: LandingMethod) => void;
  prev: (method: LandingMethod) => void;
  /** A tap zone (ignored while held, dragging, suspended or under a sheet). */
  tap: (zone: "previous" | "next") => void;
  togglePause: () => void;
  setHeld: (held: boolean) => void;
  setDragging: (dragging: boolean) => void;
  /** A cube turn committed toward `dir` (the cube already shows the new reel). */
  commit: (dir: -1 | 1) => void;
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
 * - the watched rule (the tapped reel at open, any other after 1 s of
 *   playback or at its end; not a reel that cannot play; once per reel);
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
    suspended: props.suspended,
    sheetOpen: false,
    screenReader: false,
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
    const version = single ? s.singleVersion : (item?.version ?? null);
    // Single-reel mode waits for its version (the page's live render).
    if (single && version == null) return;
    // Once per reel and render: a regeneration landing while watched is a new reel to the ring (8.8).
    const key = `${id}:${version ?? ""}`;
    if (s.watched.has(key)) return;
    s.watched.add(key);
    cb.current.onReelWatched({ highlightId: id, version, item });
  };

  const land = (index: number, method: LandingMethod) => {
    const from = s.active;
    if (single || index === from || index < 0 || index >= s.items.length) return;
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
    cb.current.onActiveChange(item.highlightId, index);
  };

  const close = (reason: StoriesCloseReason) => cb.current.onRequestClose(reason);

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
          if (s.waiting) {
            s.waiting = null;
            close("end_of_list");
          }
          return;
        }
        if (session) session.items = merged;
        s.items = merged;
        setItems(merged);
        const waiting = s.waiting;
        if (waiting) land(s.active + 1, waiting);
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
        s.retry = setTimeout(() => {
          s.retry = null;
          load();
        }, delay);
      });
  };

  const next = (method: LandingMethod) => {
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
    if (!single && s.active > 0) land(s.active - 1, method);
    else pool.restart(s.active);
  };

  const blockedNow = () => s.held || s.dragging || s.suspended || s.sheetOpen;

  // Every callback handed out is stable; they read the latest state from `s`.
  const api = React.useRef({ land, next, prev, load, emitWatched, close, blockedNow });
  api.current = { land, next, prev, load, emitWatched, close, blockedNow };

  const [stable] = React.useState(() => ({
    next: (method: LandingMethod) => api.current.next(method),
    prev: (method: LandingMethod) => api.current.prev(method),
    tap: (zone: "previous" | "next") => {
      if (api.current.blockedNow()) return;
      if (zone === "previous") api.current.prev("tap");
      else api.current.next("tap");
    },
    togglePause: () => {
      pool.toggle(s.active);
      setUserPaused(pool.isUserPaused());
    },
    // The pool hears a hold or a drag at once (not after a render), so a quick hold still pauses.
    setHeld: (next: boolean) => {
      s.held = next;
      pool.setHeld(s.held || s.dragging || s.suspended);
      setHeldState(next);
    },
    setDragging: (next: boolean) => {
      s.dragging = next;
      pool.setHeld(s.held || s.dragging || s.suspended);
      setDraggingState(next);
    },
    commit: (dir: -1 | 1) => {
      s.dragging = false;
      pool.setHeld(s.held || s.suspended);
      setDraggingState(false);
      api.current.land(s.active + dir, "swipe");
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
      // Single-reel mode: the linked reel counts as watched at open, once its version is known (and again for a newer render).
      api.current.emitWatched(0);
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
    wasSwiped: (index: number) => s.swiped.has(index),
    methodOf: (index: number): StoriesMethod => s.methods.get(index) ?? "open",
  }));

  // The pool follows the current reel (it preloads the next and keeps the previous).
  React.useEffect(() => pool.setActive(active, count), [pool, active, count]);
  // A hold, a drag or the shell's open / close / dismiss pause the reel and its timer.
  React.useEffect(() => pool.setHeld(held || dragging || props.suspended), [pool, held, dragging, props.suspended]);
  // The shell turns its dismiss pan off while a sheet is open (S20).
  const blockedCb = React.useRef(false);
  React.useEffect(() => {
    if (blockedCb.current === sheetOpen) return;
    blockedCb.current = sheetOpen;
    cb.current.onGesturesBlockedChange(sheetOpen);
  }, [sheetOpen]);

  // The first landing, and the tapped reel counts as watched at open (lane mode).
  React.useEffect(() => {
    cb.current.onActiveChange(idOf(startIndex), startIndex);
    if (!single) api.current.emitWatched(startIndex);
    return () => {
      s.alive = false;
      if (s.retry) clearTimeout(s.retry);
      s.retry = null;
    };
    // Mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Any other reel counts after 1 s of playback while current, or at its end.
  React.useEffect(
    () =>
      pool.subscribeProgress(() => {
        const i = s.active;
        if (isWatched(pool.playedSeconds(i), pool.hasEnded(i))) api.current.emitWatched(i);
      }),
    [pool, s],
  );

  // Auto-advance: the current reel ended.
  React.useEffect(() => {
    pool.onEnded((index) => {
      if (index !== s.active) return;
      api.current.emitWatched(index);
      if (s.screenReader) {
        announce(VIEWER_COPY.reelEnded);
        return;
      }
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
  const blocked = held || dragging || props.suspended || sheetOpen;
  React.useEffect(() => {
    if (skipDue === null || skipDue !== s.active || blocked) return;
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
    singleId,
    singleInfo,
    arrivalShare: mode.kind === "single" && mode.arrivalShare === true,
    ...stable,
  };
}
