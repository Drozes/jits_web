/**
 * Decides WHEN to look for a post to play: about 250 ms after the scroll has
 * slowed below a speed threshold, or stopped. A fast fling keeps pushing the
 * moment back, so it starts nothing. Speed is measured over a short window of
 * offsets, so two events delivered in the same JS tick do not read as a fling.
 */

export const SETTLE_MS = 250;
/** Points per millisecond (400 pt/s); faster than this is "still flying". */
export const FAST_PT_PER_MS = 0.4;
/**
 * A drag released with momentum: how long to wait when no further scroll
 * event arrives (a list without `scrollEventThrottle`); the momentum end or
 * any slow event overrides it.
 */
export const MOMENTUM_FALLBACK_MS = 1200;

const WINDOW_MS = 100;
const MIN_SPAN_MS = 16;
/** A release below this native speed has no momentum to speak of. */
const RELEASE_STILL = 0.3;

export class ScrollSettle {
  private samples: { y: number; t: number }[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private fast = false;

  constructor(private readonly onSettle: () => void) {}

  onScroll(y: number): void {
    const t = Date.now();
    this.samples.push({ y, t });
    while (this.samples.length > 1 && t - this.samples[0].t > WINDOW_MS) this.samples.shift();
    const first = this.samples[0];
    const speed = this.samples.length > 1 ? Math.abs(y - first.y) / Math.max(MIN_SPAN_MS, t - first.t) : 0;
    if (speed > FAST_PT_PER_MS) {
      this.fast = true;
      this.arm(SETTLE_MS);
      return;
    }
    // Slow: the countdown starts once and is not pushed back by further slow events.
    if (this.fast || !this.timer) this.arm(SETTLE_MS);
    this.fast = false;
  }

  /** A finger went down: whatever was pending is stale. */
  onDragStart(): void {
    this.cancel();
  }

  onDragEnd(releaseSpeed: number): void {
    if (Math.abs(releaseSpeed) > RELEASE_STILL) {
      this.fast = true;
      this.arm(MOMENTUM_FALLBACK_MS);
    } else if (!this.timer) {
      this.arm(SETTLE_MS);
    }
  }

  onMomentumEnd(): void {
    this.fast = false;
    this.samples = [];
    this.arm(SETTLE_MS);
  }

  /** Something other than a scroll changed the feed: look again, without delaying a pending look. */
  poke(): void {
    if (!this.timer) this.arm(SETTLE_MS);
  }

  cancel(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.samples = [];
    this.fast = false;
  }

  private arm(ms: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.fast = false;
      this.samples = [];
      this.onSettle();
    }, ms);
  }
}
