import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  getHighlightDetail,
  getHighlightFlags,
  getMyHighlights,
  getTimekeepingPrefs,
  getPublicHighlightDetail,
  getPublicHighlights,
  getAthletePublicHighlights,
  toAthletePublicHighlights,
  logHighlightShareEvent,
  markHighlightSeen,
  markPublicHighlightSeen,
  prepareHighlightShare,
  setOwnInstagramHandle,
  setTimekeeperCreditMe,
  setTimekeeperFirstLook,
  signHighlightDownload,
} from "./highlight-share";
import {
  HIGHLIGHT_DOWNLOAD_URL_TTL_S,
  HIGHLIGHT_SHARE_SOURCES,
  HIGHLIGHT_SHARE_STEPS,
} from "../constants/highlights";

const HL = "22222222-2222-4222-8222-222222222222";
const MATCH = "33333333-3333-4333-8333-333333333333";
const VIDEO = "11111111-1111-4111-8111-111111111111";

function rpcClient(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as never, rpc };
}

function pgErr(hint: string) {
  return { code: "P0001", message: "db text", details: "", hint };
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("constants", () => {
  it("lists the 23 steps of the DB CHECK enum (with B4 and M11) and the 7 sources", () => {
    expect(HIGHLIGHT_SHARE_STEPS).toHaveLength(23);
    expect(new Set(HIGHLIGHT_SHARE_STEPS).size).toBe(23);
    expect(HIGHLIGHT_SHARE_STEPS).toEqual(expect.arrayContaining(["matches_reel_tapped", "viewer_swiped"]));
    expect(HIGHLIGHT_SHARE_SOURCES).toEqual(["push", "bell", "home", "profile", "match_detail", "summary", "matches"]);
    expect(HIGHLIGHT_DOWNLOAD_URL_TTL_S).toBe(300);
  });
});

describe("HIGHLIGHT_SHARE_STEPS pins the exact list (PM-TKS-6, B-48)", () => {
  it("is the 20 shipped steps in order, then the three Instagram sheet steps, and nothing else", () => {
    expect([...HIGHLIGHT_SHARE_STEPS]).toEqual([
      "viewer_opened",
      "share_tapped",
      "caption_copied",
      "download_ok",
      "download_failed",
      "reels_handoff_ok",
      "reels_handoff_failed",
      "returned_from_instagram",
      "share_sheet_opened",
      "share_sheet_failed",
      "saved_to_photos",
      "save_failed",
      "save_permission_denied",
      "improve_tapped",
      "home_card_tapped",
      "home_card_dismissed",
      "notification_opened",
      "profile_row_tapped",
      "matches_reel_tapped",
      "viewer_swiped",
      "ig_handle_prompt_shown",
      "ig_handle_saved",
      "ig_handle_skipped",
    ]);
  });

  it("does not add the rejected steps (no share_bar_shown, no bar tap step)", () => {
    const steps: readonly string[] = HIGHLIGHT_SHARE_STEPS;
    expect(steps).not.toContain("share_bar_shown");
    expect(steps).not.toContain("arrival_bar_tapped");
  });
});

describe("getHighlightFlags", () => {
  it("calls get_highlight_flags and maps both flags", async () => {
    const { client, rpc } = rpcClient({ data: { clips_enabled: true, share_enabled: false }, error: null });
    await expect(getHighlightFlags(client)).resolves.toEqual({
      ok: true,
      data: { clipsEnabled: true, shareEnabled: false, publicEnabled: false },
    });
    expect(rpc).toHaveBeenCalledWith("get_highlight_flags");
  });

  it("returns ok:false on an RPC error (callers treat both as false)", async () => {
    const { client } = rpcClient({ data: null, error: { code: "42501", message: "denied", details: "", hint: "" } });
    const result = await getHighlightFlags(client);
    expect(result.ok).toBe(false);
  });

  it("returns ok:false on a throw and on a malformed body", async () => {
    const throwing = { rpc: vi.fn().mockRejectedValue(new Error("offline")) } as never;
    expect((await getHighlightFlags(throwing)).ok).toBe(false);
    const { client } = rpcClient({ data: "nope", error: null });
    expect((await getHighlightFlags(client)).ok).toBe(false);
  });

  it("treats a non-true value as false", async () => {
    const { client } = rpcClient({ data: { clips_enabled: "true", share_enabled: null }, error: null });
    expect(await getHighlightFlags(client)).toEqual({
      ok: true,
      data: { clipsEnabled: false, shareEnabled: false, publicEnabled: false },
    });
  });

  it("reads public_enabled when present and true", async () => {
    const { client } = rpcClient({
      data: { clips_enabled: true, share_enabled: true, public_enabled: true },
      error: null,
    });
    expect(await getHighlightFlags(client)).toEqual({
      ok: true,
      data: { clipsEnabled: true, shareEnabled: true, publicEnabled: true },
    });
  });

  it("reads public_enabled off beside the other flags on", async () => {
    const { client } = rpcClient({
      data: { clips_enabled: true, share_enabled: true, public_enabled: false },
      error: null,
    });
    const res = await getHighlightFlags(client);
    expect(res.ok && res.data.publicEnabled).toBe(false);
  });

  it("fails closed on a non-boolean public_enabled", async () => {
    for (const v of ["true", 1, null, {}]) {
      const { client } = rpcClient({
        data: { clips_enabled: true, share_enabled: true, public_enabled: v },
        error: null,
      });
      const res = await getHighlightFlags(client);
      expect(res.ok && res.data.publicEnabled).toBe(false);
    }
  });
});

const ITEM = {
  highlight_id: HL,
  match_id: MATCH,
  match_video_id: VIDEO,
  version: 2,
  duration_s: "31.200",
  poster_path: "m/u/highlights/2.jpg",
  ready_at: "2026-09-27T10:00:00Z",
  opponent_name: "Ana",
  match_type: "ranked",
  outcome: "win",
  played_at: "2026-09-27T09:00:00Z",
  notified_at: "2026-09-27T10:00:01Z",
  unseen: true,
  origin: "regen",
};

describe("getMyHighlights", () => {
  it("sends every option under its SQL name and maps items to camelCase", async () => {
    const { client, rpc } = rpcClient({
      data: { clips_enabled: true, share_enabled: true, items: [ITEM] },
      error: null,
    });
    const result = await getMyHighlights(client, { limit: 1, before: "2026-09-28T00:00:00Z", unseenOnly: true });
    expect(rpc).toHaveBeenCalledWith("get_my_highlights", {
      p_limit: 1,
      p_before: "2026-09-28T00:00:00Z",
      p_unseen_only: true,
    });
    expect(result).toEqual({
      ok: true,
      data: {
        clipsEnabled: true,
        shareEnabled: true,
        items: [
          {
            highlightId: HL,
            matchId: MATCH,
            matchVideoId: VIDEO,
            version: 2,
            durationS: 31.2,
            posterPath: "m/u/highlights/2.jpg",
            readyAt: "2026-09-27T10:00:00Z",
            opponentName: "Ana",
            matchType: "ranked",
            outcome: "win",
            playedAt: "2026-09-27T09:00:00Z",
            notifiedAt: "2026-09-27T10:00:01Z",
            unseen: true,
            origin: "regen",
          },
        ],
        nextBefore: null,
        nextBeforeId: null,
        inFlight: [],
        inFlightSupported: false,
      },
    });
  });

  it("omits unset options so the SQL defaults apply, and maps nulls", async () => {
    const { client, rpc } = rpcClient({
      data: {
        clips_enabled: true,
        share_enabled: false,
        items: [
          {
            ...ITEM,
            poster_path: null,
            opponent_name: null,
            outcome: null,
            match_type: "casual",
            notified_at: null,
            unseen: false,
          },
        ],
      },
      error: null,
    });
    const result = await getMyHighlights(client);
    expect(rpc).toHaveBeenCalledWith("get_my_highlights", {});
    if (!result.ok) throw new Error("expected ok");
    expect(result.data.items[0]).toMatchObject({
      posterPath: null,
      opponentName: null,
      outcome: null,
      matchType: "casual",
      notifiedAt: null,
      unseen: false,
    });
  });

  it.each([
    ["auto", "auto"],
    ["regen", "regen"],
    ["retry", "retry"],
    ["manual", null],
    [null, null],
    [undefined, null],
    [7, null],
  ])("maps origin %p -> %p (additive key; unknown or missing -> null)", async (origin, expected) => {
    const item: Record<string, unknown> = { ...ITEM, origin };
    if (origin === undefined) delete item.origin;
    const { client } = rpcClient({ data: { clips_enabled: true, share_enabled: true, items: [item] }, error: null });
    const result = await getMyHighlights(client);
    if (!result.ok) throw new Error("expected ok");
    expect(result.data.items[0].origin).toBe(expected);
  });

  it("returns an empty list when items is missing, and skips malformed items", async () => {
    const { client } = rpcClient({ data: { clips_enabled: false, share_enabled: false, items: [null, 3, ITEM] }, error: null });
    const result = await getMyHighlights(client);
    if (!result.ok) throw new Error("expected ok");
    expect(result.data.items).toHaveLength(1);
    const { client: c2 } = rpcClient({ data: { clips_enabled: false, share_enabled: false }, error: null });
    const r2 = await getMyHighlights(c2);
    expect(r2.ok && r2.data.items).toEqual([]);
  });

  describe("B1 cursor (p_before_id, next_before / next_before_id)", () => {
    const B1 = "44444444-4444-4444-8444-444444444444";

    it("sends p_before_id only when beforeId is set", async () => {
      const { client, rpc } = rpcClient({ data: { clips_enabled: true, share_enabled: true, items: [] }, error: null });
      await getMyHighlights(client, { limit: 10, before: "2026-09-28T00:00:00Z", beforeId: B1 });
      expect(rpc).toHaveBeenLastCalledWith("get_my_highlights", {
        p_limit: 10,
        p_before: "2026-09-28T00:00:00Z",
        p_before_id: B1,
      });
      await getMyHighlights(client, { limit: 10, before: "2026-09-28T00:00:00Z", beforeId: null });
      expect(rpc).toHaveBeenLastCalledWith("get_my_highlights", { p_limit: 10, p_before: "2026-09-28T00:00:00Z" });
      await getMyHighlights(client, { limit: 10, beforeId: "" });
      expect(rpc).toHaveBeenLastCalledWith("get_my_highlights", { p_limit: 10 });
    });

    it.each(["PGRST202", "42883"])(
      "retries once without p_before_id on function-not-found (%s), keeping p_before",
      async (code) => {
        const rpc = vi
          .fn()
          .mockResolvedValueOnce({ data: null, error: { code, message: "no function", details: "", hint: "" } })
          .mockResolvedValueOnce({ data: { clips_enabled: true, share_enabled: true, items: [ITEM] }, error: null });
        const result = await getMyHighlights({ rpc } as never, { limit: 5, before: "2026-09-28T00:00:00Z", beforeId: B1 });
        expect(rpc).toHaveBeenCalledTimes(2);
        expect(rpc.mock.calls[0][1]).toEqual({ p_limit: 5, p_before: "2026-09-28T00:00:00Z", p_before_id: B1 });
        expect(rpc.mock.calls[1][1]).toEqual({ p_limit: 5, p_before: "2026-09-28T00:00:00Z" });
        expect(result.ok && result.data.items).toHaveLength(1);
        expect(result.ok && result.data.nextBefore).toBeNull();
      },
    );

    it("does not retry a function-not-found when no beforeId was sent", async () => {
      const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "PGRST202", message: "x", details: "", hint: "" } });
      const result = await getMyHighlights({ rpc } as never, { limit: 5 });
      expect(rpc).toHaveBeenCalledTimes(1);
      expect(result.ok).toBe(false);
    });

    it("does not retry other errors, and surfaces a failed retry", async () => {
      const other = vi.fn().mockResolvedValue({ data: null, error: pgErr("highlight_no_athlete") });
      const r1 = await getMyHighlights({ rpc: other } as never, { before: "2026-09-28T00:00:00Z", beforeId: B1 });
      expect(other).toHaveBeenCalledTimes(1);
      expect(!r1.ok && r1.error.code).toBe("ATHLETE_NOT_FOUND");

      const twice = vi.fn().mockResolvedValue({ data: null, error: { code: "PGRST202", message: "x", details: "", hint: "" } });
      const r2 = await getMyHighlights({ rpc: twice } as never, { before: "2026-09-28T00:00:00Z", beforeId: B1 });
      expect(twice).toHaveBeenCalledTimes(2);
      expect(r2.ok).toBe(false);
    });

    it("reads next_before / next_before_id when present", async () => {
      const { client } = rpcClient({
        data: { clips_enabled: true, share_enabled: true, items: [ITEM], next_before: "2026-09-27T10:00:00Z", next_before_id: HL },
        error: null,
      });
      const result = await getMyHighlights(client, { limit: 1 });
      expect(result.ok && [result.data.nextBefore, result.data.nextBeforeId]).toEqual(["2026-09-27T10:00:00Z", HL]);
    });

    it("reads null cursor keys (last page) and drops an id without a time", async () => {
      const { client } = rpcClient({
        data: { clips_enabled: true, share_enabled: true, items: [], next_before: null, next_before_id: HL },
        error: null,
      });
      const result = await getMyHighlights(client);
      expect(result.ok && [result.data.nextBefore, result.data.nextBeforeId]).toEqual([null, null]);
    });
  });

  describe("B2 in_flight", () => {
    const RAW_IN_FLIGHT = {
      match_id: MATCH,
      match_video_id: VIDEO,
      reel_state: "waiting",
      wait_deadline_at: "2026-10-06T10:05:00Z",
      server_now: "2026-10-06T10:01:00Z",
      opponent_name: "Ana",
      played_at: "2026-10-06T09:50:00Z",
      poster_path: "m/u/poster.jpg",
    };

    it("is [] when the key is absent (older backend) or not an array", async () => {
      const { client } = rpcClient({ data: { clips_enabled: true, share_enabled: true, items: [] }, error: null });
      const r1 = await getMyHighlights(client);
      expect(r1.ok && r1.data.inFlight).toEqual([]);
      expect(r1.ok && r1.data.inFlightSupported).toBe(false);
      const { client: c2 } = rpcClient({ data: { clips_enabled: true, share_enabled: true, items: [], in_flight: { a: 1 } }, error: null });
      const r2 = await getMyHighlights(c2);
      expect(r2.ok && r2.data.inFlight).toEqual([]);
    });

    it("maps the spec keys to camelCase with a derived step", async () => {
      const { client } = rpcClient({
        data: {
          clips_enabled: true,
          share_enabled: true,
          items: [],
          in_flight: [
            RAW_IN_FLIGHT,
            { ...RAW_IN_FLIGHT, match_id: "m-2", reel_state: "planning", wait_deadline_at: "2026-10-06T10:05:00Z" },
            { ...RAW_IN_FLIGHT, match_id: "m-3", reel_state: "rendering", poster_path: null },
          ],
        },
        error: null,
      });
      const result = await getMyHighlights(client);
      if (!result.ok) throw new Error("expected ok");
      expect(result.data.inFlightSupported).toBe(true);
      expect(result.data.inFlight).toEqual([
        {
          matchId: MATCH,
          matchVideoId: VIDEO,
          highlightId: null,
          reelState: "waiting",
          step: 1,
          waitDeadlineAt: "2026-10-06T10:05:00Z",
          serverNow: "2026-10-06T10:01:00Z",
          opponentName: "Ana",
          playedAt: "2026-10-06T09:50:00Z",
          posterPath: "m/u/poster.jpg",
        },
        expect.objectContaining({ matchId: "m-2", reelState: "planning", step: 1, waitDeadlineAt: null }),
        expect.objectContaining({ matchId: "m-3", reelState: "rendering", step: 2, posterPath: null }),
      ]);
    });

    it("accepts the phase / poster_key / highlight_id / step spellings", async () => {
      const { client } = rpcClient({
        data: {
          clips_enabled: true,
          share_enabled: true,
          items: [],
          in_flight: [{ match_id: MATCH, highlight_id: HL, phase: "rendering", step: 2, poster_key: "k.jpg", opponent_name: "" }],
        },
        error: null,
      });
      const result = await getMyHighlights(client);
      expect(result.ok && result.data.inFlight[0]).toEqual(
        expect.objectContaining({ highlightId: HL, reelState: "rendering", step: 2, posterPath: "k.jpg", opponentName: null, matchVideoId: null }),
      );
    });

    it("drops entries with no match id or a state that is not in flight", async () => {
      const { client } = rpcClient({
        data: {
          clips_enabled: true,
          share_enabled: true,
          items: [],
          in_flight: [null, 7, { reel_state: "rendering" }, { ...RAW_IN_FLIGHT, reel_state: "ready" }, { ...RAW_IN_FLIGHT, reel_state: "failed" }, { ...RAW_IN_FLIGHT, reel_state: null }, RAW_IN_FLIGHT],
        },
        error: null,
      });
      const result = await getMyHighlights(client);
      expect(result.ok && result.data.inFlight.map((r) => r.matchId)).toEqual([MATCH]);
    });

    it("is [] with clips off even if the server sent entries", async () => {
      const { client } = rpcClient({
        data: { clips_enabled: false, share_enabled: false, items: [], in_flight: [RAW_IN_FLIGHT] },
        error: null,
      });
      const result = await getMyHighlights(client);
      expect(result.ok && result.data.inFlight).toEqual([]);
    });
  });

  it("maps a hinted error", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("highlight_no_athlete") });
    const result = await getMyHighlights(client);
    expect(!result.ok && result.error.code).toBe("ATHLETE_NOT_FOUND");
  });
});

