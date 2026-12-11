/**
 * The finder's pure rules (P-TKS-01; `crew/crew-view.ts`): table tests for
 * the queue rows and marks, the room (B-05), "Ask again" once (B-49), the
 * relation tags from each side (D-13), the lines above the list, the queue
 * summary, the picks line and primary label, the seat-failure banner (B-10,
 * R-5) and the sections. Every string is asserted by deck id. Each rule has
 * its negative case.
 */
import type { CandidateSections, QueueEntryStatus, QueueRow, SeatEndReason, TimekeeperCandidateCard } from "@jits/shared/api/timekeeper";
import {
  finderSections,
  leadLines,
  markWords,
  nowAsking,
  picksLine,
  primaryLabel,
  queueMark,
  queueRoom,
  queueSummary,
  relationLines,
  rowSide,
  SEAT_FAIL_BANNER_MS,
  searchable,
  seatFailure,
  seatFailureText,
  timedTag,
  visibleQueue,
  type RelationInput,
  type ViewerCtx,
} from "@/components/match-flow/crew/crew-view";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

const REYES = "reyes";
const OKAFOR = "okafor";
const AS_REYES: ViewerCtx = { viewerId: REYES, side: "challenger", otherId: OKAFOR, otherShort: "D. Okafor" };
const AS_OKAFOR: ViewerCtx = { viewerId: OKAFOR, side: "opponent", otherId: REYES, otherShort: "M. Reyes" };

let seq = 0;
function row(over: Partial<QueueRow> & { athleteId: string; status: QueueEntryStatus }): QueueRow {
  seq += 1;
  return {
    entryId: seq,
    position: seq,
    displayName: over.displayName ?? `${over.athleteId[0].toUpperCase()}. ${over.athleteId}`,
    avatarUrl: null,
    source: "manual",
    addedBy: REYES,
    requestId: null,
    askedAt: null,
    openedAt: null,
    expiresAt: null,
    standbyUntil: null,
    timedForChallengerCount: 0,
    timedForOpponentCount: 0,
    friendOf: null,
    sameGym: false,
    pickedBy: null,
    closedAt: null,
    seatEndReason: null,
    ...over,
  };
}

beforeEach(() => {
  seq = 0;
});

describe("visibleQueue", () => {
  it("draws live rows and unsuperseded SAID NO / NO ANSWER rows by position; never the seated, removed, skipped, released or ended", () => {
    const rows = [
      row({ athleteId: "cruz", status: "declined" }),
      row({ athleteId: "patel", status: "no_answer" }),
      row({ athleteId: "mori", status: "asking" }),
      row({ athleteId: "lima", status: "queued" }),
      row({ athleteId: "shah", status: "standby" }),
      row({ athleteId: "seat", status: "seated" }),
      row({ athleteId: "gone", status: "removed" }),
      row({ athleteId: "skip", status: "skipped" }),
      row({ athleteId: "rel", status: "released" }),
      row({ athleteId: "end", status: "seat_ended", seatEndReason: "seat_failed" }),
      row({ athleteId: "old", status: "update_required" }),
    ];
    expect(visibleQueue(rows).map((r) => r.athleteId)).toEqual(["cruz", "patel", "mori", "lima", "shah", "old"]);
  });

  it("hides a NO ANSWER row once the person was asked again (their newer entry is the row)", () => {
    const rows = [row({ athleteId: "patel", status: "no_answer" }), row({ athleteId: "patel", status: "asking", source: "reask" })];
    expect(visibleQueue(rows).map((r) => r.status)).toEqual(["asking"]);
  });

  it("orders by position, not by arrival", () => {
    const rows = [row({ athleteId: "b", status: "queued", position: 3 }), row({ athleteId: "a", status: "asking", position: 1 })];
    expect(visibleQueue(rows).map((r) => r.athleteId)).toEqual(["a", "b"]);
  });

  it("null queue is empty", () => {
    expect(visibleQueue(null)).toEqual([]);
  });
});

