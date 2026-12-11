/** The bridge between the stories viewer and the reel row that opened it (spec 8.4, S26, S29, S30). */
import {
  __resetReelRowsForTests,
  followReelRow,
  getReelRow,
  registerReelRow,
  setReelRowHidden,
  type ReelRowHandle,
} from "@/lib/highlight/reel-row-registry";

const RECT = { x: 12, y: 300, width: 104, height: 185 };

function handle(over: Partial<ReelRowHandle> = {}): ReelRowHandle {
  return { follow: jest.fn(async () => RECT), setHidden: jest.fn(), ...over };
}

beforeEach(() => {
  __resetReelRowsForTests();
  jest.useRealTimers();
});

describe("reel row registry", () => {
  it("one row per lane; unregistering only removes the row that registered", () => {
    const a = handle();
    const b = handle();
    const offA = registerReelRow("home", a);
    const offB = registerReelRow("home", b);
    expect(getReelRow("home")).toBe(b);
    offA();
    expect(getReelRow("home")).toBe(b);
    offB();
    expect(getReelRow("home")).toBeNull();
    expect(getReelRow(null)).toBeNull();
  });

  it("follow resolves the row's rect for the lane", async () => {
    const h = handle();
    registerReelRow("matches", h);
    await expect(followReelRow("matches", "h2")).resolves.toEqual(RECT);
    expect(h.follow).toHaveBeenCalledWith("h2");
  });

  it("no row (single-reel mode, an unmounted row) resolves null at once", async () => {
    await expect(followReelRow("home", "h1")).resolves.toBeNull();
    await expect(followReelRow(null, "h1")).resolves.toBeNull();
  });

  it("a failing or slow row never holds up the close: null", async () => {
    registerReelRow("home", handle({ follow: () => Promise.reject(new Error("x")) }));
    await expect(followReelRow("home", "h1")).resolves.toBeNull();
    registerReelRow("home", handle({ follow: () => { throw new Error("sync"); } }));
    await expect(followReelRow("home", "h1")).resolves.toBeNull();
    registerReelRow("home", handle({ follow: () => new Promise(() => undefined) }));
    await expect(followReelRow("home", "h1", 10)).resolves.toBeNull();
  });

  it("hides and shows the lifted tile; safe with no row or a throwing row", () => {
    const h = handle();
    registerReelRow("home", h);
    setReelRowHidden("home", "h1");
    setReelRowHidden("home", null);
    expect(h.setHidden).toHaveBeenNthCalledWith(1, "h1");
    expect(h.setHidden).toHaveBeenNthCalledWith(2, null);
    expect(() => setReelRowHidden("matches", "x")).not.toThrow();
    registerReelRow("matches", handle({ setHidden: () => { throw new Error("gone"); } }));
    expect(() => setReelRowHidden("matches", "x")).not.toThrow();
  });
});
