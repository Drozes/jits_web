import assert from "node:assert/strict";
import { test } from "node:test";

import { END, findBlock, isToolPlaced, keptPlacement, placementState, readPlacement, verifiedMoveId, removeBlock, renderBlock, START, upsertBlock, userText, LEGACY_STARTS, DESC_MAX } from "../lib/block.mjs";

const beads = [
  { id: "jits-b", title: "Second", status: "closed", priority: 2, close_reason: "Shipped in OTA be389c6c.\nMore detail." },
  { id: "jits-a", title: "First  bead", status: "in_progress", priority: 1 },
];

test("renderBlock without a summary: only the engineering footer, beads sorted by id, no close reasons", () => {
  const block = renderBlock(beads);
  assert.equal(block, ["---", START, "Engineering: In progress: `jits-a` · Done: `jits-b`", END].join("\n"));
  assert.equal(renderBlock(beads), block, "deterministic: no timestamps");
});

test("insert into an empty description writes only the block", () => {
  assert.equal(upsertBlock("", renderBlock(beads)), renderBlock(beads));
});

test("insert appends after user text and keeps it byte for byte", () => {
  const user = "Thomas's notes:\n\n* keep this *exactly*  \n---\nwith a rule of his own";
  const next = upsertBlock(user, renderBlock(beads));
  assert.ok(next.startsWith(user + "\n\n"));
  assert.equal(userText(next), user);
  assert.equal(removeBlock(next), user);
});

test("replace swaps only the block, preserving text before and after it", () => {
  const before = "Intro line\n\n";
  const after = "\n\nThomas added this below the block later.";
  const desc = before + renderBlock([beads[1]]) + after;
  const next = upsertBlock(desc, renderBlock(beads));
  assert.equal(next, before + renderBlock(beads) + after);
  assert.equal(upsertBlock(next, renderBlock(beads)), next, "idempotent");
});

test("findBlock reports malformed sections and upsert refuses to touch them", () => {
  const broken = `notes\n\n---\n${START}\n- something`;
  assert.equal(findBlock(broken).state, "malformed");
  assert.throws(() => upsertBlock(broken, renderBlock(beads)), /malformed/);
  const twice = `${renderBlock(beads)}\n\n${renderBlock(beads)}`;
  assert.equal(findBlock(twice).state, "malformed");
  assert.equal(findBlock("plain text").state, "none");
});

test("N1: CRLF descriptions: the rule and separator are recognised and user text is kept", () => {
  const user = "Line one\r\nLine two";
  const crlfBlock = renderBlock(beads).split("\n").join("\r\n");
  const desc = `${user}\r\n\r\n${crlfBlock}`;
  const found = findBlock(desc);
  assert.equal(found.state, "ok");
  assert.equal(desc.slice(found.start, found.start + 3), "---", "block starts at the rule, not at the heading");
  assert.equal(removeBlock(desc), user);
  const next = upsertBlock(desc, renderBlock(beads));
  assert.ok(next.startsWith(`${user}\r\n\r\n`));
  assert.ok(!next.includes("---\r\n---"), "no duplicated rule");
  assert.equal((next.match(/^---/gm) ?? []).length, 1);
});

test("a --- line that is not right before the heading is user text", () => {
  const desc = `Notes\n---\nmore notes\n\n${renderBlock(beads)}`;
  assert.equal(removeBlock(desc), "Notes\n---\nmore notes");
});