describe("queueRoom (B-05: 3 live, 2 per athlete)", () => {
  it.each<[string, [QueueEntryStatus, string][], { free: number; myLeft: number; theirLeft: number }]>([
    ["empty", [], { free: 3, myLeft: 2, theirLeft: 2 }],
    ["one of mine asking", [["asking", REYES]], { free: 2, myLeft: 1, theirLeft: 2 }],
    ["two of mine", [["asking", REYES], ["queued", REYES]], { free: 1, myLeft: 0, theirLeft: 1 }],
    ["full", [["asking", REYES], ["queued", REYES], ["queued", OKAFOR]], { free: 0, myLeft: 0, theirLeft: 0 }],
    ["closed rows free places", [["declined", REYES], ["no_answer", REYES], ["queued", OKAFOR]], { free: 2, myLeft: 2, theirLeft: 1 }],
    ["standby and seated count", [["seated", OKAFOR], ["standby", REYES]], { free: 1, myLeft: 1, theirLeft: 1 }],
  ])("%s", (_n, list, want) => {
    const room = queueRoom(
      list.map(([status, by], i) => row({ athleteId: `p${i}`, status, addedBy: by })),
      AS_REYES,
    );
    expect({ free: room.free, myLeft: room.myLeft, theirLeft: room.theirLeft }).toEqual(want);
  });
});

describe("queueMark and markWords", () => {
  const room = queueRoom([], AS_REYES);
  it.each<[QueueEntryStatus, Partial<QueueRow>, string | null]>([
    ["queued", {}, C["TKS-053"]],
    ["asking", { openedAt: null }, C["TKS-066"]],
    ["asking", { openedAt: "2026-12-05T10:00:00Z" }, C["TKS-051"]],
    ["standby", {}, C["TKS-079"]],
    ["declined", {}, C["TKS-062"]],
    ["update_required", {}, C["TKS-062"]],
    ["no_answer", {}, C["TKS-063"]],
    ["seated", {}, null],
    ["removed", {}, null],
    ["skipped", {}, null],
    ["released", {}, null],
    ["seat_ended", {}, null],
  ])("%s %j reads %s", (status, over, words) => {
    const r = row({ athleteId: "x", status, ...over });
    const mark = queueMark(r, [r], room);
    expect(mark ? markWords(mark) : null).toBe(words);
  });

  it("SENT and SEEN carry the ask's lapse time", () => {
    const r = row({ athleteId: "x", status: "asking", expiresAt: "2026-12-05T10:01:00Z" });
    expect(queueMark(r, [r], room)).toEqual({ kind: "sent", at: "2026-12-05T10:01:00Z" });
  });

  it("Ask again: a NO ANSWER entry never asked again, with room", () => {
    const r = row({ athleteId: "patel", status: "no_answer" });
    expect(queueMark(r, [r], room)).toEqual({ kind: "no_answer", askAgain: true });
  });

  it("no Ask again once re-asked (a second re-add is already_asked, B-49)", () => {
    const first = row({ athleteId: "patel", status: "no_answer" });
    const again = row({ athleteId: "patel", status: "no_answer", source: "reask" });
    expect(queueMark(first, [first, again], room)).toEqual({ kind: "no_answer", askAgain: false });
    expect(queueMark(again, [first, again], room)).toEqual({ kind: "no_answer", askAgain: false });
  });

  it("no Ask again without room for this viewer", () => {
    const r = row({ athleteId: "patel", status: "no_answer" });
    const full = queueRoom([row({ athleteId: "a", status: "queued" }), row({ athleteId: "b", status: "queued" })], AS_REYES);
    expect(queueMark(r, [r], full)).toEqual({ kind: "no_answer", askAgain: false });
  });
});

