import assert from "node:assert/strict";
import { test } from "node:test";

import { END, findBlock, isToolPlaced, keptPlacement, placementState, readPlacement, verifiedMoveId, removeBlock, renderBlock, shortReason, START, upsertBlock, userText } from "../lib/block.mjs";

const beads = [
  { id: "jits-b", title: "Second", status: "closed", priority: 2, close_reason: "Shipped in OTA be389c6c.\nMore detail." },
  { id: "jits-a", title: "First  bead", status: "in_progress", priority: 1 },
];

test("renderBlock lists beads sorted by id with status, priority and what shipped", () => {
  const block = renderBlock(beads);
  assert.equal(
    block,
    ["---", START, "- `jits-a` · In progress · P1 · First bead", "- `jits-b` · Done · P2 · Second", "  Shipped: Shipped in OTA be389c6c.", END].join("\n"),
  );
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
  assert.deepEqual(keptPlacement(p, "person"), { personMoved: true });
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

test("shortReason takes the first non-empty line and truncates", () => {
  assert.equal(shortReason("\n\nFirst line\nsecond"), "First line");
  assert.equal(shortReason("x".repeat(300)).length, 160);
  assert.equal(shortReason(undefined), "");
});
