import type { MyHighlightItem, PublicHighlightItem } from "@jits/shared/api/highlight-share";
import { canManageReel, ownReelItem, playsFromItem, publicReelItem, relationSource } from "@/lib/highlight/reel-types";

const row = {
  highlightId: "h1",
  matchId: "m1",
  matchVideoId: "v1",
  version: 2,
  durationS: 28,
  posterPath: "p.jpg",
  opponentName: "D. Okafor",
  readyAt: "2026-10-06T12:00:00Z",
  unseen: true,
} as unknown as MyHighlightItem;

describe("reel item contract", () => {
  it("an own reel is own and manageable; its handle is filled at render, not here", () => {
    const item = ownReelItem(row, "https://signed/p.jpg");
    expect(item).toMatchObject({ source: "own", isOwn: true, posterUrl: "https://signed/p.jpg" });
    expect(canManageReel(item)).toBe(true);
    expect("subjectInstagramHandle" in item).toBe(false);
  });

  it("ownership never comes from source: an own-source fixture with isOwn false manages nothing", () => {
    expect(canManageReel({ ...ownReelItem(row, null), isOwn: false })).toBe(false);
  });
});

describe("publicReelItem (specs/matches-tab 22.4)", () => {
  const pub = {
    highlightId: "p1",
    matchId: "pm1",
    matchVideoId: "pv1",
    version: 3,
    durationS: 24.5,
    storagePath: "pm1/w/highlights/3.mp4",
    posterPath: "pm1/w/highlights/3.jpg",
    readyAt: "2026-10-23T12:00:00.123456+00:00",
    playedAt: "2026-10-23T11:00:00Z",
    matchType: "ranked",
    subject: { athleteId: "winner", displayName: "Dana Okafor", instagramHandle: "dana.bjj" },
    opponent: { athleteId: "loser", displayName: "Sam Lee" },
    scope: "match",
    sourceVideoIds: null,
    audioMode: null,
    relation: "other",
  } as PublicHighlightItem;

  it("is public, never yours, unseen only when the server says so (absent here), and carries the subject, the opponent id and the live render", () => {
    const item = publicReelItem(pub, "https://signed/3.jpg");
    expect(item).toEqual({
      highlightId: "p1",
      matchId: "pm1",
      matchVideoId: "pv1",
      source: "public",
      isOwn: false,
      version: 3,
      durationS: 24.5,
      posterPath: "pm1/w/highlights/3.jpg",
      posterUrl: "https://signed/3.jpg",
      opponentName: "Dana Okafor",
      readyAt: "2026-10-23T12:00:00.123456+00:00",
      unseen: false,
      playedAt: "2026-10-23T11:00:00Z",
      subjectInstagramHandle: "dana.bjj",
      subjectAthleteId: "winner",
      opponentAthleteId: "loser",
      subjectPhotoUrl: null,
      opponentPhotoUrl: null,
      playback: {
        storagePath: "pm1/w/highlights/3.mp4",
        posterPath: "pm1/w/highlights/3.jpg",
        version: 3,
        durationS: 24.5,
        readyAt: "2026-10-23T12:00:00.123456+00:00",
      },
    });
  });

  it("reads unseen from the feed (jr_be-iirf, spec 8.9, S34); a missing key reads as false", () => {
    expect(publicReelItem({ ...pub, unseen: true }, null).unseen).toBe(true);
    expect(publicReelItem({ ...pub, unseen: false }, null).unseen).toBe(false);
    const { unseen: _drop, ...older } = { ...pub, unseen: undefined };
    expect(publicReelItem(older as PublicHighlightItem, null).unseen).toBe(false);
  });

  it("is never manageable (no share, save or improve)", () => {
    expect(canManageReel(publicReelItem(pub, null))).toBe(false);
  });

  it("an unknown opponent, handle or name reads as null", () => {
    const item = publicReelItem({ ...pub, opponent: null, subject: { athleteId: "winner", displayName: "", instagramHandle: null, profilePhotoUrl: null } }, null);
    expect(item.opponentAthleteId).toBeNull();
    expect(item.opponentName).toBeNull();
    expect(item.subjectInstagramHandle).toBeNull();
  });

  it("carries both raw photo values (PFA W0), absent reads as null", () => {
    const item = publicReelItem(
      {
        ...pub,
        subject: { ...pub.subject, profilePhotoUrl: "athletes/winner/p.jpg" },
        opponent: { athleteId: "loser", displayName: "Sam Lee", profilePhotoUrl: "https://sso.example/l.png" },
      },
      null,
    );
    expect(item.subjectPhotoUrl).toBe("athletes/winner/p.jpg");
    expect(item.opponentPhotoUrl).toBe("https://sso.example/l.png");
    const none = publicReelItem({ ...pub, opponent: null }, null);
    expect(none.subjectPhotoUrl).toBeNull();
    expect(none.opponentPhotoUrl).toBeNull();
  });

  it("takes its source from the relation: friend, timed (timed_by_you), else public (contract D2, O1)", () => {
    expect(publicReelItem({ ...pub, relation: "friend" }, null).source).toBe("friend");
    expect(publicReelItem({ ...pub, relation: "timed_by_you" }, null).source).toBe("timed");
    expect(publicReelItem({ ...pub, relation: "other" }, null).source).toBe("public");
    expect(relationSource("timed_by_you")).toBe("timed");
  });

  it("plays from its item (never the own-only reads); an own item, or a non-own one without playback, does not", () => {
    expect(playsFromItem(publicReelItem({ ...pub, relation: "timed_by_you" }, null))).toBe(true);
    const own = ownReelItem(row, null);
    expect(playsFromItem(own)).toBe(false);
    expect(playsFromItem({ ...own, isOwn: false })).toBe(false);
  });
});