const DETAIL = {
  highlight_id: HL,
  match_video_id: VIDEO,
  match_id: MATCH,
  version: 2,
  clips_enabled: true,
  share_enabled: true,
  caption: {
    athlete_name: "Me",
    opponent_name: "Ana",
    match_type: "ranked",
    outcome: "win",
    elo_after: 1234,
    elo_delta: 12,
    technique: "armbar",
    played_at: "2026-09-27T09:00:00Z",
  },
};

describe("getHighlightDetail", () => {
  it("calls get_highlight_detail with p_highlight_id and maps every key", async () => {
    const { client, rpc } = rpcClient({ data: DETAIL, error: null });
    const result = await getHighlightDetail(client, HL);
    expect(rpc).toHaveBeenCalledWith("get_highlight_detail", { p_highlight_id: HL });
    expect(result).toEqual({
      ok: true,
      data: {
        highlightId: HL,
        matchVideoId: VIDEO,
        matchId: MATCH,
        version: 2,
        clipsEnabled: true,
        shareEnabled: true,
        caption: {
          athleteName: "Me",
          opponentName: "Ana",
          matchType: "ranked",
          outcome: "win",
          eloAfter: 1234,
          eloDelta: 12,
          technique: "armbar",
          playedAt: "2026-09-27T09:00:00Z",
        },
      },
    });
  });

  it("maps the null variants (no live version, casual, no opponent)", async () => {
    const { client } = rpcClient({
      data: {
        ...DETAIL,
        version: null,
        share_enabled: false,
        caption: {
          ...DETAIL.caption,
          opponent_name: null,
          match_type: "casual",
          outcome: null,
          elo_after: null,
          elo_delta: null,
          technique: null,
        },
      },
      error: null,
    });
    const result = await getHighlightDetail(client, HL);
    if (!result.ok) throw new Error("expected ok");
    expect(result.data.version).toBeNull();
    expect(result.data.shareEnabled).toBe(false);
    expect(result.data.caption).toEqual({
      athleteName: "Me",
      opponentName: null,
      matchType: "casual",
      outcome: null,
      eloAfter: null,
      eloDelta: null,
      technique: null,
      playedAt: "2026-09-27T09:00:00Z",
    });
  });

  it("keeps the M11 credit as filmedBy, only when the key is present and well formed", async () => {
    const withKey = (filmed_by: unknown) =>
      rpcClient({ data: { ...DETAIL, caption: { ...DETAIL.caption, filmed_by } }, error: null }).client;
    const credited = await getHighlightDetail(withKey("j.cruz"), HL);
    if (!credited.ok) throw new Error("expected ok");
    expect(credited.data.caption.filmedBy).toBe("j.cruz");
    // The server never sends "@", but a stray one is normalised, not shown twice.
    const stray = await getHighlightDetail(withKey("@J.Cruz"), HL);
    if (!stray.ok) throw new Error("expected ok");
    expect(stray.data.caption.filmedBy).toBe("j.cruz");
    for (const bad of ["", null, 7, "has space", "a..b", ".lead", "x".repeat(31)]) {
      const r = await getHighlightDetail(withKey(bad), HL);
      if (!r.ok) throw new Error("expected ok");
      expect("filmedBy" in r.data.caption).toBe(false);
    }
    // Absent key: the document is exactly the pre-M11 caption.
    const absent = await getHighlightDetail(rpcClient({ data: DETAIL, error: null }).client, HL);
    if (!absent.ok) throw new Error("expected ok");
    expect("filmedBy" in absent.data.caption).toBe(false);
  });

  it("maps highlight_not_found", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("highlight_not_found") });
    const result = await getHighlightDetail(client, HL);
    expect(!result.ok && result.error).toMatchObject({
      code: "HIGHLIGHT_NOT_FOUND",
      message: "That highlight no longer exists.",
    });
  });
});

