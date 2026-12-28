/**
 * The feed's autoplay wiring without React: the registered media boxes, when
 * to look (`ScrollSettle`), what to play (`pickPost`) and the one player
 * (`FeedPlaybackController`). `use-feed-autoplay.ts` feeds it the app state.
 */
import type { View } from "react-native";
import { guardReels } from "@/lib/highlight/reel-guard";
import { FeedPlaybackController, playKey, type ControllerDeps } from "./playback-controller";
import { isPlayable, pickPost, type MediaRect, type Viewport } from "./pick-post";
import { ScrollSettle } from "./scroll-settle";
import type { AutoplayPost, FeedAutoplay, FeedScrollEvent } from "./types";

/** While scrolling, how often the playing post's visibility is re-checked. */
export const LEAVE_CHECK_MS = 100;
/** Looks repeated when nothing has a size yet (first layout). */
const MAX_UNSIZED_LOOKS = 3;
/** A measure that has not answered by now is left out of the choice. */
export const MEASURE_WAIT_MS = 100;
/** While a post is wanted, how often it is checked without a scroll. */
export const TARGET_CHECK_MS = 1000;

/** Feeds allowed to play right now; more than one means two players. */
const playingFeeds = new Set<FeedAutoplayEngine>();

export interface EngineConfig {
  /** Flag on, Home focused, app in the foreground, motion not reduced. */
  allowed: boolean;
  posts: readonly AutoplayPost[];
  /** The list's top edge in window points. */
  viewportTop: number;
  /** The list's height until a scroll event reports the real one. */
  viewportHeight: number;
}

function measure(node: View, done: (top: number, height: number) => void): void {
  try {
    node.measureInWindow(guardReels("feed.measure", (_x: number, y: number, _width: number, height: number) => done(y, height)));
  } catch {
    done(0, 0);
  }
}

export class FeedAutoplayEngine implements FeedAutoplay {
  readonly controller: FeedPlaybackController;
  private config: EngineConfig = { allowed: false, posts: [], viewportTop: 0, viewportHeight: 0 };
  private running = false;
  private signedOutPosts: readonly AutoplayPost[] | null = null;
  private layoutHeight: number | null = null;
  private readonly nodes = new Map<string, View>();
  private readonly refs = new Map<string, (node: View | null) => void>();
  private readonly settle = new ScrollSettle(guardReels("feed.settle", () => this.evaluate()));
  private measureRun = 0;
  private measureTimer: ReturnType<typeof setTimeout> | null = null;
  private targetCheck: ReturnType<typeof setInterval> | null = null;
  private unsizedLooks = 0;
  private lastLeaveCheck = 0;
  private prefetched: string | null = null;

  constructor(private readonly deps: ControllerDeps) {
    this.controller = new FeedPlaybackController(deps);
  }

  update(next: EngineConfig): void {
    const previous = this.config;
    this.config = next;
    if (!next.allowed || next.posts === this.signedOutPosts) {
      this.halt();
      return;
    }
    this.signedOutPosts = null;
    if (!this.running) {
      this.running = true;
      playingFeeds.add(this);
      if (__DEV__ && playingFeeds.size > 1) console.warn("[feed-autoplay] a second feed is active: only one should be");
      this.controller.forgive();
      this.settle.poke();
      return;
    }
    if (next.posts === previous.posts) return;
    // A post that left the feed (a block, a removal) stops at once and its item is dropped.
    const held = this.controller.heldId;
    if (held && !next.posts.some((post) => post.id === held)) this.controller.stop();
    this.settle.poke();
  }

  signOut(): void {
    this.signedOutPosts = this.config.posts;
    this.halt();
    this.controller.reset();
    this.prefetched = null;
  }

  dispose(): void {
    this.halt();
    this.controller.dispose();
  }

  /** The network came back. A feed that is not running forgives when it starts again. */
  reconnected(): void {
    if (!this.running) return;
    this.controller.reconnected();
    this.settle.poke();
  }

  registerMedia = (postId: string): ((node: View | null) => void) => {
    let ref = this.refs.get(postId);
    if (!ref) {
      ref = (node: View | null) => {
        if (node) {
          this.nodes.set(postId, node);
        } else {
          this.nodes.delete(postId);
          if (this.controller.targetId === postId) this.controller.setTarget(null);
        }
        if (this.running) this.settle.poke();
      };
      this.refs.set(postId, ref);
    }
    return ref;
  };

  /** The list's layout or content changed with no scroll: look again. */
  remeasure = (): void => {
    if (this.running) this.settle.poke();
  };

  onScroll = (event: FeedScrollEvent): void => {
    const { contentOffset, layoutMeasurement } = event.nativeEvent;
    if (layoutMeasurement?.height > 0) this.layoutHeight = layoutMeasurement.height;
    if (!this.running) return;
    this.settle.onScroll(contentOffset.y);
    this.checkStillVisible();
  };

