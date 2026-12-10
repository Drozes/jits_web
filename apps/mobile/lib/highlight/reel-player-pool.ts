import type { VideoPlayer } from "expo-video";
import type { HighlightSource } from "./use-my-highlight";
import { poolAssignment, REEL_SIGN_REUSE_MS } from "./reel-pager-math";
import { addPlayed } from "./stories-math";

/**
 * The stories viewer's player pool (jits-a4fw.5, Flat Stories jits-19w7.1),
 * as a plain controller so the slot logic is unit tested without native
 * video. The hook (`use-reel-player-pool.ts`) owns the players' lifecycle
 * and events.
 *
 * - A fixed set of players (3: previous, current, next). Slot k serves the
 *   page `poolAssignment` gives it; a one-reel move reassigns one slot, so
 *   the reel moved to is already loaded and paused at frame 0.
 * - Pages OFFER their signed source (`offer`); the controller loads it into
 *   the page's slot with `replaceAsync` (in place, never a new player) and
 *   remembers it for when the page gets a slot later.
 * - Players never loop (spec 8.3): the current reel's end (`playToEnd`) is
 *   reported once to `onEnded` and the reel holds on its last frame until
 *   the viewer moves on or restarts it.
 * - Only the visible page plays (unless the athlete paused it, holds the
 *   screen, drags, or the shell suspends it: `setHeld`); a page that stops
 *   being visible pauses and rewinds to frame 0. Playback is driven
 *   by a per-slot INTENT, never by `player.playing` (false while buffering
 *   on both platforms): a slot that must not play is always paused.
 * - It plays only while the app is active, the screen focused, no sheet is
 *   open and the mute preference has been read.
 * - One native `replaceAsync` per player at a time (jits-19w7.3, C1):
 *   expo-video's iOS source loader is not thread-safe, so overlapping swaps
 *   on one player can crash natively. A slot keeps at most one call in
 *   flight plus the latest source it wants; when the call settles, only
 *   that latest source is issued (a superseded result is dropped, never
 *   re-issued).
 * - The poster covers a slot until a frame of its current item is up: the
 *   VideoView's `onFirstFrameRender` for a new item, or, after a seek or a
 *   rewind (iOS does not fire it again for the same item), playback that
 *   moved past the seek point. Never `readyToPlay` or `playingChange` alone
 *   (both come before a frame is drawn; jits-19w7.3 B3, B4).
 */
export interface SlotSnapshot {
  /** The slot serving this page, null when no player is assigned. */
  slot: number | null;
  player: VideoPlayer | null;
  covered: boolean;
  /** The athlete paused the visible page (the accessibility Pause action or the magic tap). */
  paused: boolean;
  /**
   * `cover` for a 9:16 reel; `contain` (over its blurred poster) for a legacy
   * asset whose intrinsic aspect is off 9:16 by more than 10% (spec 8.2).
   */
  fit: "cover" | "contain";
}

/** True when a video of `width` x `height` is within 9:16 plus or minus 10%. */
export function isReelAspect(width: number, height: number): boolean {
  if (!(width > 0) || !(height > 0)) return true;
  return Math.abs(width / height - 9 / 16) / (9 / 16) <= 0.1;
}

export interface PoolHooks {
  sourceAttached?: (slot: number, resigned: boolean) => void;
  playIntent?: (slot: number, want: boolean) => void;
  firstFrame?: (slot: number) => void;
}

interface Slot {
  index: number | null;
  key: string | null;
  url: string | null;
  seq: number;
  doneSeq: number;
  ready: boolean;
  played: boolean;
  firstFrame: boolean;
  progress: number;
  /** Intrinsic aspect off 9:16 (from the video track); false until known. */
  offAspect: boolean;
  /** The controller asked this player to play (and has not paused it since). */
  wantPlay: boolean;
  /** The current reel played to its end (it holds on its last frame). */
  ended: boolean;
  /** Seconds played while current, from time updates (seeks excluded). */
  playedS: number;
  /** The last time update while current, s (null after a seek or a new item). */
  lastTime: number | null;
  /** The render version of the loaded item (the watched version, spec 8.9). */
  version: number | null;
  /** A native `replaceAsync` is running on this slot's player (at most one, C1). */
  inFlight: boolean;
  /** The `seq` of the last load handed to the player (the slot's latest load is issued when this differs). */
  issuedSeq: number;
  /** The latest load re-signs the item already shown (telemetry `resigned`). */
  resigned: boolean;
  /** The latest load keeps this position (a re-sign of the same render), s; 0 starts over. */
  resumeAt: number;
  /** Playback past this time proves a frame is up after a seek or rewind (B3), s. */
  frameFrom: number;
  /** The first frame of the current item was reported to telemetry. */
  frameReported: boolean;
}