describe("relation tags from each side (D-13, R-2)", () => {
  const base: RelationInput = { timedForChallengerCount: 0, timedForOpponentCount: 0, friendOf: null, sameGym: false, pickedBy: null };

  it("challenger reads TIMED n OF YOUR MATCHES · m OF {OPP}'S on a candidate and the seated card", () => {
    const r = { ...base, timedForChallengerCount: 4, timedForOpponentCount: 0 };
    expect(timedTag(r, AS_REYES, "candidate")).toBe(C["TKS-034"]({ n: "4", m: "0", athleteB: "D. Okafor" }));
    expect(timedTag(r, AS_REYES, "seated")).toBe("TIMED 4 OF YOUR MATCHES · 0 OF D. OKAFOR'S");
  });

  it("challenger's queue row with the other count 0 reads the short tag (frame 3)", () => {
    expect(timedTag({ ...base, timedForChallengerCount: 4 }, AS_REYES, "queue")).toBe(C["TKS-014"]({ n: "4" }));
    expect(timedTag({ ...base, timedForChallengerCount: 4, timedForOpponentCount: 2 }, AS_REYES, "queue")).toBe(
      C["TKS-034"]({ n: "4", m: "2", athleteB: "D. Okafor" }),
    );
  });

  it("the other athlete reads TIMED n OF {A}'S MATCHES · m OF YOURS (frame 3b)", () => {
    expect(timedTag({ ...base, timedForChallengerCount: 4 }, AS_OKAFOR, "queue")).toBe("TIMED 4 OF M. REYES'S MATCHES · 0 OF YOURS");
  });

  it("no TIMED tag when nobody was timed", () => {
    expect(timedTag(base, AS_REYES, "candidate")).toBeNull();
    expect(timedTag(base, AS_OKAFOR, "candidate")).toBeNull();
  });

  it.each<[string, Partial<RelationInput>, ViewerCtx, string | null]>([
    ["my pick at my gym", { sameGym: true, pickedBy: "challenger" }, AS_REYES, C["TKS-065"]],
    ["their pick at my gym", { sameGym: true, pickedBy: "opponent" }, AS_REYES, C["TKS-055"]({ athleteB: "D. Okafor" })],
    ["their pick at my gym, other side", { sameGym: true, pickedBy: "challenger" }, AS_OKAFOR, "M. REYES'S PICK · SAME GYM"],
    // PM-TKS-88 m-8: a pick from another gym still says whose (TKS-N24, TKS-N25); never the SAME GYM wording.
    ["their pick, not same gym", { sameGym: false, pickedBy: "opponent" }, AS_REYES, C["TKS-N25"]({ athleteB: "D. Okafor" })],
    ["my pick, not same gym", { sameGym: false, pickedBy: "challenger" }, AS_REYES, C["TKS-N24"]],
    ["no pick, not same gym: no pick tag", { sameGym: false }, AS_REYES, null],
    ["my friend", { friendOf: "challenger" }, AS_REYES, C["TKS-037"]],
    ["friend of both", { friendOf: "both" }, AS_OKAFOR, C["TKS-037"]],
    ["the other's friend", { friendOf: "challenger" }, AS_OKAFOR, C["TK-P5b"]("M. Reyes")],
    ["nothing", {}, AS_REYES, null],
  ])("%s", (_n, over, ctx, want) => {
    expect(relationLines({ ...base, ...over }, ctx, "candidate").relation).toBe(want);
  });

  it("TIMED wins over a pick and a friend", () => {
    const r = { ...base, timedForChallengerCount: 1, sameGym: true, pickedBy: "opponent" as const, friendOf: "both" as const };
    expect(relationLines(r, AS_REYES, "candidate").relation).toBe(C["TKS-034"]({ n: "1", m: "0", athleteB: "D. Okafor" }));
  });

  it("location: ON THE MAT for the band, OFFLINE for a known non-live person, NOT NEARBY as a separate tag", () => {
    expect(relationLines({ ...base, distanceBand: "on_the_mat", isLive: true }, AS_REYES, "candidate")).toEqual({
      location: C["TKS-013"],
      relation: null,
      notNearby: false,
    });
    expect(relationLines({ ...base, distanceBand: null, isLive: false }, AS_REYES, "candidate")).toEqual({
      location: C["TKS-018"],
      relation: null,
      notNearby: true,
    });
    // A queue row knows no band: no location, no NOT NEARBY.
    expect(relationLines(base, AS_REYES, "queue")).toEqual({ location: null, relation: null, notNearby: false });
  });

  it("a search result with no relation is a MEMBER, NOT NEARBY when away (frame 6); never OFFLINE", () => {
    expect(relationLines({ ...base, distanceBand: null, isLive: false }, AS_REYES, "search")).toEqual({
      location: null,
      relation: C["TKS-087"],
      notNearby: true,
    });
  });

  it("MEMBER only in search", () => {
    expect(relationLines(base, AS_REYES, "candidate").relation).toBeNull();
  });

  it("rowSide: the row's pick, else who added it", () => {
    expect(rowSide({ addedBy: REYES, pickedBy: null }, AS_REYES)).toBe("challenger");
    expect(rowSide({ addedBy: OKAFOR, pickedBy: null }, AS_REYES)).toBe("opponent");
    expect(rowSide({ addedBy: "x", pickedBy: "opponent" }, AS_REYES)).toBe("opponent");
    expect(rowSide({ addedBy: "x", pickedBy: null }, AS_REYES)).toBeNull();
  });
});