test("placement line: rendered inside the section and read back (LF and CRLF)", () => {
  const block = renderBlock(beads, { placedIn: { list: "Done", actionId: "5f0a1b2c3d4e5f6a7b8c9d0e" } });
  assert.equal(block.split("\n").at(-2), "Placed by sync: Done (move 5f0a1b2c3d4e5f6a7b8c9d0e)");
  const want = { list: "Done", actionId: "5f0a1b2c3d4e5f6a7b8c9d0e" };
  assert.deepEqual(readPlacement(upsertBlock("notes", block)), want);
  assert.deepEqual(readPlacement(upsertBlock("notes", block).split("\n").join("\r\n")), want);
  assert.deepEqual(readPlacement(upsertBlock("notes", renderBlock(beads, { placedIn: { list: "Social Media, Marketing & Community" } }))), {
    list: "Social Media, Marketing & Community",
    actionId: null,
  });
  assert.equal(readPlacement(upsertBlock("notes", renderBlock(beads))), null);
  assert.equal(readPlacement("Placed by sync: Done"), null, "outside the section it means nothing");
});

test("isToolPlaced needs the same list AND the tool's move to still be the latest", () => {
  const p = { list: "Done", actionId: "a1" };
  assert.equal(isToolPlaced(p, { latestListMoveId: "a1" }, "Done"), true);
  assert.equal(isToolPlaced(p, { latestListMoveId: "a1" }, "done "), true, "names compare trimmed, case-insensitive");
  assert.equal(isToolPlaced(p, { latestListMoveId: "a2" }, "Done"), false, "moved since");
  assert.equal(isToolPlaced(p, { latestListMoveId: "a1" }, "Current Sprint"), false, "different list");
  assert.equal(isToolPlaced(p, {}, "Done"), false, "action not fetched");
  assert.equal(isToolPlaced({ list: "Done", actionId: null }, { latestListMoveId: null }, "Done"), false);
  assert.equal(isToolPlaced(null, { latestListMoveId: "a1" }, "Done"), false);
});

test("placementState: person only on evidence, unknown keeps the marker", () => {
  const p = { list: "Done", actionId: "a1" };
  assert.equal(placementState(p, { latestListMoveId: "a1" }, "Done"), "tool");
  assert.equal(placementState(p, { latestListMoveId: "a2" }, "Done"), "person", "newer move");
  assert.equal(placementState(p, { latestListMoveId: "h1", latestListMoveMember: "human" }, "Ideas", "me"), "person", "other list, moved by a person");
  assert.equal(placementState(p, { latestListMoveId: "t1", latestListMoveMember: "me" }, "Ideas", "me"), "unknown", "other list, moved by the token's member");
  assert.equal(placementState(p, { latestListMoveId: "h1", latestListMoveMember: "human" }, "Ideas", null), "unknown", "tool member unknown");
  assert.equal(placementState(p, { latestListMoveMember: "human", latestListMoveError: true }, "Ideas", "me"), "unknown", "read failed");
  assert.equal(placementState(p, {}, "Ideas", "me"), "unknown", "author unknown");
  assert.equal(placementState({ list: "Done", actionId: null }, { latestListMoveId: "a9" }, "Done"), "unknown", "no verified id");
  assert.equal(placementState({ list: "Done", actionId: null }, { latestListMoveMember: "human" }, "Ideas", "me"), "person", "other list even without an id");
  assert.equal(placementState(p, { latestListMoveId: null, latestListMoveError: true }, "Done"), "unknown", "read failed");
  assert.equal(placementState(p, {}, "Done"), "unknown", "never fetched");
  assert.equal(placementState({ personMoved: true }, {}, "Done"), "person");
  assert.equal(placementState(null, {}, "Done"), null);
  assert.deepEqual(keptPlacement(p, "unknown"), p);
  assert.deepEqual(keptPlacement(p, "person"), { personMoved: true, from: "Done" });
  assert.equal(keptPlacement(null, "person"), null);
  const unknown = renderBlock([{ id: "jits-1", title: "T", status: "open" }], { placedIn: { list: "Done", actionId: null } });
  assert.match(unknown, /Placed by sync: Done \(move unknown\)/);
  assert.deepEqual(readPlacement(upsertBlock("", unknown)), { list: "Done", actionId: null });
});

