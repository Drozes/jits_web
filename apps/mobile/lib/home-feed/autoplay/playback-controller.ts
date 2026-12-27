/**
 * The one player of the Home feed, moved between posts with `replaceAsync`.
 * Rules learned from the reel viewer (`reel-player-pool.ts`,
 * `use-highlight-player.ts`):
 *
 * - One `replaceAsync` per player in flight (the native loader is not thread
 *   safe). Only the latest wish is kept; a finished load nobody wants anymore
 *   is paused, never played.
 * - A player that errored or whose load hung never gets another item. It is
 *   retired and released only once no VideoView renders it.
 * - The poster stays until this item loaded, this view rendered a frame and
 *   the player is playing.
 * - A load that settled is not a start: both platforms resolve before the
 *   item can play, so a player told to play whose clock never moves is
 *   retired (the reel pool's start watchdog), and so is one that stops to
 *   buffer and does not come back. A signature can hang too.
 * - A revealed video is not a start either: a player can render its first
 *   frame and report playing while its clock stays at zero. And a clock can
 *   move behind a poster, when an event the reveal waits for never comes
 *   (Android can hold its first frame back for good). The start watch ends
 *   only once the clock moves and the video shows.
 * - The feed is silent, so no item is ever played with its audio track
 *   selected: a system with unwell audio can hold such a clip at 0, muted or
 *   not. iOS takes this per item, once attached, so `play()` waits for the
 *   item's `sourceLoad` and follows the deselect. Each load waits for its
 *   own: no first play, return or restart goes ahead of it, and the start
 *   watch gives up a load whose `sourceLoad` never comes.
 * - A load that never settles keeps its player unreleased; after two of
 *   those no new player is made until one settles, one has been out for
 *   60 s, or the feed comes back. With four still out, none is made whatever
 *   has expired or come back: each one is an unreleased native player.
 * - Android sends one first frame per media item, so an item whose view
 *   unmounted is spent: its next view gets a reload.
 * - A player that stops unasked is started again once per loaded item, and
 *   only if it is still stopped a moment later: iOS stops at the end of every
 *   loop (AVPlayer pauses there, then expo-video seeks to 0 and plays), so a
 *   loop costs nothing. Android loops without reporting a stop.
 * - A post gets one retry (re-signed), then cools down and is tried again,
 *   one try per cooldown. A post that played on (5 s, or a whole loop) and a
 *   feed that comes back start over; merely showing is not enough. In all, a
 *   post gets six player errors until the feed or the network comes back, so
 *   a file that breaks after it has played on does not retry for ever.
 */
import type { VideoPlayer, VideoSource } from "expo-video";
import { guardReels } from "@/lib/highlight/reel-guard";
import { PLAY_START_MAX_WAIT_MS, PLAY_START_TIMEOUT_MS, sanitizeReelError } from "@/lib/highlight/reel-player-pool";
import { duration } from "@/lib/motion";
import type { FeedPlaybackControls, FeedPlaybackEntry } from "./playback-store";
import type { SignedSource } from "./sign-feed-reel";
import type { AutoplayPost } from "./types";

export const RETRY_DELAY_MS = 1000;
/** A load that has not settled by now is treated as failed. */
export const LOAD_TIMEOUT_MS = 15_000;
/** A signature that has not answered by now is a failed one. */
export const SIGN_TIMEOUT_MS = 10_000;
/** How often a player told to play is checked for a moving clock. */
export const START_CHECK_MS = 1000;
/** A player that plays this long while its view still shows nothing has failed. */
export const SHOW_TIMEOUT_MS = 4_000;
/** One stop this soon after dropping the wanted item's audio is taken as caused by it. */
export const DESELECT_STOP_MS = 2_000;
/** A player that stopped unasked is left this long to carry on by itself. */
export const STOP_SETTLE_MS = 500;
/** A native view can still be unmounting after React's cleanup ran. */
export const RELEASE_DELAY_MS = 500;
/** Attempts per post: the first and one retry. */
export const MAX_ATTEMPTS = 2;
/** After those, how long before the post is tried again. */
export const COOLDOWN_MS = 30_000;
/** A post that failed is forgiven once it has played this long, or looped. */
export const PROVEN_MS = 5_000;
/** Loads that may stay unsettled before no new player is made. */
export const MAX_UNSETTLED_LOADS = 2;
/** Loads still pending, however old, before no new player is made. Nothing resets this. */
export const MAX_PENDING_PLAYERS = 4;
/** After this long a hung load stops counting against that; its player stays unreleased. */
export const UNSETTLED_EXPIRY_MS = 60_000;
/** Player errors a post gets until the feed comes back, however well it played in between. */
export const MAX_POST_ERRORS = 6;