describe("leadLines", () => {
  it("challenger before anyone is queued: the lead and 'You challenged, you pick.' (frame 2)", () => {
    expect(leadLines([], AS_REYES)).toEqual([C["TKS-027"], C["TKS-028"]({ athleteB: "D. Okafor" })]);
  });
  it("challenger once someone is live in the queue: the lead only (frame 3)", () => {
    expect(leadLines([row({ athleteId: "c", status: "asking" })], AS_REYES)).toEqual([C["TKS-027"]]);
  });
  it("challenger whose queue only has closed rows still reads the challenger line", () => {
    expect(leadLines([row({ athleteId: "c", status: "declined" })], AS_REYES)).toHaveLength(2);
  });
  it("the other athlete once the challenger queued someone (frame 3b)", () => {
    expect(leadLines([row({ athleteId: "c", status: "declined", addedBy: REYES })], AS_OKAFOR)).toEqual([C["TKS-058"]({ athleteA: "M. Reyes" })]);
  });
  it("the other athlete with nothing from the challenger: the lead (never the challenger's line)", () => {
    expect(leadLines([], AS_OKAFOR)).toEqual([C["TKS-027"]]);
  });
});

describe("queueSummary", () => {
  it("the 1:00 line by default (frame 3)", () => {
    const rows = [row({ athleteId: "a", status: "asking" })];
    expect(queueSummary(rows, queueRoom(rows, AS_REYES))).toBe(C["TKS-050"]);
  });
  it("names the latest no and the latest lapse with the free places (frame 3b)", () => {
    const rows = [
      row({ athleteId: "cruz", displayName: "Jordan Cruz", status: "declined", closedAt: "2026-12-05T10:00:00Z" }),
      row({ athleteId: "patel", displayName: "Sam Patel", status: "no_answer", closedAt: "2026-12-05T10:01:00Z" }),
      row({ athleteId: "mori", status: "asking" }),
    ];
    expect(queueSummary(rows, queueRoom(rows, AS_REYES))).toBe("J. Cruz said no. S. Patel didn't answer. 2 places free.");
  });
  it("only a no, or only a lapse: the 1:00 line", () => {
    const no = [row({ athleteId: "cruz", status: "declined" })];
    expect(queueSummary(no, queueRoom(no, AS_REYES))).toBe(C["TKS-050"]);
    const lapse = [row({ athleteId: "patel", status: "no_answer" })];
    expect(queueSummary(lapse, queueRoom(lapse, AS_REYES))).toBe(C["TKS-050"]);
  });
});

describe("picksLine and primaryLabel", () => {
  it("frame 2: 2 OF YOUR 2 PICKS · D. OKAFOR CAN ADD 1", () => {
    expect(picksLine(queueRoom([], AS_REYES), 2, AS_REYES)).toBe(C["TKS-039"]({ n: "2", athleteB: "D. Okafor", k: "1" }));
  });
  it("counts my live entries too", () => {
    const rows = [row({ athleteId: "a", status: "asking", addedBy: REYES })];
    expect(picksLine(queueRoom(rows, AS_REYES), 1, AS_REYES)).toBe("2 OF YOUR 2 PICKS · D. OKAFOR CAN ADD 1");
  });
  it.each<[string[], string | null]>([
    [[], null],
    [["Leo Lima"], C["TKS-068"]({ hereNow: "L. Lima" })],
    [["Jordan Cruz", "Sam Patel"], C["TKS-040"]({ timekeeper: "J. Cruz", n: "1" })],
    [["Jordan Cruz", "Sam Patel", "Kai Mori"], "Ask J. Cruz + 2"],
  ])("%j", (names, want) => {
    expect(primaryLabel(names)).toBe(want);
  });
});