interface Offer {
  key: string;
  source: HighlightSource;
  signedAt: number;
  /** This offer's own limit: a 900 s public URL is fresh for far less than an own hour-long one. */
  maxAgeMs: number;
}

/** By default an offered signature older than this is not loaded into a slot (the page re-signs). */
export const POOL_OFFER_MAX_AGE_MS = REEL_SIGN_REUSE_MS;

const NO_SLOT: SlotSnapshot = { slot: null, player: null, covered: true, paused: false, fit: "cover" };

function safe(fn: () => void): void {
  try {
    fn();
  } catch {
    // A released player (unmount): nothing to drive.
  }
}

function emptySlot(): Slot {
  return {
    index: null,
    key: null,
    url: null,
    seq: 0,
    doneSeq: 0,
    ready: false,
    played: false,
    firstFrame: false,
    progress: 0,
    offAspect: false,
    wantPlay: false,
    ended: false,
    playedS: 0,
    lastTime: null,
    version: null,
    inFlight: false,
    issuedSeq: 0,
    resigned: false,
    resumeAt: 0,
    frameFrom: 0,
    frameReported: false,
  };
}

export class ReelPoolController {
  private slots: Slot[];
  private active = 0;
  private userPaused = false;
  private held = false;
  private endedHandler: ((index: number) => void) | null = null;
  private screenFocused = true;
  private appActive = true;
  private suspended = false;
  private ready = true;
  private alive = true;
  private offered = new Map<number, Offer>();
  private errorHandlers = new Map<number, () => void>();
  private listeners = new Set<() => void>();
  private progressListeners = new Set<() => void>();
  private snapshots = new Map<number, SlotSnapshot>();

  constructor(
    readonly players: VideoPlayer[],
    private hooks: PoolHooks = {},
    private now: () => number = Date.now,
  ) {
    this.slots = players.map(emptySlot);
  }

  // ---- subscriptions (useSyncExternalStore) ----

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  subscribeProgress = (cb: () => void): (() => void) => {
    this.progressListeners.add(cb);
    return () => this.progressListeners.delete(cb);
  };

  private emit(): void {
    this.snapshots.clear();
    for (const l of this.listeners) l();
  }

  private emitProgress(): void {
    for (const l of this.progressListeners) l();
  }

  slotOf(index: number): number | null {
    const k = this.slots.findIndex((s) => s.index === index);
    return k === -1 ? null : k;
  }

  snapshot(index: number): SlotSnapshot {
    const cached = this.snapshots.get(index);
    if (cached) return cached;
    const k = this.slotOf(index);
    let snap = NO_SLOT;
    if (k !== null) {
      const s = this.slots[k];
      // A frame of the current item is up (B4: never readyToPlay or playingChange alone).
      const covered = !(s.url !== null && s.firstFrame);
      snap = {
        slot: k,
        player: this.players[k],
        covered,
        paused: index === this.active && this.userPaused,
        fit: s.offAspect ? "contain" : "cover",
      };
    }
    this.snapshots.set(index, snap);
    return snap;
  }

  /** The page's slot already holds its item (it was preloaded before it became visible). */
  isLoaded(index: number): boolean {
    const k = this.slotOf(index);
    return k !== null && this.slots[k].url !== null;
  }

  /** A fresh source was already offered for the page (no need to prefetch it again). */
  hasFreshOffer(index: number): boolean {
    const offer = this.offered.get(index);
    return !!offer && this.now() - offer.signedAt < offer.maxAgeMs;
  }

  progress(index: number): number {
    const k = this.slotOf(index);
    return k === null ? 0 : this.slots[k].progress;
  }

