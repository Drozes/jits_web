// Human-readable rendering of a plan (the `plan` / `status` command output).

const trunc = (s, n = 70) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

export function formatPlan(plan) {
  const out = [];
  const p = (s = "") => out.push(s);
  const c = plan.counts;
  p(`Trello <-> beads sync plan for board ${plan.board.name ? `"${plan.board.name}" ` : ""}(${plan.board.shortLink})`);
  p(`${c.cards} open cards (${c.linkedCards} linked), ${c.beads} beads (${c.linkedBeads} linked). DRY RUN: nothing was written.`);

  if (plan.warnings.length) {
    p();
    p(`Warnings (${plan.warnings.length})`);
    for (const w of plan.warnings) p(`  ! ${w.message}`);
  }

  p();
  p(`(a) beads -> Trello updates for linked cards (${plan.updates.length})`);
  if (!plan.updates.length) p("  none");
  for (const u of plan.updates) {
    const what =
      u.kind === "move"
        ? `move "${u.from}" -> "${u.to}" (beads: ${u.beadStatus})`
        : u.kind === "block"
          ? `${u.replaces ? "refresh" : "add"} synced section (${u.beads.join(", ")})`
          : `add label "${u.label}"${u.beadType ? ` (${u.beadType} bead: ${(u.beads ?? []).join(", ")})` : ""}`;
    p(`  [${u.id}] ${trunc(u.card.name, 50)}: ${what}`);
  }

  p();
  const unlinked = plan.cards.filter((x) => !x.linked.length);
  p(`(b) Trello -> beads proposals for unlinked cards (${unlinked.length} cards)`);
  if (!unlinked.length) p("  none");
  const byCard = new Map();
  for (const pr of plan.proposals) {
    if (pr.kind === "status") continue;
    if (!byCard.has(pr.card.shortLink)) byCard.set(pr.card.shortLink, []);
    byCard.get(pr.card.shortLink).push(pr);
  }
  let lastList = null;
  for (const s of unlinked) {
    if (s.card.list !== lastList) {
      lastList = s.card.list;
      p(`  ${lastList} (role ${s.card.role})`);
    }
    p(`    * ${trunc(s.card.name)}  [${s.card.shortLink}]`);
    p(`      Recommend ${s.recommendation}: ${s.reason}`);
    for (const pr of byCard.get(s.card.shortLink) ?? []) {
      const star = pr.recommended ? "*" : " ";
      if (pr.kind === "link") {
        p(`      ${star} [${pr.id}] LINK ${pr.score.toFixed(2)} ${pr.bead.id} (${pr.bead.status}) ${trunc(pr.bead.title, 60)}${pr.note ? `  [${pr.note}]` : ""}`);
      } else if (pr.kind === "create") {
        p(`      ${star} [${pr.id}] CREATE in ${pr.repo} (${pr.repoReason}): ${pr.type}${pr.typeReason ? ` (${pr.typeReason})` : ""} P${pr.priority}, status ${pr.status}, labels ${pr.labels.join(",")}`);
      }
    }
  }

  p();
  p(`(c) Overlap: Trello ideas/marketing that resemble active engineering work (${plan.overlaps.length})`);
  if (!plan.overlaps.length) p("  none");
  for (const o of plan.overlaps) {
    p(`  ~ "${trunc(o.card.name, 45)}" (${o.card.list}) ~ ${o.bead.id} [${o.bead.status}] ${trunc(o.bead.title, 50)} (score ${o.score.toFixed(2)})`);
  }

  p();
  p(`(d) Drift: linked cards whose list disagrees with bead status (${plan.drift.length})`);
  if (!plan.drift.length) p("  none");
  for (const d of plan.drift) {
    const how =
      d.resolution === "proposal"
        ? "PROPOSAL (Trello-led; beads not changed unless approved)"
        : d.resolution === "update"
          ? "beads win"
          : d.resolution === "kept"
            ? "person wins"
            : "cannot fix";
    p(`  ${d.id ? `[${d.id}] ` : ""}${trunc(d.card.name, 50)}: ${d.note}. ${how}`);
    if (d.resolution === "proposal") {
      const pr = plan.proposals.find((x) => x.id === d.id);
      if (pr?.beads?.length) p(`      would set ${pr.beads.map((b) => `${b.id} (${b.status})`).join(", ")} -> ${pr.to}${pr.recommended ? " (recommended)" : ""}`);
      if (pr?.note) p(`      note: ${pr.note}`);
    }
  }

  const info = plan.info ?? [];
  p();
  p(`(e) Card summaries to write in beads (${info.length}; info, not errors)`);
  if (!info.length) p("  none");
  for (const i of info) {
    const missing = i.missing.map((m) => (m === "what" ? '"## What it is"' : '"## How it works"')).join(" + ");
    p(`  i ${trunc(i.card.name, 45)} [${i.card.shortLink}]: anchor ${i.anchor} (${i.anchorReason}) needs ${missing}`);
  }

  p();
  p("Next: trello-sync plan --json, then trello-sync apply --plan <file> --approve <ids|all-updates> [--apply]");
  return out.join("\n");
}

export function formatEntry(e) {
  if (e.action === "skip") return `  skip  [${e.id}] ${e.detail}`;
  if (e.action === "noop") return `  ok    ${e.detail}`;
  if (e.action === "failed") return `  FAIL  [${e.id}] ${e.detail}`;
  return `  ${e.dryRun ? "WOULD" : "DONE "} [${e.id}] ${e.detail}`;
}
