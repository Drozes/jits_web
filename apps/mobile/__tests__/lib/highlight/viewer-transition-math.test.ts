/**
 * The stories viewer's open, close and swipe-down geometry (specs/matches-tab
 * 8.4, 8.7, 8.11; S26 to S30, S38).
 */
import {
  cardTransform,
  DISMISS_COMMIT_PT,
  DISMISS_FLICK_MIN_PT,
  DISMISS_FLICK_PT_S,
  dismissAxis,
  dismissPose,
  dismissProgress,
  fullFrame,
  isUsableRect,
  posterRectInCell,
  resistedDy,
  rowFollowOffset,
  scaleFrame,
  shouldCommitDismiss,
} from "@/lib/highlight/viewer-transition-math";

const W = 390;
const H = 844;

describe("swipe-down dismiss (S27, S28)", () => {
  it("progress is dy / 700, clamped to 0..1", () => {
    expect(dismissProgress(0)).toBe(0);
    expect(dismissProgress(350)).toBe(0.5);
    expect(dismissProgress(1400)).toBe(1);
    expect(dismissProgress(-50)).toBe(0);
  });

  it("upward travel is resisted at 15%; downward follows the finger", () => {
    expect(resistedDy(-100)).toBeCloseTo(-15);
    expect(resistedDy(120)).toBe(120);
  });

  it("the card follows the finger in x and y and scales to 1 - 0.34 d about its centre, rounding to 8 pt and fading the backdrop", () => {
    const pose = dismissPose(30, 350, W, H, false);
    const scale = 1 - 0.34 * 0.5;
    expect(pose.frame.width).toBeCloseTo(W * scale);
    expect(pose.frame.height).toBeCloseTo(H * scale);
    expect(pose.frame.x).toBeCloseTo((W - W * scale) / 2 + 30);
    expect(pose.frame.y).toBeCloseTo((H - H * scale) / 2 + 350);
    expect(pose.radius).toBeCloseTo(4);
    expect(pose.backdrop).toBeCloseTo(1 - 0.9 * 0.5);
    const full = dismissPose(0, 2000, W, H, false);
    expect(full.radius).toBe(8);
    expect(full.frame.width).toBeCloseTo(W * 0.66);
  });

  it("under Reduce Motion it moves vertically only: no scale, no x, no corners (8.7)", () => {
    const pose = dismissPose(40, 200, W, H, true);
    expect(pose.frame).toEqual({ x: 0, y: 200, width: W, height: H });
    expect(pose.radius).toBe(0);
    expect(pose.backdrop).toBeLessThan(1);
  });

  it("commits past 130 pt, or on a 500 pt/s downward flick of at least 20 pt; otherwise springs back", () => {
    expect(shouldCommitDismiss(DISMISS_COMMIT_PT + 1, 0)).toBe(true);
    expect(shouldCommitDismiss(DISMISS_COMMIT_PT, 0)).toBe(false);
    expect(shouldCommitDismiss(DISMISS_FLICK_MIN_PT + 1, DISMISS_FLICK_PT_S + 1)).toBe(true);
    expect(shouldCommitDismiss(DISMISS_FLICK_MIN_PT, DISMISS_FLICK_PT_S + 100)).toBe(false);
    expect(shouldCommitDismiss(60, DISMISS_FLICK_PT_S)).toBe(false);
    expect(shouldCommitDismiss(60, -900)).toBe(false);
  });

  it("locks to an axis at 8 pt: only a downward vertical move wins the dismiss (horizontal is the cube, up does nothing)", () => {
    expect(dismissAxis(3, 4)).toBe("pending");
    expect(dismissAxis(2, 9)).toBe("down");
    expect(dismissAxis(9, 6)).toBe("fail");
    expect(dismissAxis(6, 6)).toBe("fail");
    expect(dismissAxis(0, -9)).toBe("fail");
  });
});

