import {
  appendPage,
  countNewPosts,
  feedReels,
  groupSessions,
  removedByServer,
  replaceKeepingBlocked,
  toReelItem,
  updateInPlace,
  visiblePosts,
} from "@/lib/home-feed/feed-model";
import { homePost } from "../../support/home-feed";

const ids = (list: { id: string }[]) => list.map((p) => p.id);
const none = new Set<string>();

describe("home feed model", () => {
  const a = homePost({ id: "a" });
  const b = homePost({ id: "b", athletes: ["sam", "derek"] });
  const c = homePost({ id: "c", day: "2026-12-18" });

  it("keeps the server's order and never shows a post twice", () => {
    expect(ids(appendPage([c, a], [a, b, b]))).toEqual(["c", "a", "b"]);
  });

  it("splits sessions in feed order and lets a later page extend one", () => {
    const d = homePost({ id: "d", day: "2026-12-18" });
    const sections = groupSessions(appendPage([a, c], [d]));
    expect(sections.map((s) => [s.key, ids(s.data)])).toEqual([
      ["2026-12-19:10th Planet Etobicoke", ["a"]],
      ["2026-12-18:10th Planet Etobicoke", ["c", "d"]],
    ]);
  });

  it("keeps section keys unique if a session ever repeats", () => {
    const later = homePost({ id: "z" });
    expect(groupSessions([a, c, later]).map((s) => s.key)).toEqual([
      "2026-12-19:10th Planet Etobicoke",
      "2026-12-18:10th Planet Etobicoke",
      "2026-12-19:10th Planet Etobicoke#1",
    ]);
  });

  it("hides a blocked athlete's posts but never the viewer's own", () => {
    const own = homePost({ id: "own", athletes: ["me", "pablo"], relation: "own" });
    expect(ids(visiblePosts([a, b, own], new Set(["pablo"])))).toEqual(["b", "own"]);
  });

  it("keeps a blocked post's place through a re-read the server leaves it out of", () => {
    const blocked = new Set(["sam"]);
    expect(ids(replaceKeepingBlocked([a, b, c], [a, c], blocked))).toEqual(["a", "b", "c"]);
    const n = homePost({ id: "n" });
    expect(ids(replaceKeepingBlocked([b, a], [n, a], blocked))).toEqual(["b", "n", "a"]);
    // Not blocked: a post the server drops is gone.
    expect(ids(replaceKeepingBlocked([a, b, c], [a, c], none))).toEqual(["a", "c"]);
  });

  it("updates shown posts in place: no add, no remove, no move between sessions", () => {
    const moved = homePost({ id: "a", method: "Armbar", day: "2026-12-20", highlights: 9 });
    const out = updateInPlace([a, b], [homePost({ id: "new" }), moved]);
    expect(ids(out)).toEqual(["a", "b"]);
    expect(out[0].method).toBe("Armbar");
    expect(out[0].session).toBe(a.session);
  });

  it("counts only new posts the viewer may see", () => {
    const n = homePost({ id: "n", athletes: ["sam", "derek"] });
    expect(countNewPosts([a], [n, a], none)).toBe(1);
    expect(countNewPosts([a], [n, a], new Set(["sam"]))).toBe(0);
  });

  it("orders the viewer's reels like the feed, with a post's alternates behind it", () => {
    const timed = homePost({ id: "t", relation: "timed_by_you", alternates: ["h-other-side"] });
    const reels = feedReels([timed, a], (path) => (path ? `signed:${path}` : null));
    expect(reels.map((r) => r.item.highlightId)).toEqual(["h-t", "h-other-side", "h-a"]);
    expect(reels[1].post.id).toBe("t");
    expect(reels[0].item.posterUrl).toContain("signed:");
  });

  it("makes an own reel an own lane item (own playback, own mark-seen)", () => {
    const own = homePost({ id: "own", athletes: ["sam", "me"], relation: "own" });
    const item = toReelItem(own, own.reel, null);
    expect(item).toMatchObject({ isOwn: true, source: "own", opponentName: "Sam Rhee" });
    expect(item.playback).toBeUndefined();
    const other = toReelItem(a, a.reel, null);
    expect(other).toMatchObject({ isOwn: false });
    expect(other.playback?.storagePath).toBe(a.reel.storagePath);
  });
});

describe("what a fresh first page proves is gone", () => {
  const none = new Set<string>();
  const p = (id: string, day = "2026-12-19") => homePost({ id, day });
  const [a, b, c] = [p("a"), p("b"), p("c", "2026-12-18")];
  const shown = [a, b, c];
  const gone = (fresh: ReturnType<typeof p>[], complete = false) => removedByServer(shown, fresh, complete, none);

  it("is everything missing when the page is the whole feed", () => {
    expect(gone([a], true)).toEqual(["b", "c"]);
  });

  it("is a post whose place the page reached past", () => {
    expect(gone([a, c])).toEqual(["b"]);
    expect(gone([b, c])).toEqual(["a"]);
  });

  it("is not a post beyond the page", () => {
    expect(gone([a])).toEqual([]);
    expect(gone([])).toEqual([]);
  });

  it("is not a post a newly pinned session pushed down", () => {
    const pinned = p("pin", "2026-12-17");
    expect(gone([pinned, c])).toEqual([]);
    // Unless a later post of its own session proves it.
    expect(gone([pinned, b, c])).toEqual(["a"]);
  });

  it("is not judged across sessions once the order has changed", () => {
    expect(gone([c, b])).toEqual(["a"]);
    expect(removedByServer([a, c, p("d", "2026-12-17")], [p("d", "2026-12-17"), c], false, none)).toEqual([]);
  });

  it("is never a post a block hides", () => {
    expect(removedByServer(shown, [c], true, new Set(["pablo"]))).toEqual([]);
  });
});
