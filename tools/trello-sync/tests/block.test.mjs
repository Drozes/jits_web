import assert from "node:assert/strict";
import { test } from "node:test";

import { END, findBlock, removeBlock, renderBlock, shortReason, START, upsertBlock, userText } from "../lib/block.mjs";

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

test("shortReason takes the first non-empty line and truncates", () => {
  assert.equal(shortReason("\n\nFirst line\nsecond"), "First line");
  assert.equal(shortReason("x".repeat(300)).length, 160);
  assert.equal(shortReason(undefined), "");
});