describe("seatFailure (frame 5)", () => {
  const NOW = Date.parse("2026-12-05T10:00:00Z");
  const ended = (reason: SeatEndReason, agoMs: number) =>
    row({ athleteId: "cruz", displayName: "Jordan Cruz", status: "seat_ended", seatEndReason: reason, closedAt: new Date(NOW - agoMs).toISOString() });

  it.each<SeatEndReason>(["left_prestart", "away_prestart", "seat_failed", "camera_denied", "consent_refused"])(
    "%s with the next asked: '{TK} can't film. We asked {Next}.'",
    (reason) => {
      const rows = [ended(reason, 5_000), row({ athleteId: "patel", displayName: "Sam Patel", status: "asking" })];
      const f = seatFailure(rows, false, NOW);
      expect(f && seatFailureText(f)).toBe(C["TKS-081"]({ timekeeper: "J. Cruz", bench: "S. Patel" }));
    },
  );

  it("an empty queue after the failure: the shipped TK-D1", () => {
    const f = seatFailure([ended("seat_failed", 5_000)], false, NOW);
    expect(f && seatFailureText(f)).toBe(C["TK-D1"]("J. Cruz"));
  });

  it("never after a swap (the athletes' own choice, R-5)", () => {
    expect(seatFailure([ended("swapped", 5_000), row({ athleteId: "p", status: "asking" })], false, NOW)).toBeNull();
  });

  it("never while someone is seated", () => {
    expect(seatFailure([ended("seat_failed", 5_000)], true, NOW)).toBeNull();
  });

  it("never once stale", () => {
    expect(seatFailure([ended("seat_failed", SEAT_FAIL_BANNER_MS + 1)], false, NOW)).toBeNull();
    expect(seatFailure([ended("seat_failed", SEAT_FAIL_BANNER_MS)], false, NOW)).not.toBeNull();
  });

  it("names the latest failure", () => {
    const old = row({ athleteId: "old", displayName: "Ana Old", status: "seat_ended", seatEndReason: "seat_failed", closedAt: new Date(NOW - 30_000).toISOString() });
    const f = seatFailure([old, ended("away_prestart", 2_000)], false, NOW);
    expect(f?.failed).toBe("J. Cruz");
  });

  it("nowAsking prefers the asking row over standby", () => {
    expect(nowAsking([row({ athleteId: "s", status: "standby" }), row({ athleteId: "a", status: "asking" })])?.athleteId).toBe("a");
    expect(nowAsking([row({ athleteId: "s", status: "standby" })])?.athleteId).toBe("s");
    expect(nowAsking([])).toBeNull();
  });
});

describe("finderSections and search", () => {
  const card = (id: string, over: Partial<TimekeeperCandidateCard> = {}): TimekeeperCandidateCard => ({
    athleteId: id,
    displayName: id,
    profilePhotoUrl: null,
    avatarUrl: null,
    isLive: true,
    distanceBand: "on_the_mat",
    friendOf: null,
    sameGym: false,
    timedForChallengerCount: 0,
    timedForOpponentCount: 0,
    pickedBy: null,
    busyAs: null,
    queueStatus: null,
    ...over,
  });

  it("drops anyone already in this match's queue", () => {
    const s: CandidateSections = { recent: [card("a", { queueStatus: "asking" }), card("b")], hereNow: [card("c", { queueStatus: "declined" })], friends: [card("d")] };
    const f = finderSections(s);
    expect(f?.recent.map((c) => c.athleteId)).toEqual(["b"]);
    expect(f?.hereNow).toEqual([]);
    expect(f?.nobodyHere).toBe(false);
  });

  it("nobody recent and nobody here is frame 6, whatever FRIENDS holds", () => {
    expect(finderSections({ recent: [], hereNow: [], friends: [card("d")] })?.nobodyHere).toBe(true);
  });

  it("null before the first read", () => {
    expect(finderSections(null)).toBeNull();
  });

  it.each<[string, boolean]>([
    ["", false],
    ["Si", false],
    ["  Si ", false],
    ["Sil", true],
    [" Silva ", true],
  ])("searchable(%j) is %s", (q, want) => {
    expect(searchable(q)).toBe(want);
  });
});