  /** Seconds the page's reel has played while current (the watched rule, spec 8.9). */
  playedSeconds(index: number): number {
    const k = this.slotOf(index);
    return k === null ? 0 : this.slots[k].playedS;
  }

  /** The page's reel played to its end and holds on its last frame. */
  hasEnded(index: number): boolean {
    const k = this.slotOf(index);
    return k !== null && this.slots[k].ended;
  }

  /**
   * The page's reel is on screen: it has played and drawn a first frame (the
   * pool's own "not covered" rule). A first frame decoded for a paused or
   * held item (the shell's zoom open) does not count.
   */
  hasShownFrame(index: number): boolean {
    const k = this.slotOf(index);
    if (k === null) return false;
    const s = this.slots[k];
    return s.url !== null && s.played && s.firstFrame;
  }

  /** The render version loaded in the page's slot (null when none is). */
  loadedVersion(index: number): number | null {
    const k = this.slotOf(index);
    return k === null ? null : this.slots[k].version;
  }

  /** The athlete paused the current reel (accessibility Pause or the magic tap). */
  isUserPaused(): boolean {
    return this.userPaused;
  }

  // ---- inputs ----

  /**
   * The visible page changed (or the lane grew). `active` may equal `count`:
   * the loading page after the last reel, where nothing plays.
   */
  setActive(active: number, count: number): void {
    const prev = this.active;
    const moved = active !== prev;
    this.active = active;
    if (moved) this.userPaused = false;
    const plan = poolAssignment(active, count, this.slots.length);
    plan.forEach((index, k) => {
      const s = this.slots[k];
      if (s.index === index) return;
      // Re-pointed: anything still in flight for the old page is stale.
      s.seq += 1;
      s.doneSeq = s.seq;
      s.index = index;
      s.key = null;
      s.url = null;
      s.version = null;
      s.ready = s.played = s.firstFrame = s.offAspect = s.ended = s.frameReported = false;
      s.progress = 0;
      s.playedS = 0;
      s.lastTime = null;
      s.frameFrom = 0;
      this.pauseSlot(k);
      const offer = index === null ? undefined : this.offered.get(index);
      if (offer) this.load(k, offer);
    });
    if (moved) {
      const k = this.slotOf(prev);
      if (k !== null) this.rewind(k);
    }
    this.applyPlayback();
    this.emit();
    this.emitProgress();
  }

  /**
   * A page's signed source (null: none yet / gone). `key` is
   * `highlightId:version`; `signedAt` dates the signature (default: now);
   * `maxAgeMs` is how long it may still be loaded (default: the own hour's
   * reuse window; a public 900 s signature passes its shorter one).
   */
  offer(
    index: number,
    key: string,
    source: HighlightSource | null,
    signedAt: number = this.now(),
    maxAgeMs: number = POOL_OFFER_MAX_AGE_MS,
  ): void {
    if (!source) {
      this.offered.delete(index);
      return;
    }
    const offer = { key, source, signedAt, maxAgeMs };
    this.offered.set(index, offer);
    const k = this.slotOf(index);
    if (k !== null) this.load(k, offer);
  }

  onError(index: number, handler: (() => void) | null): void {
    if (handler) this.errorHandlers.set(index, handler);
    else this.errorHandlers.delete(index);
  }

  /** Pause / play the visible page (the accessibility Pause / Play action, the magic tap). */
  toggle(index: number): void {
    if (index !== this.active) return;
    this.setUserPaused(!this.userPaused);
  }

  setUserPaused(paused: boolean): void {
    if (paused === this.userPaused) return;
    this.userPaused = paused;
    this.applyPlayback();
    this.emit();
  }

  /**
   * A hold, a cube or dismiss drag, or the shell's open / close: the current
   * reel pauses and its timer stops until released (spec 8.3). Not the
   * athlete's pause: releasing resumes where it was.
   */
  setHeld(held: boolean): void {
    if (held === this.held) return;
    this.held = held;
    this.applyPlayback();
  }

  /** The current reel ended (`playToEnd`); one handler, the viewer's. */
  onEnded(handler: ((index: number) => void) | null): void {
    this.endedHandler = handler;
  }

