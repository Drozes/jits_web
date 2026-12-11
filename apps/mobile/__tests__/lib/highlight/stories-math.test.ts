/** Pure math of the stories viewer (jits-19w7.1, specs/matches-tab 8.3). */
import {
  addPlayed,
  CUBE_DIM_MAX,
  CUBE_EDGE_MAX,
  cubeDragProgress,
  cubeDragTravel,
  cubeFace,
  CUBE_MAX_DEG,
  finiteOr,
  springBackVelocity,
  cubeRelease,
  loadRetryDelay,
  lockAxis,
  nextDecision,
  remainingAfter,
  segmentFill,
  segmentWindow,
  tapZone,
} from "@/lib/highlight/stories-math";
import { highlightPosterCacheKey } from "@/lib/highlight/poster-cache-key";

describe("tap zones (S1, S2)", () => {
  it("the left third goes back, the right two thirds forward", () => {
    expect(tapZone(0, 390)).toBe("previous");
    expect(tapZone(129, 390)).toBe("previous");
    expect(tapZone(130, 390)).toBe("next");
    expect(tapZone(389, 390)).toBe("next");
    expect(tapZone(10, 0)).toBe("next");
  });
});

describe("axis lock (8 pt)", () => {
  it("locks after 8 pt on the dominant axis", () => {
    expect(lockAxis(5, 5)).toBeNull();
    expect(lockAxis(9, 3)).toBe("x");
    expect(lockAxis(-9, 3)).toBe("x");
    expect(lockAxis(2, 12)).toBe("down");
    expect(lockAxis(2, -12)).toBe("up");
  });
});

describe("cube drag and release (S5, S6, S7)", () => {
  it("follows the finger: a left drag turns toward next", () => {
    expect(cubeDragProgress(-195, 390, true, true)).toBeCloseTo(0.5);
    expect(cubeDragProgress(195, 390, true, true)).toBeCloseTo(-0.5);
    expect(cubeDragProgress(-900, 390, true, true)).toBe(1);
    expect(cubeDragProgress(-100, 0, true, true)).toBe(0);
  });

  it("rubber-bands toward previous on the first reel: 25% of the travel, at most 18% of the width", () => {
    expect(cubeDragProgress(100, 400, false, true)).toBeCloseTo(-0.0625);
    expect(cubeDragProgress(2000, 400, false, true)).toBe(-CUBE_EDGE_MAX);
    // Toward next with a next face it follows the finger.
    expect(cubeDragProgress(-200, 400, false, true)).toBeCloseTo(0.5);
  });

  it("B1: rubber-bands toward next with no next face (the same curve), so the face never turns away over the void", () => {
    expect(cubeDragProgress(-100, 400, true, false)).toBeCloseTo(0.0625);
    expect(cubeDragProgress(-2000, 400, true, false)).toBe(CUBE_EDGE_MAX);
    // Toward previous it still follows the finger.
    expect(cubeDragProgress(200, 400, true, false)).toBeCloseTo(-0.5);
    // A lone reel bands both ways.
    expect(cubeDragProgress(-2000, 400, false, false)).toBe(CUBE_EDGE_MAX);
    expect(cubeDragProgress(2000, 400, false, false)).toBe(-CUBE_EDGE_MAX);
  });

  it("judges a release on the finger's undamped travel", () => {
    expect(cubeDragTravel(-300, 400)).toBeCloseTo(0.75);
    expect(cubeDragTravel(900, 400)).toBe(-1);
    expect(cubeDragTravel(-300, 0)).toBe(0);
    expect(cubeRelease(cubeDragTravel(-300, 400), 0)).toBe(1);
  });

  it("commits past 25% or on a 450 pt/s flick in the drag direction, else springs back", () => {
    expect(cubeRelease(0.26, 0)).toBe(1);
    expect(cubeRelease(0.2, 0)).toBe(0);
    expect(cubeRelease(-0.3, 0)).toBe(-1);
    expect(cubeRelease(0.05, -500)).toBe(1);
    // A flick against the drag direction does not commit.
    expect(cubeRelease(0.05, 500)).toBe(0);
    expect(cubeRelease(-0.05, 500)).toBe(-1);
    expect(cubeRelease(0, -900)).toBe(0);
  });
});

