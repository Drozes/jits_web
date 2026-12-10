import assert from "node:assert/strict";
import { test } from "node:test";

import { jaccard, rankBeads, score, tokenize } from "../lib/similarity.mjs";
import { allBeads } from "./helpers.mjs";

test("tokenize lowercases, drops stopwords and brand words, stems and folds synonyms", () => {
  assert.deepEqual(tokenize("In app messaging + future match challenges."), ["app", "message", "future", "match", "challenge"]);
  assert.deepEqual(tokenize("ELO RATED Seasons"), ["season"]);
  assert.deepEqual(tokenize("Statistics page"), ["stats", "page"]);
  assert.deepEqual(tokenize("Erase dummy data"), ["delete", "seed", "data"]);
  assert.deepEqual(tokenize(""), []);
});

test("jaccard is 1 for identical sets, 0 for disjoint, and weights generic words down", () => {
  assert.equal(jaccard(["android"], ["android"]), 1);
  assert.equal(jaccard(["android"], ["ios"]), 0);
  // "version" is a weak word: sharing only it scores far lower than sharing "android".
  assert.ok(jaccard(["android", "version"], ["android", "qa"]) > jaccard(["android", "version"], ["version", "qa"]));
});

test('"Android version" ranks the Android beads on top', () => {
  const ranked = rankBeads({ name: "Android version" }, allBeads(), { limit: 3 });
  assert.equal(ranked.length, 3);
  for (const r of ranked) assert.match(r.bead.title, /^Android/);
  assert.equal(ranked[0].bead.id, "jits-mafl.4", "Android QA, testing and tuning first");
  assert.ok(ranked.map((r) => r.bead.id).includes("jits-mafl"), "Android blockers epic in the top 3");
  assert.ok(ranked[0].score >= ranked[1].score && ranked[1].score >= ranked[2].score);
});

test("synonyms connect a card to the bead that uses different words", () => {
  const [top] = rankBeads({ name: "Erase dummy data" }, allBeads());
  assert.equal(top.bead.id, "jr_be-p9x"); // "Purge dummy seed data from production"
  const [msg] = rankBeads({ name: "In app messaging + future match challenges." }, allBeads());
  assert.equal(msg.bead.id, "jits-k3m1"); // "In-app messaging: athlete-to-athlete chat"
  const [season] = rankBeads({ name: "ELO RATED Seasons" }, allBeads());
  assert.equal(season.bead.id, "jits-02vo.9"); // brand words do not pull in unrelated beads
});

test("rankBeads respects minScore and limit, and ties are stable", () => {
  assert.deepEqual(rankBeads({ name: "Bluetooth Connectivity for areas with poor reception" }, allBeads()), []);
  const a = rankBeads({ name: "Android version" }, allBeads(), { limit: 1 });
  const b = rankBeads({ name: "Android version" }, allBeads(), { limit: 1 });
  assert.equal(a.length, 1);
  assert.deepEqual(a, b);
});

test("score uses the bead description as a secondary signal", () => {
  const card = { name: "Seed gyms and cities" };
  const withDesc = score(card, { title: "Launch market data", description: "Seed gyms and cities so signup has a full list." });
  const without = score(card, { title: "Launch market data", description: "" });
  assert.ok(withDesc > without);
});