describe("markHighlightSeen", () => {
  it("calls mark_highlight_seen with p_highlight_id and p_version", async () => {
    const { client, rpc } = rpcClient({ data: null, error: null });
    await expect(markHighlightSeen(client, HL, 3)).resolves.toEqual({ ok: true, data: null });
    expect(rpc).toHaveBeenCalledWith("mark_highlight_seen", { p_highlight_id: HL, p_version: 3 });
  });

  it("maps highlight_bad_event to HIGHLIGHT_EVENT_REJECTED", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("highlight_bad_event") });
    const result = await markHighlightSeen(client, HL, 0);
    expect(!result.ok && result.error.code).toBe("HIGHLIGHT_EVENT_REJECTED");
  });
});

describe("markPublicHighlightSeen (jr_be-iirf)", () => {
  it("calls mark_public_highlight_seen with p_highlight_id and p_version and reports it recorded", async () => {
    const { client, rpc } = rpcClient({ data: null, error: null });
    await expect(markPublicHighlightSeen(client, HL, 4)).resolves.toEqual({ ok: true, data: true });
    expect(rpc).toHaveBeenCalledWith("mark_public_highlight_seen", { p_highlight_id: HL, p_version: 4 });
  });

  it("swallows a missing function (PGRST202 or 42883): ok, not recorded", async () => {
    for (const code of ["PGRST202", "42883"]) {
      const { client } = rpcClient({ data: null, error: { code, message: "not found", details: "", hint: "" } });
      await expect(markPublicHighlightSeen(client, HL, 1)).resolves.toEqual({ ok: true, data: false });
    }
  });

  it("swallows HINT highlight_not_found (the reel became invisible while watched) like a missing function", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("highlight_not_found") });
    await expect(markPublicHighlightSeen(client, HL, 1)).resolves.toEqual({ ok: true, data: false });
  });

  it("any other server error is still an error result", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("highlight_bad_event") });
    const result = await markPublicHighlightSeen(client, HL, 1);
    expect(!result.ok && result.error.code).toBe("HIGHLIGHT_EVENT_REJECTED");
  });

  it("never throws: a rejected call maps to an error result", async () => {
    const rpc = vi.fn().mockRejectedValue(new Error("network"));
    const result = await markPublicHighlightSeen({ rpc } as never, HL, 1);
    expect(result.ok).toBe(false);
  });
});

