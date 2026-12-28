import { describe, expect, it, vi } from "vitest";
import { getHomeFeed, getHomeFlags, HOME_FLAGS_OFF, toHomePost } from "./home-feed";

type Client = Parameters<typeof getHomeFeed>[0];

function rpcClient(result: { data?: unknown; error?: unknown }) {
  const rpc = vi.fn().mockResolvedValue({ data: result.data ?? null, error: result.error ?? null });
  return { client: { rpc } as unknown as Client, rpc };
}

const REEL = {
  highlight_id: "h1",
  match_id: "m1",
  match_video_id: "v1",
  version: 2,
  duration_s: 24,
  storage_path: "m1/a1/x.mp4",
  poster_path: "m1/a1/x.jpg",
  ready_at: "2026-12-19T20:00:00Z",
  played_at: "2026-12-19T19:00:00Z",
  subject: { athlete_id: "a1", display_name: "Nico Ferrowick" },
  opponent: { athlete_id: "a2", display_name: "Oz Quillfeather" },
  unseen: true,
  relation: "other",
};

const POST = {
  kind: "highlight",
  id: "m1",
  relation: "gym_mate",
  session: { key: "2026-12-19:g1", day: "2026-12-19", gym: { id: "g1", name: "10th Lantern Marrowby", is_mine: true }, highlights: 3 },
  outcome: "win",
  athletes: [
    { athlete_id: "a1", display_name: "Nico Ferrowick", first_name: "Nico", last_name: "Ferrowick", profile_photo_url: null, is_viewer: false },
    { athlete_id: "a2", display_name: "Oz Quillfeather", first_name: "Oz", last_name: "Quillfeather", profile_photo_url: "a2/p.jpg", is_viewer: false },
  ],
  method: "Rear naked choke",
  elapsed_s: 231,
  completed_at: "2026-12-19T19:05:00Z",
  own_elo_delta: null,
  reel: REEL,
  alternates: [],
};

describe("toHomePost", () => {
  it("maps a post", () => {
    const post = toHomePost(POST);
    expect(post).toMatchObject({
      id: "m1",
      relation: "gym_mate",
      session: { key: "2026-12-19:g1", gym: { name: "10th Lantern Marrowby", isMine: true }, highlights: 3 },
      outcome: "win",
      method: "Rear naked choke",
      elapsedS: 231,
      ownEloDelta: null,
      reel: { highlightId: "h1", isOwn: false, unseen: true },
      alternates: [],
    });
    expect(post?.athletes.map((a) => a.athleteId)).toEqual(["a1", "a2"]);
    expect(post?.athletes[1].profilePhotoUrl).toBe("a2/p.jpg");
  });

  it("marks an own reel and reads the own rating change", () => {
    const post = toHomePost({ ...POST, relation: "own", own_elo_delta: -30, reel: { ...REEL, relation: "own" } });
    expect(post?.reel.isOwn).toBe(true);
    expect(post?.ownEloDelta).toBe(-30);
  });

  it("ignores a rating change on somebody else's post", () => {
    expect(toHomePost({ ...POST, own_elo_delta: 12 })?.ownEloDelta).toBeNull();
  });

  it("keeps the timekeeper's alternates and drops the unreadable ones", () => {
    const post = toHomePost({ ...POST, alternates: [{ ...REEL, highlight_id: "h2" }, { highlight_id: "broken" }] });
    expect(post?.alternates.map((r) => r.highlightId)).toEqual(["h2"]);
  });

  it("reads a session with no gym", () => {
    const post = toHomePost({ ...POST, session: { key: "2026-12-19:none", day: "2026-12-19", gym: null, highlights: 1 } });
    expect(post?.session.gym).toBeNull();
  });

  // jr_be spec 028 4.3: a block either way leaves an own post with a display name only.
  it("keeps an own post whose opponent is blocked, sent by display name only", () => {
    const blocked = { ...POST.athletes[1], first_name: null, last_name: null, profile_photo_url: null };
    const reel = { ...REEL, relation: "own", opponent: { ...REEL.opponent, profile_photo_url: null } };
    const post = toHomePost({ ...POST, relation: "own", athletes: [POST.athletes[0], blocked], reel });
    expect(post?.athletes[1]).toMatchObject({ displayName: "Oz Quillfeather", firstName: null, lastName: null, profilePhotoUrl: null });
    expect(post?.reel).toMatchObject({ isOwn: true, opponent: { displayName: "Oz Quillfeather", profilePhotoUrl: null } });
  });

  it.each([
    ["an unknown kind", { ...POST, kind: "first_win" }],
    ["no reel", { ...POST, reel: null }],
    ["one athlete", { ...POST, athletes: [POST.athletes[0]] }],
    ["no session", { ...POST, session: null }],
    ["a loss outcome", { ...POST, outcome: "loss" }],
    ["no id", { ...POST, id: null }],
    ["not an object", "post"],
  ])("drops %s", (_name, raw) => {
    expect(toHomePost(raw)).toBeNull();
  });

  it("reads an unknown relation as other", () => {
    expect(toHomePost({ ...POST, relation: "coach" })?.relation).toBe("other");
  });
});

