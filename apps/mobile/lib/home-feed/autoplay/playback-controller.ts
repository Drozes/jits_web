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
 * - A post gets one retry (re-signed), then stays on its poster.
 */
import type { VideoPlayer, VideoSource } from "expo-video";
import { guardReels } from "@/lib/highlight/reel-guard";
import { sanitizeReelError } from "@/lib/highlight/reel-player-pool";
import { duration } from "@/lib/motion";
import type { FeedPlaybackControls, FeedPlaybackEntry } from "./playback-store";
import type { SignedSource } from "./sign-feed-reel";
import type { AutoplayPost } from "./types";

export const RETRY_DELAY_MS = 1000;
/** A load that has not settled by now is treated as failed. */
export const LOAD_TIMEOUT_MS = 15_000;
/** A native view can still be unmounting after React's cleanup ran. */
export const RELEASE_DELAY_MS = 500;
/** Attempts per post: the first and one retry. */
export const MAX_ATTEMPTS = 2;

export interface ControllerDeps {
  createPlayer: () => VideoPlayer;
  sign: (reel: AutoplayPost["reel"], options: { force: boolean }) => Promise<SignedSource | null>;
  publish: (entry: FeedPlaybackEntry | null) => void;
}

interface Item extends SignedSource {
  key: string;
  postId: string;
}

interface Want {
  key: string;
  post: AutoplayPost;
}

export function playKey(post: AutoplayPost): string {
  return `${post.id}:${post.reel.highlightId}:${post.reel.version}`;
}

const isFresh = (item: Item) => Date.now() - item.signedAt < item.maxAgeMs;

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
  private sourceSeen = false;
  private frameSeen = false;

  private want: Want | null = null;
  /** A signed item for `want`, waiting for the player. */
  private request: Item | null = null;
  private signingKey: string | null = null;
  /** A hard stop: the player must drop its item. */
  private unload = false;

  private holdUntil = 0;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private loadTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly attempts = new Map<string, number>();
  private readonly views = new Map<VideoPlayer, number>();
  private readonly retired = new Set<VideoPlayer>();
  private readonly pendingLoads = new Set<VideoPlayer>();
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
    if ((this.attempts.get(key) ?? 0) >= MAX_ATTEMPTS) {
      this.hide();
      return;
    }
    this.want = { key, post };
    if (this.busy && this.loading?.key === key) return;
    if (!this.busy && this.item?.key === key && isFresh(this.item)) {
      this.show();
      return;
    }
    this.hide();
    // A second attempt after leaving and returning never reuses the URL that failed.
    this.sign(key, post, (this.attempts.get(key) ?? 0) > 0);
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
    this.attempts.clear();
  }

  /** The feed is going away. The controller may be used again (a new player is made). */
  dispose(): void {
    this.stop();
    this.retire();
  }

  bindView = (player: VideoPlayer): (() => void) => {
    this.views.set(player, (this.views.get(player) ?? 0) + 1);
    return () => {
      const left = (this.views.get(player) ?? 1) - 1;
      if (left > 0) {
        this.views.set(player, left);
        return;
      }
      this.views.delete(player);
      if (this.retired.has(player)) {
        this.releaseSoon(player);
      } else if (player === this.player) {
        // The card was recycled: its next view has to render a frame again.
        this.frameSeen = false;
        if (this.entry?.visible) this.publish({ ...this.entry, visible: false });
      }
    };
  };

  firstFrame = (epoch: number): void => {
    if (this.entry?.epoch !== epoch) return;
    this.frameSeen = true;
    this.reveal();
  };

  private clearWish(): void {
    this.want = null;
    this.request = null;
    this.signingKey = null;
    this.clearTimer("retryTimer");
  }

  private clearTimer(name: "holdTimer" | "retryTimer" | "loadTimer"): void {
    const timer = this[name];
    if (timer) clearTimeout(timer);
    this[name] = null;
  }

  private publish(entry: FeedPlaybackEntry | null): void {
    this.entry = entry;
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

  /** The player holds the wanted item: give it to the card and play. */
  private show(): void {
    const player = this.player;
    const item = this.item;
    if (!player || !item || this.want?.key !== item.key) return;
    this.request = null;
    if (!this.entry || this.entry.postId !== item.postId || this.entry.epoch !== this.epoch) {
      this.publish({ postId: item.postId, player, epoch: this.epoch, visible: false, controls: this });
    }
    try {
      player.play();
    } catch {
      this.fail(item.key, "play threw");
      return;
    }
    this.reveal();
  }

  private reveal(): void {
    const entry = this.entry;
    if (!entry || entry.visible || !this.frameSeen || !this.sourceSeen) return;
    if (!this.item || this.want?.key !== this.item.key || entry.postId !== this.item.postId) return;
    if (!this.player?.playing) return;
    this.publish({ ...entry, visible: true });
  }

  private sign(key: string, post: AutoplayPost, force: boolean): void {
    this.signingKey = key;
    const settle = (signed: SignedSource | null) => {
      if (this.signingKey !== key) return;
      this.signingKey = null;
      if (this.want?.key !== key) return;
      if (!signed) {
        this.fail(key, "sign failed", false);
        return;
      }
      this.request = { ...signed, key, postId: post.id };
      this.pump();
    };
    let run: Promise<SignedSource | null>;
    try {
      run = this.deps.sign(post.reel, { force });
    } catch (error) {
      run = Promise.reject(error);
    }
    run.then(guardReels("feed.signed", settle), guardReels("feed.signFailed", () => settle(null)));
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
    let player: VideoPlayer;
    try {
      player = this.player ?? this.create();
    } catch (error) {
      if (next) this.fail(next.key, String(error), false);
      return;
    }
    this.request = null;
    this.busy = true;
    this.loading = next;
    this.item = null;
    this.sourceSeen = false;
    this.frameSeen = false;
    this.epoch += 1;
    this.pendingLoads.add(player);
    const done = guardReels("feed.loaded", (ok: boolean, error?: unknown) => {
      this.pendingLoads.delete(player);
      if (player !== this.player) {
        this.releaseSoon(player);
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

  /** Counts a failure; the wanted post is retried once. `broken`: the player is not to be trusted. */
  private fail(key: string, message: string, broken = true): void {
    warn("failed", message);
    const attempts = (this.attempts.get(key) ?? 0) + 1;
    this.attempts.set(key, attempts);
    this.publish(null);
    this.holdUntil = 0;
    if (broken) this.retire();
    const want = this.want;
    if (!want || want.key !== key) return;
    this.request = null;
    if (attempts >= MAX_ATTEMPTS) return;
    this.clearTimer("retryTimer");
    this.retryTimer = setTimeout(
      guardReels("feed.retry", () => {
        this.retryTimer = null;
        if (this.want?.key === key) this.sign(key, want.post, true);
      }),
      RETRY_DELAY_MS,
    );
  }

  private create(): VideoPlayer {
    const player = this.deps.createPlayer();
    this.player = player;
    this.listeners = [
      player.addListener(
        "statusChange",
        guardReels("feed.status", ({ status, error }: { status: string; error?: { message?: string } }) => {
          if (player !== this.player || status !== "error") return;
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
          this.sourceSeen = true;
          this.reveal();
        }),
      ),
      player.addListener(
        "playingChange",
        guardReels("feed.playing", ({ isPlaying }: { isPlaying: boolean }) => {
          if (player !== this.player || !isPlaying) return;
          if (!this.want || this.want.key !== this.item?.key) this.pause();
          else this.reveal();
        }),
      ),
    ];
    return player;
  }

  private retire(): void {
    const player = this.player;
    this.clearTimer("loadTimer");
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