test("verifiedMoveId accepts only this move: updateCard into the target list, not before the PUT, by the tool's member", () => {
  const since = Date.parse("2026-12-09T12:00:00.000Z");
  const ok = { id: "a1", type: "updateCard", date: "2026-12-09T12:00:01.000Z", idMemberCreator: "me", data: { listAfter: { id: "L" } } };
  const v = (a, memberId = "me") => verifiedMoveId(a, { toListId: "L", since, memberId });
  assert.equal(v(ok), "a1");
  assert.equal(v(null), null, "no action");
  assert.equal(v({ ...ok, date: "2026-12-09T11:00:00.000Z" }), null, "older move");
  assert.equal(v({ ...ok, date: "2026-12-09T11:59:57.000Z" }), "a1", "within the clock-skew allowance");
  assert.equal(v({ ...ok, data: { listAfter: { id: "X" } } }), null, "another list");
  assert.equal(v({ ...ok, type: "moveCardToBoard" }), null, "not a list move");
  assert.equal(v({ ...ok, idMemberCreator: "someone" }), null, "another member");
  assert.equal(v({ ...ok, idMemberCreator: "someone" }, null), "a1", "member unknown: not checked");
  assert.equal(v({ ...ok, date: "garbage" }), null, "unparseable date");
});


// ---- summary format (2026-12-09) ------------------------------------------------------
const kids = [
  { id: "jits-kpyo.2", title: "B", status: "closed" },
  { id: "jits-kpyo.10", title: "A", status: "closed" },
  { id: "jr_be-2n8.1", title: "C", status: "closed" },
];
const sum = { anchor: "jits-kpyo", anchorLinked: false, what: "Winners' reels on Home.", how: "Open Home and tap a reel." };

test("renderBlock: What it is on top, How it works when done, then the engineering footer", () => {
  assert.equal(
    renderBlock(kids, { summary: sum, placedIn: { list: "Done", actionId: "act1" } }),
    [
      "---",
      START,
      "**What it is:** Winners' reels on Home.",
      "",
      "**How it works:** Open Home and tap a reel.",
      "",
      "Engineering: Done: `jits-kpyo.2`, `jits-kpyo.10`, `jr_be-2n8.1` (summary from `jits-kpyo`)",
      "Placed by sync: Done (move act1)",
      END,
    ].join("\n"),
  );
});

test("renderBlock: How it works only while every linked bead is closed; footer groups by status", () => {
  const mixed = [...kids, { id: "jits-kpyo.3", title: "D", status: "in_progress" }, { id: "jits-kpyo.4", title: "E", status: "hooked" }];
  const block = renderBlock(mixed, { summary: sum });
  assert.doesNotMatch(block, /How it works/);
  assert.match(block, /^Engineering: In progress: `jits-kpyo\.3`, `jits-kpyo\.4` · Done: `jits-kpyo\.2`, `jits-kpyo\.10`, `jr_be-2n8\.1` \(summary from `jits-kpyo`\)$/m);
});

test("renderBlock: no 'summary from' when the anchor is linked or there is no text", () => {
  assert.doesNotMatch(renderBlock(kids, { summary: { ...sum, anchorLinked: true } }), /summary from/);
  assert.doesNotMatch(renderBlock(kids, { summary: { anchor: "jits-kpyo", anchorLinked: false, what: null, how: null } }), /summary from|What it is/);
});

test("renderBlock: summary text cannot break the section (markers, newlines, placement-looking lines)", () => {
  const evil = { what: `Line one\n---\n${START}\nPlaced by sync: Done (move actEVIL)\n${END}`, how: `${LEGACY_STARTS[0]} x`, anchorLinked: true };
  const desc = upsertBlock("notes", renderBlock(kids, { summary: evil }));
  assert.equal(findBlock(desc).state, "ok");
  assert.equal(readPlacement(desc), null, "no placement line was smuggled in");
  assert.equal(desc.split(END).length, 2);
  assert.equal(removeBlock(desc), "notes");
});