describe("prepareHighlightShare", () => {
  const SOURCE = {
    highlight_id: HL,
    version: 2,
    storage_path: "m/u/highlights/2.mp4",
    duration_s: 31.2,
    file_name: "elorated-highlight-22222222-v2.mp4",
  };

  it("calls prepare_highlight_share and maps the source", async () => {
    const { client, rpc } = rpcClient({ data: SOURCE, error: null });
    await expect(prepareHighlightShare(client, HL)).resolves.toEqual({
      ok: true,
      data: {
        highlightId: HL,
        version: 2,
        storagePath: "m/u/highlights/2.mp4",
        durationS: 31.2,
        fileName: "elorated-highlight-22222222-v2.mp4",
      },
    });
    expect(rpc).toHaveBeenCalledWith("prepare_highlight_share", { p_highlight_id: HL });
  });

  it("maps the kill switch to HIGHLIGHT_SHARE_DISABLED", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("highlight_share_disabled") });
    const result = await prepareHighlightShare(client, HL);
    expect(!result.ok && result.error).toMatchObject({
      code: "HIGHLIGHT_SHARE_DISABLED",
      message: "Sharing is turned off right now.",
    });
  });

  it("refuses a body without a storage path or file name", async () => {
    const { client } = rpcClient({ data: { ...SOURCE, storage_path: "" }, error: null });
    expect((await prepareHighlightShare(client, HL)).ok).toBe(false);
    const { client: c2 } = rpcClient({ data: { ...SOURCE, file_name: null }, error: null });
    expect((await prepareHighlightShare(c2, HL)).ok).toBe(false);
  });
});