  /** Start the page's reel again from 0 (a left tap on the first reel). */
  restart(index: number): void {
    const k = this.slotOf(index);
    if (k === null) return;
    this.rewind(k);
    if (index === this.active) this.userPaused = false;
    this.applyPlayback();
    this.emit();
    this.emitProgress();
  }

  setMuted(muted: boolean): void {
    for (const p of this.players) safe(() => (p.muted = muted));
  }

  /** A sheet or alert is open on the visible page: it pauses until closed (spec 8.3). */
  setSuspended(suspended: boolean): void {
    this.suspended = suspended;
    this.applyPlayback();
  }

  /** The viewer screen gained / lost navigation focus (a pushed match detail blurs it). */
  setFocused(focused: boolean): void {
    this.screenFocused = focused;
    this.applyPlayback();
  }

  /** The app came to / left the foreground. Foregrounding never resumes a blurred screen. */
  setAppActive(active: boolean): void {
    this.appActive = active;
    this.applyPlayback();
  }

  /** Holds the first play until the mute preference is known (no blast of sound for a muted athlete). */
  setReady(ready: boolean): void {
    this.ready = ready;
    this.applyPlayback();
  }

  /** (Re)arms the pool when the viewer mounts (a load queued while released goes out now). */
  start(): void {
    this.alive = true;
    this.slots.forEach((_s, k) => this.issue(k));
  }

  /** Native swaps running now, per player (at most 1 each; tests and diagnostics). */
  inFlight(): number[] {
    return this.slots.map((s) => (s.inFlight ? 1 : 0));
  }

  release(): void {
    this.alive = false;
    this.slots.forEach((_s, k) => this.pauseSlot(k));
  }

  // ---- player events (wired by the hook) ----

  statusChanged(k: number, status: string): void {
    const s = this.slots[k];
    // Only about the slot's current, settled item: a stale item's error is not this page's.
    if (s.doneSeq !== s.seq || !s.url) return;
    if (status === "error") {
      const handler = s.index === null ? undefined : this.errorHandlers.get(s.index);
      handler?.();
    } else if (status === "readyToPlay" && !s.ready) {
      s.ready = true;
      this.emit();
    }
  }

  playingChanged(k: number, isPlaying: boolean): void {
    const s = this.slots[k];
    if (isPlaying && s.doneSeq === s.seq && s.url && !s.played) {
      s.played = true;
      this.emit();
    }
  }

  /** The slot's VideoView drew the first frame of its item (`onFirstFrameRender`). */
  firstFrame(k: number): void {
    const s = this.slots[k];
    if (s.doneSeq !== s.seq || !s.url) return;
    if (!s.frameReported) {
      s.frameReported = true;
      this.hooks.firstFrame?.(k);
    }
    this.frameUp(k);
  }

  private frameUp(k: number): void {
    const s = this.slots[k];
    if (s.firstFrame) return;
    s.firstFrame = true;
    this.emit();
  }

  videoSize(k: number, width: number, height: number): void {
    const s = this.slots[k];
    const off = !isReelAspect(width, height);
    if (s.url && off !== s.offAspect) {
      s.offAspect = off;
      this.emit();
    }
  }

  timeUpdate(k: number, currentTime: number, duration: number): void {
    const s = this.slots[k];
    if (s.index !== this.active || !(duration > 0) || s.ended) return;
    // After a seek or rewind iOS never fires onFirstFrameRender again for the
    // same item: two time updates moving forward past the seek point, while
    // the slot is meant to play, prove playback (so frames) is on screen. Two,
    // so a time update still on its way from before the seek never counts.
    if (!s.firstFrame && s.wantPlay && s.url && s.doneSeq === s.seq && s.lastTime !== null && s.lastTime >= s.frameFrom && currentTime > s.lastTime) {
      this.frameUp(k);
    }
    if (s.wantPlay) s.playedS = addPlayed(s.playedS, s.lastTime, currentTime);
    s.lastTime = currentTime;
    s.progress = Math.max(0, Math.min(1, currentTime / duration));
    this.emitProgress();
  }

