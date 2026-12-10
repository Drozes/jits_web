import assert from "node:assert/strict";
import { test } from "node:test";

import { Beads, repoForBeadId } from "../lib/beads.mjs";
import { mockBd } from "./helpers.mjs";

const repos = { jits_web: "/fake/jits_web", jr_be: "/fake/jr_be" };

test("list reads every status read-only and tags the repo", () => {
  const bd = mockBd();
  const beads = new Beads({ repos, runner: bd.runner });
  const { beads: all, errors } = beads.listAll();
  assert.deepEqual(errors, []);
  assert.ok(all.some((b) => b.repo === "jr_be" && b.id === "jr_be-dd4"));
  for (const c of bd.calls) assert.deepEqual(c.args, ["list", "--json", "--all", "--limit", "0", "--readonly"]);
  assert.equal(beads.writeCount, 0);
});

test("list tolerates a notice printed before the JSON", () => {
  const beads = new Beads({ repos, runner: () => ({ status: 0, stdout: 'Note: auto-import skipped\n[{"id":"jits-1","title":"x","status":"open"}]', stderr: "" }) });
  const [b] = beads.list("jits_web");
  assert.equal(b.id, "jits-1");
  assert.deepEqual(b.labels, []);
});

test("listAll reports a failing repo instead of throwing", () => {
  const beads = new Beads({ repos, runner: (args, { cwd }) => (cwd.endsWith("jr_be") ? { status: 1, stdout: "", stderr: "no db" } : { status: 0, stdout: "[]", stderr: "" }) });
  const { errors } = beads.listAll();
  assert.equal(errors.length, 1);
  assert.equal(errors[0].repo, "jr_be");
});

test("create passes external_ref, labels and type, then sets a non-open status", () => {
  const bd = mockBd();
  const beads = new Beads({ repos, runner: bd.runner });
  const id = beads.create("jr_be", { title: "T", description: "D", type: "feature", priority: 3, labels: ["idea", "trello"], externalRef: "trello:abc", status: "deferred" });
  assert.match(id, /^jr_be-new/);
  const [create, update] = bd.writes();
  assert.deepEqual(create.args.slice(0, 9), ["create", "--title", "T", "--type", "feature", "--priority", "3", "--external-ref", "trello:abc"]);
  assert.ok(create.args.includes("idea,trello"));
  assert.deepEqual(update.args, ["update", id, "--status", "deferred", "--json"]);
  assert.equal(create.cwd, "/fake/jr_be");
});

test("repoForBeadId maps by prefix", () => {
  const prefixes = { jits_web: "jits-", jr_be: "jr_be-" };
  assert.equal(repoForBeadId("jits-a4fw.2", prefixes), "jits_web");
  assert.equal(repoForBeadId("jr_be-dd4", prefixes), "jr_be");
  assert.equal(repoForBeadId("bd-1", prefixes), null);
});