describe("signHighlightDownload", () => {
  function storageClient(result: { data: unknown; error: unknown }) {
    const createSignedUrl = vi.fn().mockResolvedValue(result);
    const from = vi.fn(() => ({ createSignedUrl }));
    return { client: { storage: { from } } as never, from, createSignedUrl };
  }

  it("signs in match-videos with a 300 s TTL by default", async () => {
    const { client, from, createSignedUrl } = storageClient({ data: { signedUrl: "https://x/signed" }, error: null });
    await expect(signHighlightDownload(client, "m/u/h.mp4")).resolves.toEqual({ ok: true, data: { url: "https://x/signed" } });
    expect(from).toHaveBeenCalledWith("match-videos");
    expect(createSignedUrl).toHaveBeenCalledWith("m/u/h.mp4", 300);
  });

  it("honours an explicit TTL", async () => {
    const { client, createSignedUrl } = storageClient({ data: { signedUrl: "u" }, error: null });
    await signHighlightDownload(client, "k", 60);
    expect(createSignedUrl).toHaveBeenCalledWith("k", 60);
  });

  it("maps a missing object to VIDEO_FILE_MISSING and other errors to UNKNOWN", async () => {
    const { client } = storageClient({ data: null, error: { message: "Object not found" } });
    const missing = await signHighlightDownload(client, "k");
    expect(!missing.ok && missing.error.code).toBe("VIDEO_FILE_MISSING");
    const { client: c2 } = storageClient({ data: null, error: { message: "boom" } });
    const other = await signHighlightDownload(c2, "k");
    expect(!other.ok && other.error.code).toBe("UNKNOWN");
    const { client: c3 } = storageClient({ data: {}, error: null });
    expect((await signHighlightDownload(c3, "k")).ok).toBe(false);
  });
});

describe("logHighlightShareEvent", () => {
  it("calls log_highlight_share_event with the step and detail", async () => {
    const { client, rpc } = rpcClient({ data: null, error: null });
    await logHighlightShareEvent(client, HL, "download_ok", { byte_count: 10, path: "reels" });
    expect(rpc).toHaveBeenCalledWith("log_highlight_share_event", {
      p_highlight_id: HL,
      p_step: "download_ok",
      p_detail: { byte_count: 10, path: "reels" },
    });
  });

  it("sends an empty detail object when none is given", async () => {
    const { client, rpc } = rpcClient({ data: null, error: null });
    await logHighlightShareEvent(client, HL, "viewer_opened");
    expect(rpc).toHaveBeenCalledWith("log_highlight_share_event", {
      p_highlight_id: HL,
      p_step: "viewer_opened",
      p_detail: {},
    });
  });

  it("never rejects: RPC error, rejected promise, synchronous throw", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("highlight_event_limit") });
    await expect(logHighlightShareEvent(client, HL, "share_tapped")).resolves.toBeUndefined();
    const rejecting = { rpc: vi.fn().mockRejectedValue(new Error("offline")) } as never;
    await expect(logHighlightShareEvent(rejecting, HL, "share_tapped")).resolves.toBeUndefined();
    const throwing = {
      rpc: vi.fn(() => {
        throw new Error("sync");
      }),
    } as never;
    await expect(logHighlightShareEvent(throwing, HL, "share_tapped")).resolves.toBeUndefined();
  });
});

const SUBJECT = "44444444-4444-4444-8444-444444444444";
const OPP = "55555555-5555-4555-8555-555555555555";
const PUBLIC_ITEM = {
  highlight_id: HL,
  match_id: MATCH,
  match_video_id: VIDEO,
  version: 3,
  duration_s: "28.400",
  storage_path: "m/u/highlights/3.mp4",
  poster_path: "m/u/highlights/3.jpg",
  ready_at: "2026-10-23T12:00:00.123456+00:00",
  played_at: "2026-10-23T11:00:00Z",
  match_type: "ranked",
  outcome: "win",
  subject: { athlete_id: SUBJECT, display_name: "Dana Okafor", instagram_handle: "dana.bjj" },
  opponent: { athlete_id: OPP, display_name: "Sam Lee" },
  scope: "match",
  source_video_ids: [VIDEO, "66666666-6666-4666-8666-666666666666"],
  audio_mode: "best",
  relation: "other",
};
const MAPPED_PUBLIC = {
  highlightId: HL,
  matchId: MATCH,
  matchVideoId: VIDEO,
  version: 3,
  durationS: 28.4,
  storagePath: "m/u/highlights/3.mp4",
  posterPath: "m/u/highlights/3.jpg",
  readyAt: "2026-10-23T12:00:00.123456+00:00",
  playedAt: "2026-10-23T11:00:00Z",
  matchType: "ranked",
  subject: { athleteId: SUBJECT, displayName: "Dana Okafor", instagramHandle: "dana.bjj", profilePhotoUrl: null },
  opponent: { athleteId: OPP, displayName: "Sam Lee", profilePhotoUrl: null },
  scope: "match",
  sourceVideoIds: [VIDEO, "66666666-6666-4666-8666-666666666666"],
  audioMode: "best",
  relation: "other",
  unseen: false,
};