export interface ControllerDeps {
  createPlayer: () => VideoPlayer;
  sign: (reel: AutoplayPost["reel"], options: { force: boolean }) => Promise<SignedSource | null>;
  publish: (entry: FeedPlaybackEntry | null) => void;
  /** What is published now, by this controller or another. */
  current: () => FeedPlaybackEntry | null;
}

interface Item extends SignedSource {
  key: string;
  postId: string;
  /** Its view unmounted: it is loaded again rather than shown again. */
  spent?: boolean;
}

interface Want {
  key: string;
  post: AutoplayPost;
}

export function playKey(post: AutoplayPost): string {
  return `${post.id}:${post.reel.highlightId}:${post.reel.version}`;
}

const isReusable = (item: Item) => !item.spent && Date.now() - item.signedAt < item.maxAgeMs;

/** A number off a native player; 0 while it has none (or is gone). */
function reading(player: VideoPlayer, name: "currentTime" | "bufferedPosition"): number {
  try {
    const value = Number(player[name]);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

const sourceUri = (source: VideoSource): string | null =>
  typeof source === "string" ? source : source && typeof source === "object" ? ((source as { uri?: string }).uri ?? null) : null;

/** A call on a native player that may already be gone. */
function safely(fn: () => void): void {
  try {
    fn();
  } catch {
    /* a released or broken player: the poster covers it */
  }
}

function warn(event: string, message?: string): void {
  if (__DEV__) console.warn(`[feed-autoplay] ${event}`, sanitizeReelError(message) ?? "");
}

export class FeedPlaybackController implements FeedPlaybackControls {
  private player: VideoPlayer | null = null;
  private listeners: { remove: () => void }[] = [];
  /** What the player holds, and what it is loading. */
  private item: Item | null = null;
  private loading: Item | null = null;
  private busy = false;
  private epoch = 0;
  /** This load's item is attached and has lost its audio track: it may play. */
  private sourceSeen = false;
  /** A `sourceLoad` of the item before may still arrive under the same URL. */
  private echo = false;
  private frameSeen = false;

  private want: Want | null = null;
  /** A signed item for `want`, waiting for the player. */
  private request: Item | null = null;
  /** Only the latest signature asked for is listened to. */
  private signRun = 0;
  /** A hard stop: the player must drop its item. */
  private unload = false;

  private holdUntil = 0;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private loadTimer: ReturnType<typeof setTimeout> | null = null;
  private signTimer: ReturnType<typeof setTimeout> | null = null;
  private startTimer: ReturnType<typeof setTimeout> | null = null;
  private proofTimer: ReturnType<typeof setTimeout> | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  /** For the loaded item: it was already started again, or stopped to buffer. */
  private restarted = false;
  private stalled = false;
  /** Until then, one stop may come from dropping the audio track. */
  private ownStopUntil = 0;

  private readonly failures = new Map<string, { count: number; at: number }>();
  /** Player errors per post since the feed came back: playing on does not clear these. */
  private readonly errors = new Map<string, number>();
  private readonly views = new Map<VideoPlayer, number>();
  private readonly retired = new Set<VideoPlayer>();
  private readonly pendingLoads = new Set<VideoPlayer>();
  /** The pending loads that count against the cap (not old ones, nor those from before the feed came back). */
  private readonly unsettled = new Set<VideoPlayer>();
  private entry: FeedPlaybackEntry | null = null;

  constructor(private readonly deps: ControllerDeps) {}

  /** The post the feed wants playing (null: none qualifies). */
  get targetId(): string | null {
    return this.want?.post.id ?? null;
  }

  /** The post the player is showing or holding, wanted or not. */
  get heldId(): string | null {
    return this.want?.post.id ?? this.loading?.postId ?? this.item?.postId ?? null;
  }

  /** `post` should play; null pauses and fades to the poster, keeping the item for a quick return. */
  setTarget(post: AutoplayPost | null): void {
    if (!post) {
      if (!this.want) return;
      this.clearWish();
      this.pause();
      this.hide();
      return;
    }
    this.unload = false;
    const key = playKey(post);
    if (this.want?.key === key) return;
    this.clearWish();
    this.pause();
    this.want = { key, post };
    if (this.gaveUp(key)) {
      this.hide();
      return;
    }
    const failures = this.failureCount(key);
    if (failures >= MAX_ATTEMPTS) {
      this.hide();
      this.retryAfter(key, post, COOLDOWN_MS - (Date.now() - (this.failures.get(key)?.at ?? 0)));
      return;
    }
    if (this.busy && this.loading?.key === key) return;
    if (!this.busy && this.item?.key === key && isReusable(this.item)) {
      this.show();
      return;
    }
    this.hide();
    // A second attempt after leaving and returning never reuses the URL that failed.
    this.sign(key, post, failures > 0);
  }

  /** Every post gets its tries again (the feed came back, maybe with a network). */
  forgive(): void {
    this.failures.clear();
    this.errors.clear();
    this.unsettled.clear();
  }

  /** The network is back: errors made offline no longer count, and a post waiting on them is tried now. */
  reconnected(): void {
    const want = this.want;
    const waiting = want !== null && (this.retryTimer !== null || this.gaveUp(want.key));
    this.forgive();
    if (!want || !waiting) {
      this.pump(); // a load may have been held back by hung ones
      return;
    }
    this.clearTimer("retryTimer");
    this.sign(want.key, want.post, true);
  }

  /** Stops at once and drops the item (inactive, background, viewer, Reduce Motion, flag off). */
  stop(): void {
    this.clearWish();
    this.unload = true;
    this.holdUntil = 0;
    this.clearTimer("holdTimer");
    this.pause();
    this.publish(null);
    this.pump();
  }

  /** Sign-out: nothing of the old session stays, not even the player. */
  reset(): void {
    this.stop();
    this.retire();
    this.forgive();
  }

  /** The feed is going away. The controller may be used again (a new player is made). */
  dispose(): void {
    this.stop();
    this.retire();
  }

  bindView = (player: VideoPlayer): (() => void) => {
    this.views.set(player, (this.views.get(player) ?? 0) + 1);
    const drawn = this.entry?.player === player ? this.entry.epoch : null;
    // A view that came after the start watch ended still has to show a frame.
    const late = drawn !== null && player === this.player && !this.entry?.visible && !this.startTimer;
    if (late && player.playing && this.want && this.want.key === this.item?.key) {
      this.watchStart(player, this.want.key);
    }
    return () => {
      const left = (this.views.get(player) ?? 1) - 1;
      if (left > 0) {
        this.views.set(player, left);
        return;
      }
      this.views.delete(player);
      if (this.retired.has(player)) {
        this.releaseSoon(player);
      } else if (player === this.player && drawn === this.epoch && this.item) {
        // The card was recycled or remounted: a new view of this item may
        // never get a frame (Android), so the item is loaded again.
        this.item.spent = true;
        this.frameSeen = false;
        if (this.entry?.visible) this.publish({ ...this.entry, visible: false });
        // After the commit: a view remounting in place is bound by then.
        setTimeout(guardReels("feed.recycled", () => this.reloadSpent(drawn)), 0);
      }
    };
  };

  firstFrame = (epoch: number): void => {
    if (this.entry?.epoch !== epoch) return;
    this.frameSeen = true;
    this.reveal();
  };

  /** The spent item is still the wanted one: load it again, now. */
  private reloadSpent(epoch: number): void {
    const want = this.want;
    if (!want || epoch !== this.epoch || !this.item?.spent || this.item.key !== want.key) return;
    this.want = null;
    this.setTarget(want.post);
  }

  private clearWish(): void {
    this.want = null;
    this.request = null;
    this.signRun += 1;
    this.clearTimer("signTimer");
    this.clearTimer("startTimer");
    this.clearTimer("proofTimer");
    this.clearTimer("stopTimer");
    this.clearTimer("retryTimer");
  }

  private clearTimer(
    name: "holdTimer" | "retryTimer" | "loadTimer" | "signTimer" | "startTimer" | "proofTimer" | "stopTimer",
  ): void {
    const timer = this[name];
    if (timer) clearTimeout(timer);
    this[name] = null;
  }

  private publish(entry: FeedPlaybackEntry | null): void {
    this.entry = entry;
    // Clearing is for our own entry only, never another controller's.
    const shown = entry ? null : this.deps.current();
    if (shown && shown.controls !== this) return;
    this.deps.publish(entry);
  }

  private pause(): void {
    const player = this.player;
    if (player) safely(() => player.pause());
  }

  /** Fades the showing video out; the player is not moved until the fade ends. */
  private hide(): void {
    if (!this.entry?.visible) return;
    this.holdUntil = Date.now() + duration.fast;
    this.publish({ ...this.entry, visible: false });
  }

  /** The player holds the wanted item: give it to the card, and play once it has loaded. */
  private show(): void {
    const player = this.player;
    const item = this.item;
    if (!player || !item || this.want?.key !== item.key) return;
    this.request = null;
    if (!this.entry || this.entry.postId !== item.postId || this.entry.epoch !== this.epoch) {
      this.publish({ postId: item.postId, player, epoch: this.epoch, visible: false, controls: this });
    }
    this.watchStart(player, item.key);
    this.start();
  }

  /** The one first `play()`: never before the loaded item lost its audio track. */
  private start(): void {
    const { player, item, entry } = this;
    if (!this.sourceSeen || !player || !item || this.want?.key !== item.key) return;
    if (entry?.player !== player || entry.postId !== item.postId || entry.epoch !== this.epoch) return;
    try {
      player.play();
    } catch {
      this.fail(item.key, "play threw");
      return;
    }
    this.reveal();
  }

  /**
   * The player should be playing `key`: unless its clock moves and, where a
   * view renders it, the video shows soon after, it is retired. A growing
   * buffer earns more time, up to a limit. The limit on showing counts only
   * while it plays: a stall is bounded by the other two.
   */
  private watchStart(player: VideoPlayer, key: string): void {
    this.clearTimer("startTimer");
    const began = Date.now();
    let from = reading(player, "currentTime");
    let buffered = reading(player, "bufferedPosition");
    let grewAt = began;
    let showBy: number | null = null;
    const check = guardReels("feed.start", () => {
      this.startTimer = null;
      if (player !== this.player || this.want?.key !== key) return;
      const time = reading(player, "currentTime");
      const now = Date.now();
      const shown = this.entry?.player === player && this.entry.visible;
      if (!player.playing) showBy = null; // stalled: counted again when the clock next moves
      // A short loop can be read earlier every time: back and past zero has moved, back at zero has not.
      const looped = player.playing && time > 0 && time < from;
      if (time > from || looped) {
        if (player.playing) {
          // It plays, and it shows (or there is no view to show it on).
          if (shown || !this.views.has(player)) return;
          showBy ??= now + SHOW_TIMEOUT_MS;
        }
        grewAt = now; // it got this far
      }
      from = time; // the new item replaced the old one's clock
      const filled = reading(player, "bufferedPosition");
      if (filled > buffered) grewAt = now;
      buffered = filled;
      const unseen = showBy !== null && now >= showBy && !shown;
      if (unseen || now - grewAt >= PLAY_START_TIMEOUT_MS || now - began >= PLAY_START_MAX_WAIT_MS) {
        this.fail(key, unseen ? "never shown" : "never started");
        this.pump();
        return;
      }
      this.startTimer = setTimeout(check, START_CHECK_MS);
    });
    this.startTimer = setTimeout(check, START_CHECK_MS);
  }

  private reveal(): void {
    const entry = this.entry;
    if (!entry || entry.visible || !this.frameSeen || !this.sourceSeen) return;
    if (!this.item || this.want?.key !== this.item.key || entry.postId !== this.item.postId) return;
    if (!this.player?.playing) return;
    this.publish({ ...entry, visible: true });
    this.watchProof(this.player, this.item.key);
  }

  /** A post that failed before has to play on, not just show, to be forgiven. */
  private watchProof(player: VideoPlayer, key: string): void {
    this.clearTimer("proofTimer");
    if (!this.failures.has(key)) return;
    let last = reading(player, "currentTime");
    let playedMs = 0;
    const check = guardReels("feed.proof", () => {
      this.proofTimer = null;
      if (player !== this.player || this.want?.key !== key) return;
      const time = reading(player, "currentTime");
      playedMs += Math.max(0, time - last) * 1000;
      if (time < last || playedMs >= PROVEN_MS) {
        this.failures.delete(key); // it looped, or played long enough
        return;
      }
      last = time;
      this.proofTimer = setTimeout(check, START_CHECK_MS);
    });
    this.proofTimer = setTimeout(check, START_CHECK_MS);
  }

  /** The player holds the wanted item but stopped without being asked. */
  private resume(player: VideoPlayer, key: string): void {
    // Nothing was told to play yet: `sourceLoad` does that.
    if (!this.sourceSeen) return;
    // One stop we caused does not spend the one restart.
    const ours = Date.now() < this.ownStopUntil;
    if (ours) {
      this.ownStopUntil = 0;
      safely(() => player.play());
    }
    // A stop after the video showed is timed from the stop.
    if (!this.startTimer || (!ours && !this.restarted && this.entry?.visible)) this.watchStart(player, key);
    if (ours || this.restarted || this.stopTimer) return;
    this.stopTimer = setTimeout(
      guardReels("feed.stopped", () => {
        this.stopTimer = null;
        this.restartIfStillStopped(player, key);
      }),
      STOP_SETTLE_MS,
    );
  }

  /** The one restart of a loaded item: not spent on a loop, or on a player that carried on. */
  private restartIfStillStopped(player: VideoPlayer, key: string): void {
    if (player !== this.player || this.want?.key !== key || !this.sourceSeen || player.playing) return;
    if (player.status === "loading") {
      this.stalled = true; // it buffers now: `readyToPlay` asks again
      return;
    }
    this.restarted = true;
    safely(() => player.play());
  }

  /** Deselects the attached item's audio track, so it is never played. */
  private dropAudio(player: VideoPlayer): void {
    // Only for the wanted item, which is about to play or already does.
    if (this.item && this.want?.key === this.item.key) this.ownStopUntil = Date.now() + DESELECT_STOP_MS;
    safely(() => {
      player.audioTrack = null;
    });
  }

  private sign(key: string, post: AutoplayPost, force: boolean): void {
    const run = ++this.signRun;
    this.clearTimer("signTimer");
    const settle = (signed: SignedSource | null) => {
      if (run !== this.signRun) return;
      this.signRun += 1;
      this.clearTimer("signTimer");
      if (this.want?.key !== key) return;
      if (!signed) {
        this.fail(key, "sign failed", false);
        return;
      }
      this.request = { ...signed, key, postId: post.id };
      this.pump();
    };
    this.signTimer = setTimeout(guardReels("feed.signTimeout", () => settle(null)), SIGN_TIMEOUT_MS);
    let asked: Promise<SignedSource | null>;
    try {
      asked = this.deps.sign(post.reel, { force });
    } catch (error) {
      asked = Promise.reject(error);
    }
    asked.then(guardReels("feed.signed", settle), guardReels("feed.signFailed", () => settle(null)));
  }

  /** Moves the player toward the latest wish. Safe to call at any time. */
  private pump(): void {
    if (this.busy) return;
    if (this.unload) {
      if (this.item && this.player) this.load(null);
      return;
    }
    const next = this.request;
    if (!next || next.key !== this.want?.key) return;
    const wait = this.holdUntil - Date.now();
    if (wait > 0) {
      this.clearTimer("holdTimer");
      this.holdTimer = setTimeout(guardReels("feed.hold", () => this.pump()), wait);
      return;
    }
    this.publish(null);
    this.load(next);
  }

  private load(next: Item | null): void {
    // The request stays: a load that settles, or the feed coming back, takes it.
    const full = this.unsettled.size >= MAX_UNSETTLED_LOADS || this.pendingLoads.size >= MAX_PENDING_PLAYERS;
    if (next && !this.player && full) return;
    // A player left playing would start the new item as it attaches, audio track and all.
    this.pause();
    let player: VideoPlayer;
    try {
      player = this.player ?? this.create();
    } catch (error) {
      if (next) this.fail(next.key, String(error), false);
      return;
    }
    this.request = null;
    this.busy = true;
    // Spent or stale, the item before had not reported: its report would pass for this load's.
    this.echo = next !== null && !this.sourceSeen && this.item?.url === next.url;
    this.loading = next;
    this.item = null;
    this.sourceSeen = false;
    this.frameSeen = false;
    this.restarted = false;
    this.stalled = false;
    this.ownStopUntil = 0;
    this.clearTimer("startTimer");
    this.clearTimer("proofTimer");
    this.clearTimer("stopTimer");
    this.epoch += 1;
    this.pendingLoads.add(player);
    this.unsettled.add(player);
    // Still pending, so still never released: it only stops blocking new players.
    const expiry = setTimeout(
      guardReels("feed.loadExpiry", () => {
        if (this.unsettled.delete(player)) this.pump();
      }),
      UNSETTLED_EXPIRY_MS,
    );
    const done = guardReels("feed.loaded", (ok: boolean, error?: unknown) => {
      clearTimeout(expiry);
      this.pendingLoads.delete(player);
      this.unsettled.delete(player);
      if (player !== this.player) {
        this.releaseSoon(player);
        this.pump(); // a request may have been waiting on the cap
        return;
      }
      this.clearTimer("loadTimer");
      this.busy = false;
      this.loading = null;
      if (!ok) {
        if (next) this.fail(next.key, String(error));
        else this.retire();
        // The wish may have moved on while this load was failing.
        this.pump();
        return;
      }
      this.item = next;
      if (next && !this.unload && this.want?.key === next.key) {
        this.show();
        return;
      }
      this.pause();
      this.pump();
    });
    this.loadTimer = setTimeout(
      guardReels("feed.loadTimeout", () => {
        if (player !== this.player) return;
        if (next) this.fail(next.key, "load timed out");
        else this.retire();
        this.pump();
      }),
      LOAD_TIMEOUT_MS,
    );
    let run: Promise<void>;
    try {
      run = player.replaceAsync(next ? { uri: next.url } : null);
    } catch (error) {
      run = Promise.reject(error);
    }
    run.then(
      () => done(true),
      (error: unknown) => done(false, error),
    );
  }

  /** A post's failures; once its cooldown is over, one try is left. */
  private failureCount(key: string): number {
    const failed = this.failures.get(key);
    if (!failed) return 0;
    const cooled = failed.count >= MAX_ATTEMPTS && Date.now() - failed.at >= COOLDOWN_MS;
    return cooled ? MAX_ATTEMPTS - 1 : failed.count;
  }

  /** This post has used up its errors: the poster stays until the feed comes back. */
  private gaveUp(key: string): boolean {
    return (this.errors.get(key) ?? 0) >= MAX_POST_ERRORS;
  }

  /** Signs `key` again later, if it is still the wanted post then. */
  private retryAfter(key: string, post: AutoplayPost, ms: number): void {
    this.clearTimer("retryTimer");
    this.retryTimer = setTimeout(
      guardReels("feed.retry", () => {
        this.retryTimer = null;
        if (this.want?.key === key) this.sign(key, post, true);
      }),
      ms,
    );
  }

  /** Counts a failure and tries the wanted post again. `broken`: the player is not to be trusted. */
  private fail(key: string, message: string, broken = true): void {
    warn("failed", message);
    const count = this.failureCount(key) + 1;
    this.failures.set(key, { count, at: Date.now() });
    // A signature that failed costs no player, so it does not count here.
    if (broken) this.errors.set(key, (this.errors.get(key) ?? 0) + 1);
    this.clearTimer("startTimer");
    this.publish(null);
    this.holdUntil = 0;
    if (broken) this.retire();
    const want = this.want;
    if (!want || want.key !== key) return;
    this.request = null;
    if (this.gaveUp(key)) return;
    this.retryAfter(key, want.post, count >= MAX_ATTEMPTS ? COOLDOWN_MS : RETRY_DELAY_MS);
  }

  private create(): VideoPlayer {
    const player = this.deps.createPlayer();
    this.player = player;
    this.listeners = [
      player.addListener(
        "statusChange",
        guardReels("feed.status", ({ status, error }: { status: string; error?: { message?: string } }) => {
          if (player !== this.player) return;
          if (status === "readyToPlay" && this.stalled) {
            // Buffered again, but left paused.
            this.stalled = false;
            if (this.want && this.want.key === this.item?.key && !player.playing) this.resume(player, this.want.key);
          }
          if (status !== "error") return;
          const key = this.loading?.key ?? this.item?.key;
          if (key) this.fail(key, error?.message ?? "player error");
          else this.retire();
          this.pump();
        }),
      ),
      player.addListener(
        "sourceLoad",
        guardReels("feed.sourceLoad", ({ videoSource }: { videoSource: VideoSource }) => {
          if (player !== this.player) return;
          const expected = (this.loading ?? this.item)?.url;
          if (!expected || sourceUri(videoSource) !== expected) return;
          // Both platforms report a new item only after its load settled.
          if (this.loading && this.echo) return;
          this.dropAudio(player); // before play(): the item is attached now
          this.sourceSeen = true;
          this.start();
        }),
      ),
      player.addListener(
        "playingChange",
        guardReels("feed.playing", ({ isPlaying }: { isPlaying: boolean }) => {
          if (player !== this.player) return;
          const wanted = this.want && this.want.key === this.item?.key ? this.want.key : null;
          if (isPlaying) {
            this.stalled = false;
            this.clearTimer("stopTimer"); // it carried on: a later stop is timed anew
            if (!wanted) this.pause();
            else this.reveal();
            return;
          }
          // Our own pauses clear or change the wish first; a late event finds it playing.
          if (!wanted || player.playing) return;
          if (player.status !== "loading") {
            this.resume(player, wanted);
            return;
          }
          // Stopped to buffer: it comes back by itself, or the watch gives it up.
          this.stalled = true;
          if (!this.startTimer) this.watchStart(player, wanted);
        }),
      ),
    ];
    return player;
  }

  private retire(): void {
    const player = this.player;
    this.clearTimer("loadTimer");
    this.clearTimer("startTimer");
    this.clearTimer("proofTimer");
    this.clearTimer("stopTimer");
    this.busy = false;
    this.item = null;
    this.loading = null;
    this.frameSeen = false;
    this.sourceSeen = false;
    if (!player) return;
    this.player = null;
    for (const listener of this.listeners) safely(() => listener.remove());
    this.listeners = [];
    safely(() => player.pause());
    if (this.entry?.player === player) this.publish(null);
    this.retired.add(player);
    this.releaseSoon(player);
  }

  /** Releases a retired player once no view renders it and no load is running on it. */
  private releaseSoon(player: VideoPlayer): void {
    if (!this.retired.has(player)) return;
    setTimeout(() => {
      if (!this.retired.has(player) || this.views.has(player) || this.pendingLoads.has(player)) return;
      this.retired.delete(player);
      safely(() => player.release());
    }, RELEASE_DELAY_MS);
  }
}