describe("getHomeFlags", () => {
  it("reads the three flags", async () => {
    const { client, rpc } = rpcClient({ data: { feed: true, autoplay: false, nearby_ask: true } });
    await expect(getHomeFlags(client)).resolves.toEqual({ ok: true, data: { feed: true, autoplay: false, nearbyAsk: true } });
    expect(rpc).toHaveBeenCalledWith("get_home_flags", undefined);
  });

  it("is fail closed on anything but true", async () => {
    const { client } = rpcClient({ data: { feed: "true", autoplay: 1 } });
    await expect(getHomeFlags(client)).resolves.toEqual({ ok: true, data: HOME_FLAGS_OFF });
  });

  it.each(["PGRST202", "42883"])("reads a missing function (%s) as off", async (code) => {
    const { client } = rpcClient({ error: { code, message: "no function", details: "", hint: "" } });
    await expect(getHomeFlags(client)).resolves.toEqual({ ok: true, data: HOME_FLAGS_OFF });
  });

  it("reports a failed read", async () => {
    const { client } = rpcClient({ error: { code: "08006", message: "down", details: "", hint: "" } });
    const res = await getHomeFlags(client);
    expect(res.ok).toBe(false);
  });

  it("reports a thrown call without throwing", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await getHomeFlags({} as Client);
    expect(res.ok).toBe(false);
    spy.mockRestore();
  });
});

describe("getHomeFeed", () => {
  const PAGE = { enabled: true, scope: "for_you", has_gym: true, items: [POST], next_cursor: { as_of: "x", after: "m1" } };

  it("asks for the first page of For you", async () => {
    const { client, rpc } = rpcClient({ data: PAGE });
    const res = await getHomeFeed(client);
    expect(rpc).toHaveBeenCalledWith("get_home_feed", { p_scope: "for_you" });
    expect(res).toMatchObject({ ok: true, data: { enabled: true, hasGym: true, nextCursor: { as_of: "x", after: "m1" } } });
    if (res.ok) expect(res.data.items).toHaveLength(1);
  });

  it("passes the scope, limit, zone and the cursor unchanged", async () => {
    const { client, rpc } = rpcClient({ data: PAGE });
    const cursor = { as_of: "2026-12-19T00:00:00Z", anything: [1, 2] };
    await getHomeFeed(client, { scope: "my_gym", limit: 10, cursor, timeZone: "America/Toronto" });
    expect(rpc).toHaveBeenCalledWith("get_home_feed", {
      p_scope: "my_gym",
      p_limit: 10,
      p_cursor: cursor,
      p_tz: "America/Toronto",
    });
  });

  it("keeps the server's order and drops unknown kinds", async () => {
    const items = [POST, { ...POST, id: "m9", kind: "first_win" }, { ...POST, id: "m0" }];
    const { client } = rpcClient({ data: { ...PAGE, items, next_cursor: null } });
    const res = await getHomeFeed(client);
    if (!res.ok) throw new Error("expected ok");
    expect(res.data.items.map((p) => p.id)).toEqual(["m1", "m0"]);
    expect(res.data.nextCursor).toBeNull();
  });

  it("reads a missing function as not enabled", async () => {
    const { client } = rpcClient({ error: { code: "PGRST202", message: "no function", details: "", hint: "" } });
    await expect(getHomeFeed(client, { scope: "my_gym" })).resolves.toEqual({
      ok: true,
      data: { enabled: false, scope: "my_gym", hasGym: false, items: [], nextCursor: null },
    });
  });

  it("names a rejected cursor", async () => {
    const { client } = rpcClient({ error: { code: "22023", message: "bad cursor", details: "", hint: "invalid_cursor" } });
    const res = await getHomeFeed(client, { cursor: {} });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("INVALID_ARGUMENTS");
  });

  it("rejects a malformed answer", async () => {
    const { client } = rpcClient({ data: { enabled: true } });
    const res = await getHomeFeed(client);
    expect(res.ok).toBe(false);
  });
});