describe("getPublicHighlights", () => {
  it("reads unseen only from a literal true; a missing or odd key reads as false (jr_be-iirf fail-safe)", async () => {
    const items = [
      { ...PUBLIC_ITEM, highlight_id: "a", unseen: true },
      { ...PUBLIC_ITEM, highlight_id: "b", unseen: false },
      { ...PUBLIC_ITEM, highlight_id: "c" },
      { ...PUBLIC_ITEM, highlight_id: "d", unseen: "true" },
      { ...PUBLIC_ITEM, highlight_id: "e", unseen: null },
    ];
    const { client } = rpcClient({ data: { enabled: true, items }, error: null });
    const res = await getPublicHighlights(client);
    expect(res.ok && res.data.items.map((i) => [i.highlightId, i.unseen])).toEqual([
      ["a", true],
      ["b", false],
      ["c", false],
      ["d", false],
      ["e", false],
    ]);
  });

  it("sends no arguments when no option is set", async () => {
    const { client, rpc } = rpcClient({ data: { enabled: true, items: [], next_before: null, next_before_id: null }, error: null });
    await getPublicHighlights(client);
    expect(rpc).toHaveBeenCalledWith("get_public_highlights", {});
  });

  it("sends each option only when set, the cursor verbatim", async () => {
    const { client, rpc } = rpcClient({ data: { enabled: true, items: [] }, error: null });
    await getPublicHighlights(client, { limit: 10 });
    expect(rpc).toHaveBeenLastCalledWith("get_public_highlights", { p_limit: 10 });
    await getPublicHighlights(client, { limit: 10, before: "2026-10-23T12:00:00.123456+00:00", beforeId: null });
    expect(rpc).toHaveBeenLastCalledWith("get_public_highlights", { p_limit: 10, p_before: "2026-10-23T12:00:00.123456+00:00" });
    await getPublicHighlights(client, { before: "2026-10-23T12:00:00.123456+00:00", beforeId: HL });
    expect(rpc).toHaveBeenLastCalledWith("get_public_highlights", {
      p_before: "2026-10-23T12:00:00.123456+00:00",
      p_before_id: HL,
    });
  });

  it("sends p_circle only when a circle is set", async () => {
    const { client, rpc } = rpcClient({ data: { enabled: true, items: [] }, error: null });
    await getPublicHighlights(client, { limit: 10, circle: "close" });
    expect(rpc).toHaveBeenLastCalledWith("get_public_highlights", { p_limit: 10, p_circle: "close" });
    await getPublicHighlights(client, { circle: "others", before: "2026-10-23T12:00:00Z", beforeId: HL });
    expect(rpc).toHaveBeenLastCalledWith("get_public_highlights", { p_circle: "others", p_before: "2026-10-23T12:00:00Z", p_before_id: HL });
  });

  it("maps relation friend and timed_by_you; a missing or unknown relation reads as other", async () => {
    const items = [
      { ...PUBLIC_ITEM, highlight_id: "a", relation: "friend" },
      { ...PUBLIC_ITEM, highlight_id: "b", relation: "timed_by_you" },
      { ...PUBLIC_ITEM, highlight_id: "c", relation: undefined },
      { ...PUBLIC_ITEM, highlight_id: "d", relation: "own" },
      { ...PUBLIC_ITEM, highlight_id: "e", relation: 7 },
    ];
    const { client } = rpcClient({ data: { enabled: true, items }, error: null });
    const res = await getPublicHighlights(client);
    expect(res.ok && res.data.items.map((i) => [i.highlightId, i.relation])).toEqual([
      ["a", "friend"],
      ["b", "timed_by_you"],
      ["c", "other"],
      ["d", "other"],
      ["e", "other"],
    ]);
  });

  it("maps a loss reel on a timed match like any other item (the subject is the reel's athlete)", async () => {
    const loss = { ...PUBLIC_ITEM, outcome: "loss", relation: "timed_by_you" };
    const { client } = rpcClient({ data: { enabled: true, items: [loss] }, error: null });
    const res = await getPublicHighlights(client);
    expect(res.ok && res.data.items).toEqual([{ ...MAPPED_PUBLIC, relation: "timed_by_you" }]);
  });

  it("maps items and the cursor", async () => {
    const { client } = rpcClient({
      data: { enabled: true, items: [PUBLIC_ITEM], next_before: "2026-10-23T12:00:00.123456+00:00", next_before_id: HL },
      error: null,
    });
    expect(await getPublicHighlights(client)).toEqual({
      ok: true,
      data: { enabled: true, items: [MAPPED_PUBLIC], nextBefore: "2026-10-23T12:00:00.123456+00:00", nextBeforeId: HL },
    });
  });

  it("has no cursor on the last page, and ignores a stray next_before_id", async () => {
    const { client } = rpcClient({ data: { enabled: true, items: [PUBLIC_ITEM], next_before: null, next_before_id: HL }, error: null });
    const res = await getPublicHighlights(client);
    expect(res.ok && res.data.nextBefore).toBeNull();
    expect(res.ok && res.data.nextBeforeId).toBeNull();
  });

  it("drops malformed items one by one, never the page", async () => {
    const bad = [
      { ...PUBLIC_ITEM, highlight_id: undefined },
      { ...PUBLIC_ITEM, storage_path: "" },
      { ...PUBLIC_ITEM, subject: { display_name: "No id" } },
      { ...PUBLIC_ITEM, subject: null },
      { ...PUBLIC_ITEM, match_id: null },
      { ...PUBLIC_ITEM, match_video_id: "" },
      "junk",
      null,
    ];
    const { client } = rpcClient({ data: { enabled: true, items: [...bad, PUBLIC_ITEM] }, error: null });
    const res = await getPublicHighlights(client);
    expect(res.ok && res.data.items).toEqual([MAPPED_PUBLIC]);
  });

  it("reads optional keys tolerantly (no poster, no opponent, no fusion fields, no handle)", async () => {
    const lean = {
      ...PUBLIC_ITEM,
      poster_path: null,
      opponent: null,
      scope: null,
      source_video_ids: null,
      audio_mode: null,
      subject: { athlete_id: SUBJECT, display_name: "Dana Okafor", instagram_handle: null },
    };
    const { client } = rpcClient({ data: { enabled: true, items: [lean] }, error: null });
    const res = await getPublicHighlights(client);
    expect(res.ok && res.data.items[0]).toEqual({
      ...MAPPED_PUBLIC,
      posterPath: null,
      opponent: null,
      scope: null,
      sourceVideoIds: null,
      audioMode: null,
      subject: { athleteId: SUBJECT, displayName: "Dana Okafor", instagramHandle: null, profilePhotoUrl: null },
    });
  });

  it("reads an item with source_video_ids, scope and audio_mode absent (the backend may drop them)", async () => {
    const { source_video_ids: _s, scope: _sc, audio_mode: _a, ...bare } = PUBLIC_ITEM;
    const { client } = rpcClient({ data: { enabled: true, items: [bare] }, error: null });
    const res = await getPublicHighlights(client);
    expect(res.ok && res.data.items).toEqual([{ ...MAPPED_PUBLIC, scope: null, sourceVideoIds: null, audioMode: null }]);
  });

  it("reads enabled false (flag off) as the disabled empty result, items ignored", async () => {
    const { client } = rpcClient({ data: { enabled: false, items: [PUBLIC_ITEM], next_before: "x" }, error: null });
    expect(await getPublicHighlights(client)).toEqual({
      ok: true,
      data: { enabled: false, items: [], nextBefore: null, nextBeforeId: null },
    });
  });

  it("maps a backend without jr_be 025 (function not found) to the disabled empty result, ok:true", async () => {
    for (const code of ["PGRST202", "42883"]) {
      const { client } = rpcClient({ data: null, error: { code, message: "not found", details: "", hint: "" } });
      expect(await getPublicHighlights(client)).toEqual({
        ok: true,
        data: { enabled: false, items: [], nextBefore: null, nextBeforeId: null },
      });
    }
  });

  it("returns ok:false on any other error, a malformed body or a throw", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("highlight_no_athlete") });
    const res = await getPublicHighlights(client);
    expect(res.ok).toBe(false);
    expect(!res.ok && res.error.code).toBe("ATHLETE_NOT_FOUND");
    expect((await getPublicHighlights(rpcClient({ data: [1], error: null }).client)).ok).toBe(false);
    const throwing = { rpc: vi.fn().mockRejectedValue(new Error("offline")) } as never;
    expect((await getPublicHighlights(throwing)).ok).toBe(false);
  });
});