describe("card transform (the page always covers the frame)", () => {
  it("is the identity at full screen", () => {
    const t = cardTransform(fullFrame(W, H), W, H, 0);
    expect(t).toEqual({ translateX: 0, translateY: 0, scaleX: 1, scaleY: 1, innerScaleX: 1, innerScaleY: 1, borderRadius: 0 });
  });

  it("maps the outer box onto a 9:16 tile rect and keeps the page at one uniform (cover) scale", () => {
    const tile = { x: 12, y: 300, width: 104, height: 185 };
    const t = cardTransform(tile, W, H, 4);
    expect(t.scaleX).toBeCloseTo(104 / W);
    expect(t.scaleY).toBeCloseTo(185 / H);
    expect(t.translateX).toBeCloseTo(12 + 52 - W / 2);
    expect(t.translateY).toBeCloseTo(300 + 92.5 - H / 2);
    // The page's effective scale is the same on both axes, and covers the tile.
    const effX = t.scaleX * t.innerScaleX;
    const effY = t.scaleY * t.innerScaleY;
    expect(effX).toBeCloseTo(effY);
    expect(W * effX).toBeGreaterThanOrEqual(104 - 0.001);
    expect(H * effY).toBeGreaterThanOrEqual(185 - 0.001);
    expect(t.borderRadius).toBeGreaterThan(4);
  });

  it("never divides by zero on a degenerate frame", () => {
    const t = cardTransform({ x: 0, y: 0, width: 0, height: 0 }, W, H, 0);
    expect(Number.isFinite(t.innerScaleX)).toBe(true);
    expect(Number.isFinite(t.borderRadius)).toBe(true);
  });
});

describe("fallback fade and rect checks (S30)", () => {
  it("scales a frame about its centre (0.92 for the no-tile fade out)", () => {
    const f = scaleFrame(fullFrame(100, 200), 0.92);
    expect(f.width).toBeCloseTo(92);
    expect(f.height).toBeCloseTo(184);
    expect(f.x).toBeCloseTo(4);
    expect(f.y).toBeCloseTo(8);
  });

  it("a rect is usable only with a real size and at least partly on screen", () => {
    expect(isUsableRect({ x: 12, y: 300, width: 104, height: 185 }, W, H)).toBe(true);
    expect(isUsableRect(null, W, H)).toBe(false);
    expect(isUsableRect(undefined, W, H)).toBe(false);
    expect(isUsableRect({ x: 0, y: 0, width: 0, height: 185 }, W, H)).toBe(false);
    expect(isUsableRect({ x: W + 5, y: 300, width: 104, height: 185 }, W, H)).toBe(false);
    expect(isUsableRect({ x: -200, y: 300, width: 104, height: 185 }, W, H)).toBe(false);
    expect(isUsableRect({ x: 12, y: H, width: 104, height: 185 }, W, H)).toBe(false);
    expect(isUsableRect({ x: Number.NaN, y: 0, width: 104, height: 185 }, W, H)).toBe(false);
  });

  it("the poster sits inside the measured cell by the ring frame inset", () => {
    expect(posterRectInCell({ x: 10, y: 20 }, 4, { width: 104, height: 185 })).toEqual({ x: 14, y: 24, width: 104, height: 185 });
  });
});

describe("row follows the reel current at close (S29)", () => {
  const base = { column: 112, gutter: 12, count: 12, viewport: W };

  it("leaves the row where it is when the tile is already fully visible", () => {
    expect(rowFollowOffset({ ...base, index: 1, offset: 0 })).toBe(0);
    expect(rowFollowOffset({ ...base, index: 4, offset: 300 })).toBe(300);
  });

  it("otherwise centres the tile", () => {
    const left = 12 + 112 * 6;
    expect(rowFollowOffset({ ...base, index: 6, offset: 0 })).toBeCloseTo(left + 56 - W / 2);
  });

  it("clamps to the row's ends", () => {
    const max = 12 * 2 + 112 * 12 - W;
    expect(rowFollowOffset({ ...base, index: 11, offset: 0 })).toBe(max);
    expect(rowFollowOffset({ ...base, index: 0, offset: 500 })).toBe(0);
  });

  it("a row barely wider than the viewport clamps the centring to its end", () => {
    // Content 24 + 224 = 248 wide in a 200 pt viewport: at most 48 of scroll.
    expect(rowFollowOffset({ ...base, count: 2, index: 1, offset: 0, viewport: 200 })).toBe(48);
  });
});