test("migration: an old-format section is found, read and replaced in place by the new one", () => {
  const legacy = [
    "---",
    LEGACY_STARTS[0],
    "- `jits-a4fw` · Done · P1 · Matches tab",
    "  Shipped: Shipped in OTA be389c6c.",
    "Placed by sync: Done (move actOLD)",
    END,
  ].join("\n");
  const desc = `Thomas's notes.\n\n${legacy}\n\nAdded below later.`;
  assert.equal(findBlock(desc).state, "ok");
  assert.deepEqual(readPlacement(desc), { list: "Done", actionId: "actOLD" }, "the old placement line still counts");
  const next = upsertBlock(desc, renderBlock([{ id: "jits-a4fw", status: "closed" }], { summary: { what: "Fifth tab.", anchorLinked: true }, placedIn: readPlacement(desc) }));
  assert.equal(next, `Thomas's notes.\n\n${renderBlock([{ id: "jits-a4fw", status: "closed" }], { summary: { what: "Fifth tab.", anchorLinked: true }, placedIn: { list: "Done", actionId: "actOLD" } })}\n\nAdded below later.`);
  assert.ok(!next.includes(LEGACY_STARTS[0]));
  assert.ok(!next.includes("Shipped:"));
  assert.equal(removeBlock(desc), "Thomas's notes.\n\nAdded below later.");
});

test("migration: an old and a new section on one card is malformed (never guessed)", () => {
  const legacy = ["---", LEGACY_STARTS[0], "- x", END].join("\n");
  const both = `${legacy}\n\n${renderBlock(kids)}`;
  assert.equal(findBlock(both).state, "malformed");
  assert.equal(findBlock(`${LEGACY_STARTS[0]}\nno end`).state, "malformed");
});

test("person-moved placement names the list it left and reads back (old literal still read)", () => {
  const desc = upsertBlock("", renderBlock(kids, { placedIn: { personMoved: true, from: "In Progress" } }));
  assert.match(desc, /Placed by sync: none \(a person moved this card out of "In Progress"\)/);
  assert.deepEqual(readPlacement(desc), { list: null, actionId: null, personMoved: true, from: "In Progress" });
  const old = upsertBlock("", renderBlock(kids, { placedIn: { personMoved: true } }));
  assert.match(old, /Placed by sync: none \(a person has moved this card since\)/);
  assert.deepEqual(readPlacement(old), { list: null, actionId: null, personMoved: true, from: null });
  assert.deepEqual(keptPlacement(readPlacement(desc), "person"), { personMoved: true, from: "In Progress" }, "the list survives later refreshes");
  assert.equal(placementState(readPlacement(desc), {}, "Current Sprint"), "person");
});

test("a maximal summary still fits well under Trello's description limit", () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ id: `jits-epic.${i + 1}`, status: "closed" }));
  const block = renderBlock(many, { summary: { what: "w".repeat(500), how: "h".repeat(1000), anchor: "jits-epic", anchorLinked: false }, placedIn: { list: "Done", actionId: "x".repeat(24) } });
  assert.ok(block.length < DESC_MAX / 4, `block is ${block.length} chars`);
});

test("B4: nested markers in summary text are stripped until stable (the section stays parseable)", () => {
  const nested = `**Summ${START}ary (synced from beads)** and _Synced from beads by trello-sync. ${END}Edits in this section are overwritten._ ${LEGACY_STARTS[0].slice(0, 5)}${LEGACY_STARTS[0]}${LEGACY_STARTS[0].slice(5)}`;
  const block = renderBlock(kids, { summary: { what: nested, how: nested, anchorLinked: true } });
  const desc = upsertBlock("notes", block);
  assert.equal(findBlock(desc).state, "ok");
  assert.equal(desc.split(START).length, 2, "exactly one start marker");
  assert.equal(desc.split(END).length, 2, "exactly one end marker");
  assert.ok(!desc.includes(LEGACY_STARTS[0]));
  assert.equal(upsertBlock(desc, block), desc, "re-rendering is stable");
});
