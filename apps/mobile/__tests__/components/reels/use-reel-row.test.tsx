/**
 * The row side of the viewer transitions, driven directly (specs/matches-tab
 * 8.4, S26, S29, S30; review S4 of jits-19w7.2): the tapped tile's measured
 * poster rect, the follow on close (no scroll when the tile is fully visible;
 * otherwise an unanimated scroll, two frames for the cell to land, then the
 * measure), and a reel with no tile. The list and the cells are stand-ins
 * with a mocked `scrollToOffset` and `measureInWindow`.
 */
import { act, renderHook } from "@testing-library/react-native";
import { OPEN_MEASURE_TIMEOUT_MS, ROW_GUTTER, useReelRow } from "@/components/reels/use-reel-row";
import { REEL_TILE_SIZE, RING_GAP, RING_WIDTH, tileColumnWidth } from "@/components/reels/reel-tile-frame";
import { buildLaneTiles } from "@/lib/highlight/reel-lane";
import { __resetReelRowsForTests, followReelRow } from "@/lib/highlight/reel-row-registry";
import { reelItem } from "../../support/reel-tile-fixtures";

const INSET = RING_WIDTH + RING_GAP;
const COLUMN = tileColumnWidth("home");
const VIEWPORT = 300;

function cellAt(x: number, y: number) {
  return { measureInWindow: jest.fn((cb: (x: number, y: number, w: number, h: number) => void) => cb(x, y, COLUMN, 193)) };
}

let frames: (() => void)[] = [];
const realRaf = global.requestAnimationFrame;

beforeEach(() => {
  __resetReelRowsForTests();
  frames = [];
  global.requestAnimationFrame = ((cb: () => void) => {
    frames.push(cb);
    return frames.length;
  }) as never;
});
afterAll(() => {
  global.requestAnimationFrame = realRaf;
});

async function runFrame() {
  await act(async () => {
    frames.shift()?.();
  });
}

function setup() {
  const tiles = buildLaneTiles({ laneKey: "home", items: ["a", "b", "c", "d", "e"].map((id) => reelItem(id)), building: [], clipsEnabled: true, loading: false, hasMore: false, matchCount: 5 });
  const hook = renderHook(() => useReelRow("home", tiles));
  const list = { scrollToOffset: jest.fn() };
  (hook.result.current.listRef as { current: unknown }).current = list;
  const cells: Record<string, ReturnType<typeof cellAt>> = {};
  ["a", "b", "c", "d", "e"].forEach((id, i) => {
    cells[id] = cellAt(ROW_GUTTER + COLUMN * i, 400);
    hook.result.current.cellRef(id)(cells[id] as never);
  });
  act(() => hook.result.current.onLayout({ nativeEvent: { layout: { width: VIEWPORT, height: 200, x: 0, y: 0 } } } as never));
  return { hook, tiles, list, cells };
}

describe("useReelRow", () => {
  it("measures the tapped tile's poster rect (the cell origin plus the ring inset, at the poster size)", async () => {
    const { hook } = setup();
    let rect: unknown;
    await act(async () => {
      rect = await hook.result.current.measureTapped("b");
    });
    expect(rect).toEqual({ x: ROW_GUTTER + COLUMN + INSET, y: 400 + INSET, width: REEL_TILE_SIZE.home.width, height: REEL_TILE_SIZE.home.height });
  });

  it("follow on a fully visible tile: no scroll, the tile is lifted and measured at once", async () => {
    const { hook, list } = setup();
    let rect: unknown;
    await act(async () => {
      rect = await followReelRow("home", "a");
    });
    expect(list.scrollToOffset).not.toHaveBeenCalled();
    expect(hook.result.current.hiddenId).toBe("a");
    expect(rect).toEqual({ x: ROW_GUTTER + INSET, y: 400 + INSET, width: REEL_TILE_SIZE.home.width, height: REEL_TILE_SIZE.home.height });
  });

  it("follow on an off-screen tile: an unanimated scroll centring it, two frames, then the measure", async () => {
    const { hook, list, cells, tiles } = setup();
    let rect: unknown = "pending";
    let settled = false;
    act(() => {
      void followReelRow("home", "d").then((r) => {
        rect = r;
        settled = true;
      });
    });
    await act(async () => {});
    const left = ROW_GUTTER + COLUMN * 3;
    const expected = Math.min(left + COLUMN / 2 - VIEWPORT / 2, ROW_GUTTER * 2 + COLUMN * tiles.length - VIEWPORT);
    expect(list.scrollToOffset).toHaveBeenCalledWith({ offset: expected, animated: false });
    expect(hook.result.current.hiddenId).toBe("d");
    expect(cells.d.measureInWindow).not.toHaveBeenCalled();
    await runFrame();
    expect(cells.d.measureInWindow).not.toHaveBeenCalled();
    await runFrame();
    await act(async () => {});
    expect(cells.d.measureInWindow).toHaveBeenCalledTimes(1);
    expect(settled).toBe(true);
    expect(rect).toEqual({ x: left + INSET, y: 400 + INSET, width: REEL_TILE_SIZE.home.width, height: REEL_TILE_SIZE.home.height });
    // The row now rests there: a second follow of the same tile does not scroll again.
    list.scrollToOffset.mockClear();
    await act(async () => {
      await followReelRow("home", "d");
    });
    expect(list.scrollToOffset).not.toHaveBeenCalled();
  });

  it("a reel with no tile (paged in past the row): rests on the last ready tile, lifts nothing, reports no rect", async () => {
    const { hook, list } = setup();
    let rect: unknown = "pending";
    act(() => {
      void followReelRow("home", "zz").then((r) => {
        rect = r;
      });
    });
    await act(async () => {});
    expect(list.scrollToOffset).toHaveBeenCalled();
    await runFrame();
    await runFrame();
    await act(async () => {});
    expect(rect).toBeNull();
    expect(hook.result.current.hiddenId).toBeNull();
  });

  it("a cell that never answers resolves null after the measure timeout (the shell then fades)", async () => {
    jest.useFakeTimers();
    try {
      const { hook } = setup();
      hook.result.current.cellRef("a")({ measureInWindow: jest.fn() } as never);
      let rect: unknown = "pending";
      void hook.result.current.measureTapped("a").then((r) => {
        rect = r;
      });
      await act(async () => {
        jest.advanceTimersByTime(OPEN_MEASURE_TIMEOUT_MS);
      });
      expect(rect).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
