import {
  MIN_VISIBLE_FRACTION,
  SWITCH_MARGIN_PT,
  isPlayable,
  pickPost,
  visibleFraction,
  type MediaRect,
} from "@/lib/home-feed/autoplay/pick-post";

/** A list from y=100 to y=800, middle 450. */
const viewport = { top: 100, bottom: 800 };

const rect = (id: string, top: number, index: number, height = 400): MediaRect => ({ id, top, index, height });
const pick = (rects: MediaRect[], currentId: string | null = null, view = viewport) =>
  pickPost({ rects, viewport: view, currentId });

describe("visibleFraction", () => {
  it("is the share of the media inside the list", () => {
    expect(visibleFraction({ top: 100, height: 400 }, viewport)).toBe(1);
    expect(visibleFraction({ top: -100, height: 400 }, viewport)).toBe(0.5);
    expect(visibleFraction({ top: 700, height: 400 }, viewport)).toBe(0.25);
    expect(visibleFraction({ top: 900, height: 400 }, viewport)).toBe(0);
    expect(visibleFraction({ top: -400, height: 400 }, viewport)).toBe(0);
  });

  it("is zero for an unmeasured box", () => {
    expect(visibleFraction({ top: 100, height: 0 }, viewport)).toBe(0);
    expect(visibleFraction({ top: Number.NaN, height: 400 }, viewport)).toBe(0);
    expect(visibleFraction({ top: 100, height: Number.NaN }, viewport)).toBe(0);
  });

  it("counts exactly 60 percent", () => {
    expect(MIN_VISIBLE_FRACTION).toBe(0.6);
    expect(isPlayable({ top: 100 - 160, height: 400 }, viewport)).toBe(true);
    expect(isPlayable({ top: 100 - 161, height: 400 }, viewport)).toBe(false);
    expect(isPlayable({ top: 800 - 240, height: 400 }, viewport)).toBe(true);
    expect(isPlayable({ top: 800 - 239, height: 400 }, viewport)).toBe(false);
  });
});

describe("pickPost", () => {
  it("takes the post nearest the middle", () => {
    expect(pick([rect("a", 0, 0), rect("b", 260, 1), rect("c", 700, 2)])).toBe("b");
  });

  it("takes nothing when no post has 60 percent showing", () => {
    expect(pick([rect("a", -200, 0), rect("b", 640, 1)])).toBeNull();
    expect(pick([])).toBeNull();
  });

  it("prefers a playable post over a nearer one that is mostly off screen", () => {
    const short = { top: 100, bottom: 500 };
    expect(pick([rect("a", 110, 0, 100), rect("b", 270, 1, 400)], null, short)).toBe("a");
  });

  it("breaks an exact tie on feed order, whatever order the rects arrive in", () => {
    const rects = [rect("a", 120, 0, 300), rect("b", 480, 1, 300)];
    expect(pick(rects)).toBe("a");
    expect(pick([...rects].reverse())).toBe("a");
  });

  it("keeps the current post until another is clearly nearer (no flicker)", () => {
    // Two cards whose distances to the middle are level at offset 0.
    const at = (offset: number) => [rect("a", 160 - offset, 0, 300), rect("b", 440 - offset, 1, 300)];
    let current: string | null = pick(at(-30));
    expect(current).toBe("a");
    const seen: (string | null)[] = [];
    for (const offset of [5, -5, 15, -10, 20, 0, SWITCH_MARGIN_PT / 2]) {
      current = pick(at(offset), current);
      seen.push(current);
    }
    expect(new Set(seen)).toEqual(new Set(["a"]));
    // Past the margin it switches, and the same jitter does not switch back.
    current = pick(at(40), current);
    expect(current).toBe("b");
    for (const offset of [5, -5, 15, -20, 0]) current = pick(at(offset), current);
    expect(current).toBe("b");
  });

  it("drops the current post once it leaves the 60 percent zone, margin or not", () => {
    expect(pick([rect("a", -70, 0, 300), rect("b", 250, 1, 300)], "a")).toBe("b");
    expect(pick([rect("a", -70, 0, 300)], "a")).toBeNull();
  });

  it("ignores a current post that is no longer in the list", () => {
    expect(pick([rect("b", 300, 1)], "gone")).toBe("b");
  });

  it("short viewport: media much taller than the list never qualifies", () => {
    expect(pick([rect("a", 100, 0, 400)], null, { top: 100, bottom: 300 })).toBeNull();
    // 240 of 400 showing is exactly enough.
    expect(pick([rect("a", 100, 0, 400)], null, { top: 100, bottom: 340 })).toBe("a");
  });

  it("tall viewport: several qualify, the middle one plays", () => {
    const tall = { top: 0, bottom: 1400 };
    const rects = [rect("a", 0, 0), rect("b", 480, 1), rect("c", 960, 2)];
    expect(pick(rects, null, tall)).toBe("b");
  });
});