describe("cube faces", () => {
  it("at rest the current face is flat and every other face is hidden off to its side", () => {
    expect(cubeFace(0, 0, 390, false)).toEqual({ opacity: 1, translateX: -0, rotateY: -0, pivotX: 0, dim: 0 });
    const next = cubeFace(1, 0, 390, false);
    expect(next.opacity).toBe(0);
    expect(next.translateX).toBe(780);
    expect(cubeFace(-1, 0, 390, false).translateX).toBe(-780);
  });

  it("mid-turn toward next: current turns about its right edge, next about its left, both dimmed", () => {
    const cur = cubeFace(0, 0.5, 390, false);
    expect(cur).toMatchObject({ opacity: 1, translateX: -195, rotateY: -0.5 * CUBE_MAX_DEG, pivotX: 195 });
    expect(cur.dim).toBeCloseTo(0.5 * CUBE_DIM_MAX);
    const inc = cubeFace(1, 0.5, 390, false);
    expect(inc).toMatchObject({ opacity: 1, translateX: 195, rotateY: 0.5 * CUBE_MAX_DEG, pivotX: -195 });
    // The previous face is not part of a turn toward next.
    expect(cubeFace(-1, 0.5, 390, false).opacity).toBe(0);
  });

  it("a full turn lands the incoming face flat and undimmed", () => {
    expect(cubeFace(1, 1, 390, false)).toMatchObject({ translateX: 0, rotateY: 0, dim: 0 });
  });

  it("no face is ever exactly edge-on: the turn tops out at CUBE_MAX_DEG (jits-19w7.3)", () => {
    expect(cubeFace(1, 0.0001, 390, false).rotateY).toBeLessThan(90);
    expect(cubeFace(-1, -0.0001, 390, false).rotateY).toBeGreaterThan(-90);
    expect(cubeFace(0, 1, 390, false).rotateY).toBe(-CUBE_MAX_DEG);
    expect(cubeFace(0, -1, 390, false).rotateY).toBe(CUBE_MAX_DEG);
    expect(cubeFace(0, 5, 390, false).rotateY).toBe(-CUBE_MAX_DEG);
    expect(CUBE_MAX_DEG).toBeLessThan(90);
  });

  it("every value stays finite with a width of 0, a non-finite width, turn or index (jits-19w7.3)", () => {
    const cases: [number, number, number][] = [
      [0, 0.5, 0],
      [1, 0.5, 0],
      [1, -0.5, 0],
      [0, NaN, 390],
      [1, NaN, 390],
      [0, Infinity, 390],
      [1, -Infinity, 390],
      [0, 0.5, NaN],
      [1, 0.5, Infinity],
      [NaN, 0.5, 390],
      [Infinity, 1, 390],
    ];
    for (const [rel, q, w] of cases) {
      for (const rm of [false, true]) {
        const f = cubeFace(rel, q, w, rm);
        for (const v of Object.values(f)) expect(Number.isFinite(v)).toBe(true);
      }
    }
    expect(cubeDragProgress(100, 0, true, true)).toBe(0);
    expect(cubeDragProgress(NaN, 390, true, true)).toBe(0);
    expect(cubeDragProgress(100, Infinity, true, true)).toBe(0);
    expect(cubeDragTravel(100, 0)).toBe(0);
    expect(cubeDragTravel(NaN, 390)).toBe(0);
    expect(finiteOr(NaN, 0)).toBe(0);
    expect(finiteOr(-Infinity, 1)).toBe(1);
    expect(finiteOr(0.5, 1)).toBe(0.5);
  });

  it("m5: a spring back from a side with no face starts at rest; elsewhere it keeps the release velocity", () => {
    expect(springBackVelocity(0.1, -12, true, false)).toBe(0);
    expect(springBackVelocity(-0.1, 12, false, true)).toBe(0);
    expect(springBackVelocity(0.1, -3, true, true)).toBe(-3);
    expect(springBackVelocity(-0.1, 3, true, true)).toBe(3);
    expect(springBackVelocity(0.1, NaN, true, true)).toBe(0);
  });

  it("Reduce Motion cross-fades instead of turning (S39)", () => {
    expect(cubeFace(0, 0.25, 390, true)).toEqual({ opacity: 0.75, translateX: 0, rotateY: 0, pivotX: 0, dim: 0 });
    expect(cubeFace(1, 0.25, 390, true)).toEqual({ opacity: 0.25, translateX: 0, rotateY: 0, pivotX: 0, dim: 0 });
  });
});