  /** The player reached the end of its item (`playToEnd`; players never loop). */
  playedToEnd(k: number): void {
    const s = this.slots[k];
    if (s.doneSeq !== s.seq || !s.url || s.ended || s.index === null) return;
    s.ended = true;
    s.progress = 1;
    s.lastTime = null;
    this.pauseSlot(k);
    this.emit();
    this.emitProgress();
    if (s.index === this.active) this.endedHandler?.(s.index);
  }

  // ---- internals ----

  private load(k: number, offer: Offer): void {
    const s = this.slots[k];
    const { key, source } = offer;
    if (s.url === source.url) return;
    if (this.now() - offer.signedAt >= offer.maxAgeMs) return; // expired: the page re-signs
    const sameKey = s.key === key && s.url !== null;
    let at = 0;
    if (sameKey) safe(() => (at = this.players[k].currentTime));
    // The old item stops now: the new one lands paused and plays when it settles.
    this.pauseSlot(k);
    s.key = key;
    s.url = source.url;
    s.version = source.version;
    if (!sameKey) {
      s.ready = s.played = s.offAspect = s.ended = false;
      s.progress = 0;
      s.playedS = 0;
    }
    // A new item in the layer: the poster covers it until its own first frame (B3).
    s.firstFrame = false;
    s.frameReported = false;
    s.frameFrom = at;
    s.lastTime = null;
    s.resigned = sameKey;
    s.resumeAt = at;
    s.seq += 1;
    this.issue(k);
  }

  /**
   * Hands the slot's latest load to its player, unless a swap is already
   * running there (C1): that one settles first, then only the latest goes.
   * A superseded result is dropped; nothing is ever re-issued for it.
   */
  private issue(k: number): void {
    const s = this.slots[k];
    if (s.inFlight || !this.alive || s.url === null || s.issuedSeq === s.seq) return;
    const player = this.players[k];
    const seq = s.seq;
    const url = s.url;
    const at = s.resumeAt;
    s.issuedSeq = seq;
    s.inFlight = true;
    this.hooks.sourceAttached?.(k, s.resigned);
    const settle = (ok: boolean) => {
      s.inFlight = false;
      if (!this.alive) {
        // Released meanwhile: a re-armed pool (`start`) issues the latest load again.
        s.issuedSeq = -1;
        return;
      }
      if (seq !== s.seq) {
        // Superseded while it ran: only the latest wanted source goes out now.
        this.issue(k);
        return;
      }
      s.doneSeq = seq;
      if (!ok) {
        const handler = s.index === null ? undefined : this.errorHandlers.get(s.index);
        handler?.();
        return;
      }
      safe(() => {
        if (player.status === "readyToPlay") s.ready = true;
        if (at > 0) player.currentTime = at;
      });
      this.applyPlayback();
      this.emit();
    };
    let swap: Promise<void>;
    try {
      swap = player.replaceAsync(url);
    } catch {
      swap = Promise.reject(new Error("released"));
    }
    swap.then(
      () => settle(true),
      () => settle(false),
    );
  }

  private rewind(k: number): void {
    const player = this.players[k];
    this.pauseSlot(k);
    safe(() => {
      player.currentTime = 0;
    });
    const s = this.slots[k];
    s.progress = 0;
    s.ended = false;
    s.lastTime = null;
    // The seek leaves the layer on an old (or black) frame and iOS fires no
    // new onFirstFrameRender for the same item: the poster covers until
    // playback has moved past 0 again (B3).
    s.played = false;
    s.firstFrame = false;
    s.frameFrom = 0;
  }

  /** Always pauses (idempotent); reports the intent change once. */
  private pauseSlot(k: number): void {
    const s = this.slots[k];
    safe(() => this.players[k].pause());
    if (s.wantPlay) {
      s.wantPlay = false;
      this.hooks.playIntent?.(k, false);
    }
  }

  private applyPlayback(): void {
    if (!this.alive) return;
    const may = this.screenFocused && this.appActive && !this.suspended && !this.held && this.ready && !this.userPaused;
    this.slots.forEach((s, k) => {
      const play = may && s.index === this.active && s.url !== null && s.doneSeq === s.seq && !s.ended;
      if (!play) {
        this.pauseSlot(k);
        return;
      }
      if (s.wantPlay) return;
      s.wantPlay = true;
      safe(() => this.players[k].play());
      this.hooks.playIntent?.(k, true);
    });
  }
}