describe("getPublicHighlightDetail", () => {
  it("calls get_public_highlight_detail and maps the item, relation included", async () => {
    const { client, rpc } = rpcClient({ data: { ...PUBLIC_ITEM, enabled: true, relation: "friend" }, error: null });
    expect(await getPublicHighlightDetail(client, HL)).toEqual({ ok: true, data: { ...MAPPED_PUBLIC, relation: "friend" } });
    expect(rpc).toHaveBeenCalledWith("get_public_highlight_detail", { p_highlight_id: HL });
  });

  it("maps HINT highlight_not_found to HIGHLIGHT_NOT_FOUND, like getHighlightDetail", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("highlight_not_found") });
    const res = await getPublicHighlightDetail(client, HL);
    expect(!res.ok && res.error.code).toBe("HIGHLIGHT_NOT_FOUND");
    const own = await getHighlightDetail(rpcClient({ data: null, error: pgErr("highlight_not_found") }).client, HL);
    expect(!own.ok && own.error.code).toBe("HIGHLIGHT_NOT_FOUND");
  });

  it("reads a backend without jr_be 025 as not found", async () => {
    const { client } = rpcClient({ data: null, error: { code: "PGRST202", message: "nf", details: "", hint: "" } });
    const res = await getPublicHighlightDetail(client, HL);
    expect(!res.ok && res.error.code).toBe("HIGHLIGHT_NOT_FOUND");
  });

  it("returns ok:false on a malformed body or a throw", async () => {
    expect((await getPublicHighlightDetail(rpcClient({ data: { enabled: true }, error: null }).client, HL)).ok).toBe(false);
    const throwing = { rpc: vi.fn().mockRejectedValue(new Error("offline")) } as never;
    expect((await getPublicHighlightDetail(throwing, HL)).ok).toBe(false);
  });
});

describe("no raw data access outside packages/shared/src/api", () => {
  it("the caption util and the constants call neither .rpc( nor .from(", () => {
    const root = path.join(__dirname, "..");
    const files = [
      path.join(root, "utils", "highlight-caption.ts"),
      path.join(root, "constants", "highlights.ts"),
      ...fs
        .readdirSync(path.join(root, "utils"))
        .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
        .map((f) => path.join(root, "utils", f)),
    ];
    for (const file of files) {
      expect(fs.readFileSync(file, "utf8"), file).not.toMatch(/\.rpc\(|\.from\(/);
    }
  });
});

describe("the TIMEKEEPING settings and the own Instagram handle (P-TKS-08 frames 3 and 8)", () => {
  function tableClient(handlers: {
    update?: () => { error: unknown };
    athleteRow?: unknown;
    prefsRow?: unknown;
    upsert?: () => { error: unknown };
  }) {
    const calls: Array<[string, string, unknown]> = [];
    const from = vi.fn((table: string) => ({
      update: (patch: unknown) => ({
        eq: async () => {
          calls.push([table, "update", patch]);
          return handlers.update?.() ?? { error: null };
        },
      }),
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: table === "athletes" ? handlers.athleteRow : handlers.prefsRow,
            error: null,
          }),
        }),
      }),
      upsert: async (row: unknown) => {
        calls.push([table, "upsert", row]);
        return handlers.upsert?.() ?? { error: null };
      },
    }));
    return { client: { from } as never, calls };
  }

  it("saves a normalised handle on the athlete's row, and refuses blank or malformed input without a request", async () => {
    const { client, calls } = tableClient({});
    await expect(setOwnInstagramHandle(client, "ath-1", "  @MReyes.BJJ ")).resolves.toEqual({ ok: true, data: { handle: "mreyes.bjj" } });
    expect(calls).toEqual([["athletes", "update", { instagram_handle: "mreyes.bjj" }]]);
    for (const bad of ["", "   ", "@", "a..b", "has space", "x".repeat(31)]) {
      const r = await setOwnInstagramHandle(client, "ath-1", bad);
      expect(r.ok).toBe(false);
    }
    expect(calls).toHaveLength(1);
  });

  it("reports a failed handle save as a refusal", async () => {
    const { client } = tableClient({ update: () => ({ error: { code: "23514", message: "chk_athletes_instagram_handle" } }) });
    const r = await setOwnInstagramHandle(client, "ath-1", "ok.handle");
    expect(r.ok).toBe(false);
  });

  it("reads both settings with defaults on a missing row (credit on, first look on)", async () => {
    const empty = tableClient({ athleteRow: null, prefsRow: null });
    await expect(getTimekeepingPrefs(empty.client, "ath-1")).resolves.toEqual({ ok: true, data: { creditMe: true, firstLook: true } });
    const off = tableClient({ athleteRow: { timekeeper_credit_opt_out: true }, prefsRow: { enable_timekeeper_first_look: false } });
    await expect(getTimekeepingPrefs(off.client, "ath-1")).resolves.toEqual({ ok: true, data: { creditMe: false, firstLook: false } });
  });

  it("writes the opt-out inverted and upserts first look", async () => {
    const t = tableClient({});
    await setTimekeeperCreditMe(t.client, "ath-1", false);
    await setTimekeeperCreditMe(t.client, "ath-1", true);
    await setTimekeeperFirstLook(t.client, "ath-1", false);
    expect(t.calls).toEqual([
      ["athletes", "update", { timekeeper_credit_opt_out: true }],
      ["athletes", "update", { timekeeper_credit_opt_out: false }],
      ["notification_preferences", "upsert", { athlete_id: "ath-1", enable_timekeeper_first_look: false }],
    ]);
  });

  it("returns a refusal, never a throw, when the write fails", async () => {
    const t = tableClient({ update: () => ({ error: { code: "42501", message: "denied" } }), upsert: () => ({ error: { code: "42501", message: "denied" } }) });
    expect((await setTimekeeperCreditMe(t.client, "ath-1", false)).ok).toBe(false);
    expect((await setTimekeeperFirstLook(t.client, "ath-1", true)).ok).toBe(false);
  });
});