describe("segment window (S9)", () => {
  it("draws every segment up to 10", () => {
    expect(segmentWindow(3, 7)).toEqual({ start: 0, end: 7 });
    expect(segmentWindow(0, 0)).toEqual({ start: 0, end: 0 });
  });

  it("keeps the current segment fifth from the left until the end", () => {
    expect(segmentWindow(2, 30)).toEqual({ start: 0, end: 10 });
    expect(segmentWindow(10, 30)).toEqual({ start: 6, end: 16 });
    expect(10 - segmentWindow(10, 30).start).toBe(4);
    expect(segmentWindow(29, 30)).toEqual({ start: 20, end: 30 });
  });

  it("earlier full, later empty, the current one at its progress", () => {
    expect(segmentFill(1, 3, 0.4)).toBe(1);
    expect(segmentFill(4, 3, 0.4)).toBe(0);
    expect(segmentFill(3, 3, 0.4)).toBe(0.4);
    expect(segmentFill(3, 3, 1.4)).toBe(1);
  });
});

describe("end of list (S12, S13)", () => {
  const base = { hasNext: false, single: false, exhausted: false, failedFinal: false } as const;
  it("advances whenever a next reel is loaded", () => {
    expect(nextDecision({ ...base, hasNext: true, method: "tap" })).toBe("advance");
  });
  it("holds while a page may still come, closes only when truly out", () => {
    expect(nextDecision({ ...base, method: "auto" })).toBe("wait");
    expect(nextDecision({ ...base, method: "tap" })).toBe("wait");
    expect(nextDecision({ ...base, exhausted: true, method: "auto" })).toBe("close");
  });
  it("after the last retry failed, asking again closes; the end of a reel keeps waiting", () => {
    expect(nextDecision({ ...base, failedFinal: true, method: "tap" })).toBe("close");
    expect(nextDecision({ ...base, failedFinal: true, method: "auto" })).toBe("wait");
  });
  it("single-reel mode holds at its end and closes on a right tap", () => {
    expect(nextDecision({ ...base, single: true, method: "auto" })).toBe("stay");
    expect(nextDecision({ ...base, single: true, method: "tap" })).toBe("close");
  });
  it("retries a failed read after 2 s and 5 s, then stops", () => {
    expect(loadRetryDelay(1)).toBe(2000);
    expect(loadRetryDelay(2)).toBe(5000);
    expect(loadRetryDelay(3)).toBeNull();
    expect(loadRetryDelay(0)).toBeNull();
  });
  it("counts the reels after the current one", () => {
    expect(remainingAfter(4, 10)).toBe(5);
    expect(remainingAfter(9, 10)).toBe(0);
  });
});

describe("watched (S32)", () => {
  it("adds playback between time updates, ignoring seeks and restarts", () => {
    expect(addPlayed(0, null, 0.25)).toBe(0);
    expect(addPlayed(0, 0.25, 0.5)).toBeCloseTo(0.25);
    expect(addPlayed(1, 0.5, 12)).toBe(1);
    expect(addPlayed(1, 12, 0)).toBe(1);
  });
});

describe("poster cache key (S16)", () => {
  it("one key per poster path, shared by the tile and the viewer", () => {
    expect(highlightPosterCacheKey("m/u/1.jpg")).toBe("highlight-poster:m/u/1.jpg");
    expect(highlightPosterCacheKey(null)).toBeUndefined();
    expect(highlightPosterCacheKey("")).toBeUndefined();
  });
});