  onScrollBeginDrag = (): void => {
    if (this.running) this.settle.onDragStart();
  };

  onScrollEndDrag = (event: FeedScrollEvent): void => {
    if (this.running) this.settle.onDragEnd(event.nativeEvent.velocity?.y ?? 0);
  };

  onMomentumScrollEnd = (): void => {
    if (this.running) this.settle.onMomentumEnd();
  };

  private halt(): void {
    if (!this.running) return;
    this.running = false;
    playingFeeds.delete(this);
    this.settle.cancel();
    this.measureRun += 1;
    this.clearMeasureTimer();
    this.stopTargetCheck();
    this.controller.stop();
  }

  private clearMeasureTimer(): void {
    if (this.measureTimer) clearTimeout(this.measureTimer);
    this.measureTimer = null;
  }

  private stopTargetCheck(): void {
    if (this.targetCheck) clearInterval(this.targetCheck);
    this.targetCheck = null;
  }

  /** While a post is wanted: it may leave the screen, or lose the middle, unannounced. */
  private checkTargetRegularly(): void {
    if (this.targetCheck) return;
    this.targetCheck = setInterval(
      guardReels("feed.targetCheck", () => {
        if (!this.running || !this.controller.targetId) this.stopTargetCheck();
        else this.settle.poke(); // a no-op while a scroll is settling
      }),
      TARGET_CHECK_MS,
    );
  }

  private viewport(): Viewport {
    const top = this.config.viewportTop;
    return { top, bottom: top + (this.layoutHeight ?? this.config.viewportHeight) };
  }

  /** Measures every mounted media box and hands the winner to the player. */
  private evaluate(): void {
    if (!this.running) return;
    const run = ++this.measureRun;
    this.clearMeasureTimer();
    const mounted = this.config.posts.flatMap((post, index) => {
      const node = this.nodes.get(post.id);
      return node ? [{ id: post.id, index, node }] : [];
    });
    if (mounted.length === 0) {
      this.controller.setTarget(null);
      return;
    }
    const rects: MediaRect[] = [];
    let waited = false;
    const finish = () => {
      if (run !== this.measureRun || rects.length === 0) return;
      // Nothing is decided against the playing post before its own card answers.
      const target = this.controller.targetId;
      if (target && mounted.some((m) => m.id === target) && !rects.some((r) => r.id === target)) return;
      this.clearMeasureTimer();
      this.choose(rects);
    };
    // One card that never answers must not stop the others from playing.
    this.measureTimer = setTimeout(
      guardReels("feed.measureWait", () => {
        waited = true;
        // No answer at all: the playing post cannot be confirmed on screen.
        if (rects.length === 0) this.controller.setTarget(null);
        else finish();
      }),
      MEASURE_WAIT_MS,
    );
    for (const { id, index, node } of mounted) {
      measure(node, (top, height) => {
        rects.push({ id, index, top, height });
        // After the wait, every late answer adds to the choice.
        if (waited || rects.length === mounted.length) finish();
      });
    }
  }

  private choose(rects: MediaRect[]): void {
    if (rects.every((r) => !(r.height > 0)) && this.unsizedLooks < MAX_UNSIZED_LOOKS) {
      this.unsizedLooks += 1;
      this.settle.poke();
      return;
    }
    this.unsizedLooks = 0;
    const id = pickPost({ rects, viewport: this.viewport(), currentId: this.controller.targetId });
    const index = this.config.posts.findIndex((post) => post.id === id);
    this.controller.setTarget(index >= 0 ? this.config.posts[index] : null);
    if (index < 0) return;
    this.checkTargetRegularly();
    this.prefetch(this.config.posts[index + 1]);
  }

  /** The next candidate's signed URL only, never its video. */
  private prefetch(post: AutoplayPost | undefined): void {
    if (!post || playKey(post) === this.prefetched) return;
    this.prefetched = playKey(post);
    try {
      this.deps.sign(post.reel, { force: false }).catch(() => undefined);
    } catch {
      /* it signs again when the post is picked */
    }
  }

  private checkStillVisible(): void {
    const id = this.controller.targetId;
    if (!id || Date.now() - this.lastLeaveCheck < LEAVE_CHECK_MS) return;
    this.lastLeaveCheck = Date.now();
    const node = this.nodes.get(id);
    if (!node) {
      this.controller.setTarget(null);
      return;
    }
    measure(node, (top, height) => {
      if (this.running && this.controller.targetId === id && !isPlayable({ top, height }, this.viewport())) {
        this.controller.setTarget(null);
      }
    });
  }
}