describe("profile photos on public reel items (PFA W0)", () => {
  it("maps subject and opponent profile_photo_url; absent or empty reads as null", async () => {
    const { client } = rpcClient({
      data: {
        enabled: true,
        items: [
          {
            ...PUBLIC_ITEM,
            subject: { ...PUBLIC_ITEM.subject, profile_photo_url: "athletes/a/p.jpg" },
            opponent: { ...PUBLIC_ITEM.opponent, profile_photo_url: "https://sso.example/o.png" },
          },
          { ...PUBLIC_ITEM, highlight_id: "h2", subject: { ...PUBLIC_ITEM.subject, profile_photo_url: "" } },
        ],
        next_before: null,
      },
      error: null,
    });
    const res = await getPublicHighlights(client);
    if (!res.ok) throw new Error("expected ok");
    expect(res.data.items[0].subject.profilePhotoUrl).toBe("athletes/a/p.jpg");
    expect(res.data.items[0].opponent?.profilePhotoUrl).toBe("https://sso.example/o.png");
    expect(res.data.items[1].subject.profilePhotoUrl).toBeNull();
    expect(res.data.items[1].opponent?.profilePhotoUrl).toBeNull();
  });
});

describe("getAthletePublicHighlights", () => {
  const ATH = "44444444-4444-4444-8444-444444444444";

  it("calls get_athlete_public_highlights with the athlete id only by default", async () => {
    const { client, rpc } = rpcClient({ data: { enabled: true, total: 0, items: [], next_before: null }, error: null });
    await getAthletePublicHighlights(client, ATH);
    expect(rpc).toHaveBeenCalledWith("get_athlete_public_highlights", { p_athlete_id: ATH });
  });

  it("passes limit and the cursor verbatim", async () => {
    const { client, rpc } = rpcClient({ data: { enabled: true, total: 0, items: [] }, error: null });
    await getAthletePublicHighlights(client, ATH, { limit: 12, before: "2026-12-01T10:00:00.123456+00:00", beforeId: HL });
    expect(rpc).toHaveBeenCalledWith("get_athlete_public_highlights", {
      p_athlete_id: ATH,
      p_limit: 12,
      p_before: "2026-12-01T10:00:00.123456+00:00",
      p_before_id: HL,
    });
  });

  it("maps total, items and the cursor", async () => {
    const { client } = rpcClient({
      data: {
        enabled: true,
        total: 7,
        items: [PUBLIC_ITEM],
        next_before: "2026-12-01T10:00:00.123456+00:00",
        next_before_id: HL,
      },
      error: null,
    });
    const res = await getAthletePublicHighlights(client, ATH);
    expect(res).toEqual({
      ok: true,
      data: {
        enabled: true,
        total: 7,
        items: [MAPPED_PUBLIC],
        nextBefore: "2026-12-01T10:00:00.123456+00:00",
        nextBeforeId: HL,
      },
    });
  });

  it("drops next_before_id on the last page and defaults an absent total to the item count", async () => {
    const parsed = toAthletePublicHighlights({ enabled: true, items: [PUBLIC_ITEM], next_before_id: HL });
    expect(parsed).toEqual({ enabled: true, total: 1, items: [MAPPED_PUBLIC], nextBefore: null, nextBeforeId: null });
  });

  it("reads enabled:false (or absent) as disabled and empty", async () => {
    const disabled = { enabled: false, total: 0, items: [], nextBefore: null, nextBeforeId: null };
    const { client } = rpcClient({ data: { enabled: false, total: 3, items: [PUBLIC_ITEM] }, error: null });
    expect(await getAthletePublicHighlights(client, ATH)).toEqual({ ok: true, data: disabled });
    expect(toAthletePublicHighlights({ items: [PUBLIC_ITEM] })).toEqual(disabled);
  });

  it("reads a backend without the RPC as disabled, ok", async () => {
    const { client } = rpcClient({ data: null, error: { code: "PGRST202", message: "not found", details: "", hint: "" } });
    const res = await getAthletePublicHighlights(client, ATH);
    expect(res).toEqual({ ok: true, data: { enabled: false, total: 0, items: [], nextBefore: null, nextBeforeId: null } });
  });

  it("maps a raised error through the hint table", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("athlete_not_found") });
    const res = await getAthletePublicHighlights(client, ATH);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("ATHLETE_NOT_FOUND");
  });

  it("returns UNKNOWN on a non-object body and on a throw", async () => {
    const { client } = rpcClient({ data: "nope", error: null });
    const res = await getAthletePublicHighlights(client, ATH);
    expect(res.ok).toBe(false);
    const throwing = { rpc: vi.fn().mockRejectedValue(new Error("offline")) } as never;
    const res2 = await getAthletePublicHighlights(throwing, ATH);
    expect(res2).toEqual({ ok: false, error: expect.objectContaining({ code: "UNKNOWN" }) });
  });
});
